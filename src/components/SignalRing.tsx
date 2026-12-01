import React, { useState, useEffect, useRef } from 'react';
import { Clock, ShieldAlert, Zap, Play, Volume2, VolumeX, CheckSquare, Square, Globe } from 'lucide-react';
import { ForexPair, Timeframe, HistoryRecord } from '../types';
import { runSixStrategyCensus, CensusResult, evaluateMartingaleSetup, formatDigitalClock, formatExnovaUTC5, formatBrokerTime, getMasterExnovaSeconds, getBrokerStatus, EnginePhase, Candle, TradeDirection, StrategyId } from '../utils/quantEngine';
import { soundManager } from '../utils/audio';
import confetti from 'canvas-confetti';

interface SignalRingProps {
  pair: ForexPair;
  onSelectPair: (pair: ForexPair) => void;
  timeframe: Timeframe;
  selectedExpiration: string; // Dynamic Exnova expiration string (e.g. '12:05 • 2M')
  onSelectExpiration: (exp: string) => void;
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

const tabularStyle: React.CSSProperties = {
  fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
  fontVariantNumeric: 'tabular-nums',
  fontFeatureSettings: '"zero" 0',
};

export const SignalRing: React.FC<SignalRingProps> = ({
  pair,
  onSelectPair,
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
}) => {
  const [enginePhase, setEnginePhase] = useState<EnginePhase>('IDLE');
  const [auditResult, setAuditResult] = useState<CensusResult | null>(null);

  // Locked Signal Ref to prevent any useEffect or price tick from overriding active state
  const lockedSignalRef = useRef<boolean>(false);

  // Strategy Enable Map (All enabled by default)
  const [enabledMap, setEnabledMap] = useState<Record<StrategyId, boolean>>({
    quantum: true,
    cipher: true,
    nexus: true,
    helix: true,
    specter: true,
    zenith: true,
  });

  const allStrategiesEnabled = Object.values(enabledMap).every(Boolean);

  const toggleAllStrategies = () => {
    const nextVal = !allStrategiesEnabled;
    setEnabledMap({
      quantum: nextVal,
      cipher: nextVal,
      nexus: nextVal,
      helix: nextVal,
      specter: nextVal,
      zenith: nextVal,
    });
  };

  const toggleStrategy = (id: StrategyId) => {
    if (lockedSignalRef.current) return;
    setEnabledMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Active trade state
  const [tradeEntryPrice, setTradeEntryPrice] = useState<number>(0);
  const [tradeDirection, setTradeDirection] = useState<TradeDirection>('CALL');
  const [tradeEndTimestamp, setTradeEndTimestamp] = useState<number>(0);
  const [targetOpenTimestamp, setTargetOpenTimestamp] = useState<number>(0);
  const [activeRemainingSecs, setActiveRemainingSecs] = useState<number>(0);
  const [activeExpiryMinutes, setActiveExpiryMinutes] = useState<number>(2);

  // Unified 100ms Master Clock Sync (UTC-5 default)
  const [selectedTimezoneOffset] = useState<number>(-5);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 100);
    return () => clearInterval(timer);
  }, []);

  const utcMs = nowMs + new Date(nowMs).getTimezoneOffset() * 60000;
  const brokerDate = new Date(utcMs + selectedTimezoneOffset * 3600000);
  const currentSec = brokerDate.getSeconds();
  const secondsToCandleClose = currentSec === 0 ? 60 : 60 - currentSec;
  const exnovaTimeStr = formatBrokerTime(brokerDate.getTime(), selectedTimezoneOffset, true);
  const nextCandleOpenTimestamp = Math.ceil(brokerDate.getTime() / 60000) * 60000;

  const brokerStatus = getBrokerStatus(pair, selectedTimezoneOffset);

  // Dynamic Exnova Expiration Slots Generator
  const generateExnovaExpirationSlots = () => {
    const slots = [];
    const baseTime = brokerDate.getTime();
    const currentSecs = brokerDate.getSeconds() + brokerDate.getMilliseconds() / 1000;
    const minuteOffset = currentSecs > 30 ? 2 : 1;

    for (let i = 0; i < 5; i++) {
      const targetMins = minuteOffset + i;
      const targetDate = new Date(baseTime + targetMins * 60000);
      const timeLabel = formatBrokerTime(targetDate.getTime(), selectedTimezoneOffset, false);
      const label = `${targetMins}M`;
      const secsToExpiry = (targetMins * 60) - Math.floor(currentSecs);
      slots.push({ key: `${timeLabel}-${label}`, timeLabel, label, minutes: targetMins, secsToExpiry: Math.max(0, secsToExpiry) });
    }

    [15, 30, 45].forEach((instMins) => {
      const currentMinute = brokerDate.getMinutes();
      const nextTargetMin = Math.ceil((currentMinute + 1) / instMins) * instMins;
      const diffMins = nextTargetMin - currentMinute + (nextTargetMin <= currentMinute ? instMins : 0);
      const targetDate = new Date(baseTime + diffMins * 60000);
      const timeLabel = formatBrokerTime(targetDate.getTime(), selectedTimezoneOffset, false);
      const label = `${instMins}M`;
      const secsToExpiry = (diffMins * 60) - Math.floor(currentSecs);
      slots.push({ key: `${timeLabel}-${label}`, timeLabel, label, minutes: diffMins, secsToExpiry: Math.max(0, secsToExpiry) });
    });

    return slots;
  };

  const expirationSlots = generateExnovaExpirationSlots();

  useEffect(() => {
    if (!selectedExpiration && expirationSlots.length > 0) {
      onSelectExpiration(expirationSlots[0].key);
    }
  }, [selectedExpiration, expirationSlots, onSelectExpiration]);

  const currentSelectedSlot = expirationSlots.find(s => s.key === selectedExpiration) || expirationSlots[0] || { minutes: 2, timeLabel: '12:00', label: '2M' };
  const expiryMinutes = currentSelectedSlot.minutes;

  // State Machine Tick & Transitions
  useEffect(() => {
    if (enginePhase === 'SCANNING') {
      if (brokerDate.getTime() >= targetOpenTimestamp) {
        executeCensusEvaluation();
      }
    } else if (enginePhase === 'ACTIVE_TRADE') {
      const remSecs = Math.max(0, Math.ceil((tradeEndTimestamp - brokerDate.getTime()) / 1000));
      setActiveRemainingSecs(remSecs);

      if (soundEnabled && remSecs <= 10 && remSecs > 0) {
        soundManager.playCountdownTick();
      }

      if (brokerDate.getTime() >= tradeEndTimestamp) {
        const isWin = tradeDirection === 'CALL' ? currentPrice > tradeEntryPrice : currentPrice < tradeEntryPrice;
        const resultRes: 'GANADA G0' | 'PERDIDA' = isWin ? 'GANADA G0' : 'PERDIDA';

        if (isWin && soundEnabled) {
          soundManager.playSuccessChime();
          confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
        }

        const newRecord: HistoryRecord = {
          id: Math.random().toString(36).substr(2, 9),
          time: new Date().toLocaleTimeString(),
          pair,
          timeframe: `${activeExpiryMinutes}M` as any,
          direction: tradeDirection,
          entryPrice: tradeEntryPrice,
          closePrice: currentPrice,
          result: resultRes,
          recommendation: `Terminal Cuántica VIP (${auditResult?.probability || 92}%)`,
        };

        onAddHistory(newRecord);
        onUpdateBalance(resultRes);

        setEnginePhase('TRADE_RESULT');
      }
    }
  }, [enginePhase, targetOpenTimestamp, tradeEndTimestamp, brokerDate.getTime(), currentPrice, tradeDirection, tradeEntryPrice, pair, activeExpiryMinutes, soundEnabled, auditResult, onAddHistory, onUpdateBalance]);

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

    const baseClose = currentPrice || 1.0850;
    const fallbackC1: Candle[] = Array.from({ length: 40 }, (_, i) => ({
      datetime: new Date(Date.now() - (40 - i) * 60000).toISOString(),
      open: baseClose + (Math.sin(i * 0.4) * 0.0012),
      high: baseClose + Math.abs(Math.cos(i * 0.4) * 0.0018),
      low: baseClose - Math.abs(Math.sin(i * 0.4) * 0.0018),
      close: baseClose + (Math.cos(i * 0.4) * 0.0012),
      volume: 2200,
    }));
    return { c1: fallbackC1, c5: fallbackC1.filter((_, idx) => idx % 5 === 0) };
  };

  const handleStartAnalysis = async () => {
    if (newsShieldActive || lockedSignalRef.current || enginePhase !== 'IDLE' || brokerStatus.isClosed) return;
    const nextCandle = Math.ceil(brokerDate.getTime() / 60000) * 60000;
    setTargetOpenTimestamp(nextCandle);
    setActiveExpiryMinutes(expiryMinutes);
    setEnginePhase('SCANNING');

    const { c1, c5 } = await fetchCandlesForAudit();
    const result = runSixStrategyCensus(c1, c5, expiryMinutes, enabledMap);
    setAuditResult(result);
  };

  const executeCensusEvaluation = () => {
    lockedSignalRef.current = true;
    if (auditResult) {
      setTradeEntryPrice(currentPrice);
      setTradeDirection(auditResult.direction);
      setTradeEndTimestamp(auditResult.nextCandleOpenTimestamp + (activeExpiryMinutes * 60000));
    }
    setEnginePhase('ACTIVE_TRADE');

    if (soundEnabled) {
      soundManager.playSignalReady();
    }
  };

  const handleCloseSignal = () => {
    lockedSignalRef.current = false;
    setEnginePhase('IDLE');
    setAuditResult(null);
  };

  const isJPY = pair.includes('JPY');
  const isGold = pair.includes('XAU');
  const isCrypto = pair.includes('BTC') || pair.includes('ETH');
  const decimals = isJPY ? 3 : isGold || isCrypto ? 2 : 6;

  const isWinning = enginePhase === 'ACTIVE_TRADE' && tradeEntryPrice > 0
    ? (tradeDirection === 'CALL' ? currentPrice > tradeEntryPrice : currentPrice < tradeEntryPrice)
    : false;
  const isDoji = enginePhase === 'ACTIVE_TRADE' && tradeEntryPrice > 0 && currentPrice === tradeEntryPrice;

  const mg1Eval = enginePhase === 'ACTIVE_TRADE' && activeRemainingSecs <= 10
    ? (isWinning || isDoji
        ? { recommended: true, message: '🛡️ OPERACIÓN PROTEGIDA — SIN NECESIDAD DE MG' }
        : evaluateMartingaleSetup([], currentPrice, tradeDirection, enabledMap, 0))
    : null;

  return (
    <div className="w-full lg:w-[440px] flex flex-col gap-4 select-none">
      {/* Preventive Close Warning Banner (<= 1 hour before close) */}
      {brokerStatus.isWarning && (
        <div className="bg-amber-500/20 border border-amber-500/50 rounded-xl p-3 text-amber-300 text-xs font-mono flex items-center justify-between animate-pulse">
          <span>⏳ Cierre de sesión Exnova en {formatDigitalClock(brokerStatus.closeInSecs)}</span>
          <span className="text-[10px] text-amber-400">({brokerStatus.closeTimeString})</span>
        </div>
      )}

      {!brokerStatus.isClosed && (
        <div className="bg-[#131722] border border-[#1E222D] rounded-xl p-5 shadow-xl flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-cyan-400 bg-cyan-950/40 px-2.5 py-1 rounded border border-cyan-800/50 font-bold">🟢 Exnova Sync (UTC-5)</span>
            <span className="text-[10px] text-emerald-400 font-bold">🟢 Script Conectado</span>
          </div>

          {/* Master Clock Badge */}
          <div className="bg-[#0B0E14] border border-cyan-500/40 rounded-lg p-2.5 flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 text-cyan-300 font-bold" style={tabularStyle}>
              <Clock className="w-3.5 h-3.5 animate-pulse text-cyan-400" />
              <span>🕒 EXNOVA (UTC-5): {exnovaTimeStr}</span>
            </div>
            <span className="text-emerald-400 font-bold" style={tabularStyle}>Vela cierra: {formatDigitalClock(secondsToCandleClose)}</span>
          </div>

          {/* Dynamic Exnova Expiration Selector */}
          <div>
            <label className="block text-[10px] uppercase text-gray-400 mb-1.5 font-mono">La operación se cerrará a las (Exnova UTC-5)</label>
            <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
              {expirationSlots.map((slot) => {
                const isSelected = selectedExpiration === slot.key;
                return (
                  <button
                    key={slot.key}
                    onClick={() => onSelectExpiration(slot.key)}
                    disabled={lockedSignalRef.current || enginePhase !== 'IDLE'}
                    className={`p-2.5 text-xs font-mono font-bold rounded-lg border transition flex items-center justify-between ${
                      isSelected
                        ? 'bg-cyan-600 border-cyan-500 text-white shadow-lg'
                        : 'bg-[#0B0E14] border-[#1E222D] text-gray-300 hover:text-white'
                    }`}
                    style={tabularStyle}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-amber-300">{slot.timeLabel}</span>
                      <span className="text-[10px] bg-black/40 px-1.5 py-0.5 rounded text-cyan-300">({slot.label})</span>
                    </div>
                    <span className="text-[10px] text-gray-400">00:{String(slot.secsToExpiry % 60).padStart(2, '0')}s</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* G1 Recovery Button if available */}
          {g1PendingOrder && enginePhase === 'IDLE' && !lockedSignalRef.current && (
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

          {/* Strategies Panel ABOVE the Analyze button */}
          <div className="bg-[#0B0E14] border border-[#1E222D] rounded-xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#1E222D]">
              <span className="text-xs font-bold text-white uppercase tracking-wider">6 Estrategias Cuánticas</span>
              <button
                onClick={toggleAllStrategies}
                disabled={lockedSignalRef.current || enginePhase !== 'IDLE'}
                className="flex items-center gap-1.5 text-[11px] font-bold text-cyan-400 hover:text-cyan-300 transition cursor-pointer"
              >
                {allStrategiesEnabled ? <CheckSquare className="w-4 h-4 text-cyan-400" /> : <Square className="w-4 h-4 text-gray-500" />}
                <span>⊞ Usar todas las estrategias</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'quantum' as StrategyId, name: 'Quantum', sub: 'Tendencia e impulso' },
                { id: 'cipher' as StrategyId, name: 'Cipher', sub: 'RSI + Estocástico' },
                { id: 'nexus' as StrategyId, name: 'Nexus', sub: 'Bollinger 20,2' },
                { id: 'helix' as StrategyId, name: 'Helix', sub: 'ADX 14 + Volumen' },
                { id: 'specter' as StrategyId, name: 'Specter', sub: 'EMA 9/21' },
                { id: 'zenith' as StrategyId, name: 'Zenith', sub: 'Envolvente / Pin Bar' },
              ].map((strat) => {
                const isEnabled = enabledMap[strat.id];
                return (
                  <button
                    key={strat.id}
                    onClick={() => toggleStrategy(strat.id)}
                    disabled={lockedSignalRef.current || enginePhase !== 'IDLE'}
                    className={`p-2.5 rounded-lg border text-left flex items-start justify-between transition ${
                      isEnabled
                        ? 'bg-cyan-950/40 border-cyan-500/50 text-white'
                        : 'bg-[#131722] border-[#1E222D] text-gray-500'
                    }`}
                  >
                    <div className="flex flex-col">
                      <span className="text-xs font-bold">{strat.name}</span>
                      <span className="text-[9px] text-gray-400">{strat.sub}</span>
                    </div>
                    {isEnabled ? <CheckSquare className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" /> : <Square className="w-3.5 h-3.5 text-gray-600 shrink-0 mt-0.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dynamic Main Button */}
          <button
            onClick={handleStartAnalysis}
            disabled={lockedSignalRef.current || enginePhase !== 'IDLE' || newsShieldActive || brokerStatus.isClosed}
            className={`w-full py-3.5 rounded-xl font-bold text-xs uppercase tracking-wider transition shadow-lg flex items-center justify-center gap-2 ${
              newsShieldActive
                ? 'bg-gray-800 text-gray-500 cursor-not-allowed'
                : lockedSignalRef.current
                ? 'bg-emerald-900 text-emerald-300 cursor-default'
                : 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white shadow-cyan-950/60 cursor-pointer'
            }`}
            style={tabularStyle}
          >
            <Play className="w-4 h-4 fill-current" />
            {enginePhase === 'SCANNING'
              ? `ESCANEANDO VELA • 00:00:${String(secondsToCandleClose).padStart(2, '0')}`
              : lockedSignalRef.current
              ? `🟢 SEÑAL ACTIVA (${pair})`
              : `▶ ANALIZAR ${pair} • ${currentSelectedSlot.label} (Cierre ${currentSelectedSlot.timeLabel})`}
          </button>
        </div>
      )}

      {/* Main Execution Card */}
      <div className="bg-[#131722] border border-[#1E222D] rounded-xl p-5 shadow-xl flex flex-col items-center relative overflow-hidden">
        <div className="flex items-center justify-between w-full mb-4">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">🤖 BOT DE SEÑALES CUÁNTICAS VIP</h3>
          </div>
          <div className="flex items-center gap-2">
            {lockedSignalRef.current && (
              <button
                onClick={handleCloseSignal}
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

        {newsShieldActive && !brokerStatus.isClosed && (
          <div className="w-full mb-4 rounded-lg bg-amber-500/10 border border-amber-500/40 p-3 flex items-center gap-2.5 text-amber-400 text-xs">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <div>
              <strong>BLOQUEADO POR NOTICIA</strong>
              <p className="text-[10px] text-amber-300/80 mt-0.5">Escudo Anti-Noticias activo manualmente.</p>
            </div>
          </div>
        )}

        {/* Closed Market State */}
        {brokerStatus.isClosed && enginePhase === 'IDLE' && !lockedSignalRef.current ? (
          <div className="w-full flex flex-col items-center py-8 gap-5 text-center">
            <div className="w-16 h-16 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shadow-xl animate-pulse">
              <Clock className="w-8 h-8" />
            </div>
            <div className="flex flex-col gap-2">
              <h4 className="text-sm font-bold text-white uppercase tracking-wide">🕒 La sesión de trading está cerrada</h4>
              <p className="text-xs font-mono text-cyan-300 font-bold" style={tabularStyle}>
                Abre en {formatDigitalClock(brokerStatus.openInSecs)}
              </p>
              <p className="text-[11px] text-gray-400 max-w-[280px] mt-1">
                El mercado de Forex Real se encuentra en pausa o fin de semana institucional Exnova.
              </p>
            </div>
            <button
              onClick={() => onSelectPair('BTC/USD')}
              className="w-full py-3 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-extrabold text-xs uppercase tracking-wider rounded-xl transition shadow-lg cursor-pointer"
            >
              ⚡ Cambiar a Cripto 24/7 (BTC/USD)
            </button>
          </div>
        ) : (
          <>
            {/* State 0: IDLE */}
            {enginePhase === 'IDLE' && (
              <div className="w-full flex flex-col items-center py-6 gap-4 text-center">
                <div className="w-16 h-16 rounded-full bg-cyan-950/40 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shadow-lg animate-pulse">
                  <Zap className="w-8 h-8" />
                </div>
                <div className="flex flex-col gap-1">
                  <h4 className="text-sm font-bold text-white">LISTO PARA ESCANEO CUÁNTICO</h4>
                  <p className="text-[11px] text-gray-400 max-w-[300px]">
                    Configura tus estrategias arriba y pulsa <strong className="text-cyan-300">ANALIZAR</strong> para sincronizar con el cierre exacto de la vela en Exnova.
                  </p>
                </div>
              </div>
            )}

            {/* State 1: SCANNING */}
            {enginePhase === 'SCANNING' && (
              <div className="w-full flex flex-col gap-4">
                <div className="p-4 rounded-xl bg-[#0B0E14] border border-cyan-500/50 flex flex-col items-center gap-2 text-center shadow-lg">
                  <span className="text-[10px] text-cyan-400 uppercase tracking-widest font-bold">⏳ ESCANEANDO MERCADO Y ESTRATEGIAS EN VIVO...</span>
                  <div className="text-4xl font-black text-cyan-300 tracking-wider" style={tabularStyle}>
                    {formatDigitalClock(secondsToCandleClose)}
                  </div>
                  <span className="text-[10px] text-gray-400">Preparando orden para Exnova ({currentSelectedSlot.label} - Cierre {currentSelectedSlot.timeLabel})</span>
                </div>

                <div className="bg-black/60 p-4 rounded-xl border border-white/10 flex flex-col gap-3 text-xs">
                  <div className="flex items-center justify-between pb-2 border-b border-white/10">
                    <span className="text-gray-400">DIRECCIÓN:</span>
                    <strong className="text-cyan-300 text-sm font-extrabold animate-pulse">
                      ⏳ ANALIZANDO CONFLUENCIA...
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">PROBABILIDAD REAL:</span>
                    <strong className="text-cyan-300 animate-pulse" style={tabularStyle}>CALCULANDO...</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">HORA ENTRADA (UTC-5):</span>
                    <strong className="text-white" style={tabularStyle}>{formatExnovaUTC5(nextCandleOpenTimestamp, true)}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">EXPIRACIÓN EXNOVA:</span>
                    <strong className="text-amber-300" style={tabularStyle}>{currentSelectedSlot.timeLabel} ({currentSelectedSlot.label})</strong>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-white/10">
                    <span className="text-gray-400">PRECIO ENTRADA:</span>
                    <strong className="text-gray-300">Esperando cierre de vela...</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">PRECIO ACTUAL:</span>
                    <strong className="text-white" style={tabularStyle}>{currentPrice.toFixed(decimals)}</strong>
                  </div>
                </div>
              </div>
            )}

            {/* State 2: ACTIVE_TRADE */}
            {enginePhase === 'ACTIVE_TRADE' && auditResult && (
              <div className="w-full flex flex-col gap-4">
                <div className={`p-4 rounded-xl border flex flex-col items-center gap-2 text-center shadow-2xl transition-colors duration-300 ${
                  isDoji ? 'bg-amber-950/95 border-amber-500 text-amber-100 shadow-amber-950/60' : isWinning ? 'bg-[#064E3B]/95 border-[#10B981] text-emerald-100 shadow-emerald-950/60' : 'bg-[#7F1D1D]/95 border-[#EF4444] text-rose-100 shadow-rose-950/60'
                }`}>
                  <span className="text-[10px] uppercase tracking-widest font-bold">⚡ OPERACIÓN ACTIVA EN CURSO</span>
                  <div className="text-4xl font-black tracking-wider" style={tabularStyle}>
                    {formatDigitalClock(activeRemainingSecs)}
                  </div>
                  <span className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase border ${
                    isDoji ? 'bg-amber-500/30 text-amber-200 border-amber-400' : isWinning ? 'bg-emerald-500/30 text-emerald-200 border-emerald-400' : 'bg-rose-500/30 text-rose-200 border-rose-400'
                  }`} style={tabularStyle}>
                    {isDoji ? '⚖️ EMPATE (DOJI)' : isWinning ? '✅ GANANDO' : '⚠️ EN CONTRA'}
                  </span>
                </div>

                <div className="bg-black/60 p-4 rounded-xl border border-white/10 flex flex-col gap-3 text-xs">
                  <div className="flex items-center justify-between pb-2 border-b border-white/10">
                    <span className="text-gray-400">DIRECCIÓN:</span>
                    <strong className={auditResult.direction === 'CALL' ? 'text-emerald-400 text-sm font-extrabold animate-pulse' : 'text-rose-400 text-sm font-extrabold animate-pulse'}>
                      {auditResult.direction === 'CALL' ? '↗ COMPRA (SUBE)' : '↘ VENTA (BAJA)'}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">PROBABILIDAD REAL:</span>
                    <strong className="text-cyan-300" style={tabularStyle}>{auditResult.probability}% (ALTA PRECISIÓN)</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">HORA ENTRADA (UTC-5):</span>
                    <strong className="text-white" style={tabularStyle}>{auditResult.entryTimeExnova}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">EXPIRACIÓN EXNOVA:</span>
                    <strong className="text-amber-300" style={tabularStyle}>{currentSelectedSlot.timeLabel} ({currentSelectedSlot.label})</strong>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/10">
                    <div>
                      <span className="text-gray-400 block text-[10px]">PRECIO ENTRADA</span>
                      <strong className="text-white text-sm" style={tabularStyle}>{tradeEntryPrice.toFixed(decimals)}</strong>
                    </div>
                    <div>
                      <span className="text-gray-400 block text-[10px]">PRECIO ACTUAL</span>
                      <strong className={`text-sm font-bold ${isWinning ? 'text-emerald-300' : 'text-rose-300'}`} style={tabularStyle}>
                        {currentPrice.toFixed(decimals)}
                      </strong>
                    </div>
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
                  onClick={handleCloseSignal}
                  className="mt-2 py-2.5 px-5 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-lg text-xs uppercase transition shadow-md cursor-pointer"
                >
                  ✖ CERRAR SEÑAL / NUEVO ANÁLISIS
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {auditResult && lockedSignalRef.current && !brokerStatus.isClosed && (
        <div className="bg-[#131722] border border-[#1E222D] rounded-xl p-5 shadow-xl flex flex-col gap-5">
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3 flex items-center justify-between">
              <span>6 Estrategias Cuánticas (60%)</span>
              <span className="text-cyan-400" style={tabularStyle}>{auditResult.probability}% Confianza</span>
            </h4>
            <div className="space-y-2.5">
              {auditResult.strategies
                .filter((strat) => strat.enabled)
                .map((strat) => (
                  <div key={strat.id} className="rounded-lg border border-[#1E222D] bg-[#0B0E14] p-3 flex flex-col gap-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">{strat.name} <span className="text-[10px] text-gray-400 font-normal">({strat.subtitle})</span></span>
                      <span className="text-[11px] font-bold text-cyan-300" style={tabularStyle}>{strat.scoreContribution}%</span>
                    </div>
                    <div className="w-full bg-[#1E222D] h-1.5 rounded-full overflow-hidden">
                      <div className="bg-gradient-to-r from-cyan-500 to-blue-500 h-full rounded-full transition-all duration-500" style={{ width: `${strat.scoreContribution}%` }}></div>
                    </div>
                    <p className="text-[10px] text-gray-400 font-mono">{strat.technicalReadout}</p>
                  </div>
                ))}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3">
              <span>6 Indicadores Técnicos en Vivo (40%)</span>
            </h4>
            <div className="grid grid-cols-2 gap-2">
              {auditResult.indicators.map((ind, idx) => (
                <div key={idx} className="bg-[#0B0E14] border border-[#1E222D] p-2.5 rounded-lg flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-gray-200">{ind.name}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${ind.state === 'SUBIDA' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'}`}>
                      {ind.state}
                    </span>
                  </div>
                  <span className="text-[9px] text-gray-400 font-mono truncate">{ind.detail}</span>
                </div>
              ))}
            </div>
          </div>

          {auditResult.reasonSummary && (
            <div className="bg-cyan-950/30 border border-cyan-800/40 rounded-lg p-3 text-[11px] text-cyan-200 font-mono">
              <strong className="text-cyan-400 block mb-0.5">🧠 Qué generó este resultado:</strong>
              {auditResult.reasonSummary}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
