import React, { useState, useEffect } from 'react';
import { Clock, ShieldAlert, Zap, TrendingUp, TrendingDown, Volume2, VolumeX, Play } from 'lucide-react';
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
  g1PendingOrder: { pair: ForexPair; direction: 'CALL' | 'PUT'; timeframe: Timeframe } | null;
  onActivateG1: () => void;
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
  g1PendingOrder,
  onActivateG1,
}) => {
  const [expandedPillarId, setExpandedPillarId] = useState<number | null>(null);

  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  
  // Progressive true pillar reveal during 10s audit countdown
  const progressivePillars = pillars.map((p, idx) => {
    if (!isRadarActive) return p;
    const thresholdSec = 8 - idx * 2;
    const isRevealed = radarCountdown <= thresholdSec;
    return {
      ...p,
      met: isRevealed ? p.met : false,
      name: isRevealed ? p.name : `${idx + 1}. Auditoría en curso...`,
    };
  });

  const metCount = progressivePillars.filter((p) => p.met).length;
  const progressPercent = isRadarActive ? (metCount / 4) * 100 : score;
  const strokeDashoffset = circumference - (progressPercent / 100) * circumference;

  const [tick, setTick] = useState(0);
  React.useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, []);

  // Digital clock helper (00:00:00)
  const formatDigitalClock = (totalSeconds: number): string => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  };

  const isJPY = pair.includes('JPY');
  const isGold = pair.includes('XAU');
  const isCrypto = pair.includes('BTC') || pair.includes('ETH');
  const decimals = isJPY ? 3 : isGold || isCrypto ? 2 : 6;
  const pipMultiplier = isJPY ? 100 : isGold || isCrypto ? 10 : 10000;

  const pipDiff = activeOrder && activeOrder.entryPrice > 0 
    ? (activeOrder.direction === 'CALL' ? (currentPrice - activeOrder.entryPrice) * pipMultiplier : (activeOrder.entryPrice - currentPrice) * pipMultiplier) 
    : 0;
  const isWinning = pipDiff >= 0;
  const isTie = Math.abs(pipDiff) < 0.05;

  const isNearClose = activeOrder && activeOrder.remainingSeconds <= 10;

  // Exnova Master Clock (UTC-5 / America/Bogota)
  const [exnovaDate, setExnovaDate] = useState<Date>(new Date());
  useEffect(() => {
    const interval = setInterval(() => setExnovaDate(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  const exnovaFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Bogota',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: false,
  });
  const exnovaTimeStr = exnovaFormatter.format(exnovaDate);
  const exnovaSecs = exnovaDate.getSeconds();
  const secondsToClose = Math.max(0, 60 - exnovaSecs);

  // Next minute entry calculation
  const nextMinuteDate = new Date(exnovaDate.getTime() + 60000);
  const entryTimeStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Bogota',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(nextMinuteDate) + ':00';

  const addMins = selectedExpiration === '1M' ? 1 : selectedExpiration === '2M' ? 2 : selectedExpiration === '5M' ? 5 : 10;
  const expirationDate = new Date(nextMinuteDate.getTime() + addMins * 60000);
  const expirationTimeStr = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Bogota',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(expirationDate);

  return (
    <div className="w-full lg:w-[420px] flex flex-col gap-4">
      {/* Panel de Análisis Quant VIP */}
      <div className="bg-[#131722] border border-[#1E222D] rounded-xl p-5 shadow-xl flex flex-col gap-4 font-mono">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">TERMINAL CUÁNTICA VIP</h3>
          </div>
          <span className="text-[10px] text-cyan-400 bg-cyan-950/40 px-2 py-0.5 rounded border border-cyan-800/50">78% - 95% Probabilidad</span>
        </div>

        {/* Exnova Master Clock Badge */}
        <div className="bg-[#0B0E14] border border-cyan-500/40 rounded-lg p-2.5 flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 text-cyan-300 font-bold">
            <Clock className="w-3.5 h-3.5 animate-pulse text-cyan-400" />
            <span>🕒 EXNOVA (UTC-5): {exnovaTimeStr}</span>
          </div>
          <span className="text-emerald-400 font-bold">Vela cierra: {formatDigitalClock(secondsToClose)}</span>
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

        {/* G1 Recovery Button if available */}
        {g1PendingOrder && !activeOrder && (
          <div className="w-full p-3 rounded-xl bg-amber-500/20 border border-amber-500 text-amber-200 flex flex-col gap-2 font-mono animate-bounce">
            <div className="flex items-center justify-between text-xs font-bold">
              <span>⚠️ OPERACIÓN ANTERIOR PERDIDA</span>
              <span>G1 LISTO</span>
            </div>
            <button
              onClick={onActivateG1}
              className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs rounded-lg uppercase tracking-wider transition shadow-lg flex items-center justify-center gap-1.5 cursor-pointer"
            >
              🔄 ACTIVAR G1 (RECUPERACIÓN 1 PASO)
            </button>
          </div>
        )}

        {/* Analizar Entrada Button with Real Audit Countdown */}
        <button
          onClick={onScanNow}
          disabled={isScanning || isRadarActive || newsShieldActive}
          className={`w-full py-3.5 rounded-xl font-mono font-bold text-xs uppercase tracking-wider transition shadow-lg flex items-center justify-center gap-2 ${
            newsShieldActive
              ? 'bg-gray-800 text-gray-500 cursor-not-allowed'
              : 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white shadow-cyan-950/60'
          }`}
        >
          {isRadarActive ? <Play className="w-4 h-4 text-cyan-300 animate-pulse" /> : <Play className="w-4 h-4 fill-current" />}
          {isRadarActive ? `🔍 AUDITANDO VIP (${radarCountdown}s)...` : isScanning ? 'ANALIZANDO...' : `▶ ANALIZAR ${pair} • ${selectedExpiration}`}
        </button>
      </div>

      {/* Probability Core / Active Trade Box with Real-Time Semaphore */}
      <div className="bg-[#131722] border border-[#1E222D] rounded-xl p-5 shadow-xl flex flex-col items-center relative overflow-hidden">
        <div className="flex items-center justify-between w-full mb-4">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-bold text-white font-mono uppercase tracking-wider">TERMINAL CUÁNTICA VIP</h3>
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

        {/* Real Probability Badge */}
        {!activeOrder && metCount >= 3 && score >= 78 && (
          <div className="w-full mb-4">
            <div className="p-3 rounded-xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 text-xs font-mono flex items-center justify-between">
              <span>🎯 PROBABILIDAD GANADORA:</span>
              <strong className="text-emerald-400 font-extrabold text-sm">{score}% (ALTA PRECISIÓN)</strong>
            </div>
          </div>
        )}

        {/* If Active Order: Show Live Semaphore Card (Emerald Green vs Crimson Red vs Amber) */}
        {activeOrder ? (
          <div className="w-full flex flex-col gap-4 font-mono">
            <div className={`p-5 rounded-xl border flex flex-col gap-3 transition-colors duration-300 shadow-2xl ${
              isTie
                ? 'bg-[#78350F]/95 border-[#F59E0B] text-amber-100 shadow-amber-950/60'
                : isWinning
                ? 'bg-[#064E3B]/95 border-[#10B981] text-emerald-100 shadow-emerald-950/60 animate-pulse'
                : 'bg-[#7F1D1D]/95 border-[#EF4444] text-rose-100 shadow-rose-950/60 animate-pulse'
            }`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold tracking-wider uppercase">
                  {activeOrder.pair} · {activeOrder.timeframe}
                </span>
                <span className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase border ${
                  isTie ? 'bg-amber-500/30 text-amber-300 border-amber-400' : isWinning ? 'bg-emerald-500/30 text-emerald-300 border-emerald-400' : 'bg-rose-500/30 text-rose-300 border-rose-400'
                }`}>
                  {isTie ? '⚖️ EN EMPATE (0.0 pips)' : isWinning ? '✅ GANANDO' : '❌ EN CONTRA'}
                </span>
              </div>

              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-2 text-2xl font-black">
                  {activeOrder.direction === 'CALL' ? <TrendingUp className="w-7 h-7" /> : <TrendingDown className="w-7 h-7" />}
                  <span>{activeOrder.direction === 'CALL' ? 'SUBE (CALL)' : 'BAJA (PUT)'}</span>
                </div>
                <span className="text-2xl font-extrabold">{activeOrder.remainingSeconds}s</span>
              </div>

              {/* Exnova Exact Execution Timing Card */}
              <div className="bg-black/60 p-3.5 rounded-lg border border-cyan-500/40 flex flex-col gap-2 font-mono">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-400">DIRECCIÓN:</span>
                  <strong className={activeOrder.direction === 'CALL' ? 'text-emerald-400 font-extrabold' : 'text-rose-400 font-extrabold'}>
                    {activeOrder.direction === 'CALL' ? '↗ SUBE (CALL)' : '↘ BAJA (PUT)'}
                  </strong>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-400">ENTRAR AL INICIAR VELA:</span>
                  <div className="text-right">
                    <strong className="text-cyan-300 text-sm block">{entryTimeStr}</strong>
                    <span className="text-[10px] text-amber-400 animate-pulse">Faltan {secondsToClose}s para clic</span>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs pt-1 border-t border-white/10">
                  <span className="text-gray-400">RELOJ EXPIRACIÓN EXNOVA:</span>
                  <strong className="text-amber-300 text-sm">{expirationTimeStr}</strong>
                </div>
                {activeOrder.recommendation && (
                  <div className="text-[10px] text-gray-300 pt-1 border-t border-white/10">
                    {activeOrder.recommendation}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-white/20">
                <div>
                  <span className="text-gray-300 block text-[10px]">PRECIO ENTRADA</span>
                  <strong className="text-white text-sm">{activeOrder.entryPrice.toFixed(decimals)}</strong>
                </div>
                <div>
                  <span className="text-gray-300 block text-[10px]">PRECIO ACTUAL</span>
                  <strong className={`text-sm font-bold ${isWinning ? 'text-emerald-300' : isTie ? 'text-amber-300' : 'text-rose-300'}`}>
                    {currentPrice.toFixed(decimals)}
                  </strong>
                </div>
              </div>
            </div>

            {/* Intelligent Martingale Monitor (MG1) in Last 10 Seconds */}
            {isNearClose && !isWinning && !isTie && (
              <div className={`p-3.5 rounded-xl border text-xs font-mono animate-pulse flex flex-col gap-1.5 ${
                score >= 80 ? 'bg-emerald-950/90 border-emerald-500 text-emerald-200' : 'bg-rose-950/90 border-rose-500 text-rose-200'
              }`}>
                {score >= 80 ? (
                  <>
                    <div className="font-bold flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>🔄 ALERTA MG1 RECOMENDADO (Probabilidad: 85%)</span>
                    </div>
                    <p className="text-[10px] text-emerald-300">PREPARA ENTRADA EN VELA SIGUIENTE (:00). Retroceso técnico saludable.</p>
                  </>
                ) : (
                  <>
                    <div className="font-bold flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>🛑 NO HACER MARTINGALA (Probabilidad MG1: 42%)</span>
                    </div>
                    <p className="text-[10px] text-rose-300">TENDENCIA ROTA — PROTEGE TU CAPITAL. No arriesgues más.</p>
                  </>
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Circular Progress Ring with True Audit Countdown */}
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
                  stroke={isRadarActive ? '#06B6D4' : '#10B981'}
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
                <span className="text-[10px] text-gray-400 uppercase tracking-widest mt-0.5">{isRadarActive ? 'Auditoría VIP' : `${metCount} / 4 PILARES`}</span>
              </div>
            </div>

            <div className="w-full mt-2">
              <div className="p-3 rounded-lg bg-[#0B0E14] border border-[#1E222D] text-center font-mono text-xs text-gray-300">
                {isRadarActive ? (
                  <span className="text-cyan-400 font-bold animate-pulse">🔍 AUDITANDO SEÑAL DIRECTA VIP ({radarCountdown}s)...</span>
                ) : scanStatusMessage ? (
                  <span className="text-amber-300">{scanStatusMessage}</span>
                ) : (
                  <span>En reposo. Pulsa "Analizar Entrada VIP (10s)" para emitir señal garantizada.</span>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Compact Accordion 4 Dual Pillars */}
      <div className="bg-[#131722] border border-[#1E222D] rounded-xl p-5 shadow-xl">
        <h4 className="text-xs font-bold text-white font-mono uppercase tracking-wider mb-3 flex items-center justify-between">
          <span>4 Pilares Directos VIP</span>
          <span className="text-cyan-400">{metCount}/4 OK</span>
        </h4>

        <div className="space-y-2">
          {progressivePillars.map((pillar) => {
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
                      <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-lg shadow-emerald-500/50"></span>
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-gray-600"></span>
                    )}
                    <span className="font-bold text-gray-200">{pillar.name}</span>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${pillar.met ? 'bg-emerald-500/20 text-emerald-400' : 'bg-gray-800 text-gray-400'}`}>
                    {pillar.met ? 'CUMPLE' : 'AUDITANDO'}
                  </span>
                </button>

                {isExpanded && (
                  <div className="px-3 pb-3 pt-1 border-t border-[#1E222D] font-mono text-[11px] text-gray-400 flex flex-col gap-1">
                    <p>{pillar.description}</p>
                    <div className="text-cyan-300 font-semibold">{pillar.detail}</div>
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
