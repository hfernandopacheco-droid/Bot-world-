import React, { useState, useEffect } from 'react';
import { CheckCircle2, Clock, ShieldAlert, Zap, TrendingUp, TrendingDown, Volume2, VolumeX, Play, ChevronDown, ChevronUp, Radar } from 'lucide-react';
import { PillarCondition, SignalOrder, ForexPair, Timeframe } from '../types';

interface SignalRingProps {
  score: number;
  pillars: PillarCondition[];
  direction: 'CALL' | 'PUT';
  activeOrder: SignalOrder | null;
  newsShieldActive: boolean;
  soundEnabled: boolean;
  onToggleSound: (enabled: boolean) => void;
  pair: ForexPair;
  timeframe: Timeframe;
  currentPrice: number;
  onScanNow: () => void;
  selectedExpiration: Timeframe;
  onSelectExpiration: (tf: Timeframe) => void;
  scanStatusMessage: string | null;
  isScanning: boolean;
  isRadarActive: boolean;
  radarCountdown: number;
}

export const SignalRing: React.FC<SignalRingProps> = ({
  score,
  pillars,
  direction,
  activeOrder,
  newsShieldActive,
  soundEnabled,
  onToggleSound,
  pair,
  timeframe,
  currentPrice,
  onScanNow,
  selectedExpiration,
  onSelectExpiration,
  scanStatusMessage,
  isScanning,
  isRadarActive,
  radarCountdown,
}) => {
  const [expandedPillarId, setExpandedPillarId] = useState<number | null>(null);
  const [secondsToClose, setSecondsToClose] = useState<number>(60);

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setSecondsToClose(60 - now.getSeconds());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const metCount = pillars.filter((p) => p.met).length;
  const progressPercent = isRadarActive ? (metCount / 4) * 100 : score;
  const strokeDashoffset = circumference - (progressPercent / 100) * circumference;

  const isJPY = pair.includes('JPY');
  const decimals = isJPY ? 3 : 5;

  const isNearClose = activeOrder && activeOrder.remainingSeconds <= 10;
  const isWinning = activeOrder ? (activeOrder.direction === 'CALL' ? currentPrice > activeOrder.entryPrice : currentPrice < activeOrder.entryPrice) : true;
  const isTie = activeOrder ? Math.abs(currentPrice - activeOrder.entryPrice) < 0.00002 : false;

  // Execution timing instruction based on seconds to candle close
  const isNowAction = secondsToClose <= 3 || secondsToClose >= 50;

  const getShortName = (id: number, name: string) => {
    switch (id) {
      case 1: return '1. Tendencia EMA 20/50';
      case 2: return '2. Zona de Valor (Bollinger)';
      case 3: return '3. Momentum RSI 7 + Estocástico';
      case 4: return '4. Vela Gatillo (Acción Precio)';
      default: return name;
    }
  };

  return (
    <div className="w-full lg:w-[420px] flex flex-col gap-4">
      {/* Panel de Análisis Quant */}
      <div className="bg-[#131722] border border-[#1E222D] rounded-xl p-5 shadow-xl flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-bold text-white font-mono uppercase tracking-wider">PANEL DE ANÁLISIS QUANT</h3>
          </div>
          <span className="text-[10px] text-cyan-400 font-mono bg-cyan-950/40 px-2 py-0.5 rounded border border-cyan-800/50">Radar 15s</span>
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

        {/* Analizar Entrada Button with Live Countdown */}
        <button
          onClick={onScanNow}
          disabled={isScanning || isRadarActive || newsShieldActive}
          className={`w-full py-3.5 rounded-xl font-mono font-bold text-xs uppercase tracking-wider transition shadow-lg flex items-center justify-center gap-2 ${
            newsShieldActive
              ? 'bg-gray-800 text-gray-500 cursor-not-allowed'
              : 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white shadow-cyan-950/60'
          }`}
        >
          {isRadarActive ? <Radar className="w-4 h-4 animate-spin text-cyan-300" /> : <Play className="w-4 h-4 fill-current" />}
          {isRadarActive ? `📡 RADAR EN VIVO (${radarCountdown}s)...` : isScanning ? 'ANALIZANDO...' : 'ANALIZAR ENTRADA'}
        </button>
      </div>

      {/* Probability Core / Active Trade Box */}
      <div className="bg-[#131722] border border-[#1E222D] rounded-xl p-5 shadow-xl flex flex-col items-center relative overflow-hidden">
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
          <div className="w-full mb-4 rounded-lg bg-amber-500/10 border border-amber-500/40 p-3 flex items-center gap-2.5 text-amber-400 text-xs font-mono">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <div>
              <strong>BLOQUEADO POR NOTICIA</strong>
              <p className="text-[10px] text-amber-300/80 mt-0.5">Escudo Anti-Noticias activo manualmente.</p>
            </div>
          </div>
        )}

        {/* If Active Order: Show Live Semaphore Card with Execution Timing Tag */}
        {activeOrder ? (
          <div className="w-full flex flex-col gap-4 font-mono">
            <div className={`p-4 rounded-xl border flex flex-col gap-3 transition-colors duration-300 ${
              isTie
                ? 'bg-[#78350F]/90 border-[#F59E0B] text-amber-200 shadow-amber-950/50'
                : isWinning
                ? 'bg-[#064E3B]/90 border-[#10B981] text-emerald-200 shadow-emerald-950/50'
                : 'bg-[#7F1D1D]/90 border-[#EF4444] text-rose-200 shadow-rose-950/50'
            }`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold tracking-wider uppercase">
                  {activeOrder.pair} · {activeOrder.timeframe}
                </span>
                <span className="px-2.5 py-1 rounded bg-black/40 text-xs font-extrabold text-white border border-current">
                  {isTie ? 'EN EMPATE (DOJI)' : isWinning ? 'EN GANANCIA 🟢' : 'EN PÉRDIDA 🔴'}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-2xl font-black">
                  {activeOrder.direction === 'CALL' ? <TrendingUp className="w-7 h-7" /> : <TrendingDown className="w-7 h-7" />}
                  <span>{activeOrder.direction === 'CALL' ? 'SUBE (CALL)' : 'BAJA (PUT)'}</span>
                </div>
                <span className="text-xl font-bold">{activeOrder.remainingSeconds}s</span>
              </div>

              {/* Execution Timing Instruction for Exnova */}
              <div className={`mt-1 p-2 rounded text-center text-[11px] font-bold border ${
                isNowAction
                  ? 'bg-emerald-500/30 border-emerald-400 text-emerald-200 animate-pulse'
                  : 'bg-black/30 border-white/20 text-cyan-200'
              }`}>
                {isNowAction ? '⚡ ¡EJECUTAR AHORA EN EXNOVA!' : '⏳ PREPARAR CLIC — ENTRAR AL INICIAR LA SIGUIENTE VELA (:00s)'}
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-white/20">
                <div>
                  <span className="text-gray-300 block text-[10px]">ENTRADA</span>
                  <strong className="text-white text-sm">{activeOrder.entryPrice.toFixed(decimals)}</strong>
                </div>
                <div>
                  <span className="text-gray-300 block text-[10px]">ACTUAL</span>
                  <strong className="text-white text-sm">{currentPrice.toFixed(decimals)}</strong>
                </div>
              </div>
            </div>

            {/* Conditional Martingale Monitor */}
            {isNearClose && !isWinning && !isTie && (
              <div className="p-3 rounded-xl bg-rose-950/90 border border-rose-500 text-rose-200 text-xs animate-pulse">
                <div className="flex items-center gap-1.5 font-bold">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>⚠️ PREPARAR MARTINGALA G1 EN LA SIGUIENTE VELA</span>
                </div>
                <p className="text-[10px] text-gray-300 mt-1">Rebote en zona extrema confirmado. Coeficiente: 2.2x</p>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Circular Progress Ring in Idle / Radar State */}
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
                  stroke={isRadarActive ? '#06B6D4' : metCount === 4 ? '#10B981' : '#06B6D4'}
                  strokeWidth="12"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  fill="transparent"
                  className="transition-all duration-500 ease-out"
                />
              </svg>
              <div className="absolute flex flex-col items-center justify-center text-center font-mono">
                <span className="text-3xl font-extrabold text-white tracking-tight">{isRadarActive ? `${radarCountdown}s` : `${Math.round(progressPercent)}%`}</span>
                <span className="text-[10px] text-gray-400 uppercase tracking-widest mt-0.5">{isRadarActive ? 'Radar Activo' : `${metCount} / 4 PILARES`}</span>
              </div>
            </div>

            <div className="w-full mt-2">
              <div className="p-3 rounded-lg bg-[#0B0E14] border border-[#1E222D] text-center font-mono text-xs text-gray-300">
                {isRadarActive ? (
                  <span className="text-cyan-400 font-bold animate-pulse">📡 ESCANEANDO EN VIVO ({radarCountdown}s)...</span>
                ) : scanStatusMessage ? (
                  <span className="text-amber-300">{scanStatusMessage}</span>
                ) : (
                  <span>En reposo. Pulsa "Analizar Entrada" para buscar gatillo.</span>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Compact Accordion 4 Institutional Pillars */}
      <div className="bg-[#131722] border border-[#1E222D] rounded-xl p-5 shadow-xl">
        <h4 className="text-xs font-bold text-white font-mono uppercase tracking-wider mb-3 flex items-center justify-between">
          <span>4 Pilares Institucionales</span>
          <span className="text-cyan-400">{metCount}/4 OK</span>
        </h4>

        <div className="space-y-2">
          {pillars.map((pillar) => {
            const isExpanded = expandedPillarId === pillar.id;
            return (
              <div
                key={pillar.id}
                className="rounded-lg border border-[#1E222D] bg-[#0B0E14] overflow-hidden transition"
              >
                <button
                  onClick={() => setExpandedPillarId(isExpanded ? null : pillar.id)}
                  className="w-full p-2.5 flex items-center justify-between text-left hover:bg-[#1E222D]/30 transition font-mono text-xs"
                >
                  <div className="flex items-center gap-2">
                    {pillar.met ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Clock className="w-4 h-4 text-gray-500 shrink-0" />
                    )}
                    <span className="font-bold text-white">{getShortName(pillar.id, pillar.name)}</span>
                  </div>
                  {isExpanded ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                </button>

                {isExpanded && (
                  <div className="px-3 pb-3 pt-1 border-t border-[#1E222D] text-[11px] font-mono text-cyan-300 bg-[#131722]/50 space-y-1">
                    <p className="text-gray-300">{pillar.description}</p>
                    <div className="p-1.5 rounded bg-[#0B0E14] border border-[#1E222D] text-cyan-400">
                      {pillar.detail}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
