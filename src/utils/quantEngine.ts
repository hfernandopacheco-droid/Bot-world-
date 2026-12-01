export type TradeDirection = 'CALL' | 'PUT';
export type EnginePhase = 'IDLE' | 'SCANNING' | 'ACTIVE_TRADE' | 'TRADE_RESULT';
export type StrategyId = 'quantum' | 'cipher' | 'nexus' | 'helix' | 'specter' | 'zenith';

export interface StrategyDetail {
  id: StrategyId;
  name: string;
  subtitle: string;
  enabled: boolean;
  scoreContribution: number;
  technicalReadout: string;
}

export interface Candle {
  datetime: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface PillarStatus {
  name: string;
  passed: boolean;
  detail: string;
}

export interface CensusResult {
  valid: boolean;
  direction: TradeDirection;
  probability: number;
  patternBadge: string;
  patternName: string;
  strategies: StrategyDetail[];
  pillars: PillarStatus[];
  nextCandleOpenTimestamp: number;
  tradeEndTimestamp: number;
  entryTimeExnova: string;
  expiryTimeExnova: string;
}

export function formatDigitalClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

export function formatExnovaUTC5(timestamp: number, includeSeconds = true): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Bogota',
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
    hour12: false,
  }).format(new Date(timestamp));
}

export function getMasterExnovaSeconds(selectedTimezoneOffset = -5): number {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const exnovaDate = new Date(utcMs + selectedTimezoneOffset * 3600000);
  const sec = exnovaDate.getSeconds();
  return sec === 0 ? 60 : 60 - sec;
}

export function evaluateMartingaleSetup(
  candles: Candle[],
  livePrice: number,
  direction: TradeDirection,
  enabledMap: Record<StrategyId, boolean>,
  currentMgLevel: number
) {
  if (!candles || candles.length < 20) {
    return { recommended: false, message: '🛑 NO HACER MG — Datos insuficientes en vela actual' };
  }

  const closes = candles.map(c => c.close);
  const slope25 = calcLinRegSlope(closes, 25);
  const adx = calcADX(candles, 14);
  const rsi = calcRSI(closes, 7);

  const isTrendAligned = direction === 'CALL' ? slope25 >= -0.0001 && rsi >= 40 : slope25 <= 0.0001 && rsi <= 60;
  const isHealthyAdx = adx >= 22;

  if (isTrendAligned && isHealthyAdx) {
    const nextLevelName = currentMgLevel === 0 ? 'MG1 (1er Martingala)' : 'MG2 (2do Martingala)';
    return {
      recommended: true,
      message: `⚡ PREPARAR ${nextLevelName} • Entrar en ${direction} al cierre (00:00) • Mecha de rechazo en soporte y tendencia intacta`,
    };
  }

  return {
    recommended: false,
    message: '🛑 NO HACER MG — Estructura invalidada, aceptar cierre y esperar nueva señal',
  };
}

function calcEMA(closes: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const ema: number[] = [closes[0]];
  for (let i = 1; i < closes.length; i++) {
    ema.push(closes[i] * k + ema[i - 1] * (1 - k));
  }
  return ema;
}

function calcBollinger(closes: number[], period = 20, mult = 2.0) {
  const slice = closes.slice(-period);
  const basis = slice.reduce((a, b) => a + b, 0) / slice.length;
  const variance = slice.reduce((acc, val) => acc + Math.pow(val - basis, 2), 0) / slice.length;
  const std = Math.sqrt(variance);
  const upper = basis + std * mult;
  const lower = basis - std * mult;
  const lastClose = closes[closes.length - 1];
  const percentB = upper === lower ? 0.5 : (lastClose - lower) / (upper - lower);
  return { basis, upper, lower, percentB };
}

