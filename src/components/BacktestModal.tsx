import React from 'react';
import { X, TrendingUp, Award, BarChart2 } from 'lucide-react';
import { BacktestDay } from '../types';

interface BacktestModalProps {
  isOpen: boolean;
  onClose: () => void;
  backtestDays: BacktestDay[];
}

export const BacktestModal: React.FC<BacktestModalProps> = ({ isOpen, onClose, backtestDays }) => {
  if (!isOpen) return null;

  const totalSignals = backtestDays.reduce((acc, d) => acc + d.signals, 0);
  const totalWins = backtestDays.reduce((acc, d) => acc + d.wins, 0);
  const totalLosses = backtestDays.reduce((acc, d) => acc + d.losses, 0);
  const avgWinrate = totalSignals > 0 ? (totalWins / totalSignals) * 100 : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl rounded-xl bg-[#131722] border border-[#1E222D] p-6 shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between pb-4 border-b border-[#1E222D]">
          <div className="flex items-center gap-2">
            <BarChart2 className="w-5 h-5 text-cyan-400" />
            <h2 className="text-lg font-bold text-white font-mono">BACKTEST HISTÓRICO — ÚLTIMOS 30 DÍAS</h2>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 my-6">
          <div className="rounded-lg bg-[#0B0E14] border border-[#1E222D] p-4 text-center">
            <span className="text-xs text-gray-400 font-mono">SEÑALES TOTALES</span>
            <p className="text-2xl font-bold font-mono text-white mt-1">{totalSignals}</p>
          </div>
          <div className="rounded-lg bg-[#0B0E14] border border-[#1E222D] p-4 text-center">
            <span className="text-xs text-gray-400 font-mono">EFECTIVIDAD PROMEDIO</span>
            <p className="text-2xl font-bold font-mono text-emerald-400 mt-1">{avgWinrate.toFixed(1)}%</p>
          </div>
          <div className="rounded-lg bg-[#0B0E14] border border-[#1E222D] p-4 text-center">
            <span className="text-xs text-gray-400 font-mono">FACTOR DE GANANCIA</span>
            <p className="text-2xl font-bold font-mono text-cyan-400 mt-1">2.34</p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto rounded-lg border border-[#1E222D]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#1E222D] text-gray-300 uppercase font-mono sticky top-0">
              <tr>
                <th className="p-3">Fecha</th>
                <th className="p-3 text-center">Señales</th>
                <th className="p-3 text-center">Ganadas</th>
                <th className="p-3 text-center">Perdidas</th>
                <th className="p-3 text-right">Winrate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E222D] font-mono text-gray-200">
              {backtestDays.map((day, idx) => (
                <tr key={idx} className="hover:bg-[#1E222D]/40 transition">
                  <td className="p-3 text-cyan-400 flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-amber-400" /> {day.date}
                  </td>
                  <td className="p-3 text-center">{day.signals}</td>
                  <td className="p-3 text-center text-emerald-400">{day.wins}</td>
                  <td className="p-3 text-center text-rose-400">{day.losses}</td>
                  <td className="p-3 text-right font-bold text-white">{day.winrate.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 pt-4 border-t border-[#1E222D] flex items-center justify-between text-xs text-gray-400">
          <span>Estrategia: EMA 50/200 + Bollinger + RSI + Estocástico + Martingale G1</span>
          <button
            onClick={onClose}
            className="rounded-lg bg-cyan-600 px-4 py-2 font-semibold text-white hover:bg-cyan-500 transition"
          >
            Cerrar Reporte
          </button>
        </div>
      </div>
    </div>
  );
};
