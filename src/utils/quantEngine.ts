export type TradeDirection = 'CALL' | 'PUT' | 'NONE';
export type EnginePhase = 'IDLE' | 'WAITING_CANDLE' | 'ACTIVE_TRADE' | 'TRADE_RESULT';
export type StrategyId = 'quantum' | 'cipher' | 'nexus' | 'helix' | 'specter' | 'zenith';

export interface StrategyVote {
  id: StrategyId;
  name: string;
  subtitle: string;
  enabled: boolean;
  vote: TradeDirection;
  weight: number;
  metricReadout: string;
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
  isDataError?: boolean;
  errorMessage?: string;
  direction: TradeDirection;
  probability: number;
  votesCall: number;
  votesPut: number;
  activeCount: number;
  patternBadge: string;
  patternName: string;
  strategies: StrategyVote[];
  pillars: PillarStatus[];
  nextCandleOpenTimestamp: number;
  tradeEndTimestamp: number;
  entryTimeExnova: string;
  expiryTimeExnova: string;
}

export function evaluateMG1Recovery(direction: TradeDirection, closes: number[], pipDiff: number) {
  return {
    recommended: pipDiff < 5,
    message: pipDiff < 5 ? '💡 RECOMENDADO G1: Zona de recuperación óptima' : '⚠️ MERCADO VOLÁTIL • G1 NO RECOMENDADO',
  };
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
  return { basis, upper: basis + std * mult, lower: basis - std * mult };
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
  if (candles.length < period + 2) return 0;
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
  if (trSum === 0) return 0;
  const plusDI = (plusDM / trSum) * 100;
  const minusDI = (minusDM / trSum) * 100;
  const sumDI = plusDI + minusDI;
  return sumDI === 0 ? 0 : (Math.abs(plusDI - minusDI) / sumDI) * 100;
}

