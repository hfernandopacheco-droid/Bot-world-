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
): { pillars: PillarCondition[]; direction: 'CALL' | 'PUT'; score: number; allMet: boolean; patternName: string; callPoints: number; putPoints: number } {
  const currentCandle = candles[candles.length - 1] || { open: 1, close: 1, high: 1, low: 1 };
  const currentClose = livePrice !== undefined ? livePrice : currentCandle.close;

  const isJPY = pair.includes('JPY');
  const isGold = pair.includes('XAU');
  const isCrypto = pair.includes('BTC') || pair.includes('ETH');
  const decimals = isJPY ? 3 : isGold || isCrypto ? 2 : 6;

  let puntosCall = 0;
  let puntosPut = 0;

  // Variable 1: EMA Alignment
  const c1_call = currentClose > indicators.ema9 && indicators.ema9 > indicators.ema21;
  const c1_put = currentClose < indicators.ema9 && indicators.ema9 < indicators.ema21;
  if (c1_call) {
    puntosCall += 30;
    if (indicators.ema21 > indicators.ema50) puntosCall += 5;
  }
  if (c1_put) {
    puntosPut += 30;
    if (indicators.ema21 < indicators.ema50) puntosPut += 5;
  }

  // Variable 2: Bollinger Structure
  const c2_call = currentClose >= indicators.bollingerMiddle && currentClose <= indicators.bollingerUpper * 1.002;
  const c2_put = currentClose <= indicators.bollingerMiddle && currentClose >= indicators.bollingerLower * 0.998;
  if (c2_call) puntosCall += 25;
  if (c2_put) puntosPut += 25;

  // Variable 3: Momentum (RSI 7)
  const c3_call = (indicators.rsi >= 52 && indicators.rsi <= 72) || indicators.rsi < 30;
  const c3_put = (indicators.rsi >= 28 && indicators.rsi <= 48) || indicators.rsi > 70;
  if (c3_call) puntosCall += 25;
  if (c3_put) puntosPut += 25;

  // Variable 4: Price Action
  const totalRange = currentCandle.high - currentCandle.low;
  const body = Math.abs(currentCandle.close - currentCandle.open);
  const lowerWick = Math.min(currentCandle.open, currentCandle.close) - currentCandle.low;
  const upperWick = currentCandle.high - Math.max(currentCandle.open, currentCandle.close);

  const c4_call = currentCandle.close > currentCandle.open || lowerWick > body * 0.4;
  const c4_put = currentCandle.close < currentCandle.open || upperWick > body * 0.4;
  if (c4_call) puntosCall += 20;
  if (c4_put) puntosPut += 20;

  const direction: 'CALL' | 'PUT' = puntosCall >= puntosPut ? 'CALL' : 'PUT';
  const score = direction === 'CALL' ? Math.min(100, puntosCall) : Math.min(100, puntosPut);
  const allMet = score >= 75; // At least 3 of 4 pillars real support

  // Pillar evaluation true state for chosen direction
  const p1 = direction === 'CALL' ? c1_call : c1_put;
  const p2 = direction === 'CALL' ? c2_call : c2_put;
  const p3 = direction === 'CALL' ? c3_call : c3_put;
  const p4 = direction === 'CALL' ? c4_call : c4_put;

  const patternName = direction === 'CALL'
    ? (c4_call && lowerWick > body * 0.4 ? 'Rechazo Inferior + Impulso Alcista' : 'Continuación Institucional EMA 9/21')
    : (c4_put && upperWick > body * 0.4 ? 'Rechazo Superior + Impulso Bajista' : 'Continuación Bajista EMA 9/21');

  const pillars: PillarCondition[] = [
    {
      id: 1,
      name: '1. Alineación Medias (EMA 9/21/50)',
      description: direction === 'CALL' ? 'Close > EMA 9 > EMA 21' : 'Close < EMA 9 < EMA 21',
      met: p1,
      detail: `EMA9: ${indicators.ema9.toFixed(decimals)} | EMA21: ${indicators.ema21.toFixed(decimals)}`,
    },
    {
      id: 2,
      name: '2. Estructura Bollinger (20,2)',
      description: direction === 'CALL' ? 'Precio operando en mitad superior / rebote lower' : 'Precio operando en mitad inferior / rebote upper',
      met: p2,
      detail: `Media BB: ${indicators.bollingerMiddle.toFixed(decimals)}`,
    },
    {
      id: 3,
      name: '3. Momentum (RSI 7)',
      description: direction === 'CALL' ? 'RSI entre 52-72 o salida sobreventa' : 'RSI entre 28-48 o salida sobrecompra',
      met: p3,
      detail: `RSI(7): ${indicators.rsi.toFixed(1)}`,
    },
    {
      id: 4,
      name: '4. Acción del Precio',
      description: patternName,
      met: p4,
      detail: `Cuerpo: ${body.toFixed(decimals)} | Rango: ${totalRange.toFixed(decimals)}`,
    },
  ];

  return { pillars, direction, score, allMet, patternName, callPoints: puntosCall, putPoints: puntosPut };
}
