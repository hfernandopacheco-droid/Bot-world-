import React from 'react';
import { CheckCircle2, Clock, ShieldAlert, Zap, TrendingUp, TrendingDown, Volume2, VolumeX } from 'lucide-react';
import { SignalCondition, SignalOrder, ForexPair, Timeframe } from '../types';

interface SignalRingProps {
  score: number;
  conditions: SignalCondition[];
  direction: 'CALL' | 'PUT';
  activeOrder: SignalOrder | null;
  onTriggerSignal: (dir: 'CALL' | 'PUT') => void;
  newsShieldActive: boolean;
  soundEnabled: boolean;
  onToggleSound: (enabled: boolean) => void;
  pair: ForexPair;
  timeframe: Timeframe;
  currentPrice: number;
}

export const SignalRing: React.FC<SignalRingProps> = ({
  score,
  conditions,
  direction,
  activeOrder,
  onTriggerSignal,
  newsShieldActive,
  soundEnabled,
  onToggleSound,
  pair,
  timeframe,
  currentPrice,
}) => {
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  const metCount = conditions.filter((c) => c.met).length;
  const isComplete = metCount === 5;

  // 10-second rescue check if active order
  const isNearClose = activeOrder && activeOrder.remainingSeconds <= 10;
  const isWinning = activeOrder ? (activeOrder.direction === 'CALL' ? currentPrice >= activeOrder.entryPrice : currentPrice <= activeOrder.entryPrice) : true;

  return (
    <div className="w-full lg:w-[380px] flex flex-col gap-4">
      {/* Signal Core Card */}
      <div className="bg-[#131722] border border-[#1E222D] rounded-xl p-5 shadow-xl flex flex-col items-center relative overflow-hidden">
        {/* Background glow when 100% */}
        {isComplete && !newsShieldActive && (
          <div className="absolute inset-0 bg-cyan-500/5 animate-pulse pointer-events-none" />
        )}

        <div className="flex items-center justify-between w-full mb-4">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-bold text-white font-mono uppercase tracking-wider">Núcleo de Señales Quant</h3>
          </div>
          <button
            onClick={() => onToggleSound(!soundEnabled)}
            className="text-gray-400 hover:text-white transition p-1 rounded-md bg-[#0B0E14] border border-[#1E222D]"
            title={soundEnabled ? 'Silenciar Alertas' : 'Activar Alertas'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-cyan-400" /> : <VolumeX className="w-4 h-4 text-gray-500" />}
          </button>
        </div>

        {/* News Shield Alert Banner */}
        {newsShieldActive && (
          <div className="w-full mb-4 rounded-lg bg-amber-500/10 border border-amber-500/40 p-3 flex items-center gap-2.5 text-amber-400 text-xs font-mono animate-pulse">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <div>
              <strong>BLOQUEADO POR NOTICIA DE ALTO IMPACTO</strong>
              <p className="text-[10px] text-amber-300/80 mt-0.5">Escudo Anti-Noticias activo. No se dispararán señales.</p>
            </div>
          </div>
        )}

        {/* Circular SVG Progress Ring */}
        <div className="relative flex items-center justify-center my-3">
          <svg className="w-40 h-40 transform -rotate-90">
            <circle
              cx="80"
              cy="80"
              r={radius}
              stroke="#1E222D"
              strokeWidth="12"
              fill="transparent"
            />
            <circle
              cx="80"
              cy="80"
              r={radius}
              stroke={isComplete && !newsShieldActive ? '#10B981' : '#06B6D4'}
              strokeWidth="12"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              fill="transparent"
              className="transition-all duration-500 ease-out"
            />
          </svg>
          <div className="absolute flex flex-col items-center justify-center text-center font-mono">
            <span className="text-3xl font-extrabold text-white tracking-tight">{Math.round(score)}%</span>
            <span className="text-[10px] text-gray-400 uppercase tracking-widest mt-0.5">{metCount} / 5 Reglas</span>
          </div>
        </div>

        {/* Signal Direction Badge */}
        <div className="w-full mt-2">
          {isComplete && !newsShieldActive ? (
            <div className={`p-3 rounded-lg border flex items-center justify-between font-mono animate-bounce ${
              direction === 'CALL' ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300' : 'bg-rose-500/20 border-rose-500/50 text-rose-300'
            }`}>
              <div className="flex items-center gap-2 font-bold text-sm">
                {direction === 'CALL' ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
                SEÑAL CONFIRMADA: {direction === 'CALL' ? 'COMPRA (CALL)' : 'VENTA (PUT)'}
              </div>
              <span className="text-xs bg-[#0B0E14] px-2 py-1 rounded border border-current">
                {pair} · {timeframe}
              </span>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-[#0B0E14] border border-[#1E222D] text-center font-mono text-xs text-gray-400">
              Analizando condiciones de mercado en tiempo real...
            </div>
          )}
        </div>

        {/* Manual Trigger Button for Testing */}
        {!activeOrder && (
          <button
            onClick={() => onTriggerSignal(direction)}
            disabled={newsShieldActive}
            className={`w-full mt-3 py-2.5 rounded-lg text-xs font-mono font-bold tracking-wider transition shadow-lg ${
              newsShieldActive
                ? 'bg-gray-800 text-gray-500 cursor-not-allowed'
                : 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-cyan-950/50'
            }`}
          >
            DISPARAR SIMULACIÓN DE ENTRADA ({direction})
          </button>
        )}
      </div>

      {/* 5 Conditions Checklist */}
      <div className="bg-[#131722] border border-[#1E222D] rounded-xl p-5 shadow-xl">
        <h4 className="text-xs font-bold text-white font-mono uppercase tracking-wider mb-3 flex items-center justify-between">
          <span>Condiciones Técnicas</span>
          <span className="text-cyan-400">{metCount}/5 Criterios</span>
        </h4>

        <div className="space-y-2.5">
          {conditions.map((cond) => (
            <div
              key={cond.id}
              className={`p-3 rounded-lg border transition ${
                cond.met ? 'bg-emerald-500/5 border-emerald-500/30' : 'bg-[#0B0E14] border-[#1E222D]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  {cond.met ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <Clock className="w-4 h-4 text-gray-500 shrink-0 mt-0.5 animate-spin" />
                  )}
                  <div>
                    <h5 className="text-xs font-bold text-white font-mono">{cond.name}</h5>
                    <p className="text-[11px] text-gray-400 mt-0.5">{cond.description}</p>
                  </div>
                </div>
              </div>
              <div className="mt-2 text-[10px] font-mono text-cyan-400/90 bg-[#131722] px-2 py-1 rounded border border-[#1E222D]">
                {cond.detail}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 10-Second Rescue Smart Monitor (Martingale) */}
      {activeOrder && isNearClose && (
        <div className={`p-4 rounded-xl border font-mono shadow-2xl animate-pulse ${
          isWinning
            ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-200'
            : 'bg-amber-500/20 border-amber-500/60 text-amber-200'
        }`}>
          <div className="flex items-center gap-2 font-bold text-xs">
            <Clock className="w-4 h-4 animate-spin" />
            <span>MONITOR 10 SEGUNDOS (MARTINGALA)</span>
          </div>
          <div className="mt-2 text-xs">
            {isWinning ? (
              <p className="font-bold">🟢 OPERACIÓN EN GANANCIA — MANTENER HASTA EL CIERRE</p>
            ) : (
              <div>
                <p className="font-bold text-amber-300">⚠️ EN PÉRDIDA: PREPARAR MARTINGALA G1 EN LA SIGUIENTE VELA</p>
                <p className="text-[10px] text-gray-300 mt-1">Rebote en zona extrema confirmado. Coeficiente óptimo: 2.2x</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
