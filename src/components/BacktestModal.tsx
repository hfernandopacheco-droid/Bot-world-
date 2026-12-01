import React from 'react';
import { X, Award, BarChart2 } from 'lucide-react';
import { HistoryRecord } from '../types';

interface BacktestModalProps {
  isOpen: boolean;
  onClose: () => void;
  history: HistoryRecord[];
}

export const BacktestModal: React.FC<BacktestModalProps> = ({ isOpen, onClose, history }) => {
  if (!isOpen) return null;

  const totalSignals = history.length;
  const wins = history.filter((h) => h.result === 'GANADA G0' || h.result === 'GANADA G1').length;
  const losses = history.filter((h) => h.result === 'PERDIDA').length;
  const winrate = totalSignals > 0 ? (wins / totalSignals) * 100 : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 font-mono select-none">
      <div className="w-full max-w-2xl rounded-xl bg-[#131722] border border-[#1E222D] p-6 shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between pb-4 border-b border-[#1E222D]">
          <div className="flex items-center gap-2">
            <BarChart2 className="w-5 h-5 text-cyan-400" />
            <h2 className="text-lg font-bold text-white">ESTADÍSTICAS DE SESIÓN EN TIEMPO REAL</h2>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white transition cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 my-6">
          <div className="rounded-lg bg-[#0B0E14] border border-[#1E222D] p-4 text-center">
            <span className="text-xs text-gray-400">OPERACIONES</span>
            <p className="text-2xl font-bold text-white mt-1">{totalSignals}</p>
          </div>
          <div className="rounded-lg bg-[#0B0E14] border border-[#1E222D] p-4 text-center">
            <span className="text-xs text-gray-400">GANADAS</span>
            <p className="text-2xl font-bold text-emerald-400 mt-1">{wins}</p>
          </div>
          <div className="rounded-lg bg-[#0B0E14] border border-[#1E222D] p-4 text-center">
            <span className="text-xs text-gray-400">PERDIDAS</span>
            <p className="text-2xl font-bold text-rose-400 mt-1">{losses}</p>
          </div>
          <div className="rounded-lg bg-[#0B0E14] border border-[#1E222D] p-4 text-center">
            <span className="text-xs text-gray-400">EFECTIVIDAD</span>
            <p className="text-2xl font-bold text-cyan-400 mt-1">{winrate.toFixed(1)}%</p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto rounded-lg border border-[#1E222D] p-4 flex flex-col items-center justify-center text-center">
          {totalSignals === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-gray-500 text-xs">
              <Award className="w-8 h-8 text-gray-600 animate-pulse" />
              <span>Sin operaciones registradas aún en esta sesión.</span>
              <span className="text-[10px] text-gray-600">Completa una señal en el bot para ver las métricas en vivo.</span>
            </div>
          ) : (
            <div className="w-full space-y-2">
              <div className="text-xs text-cyan-300 font-bold mb-2">Últimas operaciones sincronizadas con el Catalogador de Sesión</div>
              {history.slice(0, 5).map((h) => (
                <div key={h.id} className="flex items-center justify-between bg-[#0B0E14] p-3 rounded border border-[#1E222D] text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-gray-400">{h.time}</span>
                    <strong className="text-white">{h.pair}</strong>
                    <span className="text-cyan-400">({h.timeframe})</span>
                  </div>
                  <span className={`font-bold ${h.result.includes('GANADA') ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {h.result}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 pt-4 border-t border-[#1E222D] flex items-center justify-between text-xs text-gray-400">
          <span>Motor Cuantitativo 6 Estrategias VIP • Sincronización Exnova UTC-5</span>
          <button
            onClick={onClose}
            className="rounded-lg bg-cyan-600 px-4 py-2 font-semibold text-white hover:bg-cyan-500 transition cursor-pointer"
          >
            Cerrar Reporte
          </button>
        </div>
      </div>
    </div>
  );
};