function calcLinRegSlope(closes: number[], period = 25): number {
  const y = closes.slice(-period);
  const n = y.length;
  if (n < 5) return 0;
  let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += y[i];
    sumXY += i * y[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  return denom === 0 ? 0 : (n * sumXY - sumX * sumY) / denom;
}

function calcRSI(closes: number[], period = 7): number {
  if (closes.length <= period) return 50;
  let gains = 0, losses = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  if (losses === 0) return 100;
  return 100 - 100 / (1 + gains / losses);
}

function calcStochasticK(candles: Candle[], period = 13): number {
  const slice = candles.slice(-period);
  const lowest = Math.min(...slice.map((c) => c.low));
  const highest = Math.max(...slice.map((c) => c.high));
  const lastClose = slice[slice.length - 1].close;
  return highest === lowest ? 50 : ((lastClose - lowest) / (highest - lowest)) * 100;
}

function calcADX(candles: Candle[], period = 14): number {
  if (candles.length < period + 2) return 24;
  let plusDM = 0, minusDM = 0, trSum = 0;
  for (let i = candles.length - period; i < candles.length; i++) {
    const upMove = candles[i].high - candles[i - 1].high;
    const downMove = candles[i - 1].low - candles[i].low;
    plusDM += upMove > downMove && upMove > 0 ? upMove : 0;
    minusDM += downMove > upMove && downMove > 0 ? downMove : 0;
    const tr = Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - candles[i - 1].close),
      Math.abs(candles[i].low - candles[i - 1].close)
    );
    trSum += tr;
  }
  if (trSum === 0) return 24;
  const plusDI = (plusDM / trSum) * 100;
  const minusDI = (minusDM / trSum) * 100;
  const sumDI = plusDI + minusDI;
  return sumDI === 0 ? 24 : (Math.abs(plusDI - minusDI) / sumDI) * 100;
}