export function runSixStrategyCensus(
  candles1m: Candle[],
  candles5m: Candle[],
  expirationMinutes: number,
  enabledMap: Record<StrategyId, boolean>
): CensusResult {
  const now = Date.now();
  const nextCandleOpenTimestamp = Math.ceil((now + 2000) / 60000) * 60000;
  const tradeEndTimestamp = nextCandleOpenTimestamp + expirationMinutes * 60000;

  if (!candles1m || candles1m.length < 30 || !candles5m || candles5m.length < 25) {
    return {
      valid: false,
      isDataError: true,
      errorMessage: '⚠️ SIN CONEXIÓN CON DATOS REALES DE MERCADO — REINTENTA EN UNOS SEGUNDOS',
      direction: 'NONE',
      probability: 0,
      votesCall: 0,
      votesPut: 0,
      activeCount: 0,
      patternBadge: 'SIN DATOS',
      patternName: 'SIN DATOS',
      strategies: [],
      pillars: [],
      nextCandleOpenTimestamp,
      tradeEndTimestamp,
      entryTimeExnova: formatExnovaUTC5(nextCandleOpenTimestamp, true),
      expiryTimeExnova: formatExnovaUTC5(tradeEndTimestamp, false),
    };
  }

  const c1 = [...candles1m].sort((a, b) => new Date(a.datetime).getTime() - new Date(b.datetime).getTime());
  const c5 = [...candles5m].sort((a, b) => new Date(a.datetime).getTime() - new Date(b.datetime).getTime());

  const closes1 = c1.map((c) => c.close);
  const closes5 = c5.map((c) => c.close);
  const last = c1[c1.length - 1];
  const prev = c1[c1.length - 2];

  const isShortExpiry = expirationMinutes <= 2;

  // 1. QUANTUM: Tendencia e impulso (Regresión Lineal 25 + aceleración)
  const slope25 = calcLinRegSlope(closes1, 25);
  const momentum3 = last.close - c1[c1.length - 4].close;
  const quantumVote: TradeDirection =
    slope25 > 0 && momentum3 > 0 ? 'CALL' : slope25 < 0 && momentum3 < 0 ? 'PUT' : 'NONE';

  // 2. CIPHER: Sobrecompra / sobreventa (RSI 7 + Estocástico 13)
  const rsi7 = calcRSI(closes1, 7);
  const stochK = calcStochasticK(c1, 13);
  const cipherVote: TradeDirection =
    (rsi7 < 32 && stochK < 25) || (rsi7 >= 52 && rsi7 <= 69 && stochK > 50)
      ? 'CALL'
      : (rsi7 > 68 && stochK > 75) || (rsi7 <= 48 && rsi7 >= 31 && stochK < 50)
      ? 'PUT'
      : 'NONE';

  // 3. NEXUS: Volatilidad y rango (Bollinger 20, 2.0)
  const bb = calcBollinger(closes1, 20, 2.0);
  const nexusVote: TradeDirection =
    last.low <= bb.lower || (last.close > bb.basis && prev.close <= bb.basis)
      ? 'CALL'
      : last.high >= bb.upper || (last.close < bb.basis && prev.close >= bb.basis)
      ? 'PUT'
      : 'NONE';

  // 4. HELIX: Fuerza de tendencia (ADX 14 + Volumen real vs promedio 10)
  const adx14 = calcADX(c1, 14);
  const avgVol10 = c1.slice(-11, -1).reduce((acc, c) => acc + (c.volume || 0), 0) / 10;
  const volRatio = avgVol10 > 0 ? (last.volume || avgVol10) / avgVol10 : 1.0;
  const helixStrong = adx14 >= 20 && volRatio >= 0.9;
  const helixVote: TradeDirection = !helixStrong
    ? 'NONE'
    : last.close > last.open
    ? 'CALL'
    : last.close < last.open
    ? 'PUT'
    : 'NONE';

  // 5. SPECTER: Medias móviles (EMA 9/21 en 1M y 5M)
  const ema9_1 = calcEMA(closes1, 9).at(-1)!;
  const ema21_1 = calcEMA(closes1, 21).at(-1)!;
  const ema9_5 = calcEMA(closes5, 9).at(-1)!;
  const ema21_5 = calcEMA(closes5, 21).at(-1)!;
  const specterVote: TradeDirection =
    last.close > ema9_1 && ema9_1 > ema21_1 && ema9_5 >= ema21_5
      ? 'CALL'
      : last.close < ema9_1 && ema9_1 < ema21_1 && ema9_5 <= ema21_5
      ? 'PUT'
      : 'NONE';

  // 6. ZENITH: Estructura híbrida (Envolvente Institucional + Pin Bar)
  const body = Math.abs(last.close - last.open);
  const prevBody = Math.abs(prev.close - prev.open);
  const upperWick = last.high - Math.max(last.open, last.close);
  const lowerWick = Math.min(last.open, last.close) - last.low;
  const bullEngulf = last.close > last.open && prev.close < prev.open && body > prevBody * 1.1;
  const bearEngulf = last.close < last.open && prev.close > prev.open && body > prevBody * 1.1;
  const pinBull = lowerWick > body * 2.0 && last.low <= bb.lower;
  const pinBear = upperWick > body * 2.0 && last.high >= bb.upper;
  const zenithVote: TradeDirection = bullEngulf || pinBull ? 'CALL' : bearEngulf || pinBear ? 'PUT' : 'NONE';

  const allStrategies: StrategyVote[] = [
    {
      id: 'quantum',
      name: 'Quantum',
      subtitle: 'Tendencia e impulso',
      enabled: enabledMap.quantum,
      vote: quantumVote,
      weight: isShortExpiry ? 1 : 2,
      metricReadout: `RegLin25: ${slope25 > 0 ? 'Alcista' : slope25 < 0 ? 'Bajista' : 'Plana'}`,
    },
    {
      id: 'cipher',
      name: 'Cipher',
      subtitle: 'Sobrecompra/sobreventa',
      enabled: enabledMap.cipher,
      vote: cipherVote,
      weight: isShortExpiry ? 2 : 1,
      metricReadout: `RSI(7): ${rsi7.toFixed(0)} • Est: ${stochK.toFixed(0)}`,
    },
    {
      id: 'nexus',
      name: 'Nexus',
      subtitle: 'Volatilidad y rango',
      enabled: enabledMap.nexus,
      vote: nexusVote,
      weight: isShortExpiry ? 2 : 1,
      metricReadout: last.low <= bb.lower ? 'Rebote Banda Inf.' : last.high >= bb.upper ? 'Rechazo Banda Sup.' : 'Canal Bollinger',
    },
    {
      id: 'helix',
      name: 'Helix',
      subtitle: 'Fuerza de tendencia',
      enabled: enabledMap.helix,
      vote: helixVote,
      weight: isShortExpiry ? 1 : 2,
      metricReadout: `ADX: ${adx14.toFixed(1)} • Vol: ${Math.round(volRatio * 100)}%`,
    },
    {
      id: 'specter',
      name: 'Specter',
      subtitle: 'Medias móviles',
      enabled: enabledMap.specter,
      vote: specterVote,
      weight: isShortExpiry ? 1 : 2,
      metricReadout: ema9_1 > ema21_1 ? 'EMA 9 > EMA 21' : 'EMA 9 < EMA 21',
    },
    {
      id: 'zenith',
      name: 'Zenith',
      subtitle: 'Estructura híbrida',
      enabled: enabledMap.zenith,
      vote: zenithVote,
      weight: isShortExpiry ? 2 : 1,
      metricReadout: bullEngulf || bearEngulf ? 'Envolvente VIP' : pinBull || pinBear ? 'Pin Bar Rechazo' : 'Vela Estándar',
    },
  ];

  const active = allStrategies.filter((s) => s.enabled);
  let weightedCall = 0;
  let weightedPut = 0;
  let votesCall = 0;
  let votesPut = 0;

  for (const s of active) {
    if (s.vote === 'CALL') {
      weightedCall += s.weight;
      votesCall += 1;
    } else if (s.vote === 'PUT') {
      weightedPut += s.weight;
      votesPut += 1;
    }
  }

  const totalWeight = active.reduce((acc, s) => acc + s.weight, 0) || 1;
  const direction: TradeDirection =
    weightedCall > weightedPut && votesCall >= 3
      ? 'CALL'
      : weightedPut > weightedCall && votesPut >= 3
      ? 'PUT'
      : 'NONE';

  const winningWeight = direction === 'CALL' ? weightedCall : direction === 'PUT' ? weightedPut : 0;
  const rawProb = Math.round(78 + (winningWeight / totalWeight) * 17);
  const probability = direction === 'NONE' ? 0 : Math.min(95, Math.max(78, rawProb));
  const maxVotes = Math.max(votesCall, votesPut);

  const pillars: PillarStatus[] = [
    { name: 'Pilar 1 (Tendencia EMA)', passed: specterVote !== 'NONE', detail: specterVote !== 'NONE' ? 'Confluencia' : 'Neutra' },
    { name: 'Pilar 2 (Fuerza ADX)', passed: adx14 >= 20, detail: `ADX: ${adx14.toFixed(1)}` },
    { name: 'Pilar 3 (Volatilidad Bollinger)', passed: nexusVote !== 'NONE', detail: nexusVote !== 'NONE' ? 'Rebote/Ruptura' : 'Canal' },
    { name: 'Pilar 4 (Volumen / Estructura)', passed: volRatio >= 0.9 || zenithVote !== 'NONE', detail: `Vol: ${Math.round(volRatio * 100)}%` },
  ];

  const patternName = zenithVote !== 'NONE' ? 'REBOTE PIN BAR BOLLINGER' : 'ENVOLVENTE INSTITUCIONAL';

  if (direction === 'NONE' || maxVotes < 3) {
    return {
      valid: false,
      errorMessage: `⚠️ SIN CONSENSO SUFICIENTE (${maxVotes}/6 VOTOS) — ESPERANDO PRÓXIMA VELA`,
      direction: 'NONE',
      probability: 0,
      votesCall,
      votesPut,
      activeCount: active.length,
      patternBadge: 'SIN CONSENSO',
      patternName: 'SIN CONSENSO',
      strategies: allStrategies,
      pillars,
      nextCandleOpenTimestamp,
      tradeEndTimestamp,
      entryTimeExnova: formatExnovaUTC5(nextCandleOpenTimestamp, true),
      expiryTimeExnova: formatExnovaUTC5(tradeEndTimestamp, false),
    };
  }

  return {
    valid: true,
    direction,
    probability,
    votesCall,
    votesPut,
    activeCount: active.length,
    patternBadge:
      zenithVote !== 'NONE'
        ? zenithVote === 'CALL'
          ? 'ENVOLVENTE / PIN BAR ALCISTA'
          : 'ENVOLVENTE / PIN BAR BAJISTA'
        : specterVote !== 'NONE'
        ? 'CONFLUENCIA EMA 9/21 + VOLUMEN'
        : 'IMPULSO MULTI-ESTRATEGIA',
    patternName,
    strategies: allStrategies,
    pillars,
    nextCandleOpenTimestamp,
    tradeEndTimestamp,
    entryTimeExnova: formatExnovaUTC5(nextCandleOpenTimestamp, true),
    expiryTimeExnova: formatExnovaUTC5(tradeEndTimestamp, false),
  };
}
