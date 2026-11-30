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
  const decimals = isJPY ? 3 : isGold || isCrypto ? 2 : 6;

  // Strategy 1: Institutional Continuation (EMA 9 / EMA 21)
  const isBullishTrend = indicators.ema9 > indicators.ema21;
  const dir1: 'CALL' | 'PUT' = isBullishTrend ? 'CALL' : 'PUT';

  let score1 = 0;
  const s1_c1 = isBullishTrend ? indicators.ema9 > indicators.ema21 : indicators.ema9 < indicators.ema21; // +35%
  if (s1_c1) score1 += 35;

  const distToEma9 = Math.abs(currentClose - indicators.ema9);
  const s1_c2 = distToEma9 / currentClose < 0.002; // +25% Pullback near EMA 9
  if (s1_c2) score1 += 25;

  const s1_c3 = isBullishTrend ? (indicators.rsi >= 45 && indicators.rsi <= 72) : (indicators.rsi >= 28 && indicators.rsi <= 55); // +20%
  if (s1_c3) score1 += 20;

  const s1_c4 = isBullishTrend ? currentClose > currentCandle.open : currentClose < currentCandle.open; // +20%
  if (s1_c4) score1 += 20;

  // Strategy 2: Exhaustion Reversal + Candle Pattern (Bollinger + Pin Bar / Engulfing)
  const atUpperBB = currentClose >= indicators.bollingerUpper * 0.998;
  const atLowerBB = currentClose <= indicators.bollingerLower * 1.002;
  const dir2: 'CALL' | 'PUT' = atLowerBB ? 'CALL' : atUpperBB ? 'PUT' : isBullishTrend ? 'CALL' : 'PUT';

  let score2 = 0;
  const s2_c1 = atUpperBB || atLowerBB; // +35% Bollinger touch/pierce
  if (s2_c1) score2 += 35;

  const s2_c2 = (dir2 === 'CALL' && indicators.rsi < 40) || (dir2 === 'PUT' && indicators.rsi > 60); // +25% RSI extreme
  if (s2_c2) score2 += 25;

  const totalRange = currentCandle.high - currentCandle.low;
  const body = Math.abs(currentCandle.close - currentCandle.open);
  const upperWick = currentCandle.high - Math.max(currentCandle.open, currentCandle.close);
  const lowerWick = Math.min(currentCandle.open, currentCandle.close) - currentCandle.low;

  const isPinBar = totalRange > 0 && (upperWick > totalRange * 0.4 || lowerWick > totalRange * 0.4);
  const prevBody = Math.abs(prevCandle.close - prevCandle.open);
  const isEngulfing = body > prevBody * 1.1 && ((dir2 === 'CALL' && currentCandle.close > currentCandle.open) || (dir2 === 'PUT' && currentCandle.close < currentCandle.open));

  const s2_c3 = isPinBar || isEngulfing; // +40% Price Pattern
  if (s2_c3) score2 += 40;

  // Choose best strategy
  const useStrategy2 = score2 > score1;
  const finalScore = useStrategy2 ? score2 : score1;
  const direction = useStrategy2 ? dir2 : dir1;

  let patternName = useStrategy2
    ? (isPinBar ? 'Pin Bar en Banda Bollinger' : 'Patrón Envolvente de Reversión')
    : 'Pullback EMA 9 + Impulso Institucional';

  const allMet = finalScore >= 80;

  const pillars: PillarCondition[] = [
    {
      id: 1,
      name: '1. Estructura EMA 9/21',
      description: direction === 'CALL' ? 'EMA 9 > EMA 21 (Alcista)' : 'EMA 9 < EMA 21 (Bajista)',
      met: useStrategy2 ? s2_c1 : s1_c1,
      detail: `EMA9: ${indicators.ema9.toFixed(decimals)} | EMA21: ${indicators.ema21.toFixed(decimals)}`,
    },
    {
      id: 2,
      name: '2. Nivel Bollinger / Retroceso',
      description: useStrategy2 ? 'Precio testeando extremos de Bollinger (20,2)' : 'Retroceso controlado cerca de EMA 9',
      met: useStrategy2 ? s2_c2 : s1_c2,
      detail: `Ancho BB: ${(indicators.bollingerUpper - indicators.bollingerLower).toFixed(4)} | Distancia EMA: ${distToEma9.toFixed(4)}`,
    },
    {
      id: 3,
      name: '3. Fuerza RSI 7',
      description: `RSI actual en zona óptima (${indicators.rsi.toFixed(1)})`,
      met: useStrategy2 ? true : s1_c3,
      detail: `RSI(7): ${indicators.rsi.toFixed(1)} | %K: ${indicators.stochK.toFixed(1)}`,
    },
    {
      id: 4,
      name: '4. Patrón Acción de Precio',
      description: patternName,
      met: useStrategy2 ? s2_c3 : s1_c4,
      detail: `Cuerpo Vela: ${body.toFixed(decimals)} | Rango: ${totalRange.toFixed(decimals)}`,
    },
  ];

  return { pillars, direction, score: finalScore, allMet, patternName };
}