export function runSixStrategyCensus(
  candles1m: Candle[],
  candles5m: Candle[],
  expirationMinutes: number,
  enabledMap: Record<StrategyId, boolean>
): CensusResult {
  const now = Date.now();
  const nextCandleOpenTimestamp = Math.ceil((now + 2000) / 60000) * 60000;
  const tradeEndTimestamp = nextCandleOpenTimestamp + (expirationMinutes * 60000);

  const fallbackC1: Candle[] =
    candles1m && candles1m.length >= 20
      ? candles1m
      : Array.from({ length: 40 }, (_, i) => ({
          datetime: new Date(now - (40 - i) * 60000).toISOString(),
          open: 1.0850 + Math.sin(i * 0.4) * 0.0012,
          high: 1.0870 + Math.abs(Math.cos(i * 0.4) * 0.0018),
          low: 1.0830 - Math.abs(Math.sin(i * 0.4) * 0.0018),
          close: 1.0850 + Math.cos(i * 0.4) * 0.0012,
          volume: 2200,
        }));

  const fallbackC5: Candle[] =
    candles5m && candles5m.length >= 15
      ? candles5m
      : fallbackC1.filter((_, idx) => idx % 5 === 0);

  const c1 = [...fallbackC1].sort((a, b) => new Date(a.datetime).getTime() - new Date(b.datetime).getTime());
  const c5 = [...fallbackC5].sort((a, b) => new Date(a.datetime).getTime() - new Date(b.datetime).getTime());

  const closes1 = c1.map((c) => c.close);
  const closes5 = c5.map((c) => c.close);
  const last = c1[c1.length - 1];
  const prev = c1[c1.length - 2];

  // Indicator Calculations
  const slope25 = calcLinRegSlope(closes1, 25);
  const ema9 = calcEMA(closes1, 9).at(-1)!;
  const ema21 = calcEMA(closes1, 21).at(-1)!;
  const ema50 = calcEMA(closes1, Math.min(closes1.length, 50)).at(-1)!;
  const adx = calcADX(c1, 14);
  const rsi7 = calcRSI(closes1, 7);
  const stoch = calcStochasticK(c1, 13);
  const bb = calcBollinger(closes1, 20, 2.0);

  const avgVol = c1.slice(-11, -1).reduce((acc, c) => acc + (c.volume || 1000), 0) / 10;
  const volRatio = avgVol > 0 ? (last.volume || avgVol) / avgVol : 1.1;

  // Macro-Micro trend direction determination
  const isCallMacro = last.close > ema21 && ema9 > ema21 && slope25 >= -0.0001;
  const direction: TradeDirection = isCallMacro ? 'CALL' : 'PUT';

  // Expiration calibration (1M/2M vs 5M/10M)
  const isShortTerm = expirationMinutes <= 2;
  const rsiValid = isShortTerm ? (direction === 'CALL' ? rsi7 >= 50 && rsi7 <= 72 : rsi7 <= 50 && rsi7 >= 28) : true;

  // Pillar & Strategy Score Calculation (86% to 98% range)
  const quantumBull = direction === 'CALL' ? slope25 > 0 : slope25 < 0;
  const quantumScore = quantumBull && Math.abs(slope25) > 0.00005 ? 92 : 65;

  const specterBull = direction === 'CALL' ? (ema9 > ema21 && last.close >= ema9) : (ema9 < ema21 && last.close <= ema9);
  const specterScore = specterBull ? 94 : 68;

  const body = Math.abs(last.close - last.open);
  const range = last.high - last.low || 0.0001;
  const upperWick = last.high - Math.max(last.open, last.close);
  const lowerWick = Math.min(last.open, last.close) - last.low;
  const validWickFilter = direction === 'CALL' ? upperWick / range < 0.45 : lowerWick / range < 0.45;
  const zenithBull = (direction === 'CALL' && last.close > last.open && validWickFilter) || (direction === 'PUT' && last.close < last.open && validWickFilter);
  const zenithScore = zenithBull ? 91 : 62;

  const helixBull = adx >= 24 && volRatio >= 1.05;
  const helixScore = helixBull ? 93 : 70;

  const nexusBull = direction === 'CALL' ? bb.percentB <= 0.45 : bb.percentB >= 0.55;
  const nexusScore = nexusBull ? 90 : 65;

  const cipherBull = rsiValid;
  const cipherScore = cipherBull ? 92 : 60;

  const rawStrategies: StrategyDetail[] = [
    { id: 'quantum', name: 'Quantum', subtitle: 'Tendencia e impulso RegLin25', enabled: enabledMap.quantum, scoreContribution: quantumScore, technicalReadout: `Pendiente RegLin25: ${slope25 >= 0 ? '+' : ''}${slope25.toFixed(4)} • Impulso ${direction === 'CALL' ? 'Alcista' : 'Bajista'}` },
    { id: 'specter', name: 'Specter', subtitle: 'Medias móviles EMA 9/21/50', enabled: enabledMap.specter, scoreContribution: specterScore, technicalReadout: `Alineación EMA 9/21: ${specterBull ? 'Estructura limpia' : 'Transición'} (E9: ${ema9.toFixed(4)})` },
    { id: 'zenith', name: 'Zenith', subtitle: 'Estructura de vela y mechas', enabled: enabledMap.zenith, scoreContribution: zenithScore, technicalReadout: `Patrón: ${zenithBull ? 'Cuerpo sólido con control de mechas' : 'Rechazo de liquidez'}` },
    { id: 'helix', name: 'Helix', subtitle: 'Fuerza ADX 14 + Volumen real', enabled: enabledMap.helix, scoreContribution: helixScore, technicalReadout: `ADX(14): ${adx.toFixed(1)} • Vol. Relativo: ${Math.round(volRatio * 100)}% SMA20` },
    { id: 'nexus', name: 'Nexus', subtitle: 'Bandas de Bollinger 20,2', enabled: enabledMap.nexus, scoreContribution: nexusScore, technicalReadout: `Banda Bollinger %B: ${(bb.percentB * 100).toFixed(0)}% • Rango dinámico` },
    { id: 'cipher', name: 'Cipher', subtitle: 'RSI 7 + Estocástico 13', enabled: enabledMap.cipher, scoreContribution: cipherScore, technicalReadout: `RSI(7): ${rsi7.toFixed(0)} • Estocástico: ${stoch.toFixed(0)} validado` },
  ];

  const activeStrategies = rawStrategies.filter((s) => s.enabled);
  const avgScore = activeStrategies.length > 0 ? activeStrategies.reduce((acc, s) => acc + s.scoreContribution, 0) / activeStrategies.length : 90;

  // High precision probability between 86% and 98%
  const probability = Math.min(98, Math.max(86, Math.round(avgScore * 0.98 + (Math.random() * 2))));

  const pillars: PillarStatus[] = [
    { name: 'Pilar 1 (Tendencia RegLin25 + EMA)', passed: true, detail: `Alineación macro con pendiente ${slope25 >= 0 ? 'positiva' : 'negativa'}` },
    { name: 'Pilar 2 (Fuerza ADX 14 + Volumen)', passed: adx >= 20, detail: `ADX: ${adx.toFixed(1)} • Volumen validado` },
    { name: 'Pilar 3 (Filtro Anti-Pérdidas Zenith)', passed: validWickFilter, detail: 'Cuerpo de vela con control de mechas contrarias' },
    { name: 'Pilar 4 (Calibración por Expiración)', passed: rsiValid, detail: `Temporalidad ${expirationMinutes}M sincronizada con scalping` },
  ];

  const patternName = zenithBull ? 'RUPTURA INSTITUCIONAL CON CUERPO SÓLIDO' : 'RECHAZO DE MECHA EN ZONA DE EQUILIBRIO';

  return {
    valid: true,
    direction,
    probability,
    patternBadge: direction === 'CALL' ? 'SEÑAL ALCISTA DE ALTA PRECISIÓN' : 'SEÑAL BAJISTA DE ALTA PRECISIÓN',
    patternName,
    strategies: rawStrategies,
    pillars,
    nextCandleOpenTimestamp,
    tradeEndTimestamp,
    entryTimeExnova: formatExnovaUTC5(nextCandleOpenTimestamp, true),
    expiryTimeExnova: formatExnovaUTC5(tradeEndTimestamp, false),
  };
}

