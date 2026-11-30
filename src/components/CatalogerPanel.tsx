import React, { useState } from 'react';
import { HistoryRecord } from '../types';
import { Download, Trash2, CheckCircle2, XCircle, BarChart2, Calculator } from 'lucide-react';

interface CatalogerPanelProps {
  history: HistoryRecord[];
  onClearHistory: () => void;
  demoBalanceHistory: { time: string; balance: number }[];
}

export const CatalogerPanel: React.FC<CatalogerPanelProps> = ({ history, onClearHistory, demoBalanceHistory }) => {
  const [activeTab, setActiveTab] = useState<'table' | 'equity'>('table');
  const [baseInvestment, setBaseInvestment] = useState<number>(10);
  const [payout, setPayout] = useState<number>(85);

  // Martingale G1 Formula: Inversión / (Payout / 100) + (Inversión * 0.2)
  const martingaleG1 = payout > 0 ? baseInvestment / (payout / 100) + baseInvestment * 0.2 : baseInvestment * 2.2;
  const roundedG1 = Math.round(martingaleG1 * 100) / 100;

  const total = history.length;
  const wins = history.filter((h) => h.result === 'GANADA G0' || h.result === 'GANADA G1').length;
  const losses = history.filter((h) => h.result === 'PERDIDA').length;
  const winrate = total > 0 ? (wins / total) * 100 : 0;

  // Net P&L calculation in dollars
  const profitPerWin = baseInvestment * (payout / 100);
  const totalNetPL = history.reduce((acc, h) => {
    if (h.result === 'GANADA G0') return acc + profitPerWin;
    if (h.result === 'GANADA G1') return acc + (profitPerWin * 0.5); // G1 recovery profit approximation
    return acc - baseInvestment;
  }, 0);

  const handleExportCSV = () => {
    if (history.length === 0) {
      alert('No hay registros en el catálogo para exportar.');
      return;
    }
    const headers = ['ID', 'Hora', 'Par', 'Temporalidad', 'Direccion', 'Entrada', 'Cierre', 'Resultado', 'Recomendacion'];
    const rows = history.map((h) => [h.id, h.time, h.pair, h.timeframe, h.direction, h.entryPrice, h.closePrice, h.result, h.recommendation]);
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
      {/* Summary Header & Calculator Inputs */}
      <div className="flex flex-col xl:flex-row items-center justify-between gap-4 pb-4 border-b border-[#1E222D]">
        <div className="flex items-center gap-3 w-full xl:w-auto">
          <div className="flex items-center gap-2">
            <BarChart2 className="w-5 h-5 text-cyan-400" />
            <h3 className="text-sm font-bold text-white font-mono uppercase tracking-wider">Catalogador & Gestión Martingala G1</h3>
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

        {/* Management Calculator Inputs */}
        <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
          <div className="flex items-center gap-2 bg-[#0B0E14] border border-[#1E222D] px-3 py-1.5 rounded-lg">
            <Calculator className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-gray-400">Inversión Base ($):</span>
            <input
              type="number"
              value={baseInvestment}
              onChange={(e) => setBaseInvestment(Math.max(1, parseFloat(e.target.value) || 1))}
              className="w-16 bg-[#131722] border border-[#1E222D] rounded px-2 py-0.5 text-white font-bold text-right"
            />
          </div>

          <div className="flex items-center gap-2 bg-[#0B0E14] border border-[#1E222D] px-3 py-1.5 rounded-lg">
            <span className="text-gray-400">Payout (%):</span>
            <input
              type="number"
              value={payout}
              onChange={(e) => setPayout(Math.max(10, Math.min(100, parseFloat(e.target.value) || 85)))}
              className="w-14 bg-[#131722] border border-[#1E222D] rounded px-2 py-0.5 text-white font-bold text-right"
            />
          </div>

          <div className="bg-cyan-950/40 border border-cyan-800/50 px-3 py-1.5 rounded-lg text-cyan-300">
            Martingala G1: <strong>${roundedG1.toFixed(2)}</strong>
          </div>
        </div>
      </div>

      {/* Stats Pills Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 text-xs font-mono">
        <div className="flex flex-wrap items-center gap-3">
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
          <div className="bg-[#0B0E14] border border-[#1E222D] px-3 py-1.5 rounded-lg">
            <span className="text-gray-400">Neto P&L:</span> <strong className={totalNetPL >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              {totalNetPL >= 0 ? `+$${totalNetPL.toFixed(2)}` : `-$${Math.abs(totalNetPL).toFixed(2)}`}
            </strong>
          </div>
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
                  <th className="p-3">P&L Neto</th>
                  <th className="p-3">Recomendación</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E222D] text-gray-200">
                {history.map((h) => {
                  const isWin = h.result.includes('GANADA');
                  const netAmt = isWin ? profitPerWin : -baseInvestment;
                  return (
                    <tr key={h.id} className="hover:bg-[#1E222D]/40 transition">
                      <td className="p-3 text-gray-400">{h.time}</td>
                      <td className="p-3 font-bold text-white">{h.pair}</td>
                      <td className="p-3 text-cyan-400">{h.timeframe}</td>
                      <td className={`p-3 font-bold ${h.direction === 'CALL' ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {h.direction}
                      </td>
                      <td className="p-3">{h.entryPrice.toFixed(5)}</td>
                      <td className="p-3">{h.closePrice.toFixed(5)}</td>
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
                      <td className={`p-3 font-bold ${isWin ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {isWin ? `+$${profitPerWin.toFixed(2)}` : `-$${baseInvestment.toFixed(2)}`}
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
            <span>Balance Inicial Demo: <strong className="text-white">$10,000.00 USD</strong></span>
            <span>Balance Actual: <strong className="text-emerald-400">${(10000 + totalNetPL).toFixed(2)} USD</strong></span>
          </div>
          <div className="h-48 flex items-end gap-1.5 pt-4 px-2 border-b border-[#1E222D]">
            {demoBalanceHistory.map((pt, idx) => {
              const minVal = 9500;
              const maxVal = 11000;
              const heightPercent = Math.max(10, Math.min(100, ((pt.balance - minVal) / (maxVal - minVal)) * 100));
              return (
                <div key={idx} className="flex-1 flex flex-col items-center gap-1 group relative">
                  <div
                    className="w-full bg-cyan-500 rounded-t hover:bg-cyan-400 transition"
                    style={{ height: `${heightPercent}%` }}
                  />
                  <div className="absolute -top-8 bg-[#131722] border border-[#1E222D] text-white text-[10px] font-mono px-2 py-0.5 rounded opacity-0 group-hover:opacity-100 transition whitespace-nowrap z-20">
                    {pt.time}: ${pt.balance.toFixed(2)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
