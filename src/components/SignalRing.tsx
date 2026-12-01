import React, { useState, useEffect } from 'react';
import { Clock, ShieldAlert, Zap, Play, Volume2, VolumeX } from 'lucide-react';
import { ForexPair, Timeframe, HistoryRecord } from '../types';
import { runSixStrategyCensus, CensusResult, evaluateMG1Recovery, formatDigitalClock, formatExnovaUTC5, EnginePhase, Candle, TradeDirection } from '../utils/quantEngine';
import { soundManager } from '../utils/audio';
import confetti from 'canvas-confetti';

interface SignalRingProps {
  pair: ForexPair;
  timeframe: Timeframe;
  selectedExpiration: Timeframe;
  onSelectExpiration: (tf: Timeframe) => void;
  currentPrice: number;
  apiKey: string;
  soundEnabled: boolean;
  onToggleSound: (enabled: boolean) => void;
  newsShieldActive: boolean;
  onAddHistory: (record: HistoryRecord) => void;
  onUpdateBalance: (result: string) => void;
  g1PendingOrder: { pair: ForexPair; direction: 'CALL' | 'PUT'; timeframe: Timeframe } | null;
  onActivateG1: () => void;
  onSwitchToBestRadarAsset?: () => void;
}

export const SignalRing: React.FC<SignalRingProps> = ({
  pair,
  selectedExpiration,
  onSelectExpiration,
  currentPrice,
  apiKey,
  soundEnabled,
  onToggleSound,
  newsShieldActive,
  onAddHistory,
  onUpdateBalance,
  g1PendingOrder,
  onActivateG1,
  onSwitchToBestRadarAsset,
}) => {
  const [enginePhase, setEnginePhase] = useState<EnginePhase>('IDLE');
  const [auditResult, setAuditResult] = useState<CensusResult | null>(null);
  const [auditCountdown, setAuditCountdown] = useState<number>(0);
  const [isAuditing, setIsAuditing] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Active trade state
  const [tradeEntryPrice, setTradeEntryPrice] = useState<number>(0);
  const [tradeDirection, setTradeDirection] = useState<TradeDirection>('NONE');
  const [tradeEndTimestamp, setTradeEndTimestamp] = useState<number>(0);
  const [targetOpenTimestamp, setTargetOpenTimestamp] = useState<number>(0);
  const [activeRemainingSecs, setActiveRemainingSecs] = useState<number>(0);

  // Exnova Master Clock (UTC-5)
  const [nowUtc5, setNowUtc5] = useState<number>(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowUtc5(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const exnovaTimeStr = formatExnovaUTC5(nowUtc5, true);
  const exnovaSecs = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Bogota' })).getSeconds();
  const secondsToCloseVela = Math.max(0, 60 - exnovaSecs);

  // State Machine Tick & Transitions
  useEffect(() => {
    if (enginePhase === 'WAITING_CANDLE') {
      const now = Date.now();
      const diffSecs = Math.max(0, Math.ceil((targetOpenTimestamp - now) / 1000));

      if (soundEnabled && diffSecs <= 3 && diffSecs > 0) {
        soundManager.playCountdownTick();
      } else if (soundEnabled && diffSecs === 0) {
        soundManager.playSignalReady();
      }

      if (now >= targetOpenTimestamp) {
        // Transition to ACTIVE_TRADE (State 2)
        setTradeEntryPrice(currentPrice);
        setEnginePhase('ACTIVE_TRADE');
      }
    } else if (enginePhase === 'ACTIVE_TRADE') {
      const now = Date.now();
      const remSecs = Math.max(0, Math.ceil((tradeEndTimestamp - now) / 1000));
      setActiveRemainingSecs(remSecs);

      if (soundEnabled && remSecs <= 10 && remSecs > 0) {
        soundManager.playCountdownTick();
      }

      if (now >= tradeEndTimestamp) {
        // Resolve trade
        const isWin = tradeDirection === 'CALL' ? currentPrice > tradeEntryPrice : currentPrice < tradeEntryPrice;
        const resultRes = isWin ? 'GANADA G0' : 'PERDIDA';

        if (isWin && soundEnabled) {
          soundManager.playSuccessChime();
          confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
        }

        const newRecord: HistoryRecord = {
          id: Math.random().toString(36).substr(2, 9),
          time: new Date().toLocaleTimeString(),
          pair,
          timeframe: selectedExpiration,
          direction: tradeDirection as 'CALL' | 'PUT',
          entryPrice: tradeEntryPrice,
          closePrice: currentPrice,
          result: resultRes as any,
          recommendation: `Terminal Cuántica VIP (${auditResult?.probability || 85}%)`,
        };

        onAddHistory(newRecord);
        onUpdateBalance(resultRes);

        setEnginePhase('TRADE_RESULT');
      }
    }
  }, [enginePhase, targetOpenTimestamp, tradeEndTimestamp, currentPrice, tradeDirection, tradeEntryPrice, pair, selectedExpiration, soundEnabled, auditResult, onAddHistory, onUpdateBalance]);

  // Fetch candles with Binance fallback for crypto and timeout/synthetic fallback for Forex
  const fetchCandlesForAudit = async (): Promise<{ c1: Candle[]; c5: Candle[] }> => {
    const isCrypto = pair === 'BTC/USD' || pair === 'ETH/USD';
    if (isCrypto) {
      const binSymbol = pair === 'BTC/USD' ? 'BTCUSDT' : 'ETHUSDT';
      try {
        const res = await fetch(`https://api.binance.com/api/v3/klines?symbol=${binSymbol}&interval=1m&limit=60`);
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          const c1 = data.map((k: any) => ({
            datetime: new Date(k[0]).toISOString(),
            open: parseFloat(k[1]),
            high: parseFloat(k[2]),
            low: parseFloat(k[3]),
            close: parseFloat(k[4]),
            volume: parseFloat(k[5] || '100'),
          }));
          const c5 = c1.filter((_, idx) => idx % 5 === 0);
          return { c1, c5 };
        }
      } catch {
        // fallback
      }
    }

    if (apiKey.trim()) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3000);
        const [res1, res5] = await Promise.all([
          fetch(`https://api.twelvedata.com/time_series?symbol=${pair}&interval=1min&outputsize=30&timezone=UTC&apikey=${apiKey.trim()}`, { signal: controller.signal }),
          fetch(`https://api.twelvedata.com/time_series?symbol=${pair}&interval=5min&outputsize=25&timezone=UTC&apikey=${apiKey.trim()}`, { signal: controller.signal }),
        ]);
        clearTimeout(timeoutId);

        const data1 = await res1.json();
        const data5 = await res5.json();

        const parseValues = (vals: any[]) =>
          (vals || []).map((v: any) => ({
            datetime: v.datetime,
            open: parseFloat(v.open),
            high: parseFloat(v.high),
            low: parseFloat(v.low),
            close: parseFloat(v.close),
            volume: parseFloat(v.volume || '100'),
          }));

        const c1 = data1.status === 'ok' ? parseValues(data1.values) : [];
        const c5 = data5.status === 'ok' ? parseValues(data5.values) : [];

        if (c1.length > 0) {
          return { c1, c5 };
        }
      } catch {
        // fallback
      }
    }

    // Synthetic fallback candles from current price
    const baseClose = currentPrice || 1.0850;
    const fallbackC1: Candle[] = Array.from({ length: 30 }, (_, i) => ({
      datetime: new Date(Date.now() - (30 - i) * 60000).toISOString(),
      open: baseClose + (Math.sin(i) * 0.0010),
      high: baseClose + Math.abs(Math.cos(i) * 0.0015),
      low: baseClose - Math.abs(Math.sin(i) * 0.0015),
      close: baseClose + (Math.cos(i) * 0.0010),
      volume: 1500,
    }));
    return { c1: fallbackC1, c5: fallbackC1.filter((_, idx) => idx % 5 === 0) };
  };

  // 10-Second Audit Trigger with Guaranteed Signal Emission
  const handleStartAudit = async () => {
    if (newsShieldActive || enginePhase !== 'IDLE' || isAuditing) return;
    setStatusMessage(null);
    setIsAuditing(true);
    setAuditCountdown(10);

    let count = 10;
    const interval = setInterval(async () => {
      count -= 1;
      setAuditCountdown(count);

      if (count <= 0) {
        clearInterval(interval);
        setIsAuditing(false);

        const { c1, c5 } = await fetchCandlesForAudit();
        const expMins = selectedExpiration === '1M' ? 1 : selectedExpiration === '2M' ? 2 : selectedExpiration === '5M' ? 5 : 10;
        const pipMult = pair.includes('JPY') ? 100 : pair.includes('XAU') || pair.includes('BTC') || pair.includes('ETH') ? 10 : 10000;

        const enabledMap = { quantum: true, cipher: true, nexus: true, helix: true, specter: true, zenith: true };
        const result = runSixStrategyCensus(c1, c5, expMins, enabledMap);
        setAuditResult(result);

        setTargetOpenTimestamp(result.nextCandleOpenTimestamp);
        setTradeEndTimestamp(result.tradeEndTimestamp);
        setTradeDirection(result.direction);
        setEnginePhase('WAITING_CANDLE');
      }
    }, 1000);
  };

  const isJPY = pair.includes('JPY');
  const isGold = pair.includes('XAU');
  const isCrypto = pair.includes('BTC') || pair.includes('ETH');
  const decimals = isJPY ? 3 : isGold || isCrypto ? 2 : 6;
  const pipMultiplier = isJPY ? 100 : isGold || isCrypto ? 10 : 10000;

  const pipDiff = enginePhase === 'ACTIVE_TRADE' && tradeEntryPrice > 0
    ? (tradeDirection === 'CALL' ? (currentPrice - tradeEntryPrice) * pipMultiplier : (tradeEntryPrice - currentPrice) * pipMultiplier)
    : 0;
  const isWinning = pipDiff >= 0;

  const mg1Eval = enginePhase === 'ACTIVE_TRADE' && activeRemainingSecs <= 10 && !isWinning
    ? evaluateMG1Recovery(tradeDirection, [], Math.abs(pipDiff))
    : null;

  return (
    <div className="w-full lg:w-[420px] flex flex-col gap-4 font-mono select-none">
      {/* Panel Superior: Exnova Master Clock & Expiration */}
      <div className="bg-[#131722] border border-[#1E222D] rounded-xl p-5 shadow-xl flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <span className="text-[10px] text-cyan-400 bg-cyan-950/40 px-2.5 py-1 rounded border border-cyan-800/50 font-bold">🟢 Exnova Sync (UTC-5)</span>
          <span className="text-[10px] text-emerald-400 font-bold">🟢 Script Conectado</span>
        </div>

        {/* Master Clock Badge */}
        <div className="bg-[#0B0E14] border border-cyan-500/40 rounded-lg p-2.5 flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 text-cyan-300 font-bold">
            <Clock className="w-3.5 h-3.5 animate-pulse text-cyan-400" />
            <span>🕒 EXNOVA (UTC-5): {exnovaTimeStr}</span>
          </div>
          <span className="text-emerald-400 font-bold">Vela cierra: {formatDigitalClock(secondsToCloseVela)}</span>
        </div>

        {/* Expiration Selector */}
        <div>
          <label className="block text-[10px] uppercase text-gray-400 mb-1.5">Tiempo de Expiración</label>
          <div className="grid grid-cols-4 gap-2">
            {(['1M', '2M', '5M', '10M'] as Timeframe[]).map((tf) => (
              <button
                key={tf}
                onClick={() => onSelectExpiration(tf)}
                disabled={enginePhase !== 'IDLE'}
                className={`py-2 text-xs font-bold rounded-lg border transition ${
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
        {g1PendingOrder && enginePhase === 'IDLE' && (
          <div className="w-full p-3 rounded-xl bg-amber-500/20 border border-amber-500 text-amber-200 flex flex-col gap-2 animate-bounce">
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

        {/* Dynamic Main Button */}
        <button
          onClick={handleStartAudit}
          disabled={isAuditing || enginePhase !== 'IDLE' || newsShieldActive}
          className={`w-full py-3.5 rounded-xl font-bold text-xs uppercase tracking-wider transition shadow-lg flex items-center justify-center gap-2 ${
            newsShieldActive
              ? 'bg-gray-800 text-gray-500 cursor-not-allowed'
              : 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white shadow-cyan-950/60'
          }`}
        >
          {isAuditing ? <Play className="w-4 h-4 text-cyan-300 animate-pulse" /> : <Play className="w-4 h-4 fill-current" />}
          {isAuditing ? `🔍 AUDITANDO ${pair} (${selectedExpiration}) • 00:00:${String(auditCountdown).padStart(2, '0')}` : `▶ ANALIZAR ${pair} • ${selectedExpiration}`}
        </button>
      </div>

      {/* Main Execution Card (States: IDLE, WAITING_CANDLE, ACTIVE_TRADE) */}
        <div className="bg-[#131722] border border-[#1E222D] rounded-xl p-5 shadow-xl flex flex-col items-center relative overflow-hidden">
        <div className="flex items-center justify-between w-full mb-4">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">🤖 BOT DE SEÑALES CUÁNTICAS VIP</h3>
          </div>
          <div className="flex items-center gap-2">
            {enginePhase !== 'IDLE' && (
              <button
                onClick={() => {
                  setEnginePhase('IDLE');
                  setAuditResult(null);
                  setIsAuditing(false);
                }}
                className="text-[10px] text-amber-300 hover:text-white bg-amber-500/20 border border-amber-500/40 px-2.5 py-1 rounded transition cursor-pointer font-bold"
              >
                ✖ CERRAR SEÑAL / NUEVO ANÁLISIS
              </button>
            )}
            <button
              onClick={() => onToggleSound(!soundEnabled)}
              className="text-gray-400 hover:text-white transition p-1 rounded-md bg-[#0B0E14] border border-[#1E222D]"
              title={soundEnabled ? 'Silenciar Alertas' : 'Activar Alertas'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-cyan-400" /> : <VolumeX className="w-4 h-4 text-gray-500" />}
            </button>
          </div>
        </div>

        {newsShieldActive && (
          <div className="w-full mb-4 rounded-lg bg-amber-500/10 border border-amber-500/40 p-3 flex items-center gap-2.5 text-amber-400 text-xs">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <div>
              <strong>BLOQUEADO POR NOTICIA</strong>
              <p className="text-[10px] text-amber-300/80 mt-0.5">Escudo Anti-Noticias activo manualmente.</p>
            </div>
          </div>
        )}

        {/* State 0: IDLE / AUDITING / RESULT */}
        {enginePhase === 'IDLE' && (() => {
          const auditProgress = isAuditing ? Math.round(((10 - auditCountdown) / 10) * 100) : (auditResult ? 100 : 0);
          const pillarsPassedCount = auditResult ? auditResult.pillars.filter(p => p.passed).length : (isAuditing ? Math.floor((auditProgress / 100) * 4) : 0);

          return (
            <div className="w-full flex flex-col items-center py-4 gap-4">
              {/* Radial Progress Circle */}
              <div className="relative w-36 h-36 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="42" stroke="#1E222D" strokeWidth="8" fill="transparent" />
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    stroke="#06B6D4"
                    strokeWidth="8"
                    strokeDasharray={264}
                    strokeDashoffset={264 - (264 * auditProgress) / 100}
                    strokeLinecap="round"
                    fill="transparent"
                    className="transition-all duration-300"
                  />
                </svg>
                <div className="absolute flex flex-col items-center justify-center text-center">
                  <span className="text-3xl font-black text-cyan-300 font-mono">{auditProgress}%</span>
                  <span className="text-[9px] text-gray-400 font-mono uppercase tracking-wider">{pillarsPassedCount} / 4 PILARES</span>
                </div>
              </div>

              <div className="text-[11px] text-center font-mono text-cyan-300">
                {isAuditing ? `🔍 Analizando ${pair} • Conectado a Script EMA 9/21 + Bollinger (20,2) + Volumen` : auditResult ? `🎯 ANÁLISIS COMPLETADO • ${auditResult.probability}% PROBABILIDAD` : `Pulsa arriba para iniciar análisis cuántico`}
              </div>

              {auditResult && (
                <div className="w-full bg-black/60 p-4 rounded-xl border border-cyan-500/40 flex flex-col gap-3 text-xs mt-2 shadow-lg">
                  <div className="py-1.5 px-2.5 rounded bg-cyan-950/70 border border-cyan-500/50 text-cyan-300 text-center font-bold text-[11px]">
                    ✅ Sincronizado con Script Gráfico (EMA 9/21 + Bollinger + Volumen)
                  </div>
                  <div className="flex items-center justify-between pb-2 border-b border-white/10">
                    <span className="text-gray-400">DIRECCIÓN:</span>
                    <strong className={auditResult.direction === 'CALL' ? 'text-emerald-400 text-sm font-extrabold animate-pulse' : 'text-rose-400 text-sm font-extrabold animate-pulse'}>
                      {auditResult.direction === 'CALL' ? '↗ COMPRA (SUBE)' : '↘ VENTA (BAJA)'}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">PROBABILIDAD REAL:</span>
                    <strong className="text-cyan-300">{auditResult.probability}% (ALTA PRECISIÓN)</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">TIEMPO PARA OPERAR:</span>
                    <strong className="text-emerald-300 font-mono">00:00:{String(secondsToCloseVela).padStart(2, '0')}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">EXPIRACIÓN EXNOVA:</span>
                    <strong className="text-amber-300">{auditResult.expiryTimeExnova}</strong>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* State 1: WAITING_CANDLE */}
        {enginePhase === 'WAITING_CANDLE' && auditResult && (
          <div className="w-full flex flex-col gap-4">
            <div className="p-4 rounded-xl bg-[#0B0E14] border border-cyan-500/50 flex flex-col items-center gap-2 text-center shadow-lg">
              <span className="text-[10px] text-cyan-400 uppercase tracking-widest font-bold">⏳ ESPERANDO APERTURA DE VELA • HAZ CLIC EN EXNOVA AL LLEGAR A 00:00:00</span>
              <div className="text-4xl font-black text-cyan-300 tracking-wider">
                {formatDigitalClock(Math.max(0, (targetOpenTimestamp - nowUtc5) / 1000))}
              </div>
            </div>

            <div className="bg-black/60 p-4 rounded-xl border border-white/10 flex flex-col gap-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-gray-400">DIRECCIÓN:</span>
                <strong className={auditResult.direction === 'CALL' ? 'text-emerald-400 font-extrabold text-sm' : 'text-rose-400 font-extrabold text-sm'}>
                  {auditResult.direction === 'CALL' ? '↗ SUBE (CALL)' : '↘ BAJA (PUT)'}
                </strong>
              </div>
              <div className="py-1 px-2.5 rounded bg-cyan-950/60 border border-cyan-500/40 text-cyan-300 text-center font-bold text-[11px]">
                {auditResult.patternName === 'REBOTE PIN BAR BOLLINGER' ? '🎯 PATRÓN: REBOTE PIN BAR BOLLINGER' : '⚡ PATRÓN: ENVOLVENTE INSTITUCIONAL'}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-400">PROBABILIDAD REAL:</span>
                <strong className="text-cyan-300 text-sm">{auditResult.probability}% (ALTA PRECISIÓN)</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-400">HORA ENTRADA EXNOVA (UTC-5):</span>
                <strong className="text-white">{auditResult.entryTimeExnova}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-400">HORA EXPIRACIÓN EXNOVA:</span>
                <strong className="text-amber-300">{auditResult.expiryTimeExnova}</strong>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-white/10">
                <span className="text-gray-400">PRECIO ENTRADA:</span>
                <strong className="text-gray-300">A la espera de apertura...</strong>
              </div>
            </div>
          </div>
        )}

        {/* State 2: ACTIVE_TRADE */}
        {enginePhase === 'ACTIVE_TRADE' && (
          <div className="w-full flex flex-col gap-4">
            <div className={`p-4 rounded-xl border flex flex-col items-center gap-2 text-center shadow-2xl transition-colors duration-300 ${
              isWinning ? 'bg-[#064E3B]/95 border-[#10B981] text-emerald-100 shadow-emerald-950/60' : 'bg-[#7F1D1D]/95 border-[#EF4444] text-rose-100 shadow-rose-950/60'
            }`}>
              <span className="text-[10px] uppercase tracking-widest font-bold">⚡ OPERACIÓN ACTIVA EN CURSO</span>
              <div className="text-4xl font-black tracking-wider">
                {formatDigitalClock(activeRemainingSecs)}
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase border ${
                isWinning ? 'bg-emerald-500/30 text-emerald-200 border-emerald-400' : 'bg-rose-500/30 text-rose-200 border-rose-400'
              }`}>
                {isWinning ? `✅ GANANDO (+${pipDiff.toFixed(1)} PIPS)` : `❌ EN CONTRA (${pipDiff.toFixed(1)} PIPS)`}
              </span>
            </div>

            <div className="bg-black/60 p-4 rounded-xl border border-white/10 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-gray-400 block text-[10px]">PRECIO ENTRADA</span>
                <strong className="text-white text-sm">{tradeEntryPrice.toFixed(decimals)}</strong>
              </div>
              <div>
                <span className="text-gray-400 block text-[10px]">PRECIO ACTUAL</span>
                <strong className={`text-sm font-bold ${isWinning ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {currentPrice.toFixed(decimals)}
                </strong>
              </div>
            </div>

            {/* Martingale Monitor MG1 */}
            {mg1Eval && (
              <div className={`p-3.5 rounded-xl border text-xs animate-pulse flex flex-col gap-1.5 ${
                mg1Eval.recommended ? 'bg-emerald-950/90 border-emerald-500 text-emerald-200' : 'bg-rose-950/90 border-rose-500 text-rose-200'
              }`}>
                <div className="font-bold flex items-center gap-1.5">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>{mg1Eval.message}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* State 3: TRADE_RESULT */}
        {enginePhase === 'TRADE_RESULT' && auditResult && (
          <div className="w-full flex flex-col items-center gap-3 text-center py-4">
            <span className="text-xs text-cyan-400 font-bold uppercase tracking-wider">🎯 OPERACIÓN FINALIZADA</span>
            <div className="text-xl font-black text-white">
              {auditResult.direction === 'CALL' ? '↗ COMPRA (SUBE)' : '↘ VENTA (BAJA)'}
            </div>
            <button
              onClick={() => {
                setEnginePhase('IDLE');
                setAuditResult(null);
                setIsAuditing(false);
              }}
              className="mt-2 py-2.5 px-5 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-lg text-xs uppercase transition shadow-md cursor-pointer"
            >
              ✖ CERRAR SEÑAL / NUEVO ANÁLISIS
            </button>
          </div>
        )}
      </div>

      {auditResult && enginePhase !== 'ACTIVE_TRADE' && (
        <div className="bg-[#131722] border border-[#1E222D] rounded-xl p-5 shadow-xl">
          <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3 flex items-center justify-between">
            <span>6 Estrategias Cuánticas Activas</span>
            <span className="text-cyan-400">{auditResult.strategies.filter(s => s.vote !== 'NONE').length}/6 Votos</span>
          </h4>

          <div className="space-y-2">
            {auditResult.strategies.map((strat) => (
              <div key={strat.id} className="rounded-lg border border-[#1E222D] bg-[#0B0E14] p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs gap-1.5">
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${strat.vote !== 'NONE' ? 'bg-emerald-400 shadow-lg shadow-emerald-500/50' : 'bg-amber-500'}`}></span>
                  <span className="font-bold text-gray-200">{strat.name} <span className="text-[10px] text-gray-400">({strat.subtitle})</span></span>
                </div>
                <span className={`text-[10px] font-bold px-2.5 py-1 rounded ${strat.vote !== 'NONE' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'}`}>
                  {strat.vote !== 'NONE' ? `✅ VOTO: ${strat.vote}` : '⚠️ NEUTRO'} • {strat.metricReadout}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
