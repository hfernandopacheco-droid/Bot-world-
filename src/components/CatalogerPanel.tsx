import React, { useState } from 'react';
import { HistoryRecord } from '../types';
import { Download, Trash2, CheckCircle2, XCircle, BarChart2 } from 'lucide-react';

interface CatalogerPanelProps {
  history: HistoryRecord[];
  onClearHistory: () => void;
  demoBalanceHistory: { time: string; balance: number }[];
}

export const CatalogerPanel: React.FC<CatalogerPanelProps> = ({ history, onClearHistory, demoBalanceHistory }) => {
  const [activeTab, setActiveTab] = useState<'table' | 'equity'>('table');

  const total = history.length;
  const wins = history.filter((h) => h.result === 'GANADA G0' || h.result === 'GANADA G1').length;
  const losses = history.filter((h) => h.result === 'PERDIDA').length;
  const winrate = total > 0 ? (wins / total) * 100 : 0;

  const handleExportCSV = () => {
    if (history.length === 0) {
      alert('No hay registros en el catálogo para exportar.');
      return;
    }
    const headers = ['ID', 'Hora', 'Par', 'Temporalidad', 'Direccion', 'Entrada', 'Cierre', 'Resultado', 'Recomendacion'];
    const rows = history.map((h) => {
      const dec = h.pair.includes('JPY') ? 3 : 6;
      return [h.id, h.time, h.pair, h.timeframe, h.direction, h.entryPrice.toFixed(dec), h.closePrice.toFixed(dec), h.result, h.recommendation];
    });
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `exnova_quant_catalog_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="w-full bg-[#131722] border border-[#1E222D] rounded-xl p-5 shadow-xl flex flex-col gap-4 mt-6">
      {/* Summary Header */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-4 border-b border-[#1E222D]">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <BarChart2 className="w-5 h-5 text-cyan-400" />
            <h3 className="text-sm font-bold text-white font-mono uppercase tracking-wider">CATALOGADOR DE SESIÓN</h3>
          </div>
          <div className="flex bg-[#0B0E14] border border-[#1E222D] rounded-lg p-0.5">
            <button
              onClick={() => setActiveTab('table')}
              className={`px-3 py-1 text-xs font-mono font-semibold rounded-md transition ${activeTab === 'table' ? 'bg-cyan-600 text-white' : 'text-gray-400 hover:text-white'}`}
            >
              Historial
            </button>
            <button
              onClick={() => setActiveTab('equity')}
              className={`px-3 py-1 text-xs font-mono font-semibold rounded-md transition ${activeTab === 'equity' ? 'bg-cyan-600 text-white' : 'text-gray-400 hover:text-white'}`}
            >
              Curva Balance
            </button>
          </div>
        </div>

        {/* Clean Stats Pills & Actions */}
        <div className="flex flex-wrap items-center gap-4 text-xs font-mono">
          <div className="bg-[#0B0E14] border border-[#1E222D] px-3 py-1.5 rounded-lg">
            <span className="text-gray-400">Total:</span> <strong className="text-white">{total}</strong>
          </div>
          <div className="bg-[#0B0E14] border border-[#1E222D] px-3 py-1.5 rounded-lg">
            <span className="text-gray-400">Ganadas:</span> <strong className="text-emerald-400">{wins}</strong>
          </div>
          <div className="bg-[#0B0E14] border border-[#1E222D] px-3 py-1.5 rounded-lg">
            <span className="text-gray-400">Perdidas:</span> <strong className="text-rose-400">{losses}</strong>
          </div>
          <div className="bg-[#0B0E14] border border-[#1E222D] px-3 py-1.5 rounded-lg">
            <span className="text-gray-400">Winrate:</span> <strong className="text-cyan-400">{winrate.toFixed(1)}%</strong>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 bg-[#0B0E14] border border-[#1E222D] text-gray-300 hover:text-white px-3 py-1.5 rounded-lg transition"
              title="Exportar CSV"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" /> CSV
            </button>
            <button
              onClick={onClearHistory}
              className="flex items-center gap-1.5 bg-[#0B0E14] border border-[#1E222D] text-rose-400 hover:text-rose-300 px-3 py-1.5 rounded-lg transition"
              title="Limpiar Historial"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'table' ? (
        <div className="overflow-x-auto rounded-lg border border-[#1E222D] max-h-72">
          {history.length === 0 ? (
            <div className="p-8 text-center text-gray-500 font-mono text-xs">
              Aún no hay señales catalogadas en esta sesión. Pulsa "Analizar Entrada" para operar.
            </div>
          ) : (
            <table className="w-full text-left border-collapse font-mono text-xs">
              <thead className="bg-[#0B0E14] text-gray-400 uppercase tracking-wider sticky top-0 border-b border-[#1E222D]">
                <tr>
                  <th className="p-3">Hora</th>
                  <th className="p-3">Par</th>
                  <th className="p-3">TF</th>
                  <th className="p-3">Dir</th>
                  <th className="p-3">Entrada</th>
                  <th className="p-3">Cierre</th>
                  <th className="p-3">Resultado</th>
                  <th className="p-3">Recomendación</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E222D] text-gray-200">
                {history.map((h) => {
                  const isWin = h.result.includes('GANADA');
                  const dec = h.pair.includes('JPY') ? 3 : 6;
                  return (
                    <tr key={h.id} className="hover:bg-[#1E222D]/40 transition">
                      <td className="p-3 text-gray-400">{h.time}</td>
                      <td className="p-3 font-bold text-white">{h.pair}</td>
                      <td className="p-3 text-cyan-400">{h.timeframe}</td>
                      <td className={`p-3 font-bold ${h.direction === 'CALL' ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {h.direction}
                      </td>
                      <td className="p-3">{h.entryPrice.toFixed(dec)}</td>
                      <td className="p-3">{h.closePrice.toFixed(dec)}</td>
                      <td className="p-3 font-bold">
                        {isWin ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" /> {h.result}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-400">
                            <XCircle className="w-3.5 h-3.5" /> {h.result}
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-gray-400 text-[11px]">{h.recommendation}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="p-4 rounded-lg bg-[#0B0E14] border border-[#1E222D] flex flex-col gap-3">
          <div className="flex items-center justify-between text-xs font-mono text-gray-400">
            <span>Evolución de Capital de Sesión (Demo VIP $10,000)</span>
            <span className="text-emerald-400 font-bold">
              ${demoBalanceHistory[demoBalanceHistory.length - 1]?.balance.toLocaleString()} USD
            </span>
          </div>
          <div className="h-36 flex items-end gap-3 pt-4 px-2 border-b border-[#1E222D]">
            {demoBalanceHistory.map((item, index) => {
              const minVal = Math.min(...demoBalanceHistory.map(b => b.balance));
              const maxVal = Math.max(...demoBalanceHistory.map(b => b.balance));
              const range = maxVal - minVal || 1;
              const heightPct = Math.max(20, ((item.balance - minVal) / range) * 80);
              return (
                <div key={index} className="flex-1 flex flex-col items-center gap-1 h-full justify-end group">
                  <div className="text-[10px] font-mono text-cyan-400 opacity-0 group-hover:opacity-100 transition">
                    ${item.balance}
                  </div>
                  <div
                    className="w-full bg-cyan-500/30 group-hover:bg-cyan-500 rounded-t transition-all"
                    style={{ height: `${heightPct}%` }}
                  ></div>
                  <span className="text-[10px] font-mono text-gray-500">{item.time}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
