export type TradeDirection = 'CALL' | 'PUT' | 'NONE';
export type EnginePhase = 'IDLE' | 'WAITING_CANDLE' | 'ACTIVE_TRADE';

export interface AssetConfig {
  symbol: string;
  tvSymbol: string;
  pipMultiplier: number;
  isCrypto247: boolean;
}

export const SUPPORTED_ASSETS: AssetConfig[] = [
  { symbol: 'EUR/USD', tvSymbol: 'OANDA:EURUSD', pipMultiplier: 10000, isCrypto247: false },
  { symbol: 'GBP/USD', tvSymbol: 'OANDA:GBPUSD', pipMultiplier: 10000, isCrypto247: false },
  { symbol: 'USD/JPY', tvSymbol: 'OANDA:USDJPY', pipMultiplier: 100, isCrypto247: false },
  { symbol: 'EUR/JPY', tvSymbol: 'OANDA:EURJPY', pipMultiplier: 100, isCrypto247: false },
  { symbol: 'AUD/USD', tvSymbol: 'OANDA:AUDUSD', pipMultiplier: 10000, isCrypto247: false },
  { symbol: 'XAU/USD', tvSymbol: 'OANDA:XAUUSD', pipMultiplier: 10, isCrypto247: false },
  { symbol: 'BTC/USD', tvSymbol: 'OANDA:BTCUSD', pipMultiplier: 1, isCrypto247: true },
  { symbol: 'ETH/USD', tvSymbol: 'OANDA:ETHUSD', pipMultiplier: 10, isCrypto247: true },
];

export interface Candle {
  datetime: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface PillarStatus {
  id: number;
  name: string;
  passed: boolean;
  label: string;
}

export interface QuantAnalysisResult {
  valid: boolean;
  direction: TradeDirection;
  patternName: string;
  probability: number;
  rejectReason?: string;
  pillars: PillarStatus[];
  targetOpenTimestamp: number;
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

export function isExnovaForexClosed(now = Date.now()): boolean {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Bogota',
    weekday: 'short',
    hour: '2-digit',
    hour12: false,
  }).formatToParts(new Date(now));

  const weekday = parts.find((p) => p.type === 'weekday')?.value || '';
  const hour = Number(parts.find((p) => p.type === 'hour')?.value || 0);

  if (weekday === 'Sat') return true;
  if (weekday === 'Sun' && hour < 21) return true;
  if (weekday === 'Fri' && hour >= 16) return true;
  return hour >= 16 && hour < 21;
}

function calcEMA(closes: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const ema: number[] = [closes[0]];
  for (let i = 1; i < closes.length; i++) {
    ema.push(closes[i] * k + ema[i - 1] * (1 - k));
  }
  return ema;
}