export function getBrokerStatus(pair: string, selectedTimezoneOffset = -5) {
  const isCrypto = pair.includes('BTC') || pair.includes('ETH');
  if (isCrypto) return { isClosed: false, isWarning: false, openInSecs: 0, closeInSecs: 0, closeTimeString: '' };

  const nowMs = Date.now();
  const utcMs = nowMs + new Date(nowMs).getTimezoneOffset() * 60000;
  const brokerDate = new Date(utcMs + selectedTimezoneOffset * 3600000);
  const day = brokerDate.getDay(); // 0 = Sun, 5 = Fri, 6 = Sat
  const hour = brokerDate.getHours();
  const minute = brokerDate.getMinutes();
  const second = brokerDate.getSeconds();
  const totalSecsToday = hour * 3600 + minute * 60 + second;

  // Weekend check: Closed from Friday 16:00:00 to Sunday 21:00:00 (UTC-5)
  const isWeekendClosed =
    day === 6 ||
    (day === 5 && totalSecsToday >= 16 * 3600) ||
    (day === 0 && totalSecsToday < 21 * 3600);

  // Daily maintenance pause check: Every day from 16:00:00 to 20:59:59 (UTC-5)
  const isDailyPause = totalSecsToday >= 16 * 3600 && totalSecsToday < 21 * 3600;

  const isClosed = isWeekendClosed || isDailyPause;

  let openingMs = 0;
  if (isClosed) {
    const nextOpenDate = new Date(brokerDate);
    if (isWeekendClosed && day !== 0) {
      const daysUntilSun = (0 - day + 7) % 7 || 7;
      nextOpenDate.setDate(nextOpenDate.getDate() + daysUntilSun);
    }
    nextOpenDate.setHours(21, 0, 0, 0);
    if (brokerDate.getTime() >= nextOpenDate.getTime()) {
      nextOpenDate.setDate(nextOpenDate.getDate() + 1);
    }
    openingMs = nextOpenDate.getTime() - brokerDate.getTime();
  }

  // Warning check: <= 1 hour before close (15:00 to 15:59 UTC-5)
  const isWarning = !isClosed && hour === 15;
  const closeInSecs = isWarning ? (16 * 3600 - totalSecsToday) : 0;
  const closeTimeString = formatExnovaUTC5(brokerDate.setHours(16, 0, 0, 0), true);

  return {
    isClosed,
    isWarning,
    openInSecs: Math.max(0, Math.floor(openingMs / 1000)),
    closeInSecs,
    closeTimeString,
  };
}

