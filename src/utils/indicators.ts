import { Candle, TechnicalIndicators, PillarCondition, ForexPair } from '../types';

export function calculateIndicators(candles: Candle[]): TechnicalIndicators {
  if (!candles || candles.length === 0) {
    return {
      ema9: 1.0,
      ema21: 1.0,
      ema20: 1.0,
      ema50: 1.0,
      bollingerUpper: 1.0,
      bollingerMiddle: 1.0,
      bollingerLower: 1.0,
      rsi: 50,
      stochK: 50,
      stochD: 50,
      rejectionWick: false,
    };
  }

  const closes = candles.map((c) => c.close);
  const currentClose = closes[closes.length - 1];

  const calculateEMA = (data: number[], period: number): number => {
    if (data.length === 0) return 0;
    const k = 2 / (period + 1);
    let ema = data[0];
    for (let i = 1; i < data.length; i++) {
      ema = data[i] * k + ema * (1 - k);
    }
    return ema;
  };

  const ema9 = calculateEMA(closes, Math.min(9, closes.length));
  const ema21 = calculateEMA(closes, Math.min(21, closes.length));
  const ema20 = calculateEMA(closes, Math.min(20, closes.length));
  const ema50 = calculateEMA(closes, Math.min(50, closes.length));

  // Bollinger Bands (20, 2)
  const bbPeriod = 20;
  const slice = closes.slice(-bbPeriod);
  const sma = slice.reduce((a, b) => a + b, 0) / slice.length;
  const variance = slice.reduce((a, b) => a + Math.pow(b - sma, 2), 0) / slice.length;
  const stdev = Math.sqrt(variance);
  const bollingerMiddle = sma;
  const bollingerUpper = sma + stdev * 2;
  const bollingerLower = sma - stdev * 2;

  // RSI (7)
  const rsiPeriod = 7;
  let gains = 0;
  let losses = 0;
  for (let i = Math.max(1, closes.length - rsiPeriod); i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  const avgGain = gains / rsiPeriod;
  const avgLoss = losses / rsiPeriod;
  const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  const rsi = 100 - 100 / (1 + rs);

  // Stochastic (5, 3, 3)
  const stochPeriod = 5;
  const stochSlice = candles.slice(-stochPeriod);
  const highPrices = stochSlice.map((c) => c.high);
  const lowPrices = stochSlice.map((c) => c.low);
  const highestHigh = Math.max(...highPrices, currentClose);
  const lowestLow = Math.min(...lowPrices, currentClose);
  const rawK = highestHigh === lowestLow ? 50 : ((currentClose - lowestLow) / (highestHigh - lowestLow)) * 100;
  const stochK = rawK;
  const stochD = stochK * 0.75 + 25;

  const currentCandle = candles[candles.length - 1];
  const body = Math.abs(currentCandle.close - currentCandle.open);
  const totalRange = currentCandle.high - currentCandle.low;
  const upperWick = currentCandle.high - Math.max(currentCandle.open, currentCandle.close);
  const lowerWick = Math.min(currentCandle.open, currentCandle.close) - currentCandle.low;
  const rejectionWick = totalRange > 0 && (upperWick > body * 0.3 || lowerWick > body * 0.3);

  return {
    ema9,
    ema21,
    ema20,
    ema50,
    bollingerUpper,
    bollingerMiddle,
    bollingerLower,
    rsi,
    stochK,
    stochD,
    rejectionWick,
  };
}

export function evaluatePillars(
  indicators: TechnicalIndicators,
  candles: Candle[],
  livePrice?: number,
  pair: ForexPair = 'EUR/USD'
): { pillars: PillarCondition[]; direction: 'CALL' | 'PUT'; score: number; allMet: boolean; patternName: string } {
  const currentCandle = candles[candles.length - 1] || { open: 1, close: 1, high: 1, low: 1 };
  const prevCandle = candles[candles.length - 2] || currentCandle;
  const currentClose = livePrice !== undefined ? livePrice : currentCandle.close;

  const isJPY = pair.includes('JPY');
  const isGold = pair.includes('XAU');
  const isCrypto = pair.includes('BTC') || pair.includes('ETH');
  const pipSize = isJPY ? 0.01 : isGold ? 0.10 : isCrypto ? 1.00 : 0.0001;
  const decimals = isJPY ? 3 : isGold || isCrypto ? 2 : 6;

  // Anti-Doji & Sideways Filter
  const recentBodies = candles.slice(-3).map(c => Math.abs(c.close - c.open) / pipSize);
  const avgBodyPips = recentBodies.reduce((a, b) => a + b, 0) / recentBodies.length;
  const isSidewaysOrDoji = avgBodyPips < 1.0 || Math.abs(indicators.ema9 - indicators.ema21) / pipSize < 1.5;

  if (isSidewaysOrDoji) {
    const emptyPillars: PillarCondition[] = [
      { id: 1, name: '1. Estructura EMA 9/21', description: 'Mercado lateral / Doji detectado', met: false, detail: 'Cuerpo promedio < 1 pip' },
      { id: 2, name: '2. Nivel Bollinger / Retroceso', description: 'Sin volatilidad suficiente', met: false, detail: 'EMA plana' },
      { id: 3, name: '3. Fuerza RSI 7', description: 'Neutral', met: false, detail: `RSI: ${indicators.rsi.toFixed(1)}` },
      { id: 4, name: '4. Patrón Acción de Precio', description: 'Sin impulso', met: false, detail: 'Doji / Rango estrecho' },
    ];
    return { pillars: emptyPillars, direction: 'CALL', score: 20, allMet: false, patternName: 'Mercado Lateral / Doji' };
  }

  // Strategy 1: Institutional Continuation (EMA 9 / EMA 21)
  const isBullishTrend = indicators.ema9 > indicators.ema21;
  const dir1: 'CALL' | 'PUT' = isBullishTrend ? 'CALL' : 'PUT';

  let score1 = 0;
  const s1_c1 = isBullishTrend ? indicators.ema9 > indicators.ema21 : indicators.ema9 < indicators.ema21; // +30%
  if (s1_c1) score1 += 30;

  const s1_c2 = (isBullishTrend && indicators.rsi >= 52 && indicators.rsi <= 68) || (!isBullishTrend && indicators.rsi >= 32 && indicators.rsi <= 48); // +30% RSI Trend Zone
  if (s1_c2) score1 += 30;

  const candleBodySize = Math.abs(currentCandle.close - currentCandle.open);
  const candleTotalRange = currentCandle.high - currentCandle.low;
  const s1_c3 = candleTotalRange > 0 && (candleBodySize / candleTotalRange) >= 0.55 && (isBullishTrend ? currentCandle.close > currentCandle.open : currentCandle.close < currentCandle.open); // +40% Decision Candle
  if (s1_c3) score1 += 40;

  // Strategy 2: Exhaustion Reversal + Candle Pattern (Bollinger + Pin Bar / Engulfing)
  const atUpperBB = currentClose >= indicators.bollingerUpper * 0.998;
  const atLowerBB = currentClose <= indicators.bollingerLower * 1.002;
  const dir2: 'CALL' | 'PUT' = atLowerBB ? 'CALL' : atUpperBB ? 'PUT' : isBullishTrend ? 'CALL' : 'PUT';

  let score2 = 0;
  const s2_c1 = atUpperBB || atLowerBB; // +30% Bollinger touch
  if (s2_c1) score2 += 30;

  const s2_c2 = (dir2 === 'CALL' && indicators.rsi < 25) || (dir2 === 'PUT' && indicators.rsi > 75); // +30% Extreme RSI
  if (s2_c2) score2 += 30;

  const upperWick = currentCandle.high - Math.max(currentCandle.open, currentCandle.close);
  const lowerWick = Math.min(currentCandle.open, currentCandle.close) - currentCandle.low;
  const isPinBar = candleTotalRange > 0 && (upperWick > candleTotalRange * 0.45 || lowerWick > candleTotalRange * 0.45);
  const prevBody = Math.abs(prevCandle.close - prevCandle.open);
  const isEngulfing = candleBodySize > prevBody * 1.1;

  const s2_c3 = isPinBar || isEngulfing; // +40% Rejection / Engulfing
  if (s2_c3) score2 += 40;

  const useStrategy2 = score2 > score1;
  const finalScore = useStrategy2 ? score2 : score1;
  const direction = useStrategy2 ? dir2 : dir1;

  let patternName = useStrategy2
    ? (isPinBar ? 'Rechazo Pin Bar en Banda Bollinger' : 'Patrón Envolvente de Reversión')
    : 'Pullback EMA 9 en Tendencia Institucional';

  const allMet = finalScore >= 82;

  const pillars: PillarCondition[] = [
    {
      id: 1,
      name: '1. Estructura EMA 9/21',
      description: direction === 'CALL' ? 'Pendiente EMA 9 > EMA 21 (Alcista)' : 'Pendiente EMA 9 < EMA 21 (Bajista)',
      met: useStrategy2 ? s2_c1 : s1_c1,
      detail: `EMA9: ${indicators.ema9.toFixed(decimals)} | EMA21: ${indicators.ema21.toFixed(decimals)}`,
    },
    {
      id: 2,
      name: '2. Nivel Bollinger / Retroceso',
      description: useStrategy2 ? 'Testeo confirmado en Banda Bollinger (20,2)' : 'Estructura a favor de tendencia',
      met: useStrategy2 ? s2_c2 : s1_c2,
      detail: `RSI(7): ${indicators.rsi.toFixed(1)}`,
    },
    {
      id: 3,
      name: '3. Fuerza RSI 7',
      description: useStrategy2 ? 'RSI en zonas extremas de reversión (>75 o <25)' : 'RSI en zona de impulso óptimo (52-68 / 32-48)',
      met: useStrategy2 ? s2_c2 : s1_c2,
      detail: `RSI: ${indicators.rsi.toFixed(1)}`,
    },
    {
      id: 4,
      name: '4. Patrón Acción de Precio',
      description: patternName,
      met: useStrategy2 ? s2_c3 : s1_c3,
      detail: `Cuerpo: ${candleBodySize.toFixed(decimals)} | Rango: ${candleTotalRange.toFixed(decimals)}`,
    },
  ];

  return { pillars, direction, score: finalScore, allMet, patternName };
}