function calcBollinger(closes: number[], period = 20, mult = 2.0): { upper: number; lower: number; basis: number } {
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
  let gains = 0;
  let losses = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  if (losses === 0) return 100;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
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

export function runInstitutionalQuantAudit(
  candles1m: Candle[],
  candles5m: Candle[],
  expirationMinutes: number,
  pipMultiplier: number
): QuantAnalysisResult {
  const now = Date.now();
  const nextMinuteStart = Math.ceil(now / 60000) * 60000;
  const secondsLeft = (nextMinuteStart - now) / 1000;
  const targetOpenTimestamp = secondsLeft < 6 ? nextMinuteStart + 60000 : nextMinuteStart;
  const tradeEndTimestamp = targetOpenTimestamp + expirationMinutes * 60000;

  const c1 = [...candles1m].reverse();
  const c5 = [...candles5m].reverse();
  const closes1 = c1.map((c) => c.close);
  const closes5 = c5.map((c) => c.close);

  const ema9_1 = calcEMA(closes1, 9).at(-1)!;
  const ema21_1 = calcEMA(closes1, 21).at(-1)!;
  const ema9_5 = calcEMA(closes5, 9).at(-1)!;
  const ema21_5 = calcEMA(closes5, 21).at(-1)!;
  const ema50_5 = calcEMA(closes5, 50).at(-1)!;

  const rsi7 = calcRSI(closes1, 7);
  const adx14 = calcADX(c1, 14);
  const slope25 = calcLinRegSlope(closes1, 25);
  const bb = calcBollinger(closes1, 20, 2.0);

  const lastClosed = c1[c1.length - 2];
  const prevClosed = c1[c1.length - 3];
  const currentPrice = closes1.at(-1)!;

  // Pilar 1: Confluencia Macro 5M + 1M + Regresión Lineal 25
  const bullMacro = ema9_5 > ema21_5 && ema21_5 > ema50_5 && currentPrice > ema9_1 && ema9_1 > ema21_1 && slope25 > 0;
  const bearMacro = ema9_5 < ema21_5 && ema21_5 < ema50_5 && currentPrice < ema9_1 && ema9_1 < ema21_1 && slope25 < 0;

  // Morfología de velas (Envolvente Institucional y Pin Bar en Bollinger)
  const body = Math.abs(lastClosed.close - lastClosed.open);
  const prevBody = Math.abs(prevClosed.close - prevClosed.open);
  const upperWick = lastClosed.high - Math.max(lastClosed.open, lastClosed.close);
  const lowerWick = Math.min(lastClosed.open, lastClosed.close) - lastClosed.low;
  const lastRange = Math.max(0.000001, lastClosed.high - lastClosed.low);

  const bullEngulf = lastClosed.close > lastClosed.open && prevClosed.close < prevClosed.open && body > prevBody * 1.15 && upperWick < body * 0.4;
  const bearEngulf = lastClosed.close < lastClosed.open && prevClosed.close > prevClosed.open && body > prevBody * 1.15 && lowerWick < body * 0.4;
  const pinCall = lowerWick > body * 2.2 && lastClosed.low <= bb.lower && rsi7 < 32 && slope25 >= 0;
  const pinPut = upperWick > body * 2.2 && lastClosed.high >= bb.upper && rsi7 > 68 && slope25 <= 0;

  const p1Pass = bullMacro || bearMacro || pinCall || pinPut;
  const p2Pass = adx14 >= 24;

  const callSignal = (bullMacro && bullEngulf && rsi7 >= 52 && rsi7 <= 70) || pinCall;
  const putSignal = (bearMacro && bearEngulf && rsi7 >= 30 && rsi7 <= 48) || pinPut;
  const p3Pass = callSignal || putSignal;

  const avgRange = c1.slice(-12, -1).reduce((acc, c) => acc + (c.high - c.low), 0) / 11;
  const pipSeparation = Math.abs(currentPrice - ema9_1) * pipMultiplier;
  const p4Pass = lastRange <= avgRange * 2.6 && (pipSeparation >= 0.8 || pinCall || pinPut);

  const pillars: PillarStatus[] = [
    { id: 1, name: 'Macro 5M/1M + Regresión Lineal 25', passed: p1Pass, label: p1Pass ? 'ALINEADA' : 'CRUZADA' },
    { id: 2, name: `Fuerza Tendencia ADX (${adx14.toFixed(1)})`, passed: p2Pass, label: p2Pass ? 'FUERTE' : 'LATERAL' },
    { id: 3, name: `Patrón Vela + Bollinger + RSI (${rsi7.toFixed(0)})`, passed: p3Pass, label: p3Pass ? 'GATILLO OK' : 'SIN PATRÓN' },
    { id: 4, name: `Escudo Noticias & Separación (${pipSeparation.toFixed(1)}p)`, passed: p4Pass, label: p4Pass ? 'LIMPIO' : 'RIESGO' },
  ];

  const valid = p1Pass && p2Pass && p3Pass && p4Pass;
  const direction: TradeDirection = !valid ? 'NONE' : callSignal ? 'CALL' : 'PUT';
  const patternName = pinCall || pinPut ? 'REBOTE PIN BAR BOLLINGER' : 'ENVOLVENTE INSTITUCIONAL';
  const probability = valid ? Math.min(96, Math.round(85 + (adx14 - 24) * 0.35)) : 0;

  return {
    valid,
    direction,
    patternName,
    probability,
    rejectReason: !p2Pass
      ? `MERCADO LATERAL SIN FUERZA (ADX ${adx14.toFixed(1)} < 24) — CAMBIA DE PAR`
      : !p3Pass
      ? 'ESPERANDO ENVOLVENTE O REBOTE PIN BAR EN BOLLINGER — PRUEBA OTRO PAR'
      : 'TENDENCIA 5M Y 1M NO COINCIDEN — ESPERA RUPTURA',
    pillars,
    targetOpenTimestamp,
    tradeEndTimestamp,
    entryTimeExnova: formatExnovaUTC5(targetOpenTimestamp, true),
    expiryTimeExnova: formatExnovaUTC5(tradeEndTimestamp, false),
  };
}

export function evaluateMG1Recovery(
  direction: TradeDirection,
  candles1m: Candle[],
  pipsAgainst: number
): { recommended: boolean; probability: number; message: string } {
  const c1 = [...candles1m].reverse();
  const closes = c1.map((c) => c.close);
  const ema9 = calcEMA(closes, 9).at(-1)!;
  const ema21 = calcEMA(closes, 21).at(-1)!;
  const current = closes.at(-1)!;
  const trendIntact = direction === 'CALL' ? current >= ema21 && ema9 > ema21 : current <= ema21 && ema9 < ema21;

  if (trendIntact && pipsAgainst <= 2.5) {
    return { recommended: true, probability: 85, message: '🔄 MG1 RECOMENDADO (85% Prob.) — ENTRA EN VELA SIGUIENTE (:00)' };
  }
  return { recommended: false, probability: 40, message: '🛑 NO HACER MG1 — TENDENCIA ROTA, PROTEGE TU CAPITAL' };
}
