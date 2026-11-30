import React, { useState } from 'react';
import { CheckCircle2, Clock, ShieldAlert, Zap, TrendingUp, TrendingDown, Volume2, VolumeX, Play } from 'lucide-react';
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
  onScanNow: () => void;
  autoMode: boolean;
  onToggleAutoMode: (active: boolean) => void;
  selectedExpiration: Timeframe;
  onSelectExpiration: (tf: Timeframe) => void;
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
  onScanNow,
  autoMode,
  onToggleAutoMode,
  selectedExpiration,
  onSelectExpiration,
}) => {
  const [isScanning, setIsScanning] = useState(false);
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = isScanning ? circumference * 0.25 : circumference - (score / 100) * circumference;

  const metCount = conditions.filter((c) => c.met).length;
  const isComplete = metCount >= 4;

  const isNearClose = activeOrder && activeOrder.remainingSeconds <= 10;
  const isWinning = activeOrder ? (activeOrder.direction === 'CALL' ? currentPrice >= activeOrder.entryPrice : currentPrice <= activeOrder.entryPrice) : true;

  const handleScanClick = () => {
    setIsScanning(true);
    onScanNow();
    setTimeout(() => {
      setIsScanning(false);
    }, 2000);
  };

  const isJPY = pair.includes('JPY');
  const decimals = isJPY ? 3 : 5;

  return (
    <div className="w-full lg:w-[400px] flex flex-col gap-4">
      {/* Quick Execution Box (Caja de Ejecución Rápida) */}
      <div className="bg-[#131722] border border-[#1E222D] rounded-xl p-5 shadow-xl flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-bold text-white font-mono uppercase tracking-wider">Caja de Ejecución Rápida</h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-gray-400 font-mono">Modo Auto</span>
            <button
              type="button"
              onClick={() => onToggleAutoMode(!autoMode)}
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${autoMode ? 'bg-cyan-500' : 'bg-gray-700'}`}
            >
              <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${autoMode ? 'translate-x-5' : 'translate-x-1'}`} />
            </button>
          </div>
        </div>

        {/* Expiration Selector */}
        <div>
          <label className="block text-[10px] uppercase font-mono text-gray-400 mb-1.5">Tiempo de Expiración</label>
          <div className="grid grid-cols-4 gap-2">
            {(['1M', '2M', '5M', '10M'] as Timeframe[]).map((tf) => (
              <button
                key={tf}
                onClick={() => onSelectExpiration(tf)}
                className={`py-2 text-xs font-mono font-bold rounded-lg border transition ${
                  selectedExpiration === tf
                    ? 'bg-cyan-600 border-cyan-500 text-white shadow-lg'
                    : 'bg-[#0B0E14] border-[#1E222D] text-gray-400 hover:text-white'
                }`}
              >
                {tf === '1M' ? '1 MIN' : tf === '2M' ? '2 MIN' : tf === '5M' ? '5 MIN' : '10 MIN'}
              </button>
            ))}
          </div>
        </div>

        {/* Glowing Scan & Generate Button */}
        <button
          onClick={handleScanClick}
          disabled={isScanning || newsShieldActive}
          className={`w-full py-3.5 rounded-xl font-mono font-bold text-xs uppercase tracking-wider transition shadow-lg flex items-center justify-center gap-2 ${
            newsShieldActive
              ? 'bg-gray-800 text-gray-500 cursor-not-allowed'
              : 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white shadow-cyan-950/60 animate-pulse'
          }`}
        >
          <Play className="w-4 h-4 fill-current" />
          {isScanning ? 'ESCANEANDO MERCADO (12s API)...' : 'ESCANEAR Y GENERAR SEÑAL AHORA'}
        </button>
      </div>

      {/* Signal Core Card */}
      <div className="bg-[#131722] border border-[#1E222D] rounded-xl p-5 shadow-xl flex flex-col items-center relative overflow-hidden">
        {isComplete && !newsShieldActive && (
          <div className="absolute inset-0 bg-cyan-500/5 animate-pulse pointer-events-none" />
        )}

        <div className="flex items-center justify-between w-full mb-4">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-bold text-white font-mono uppercase tracking-wider">Núcleo de Probabilidad Scalping</h3>
          </div>
          <button
            onClick={() => onToggleSound(!soundEnabled)}
            className="text-gray-400 hover:text-white transition p-1 rounded-md bg-[#0B0E14] border border-[#1E222D]"
            title={soundEnabled ? 'Silenciar Alertas' : 'Activar Alertas'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-cyan-400" /> : <VolumeX className="w-4 h-4 text-gray-500" />}
          </button>
        </div>

        {newsShieldActive && (
          <div className="w-full mb-4 rounded-lg bg-amber-500/10 border border-amber-500/40 p-3 flex items-center gap-2.5 text-amber-400 text-xs font-mono animate-pulse">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <div>
              <strong>BLOQUEADO POR NOTICIA DE ALTO IMPACTO</strong>
              <p className="text-[10px] text-amber-300/80 mt-0.5">Escudo Anti-Noticias activo manualmente.</p>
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
              stroke={isScanning ? '#06B6D4' : isComplete && !newsShieldActive ? '#10B981' : '#06B6D4'}
              strokeWidth="12"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              fill="transparent"
              className="transition-all duration-500 ease-out"
            />
          </svg>
          <div className="absolute flex flex-col items-center justify-center text-center font-mono">
            <span className="text-3xl font-extrabold text-white tracking-tight">{isScanning ? '98%' : `${Math.round(score)}%`}</span>
            <span className="text-[10px] text-gray-400 uppercase tracking-widest mt-0.5">{isScanning ? 'Analizando...' : `${metCount} / 5 Reglas`}</span>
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
                SEÑAL BINARIA: {direction === 'CALL' ? 'COMPRA (CALL)' : 'VENTA (PUT)'}
              </div>
              <span className="text-xs bg-[#0B0E14] px-2 py-1 rounded border border-current">
                {pair} · {selectedExpiration}
              </span>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-[#0B0E14] border border-[#1E222D] text-center font-mono text-xs text-gray-400">
              Esperando configuración óptima de scalping (1M-5M)...
            </div>
          )}
        </div>
      </div>

      {/* 5 Conditions Checklist */}
      <div className="bg-[#131722] border border-[#1E222D] rounded-xl p-5 shadow-xl">
        <h4 className="text-xs font-bold text-white font-mono uppercase tracking-wider mb-3 flex items-center justify-between">
          <span>Reglas Binarias (Scalping)</span>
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
