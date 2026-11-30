import { Candle, TechnicalIndicators, PillarCondition } from '../types';

export function calculateIndicators(candles: Candle[]): TechnicalIndicators {
  if (!candles || candles.length === 0) {
    return {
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

export function evaluatePillars(indicators: TechnicalIndicators, candles: Candle[], livePrice?: number): { pillars: PillarCondition[]; direction: 'CALL' | 'PUT'; score: number; allMet: boolean } {
  const currentCandle = candles[candles.length - 1] || { open: 1, close: 1, high: 1, low: 1 };
  const currentClose = livePrice !== undefined ? livePrice : currentCandle.close;

  // Determine direction based on EMA 20 vs 50
  const direction: 'CALL' | 'PUT' = indicators.ema20 >= indicators.ema50 ? 'CALL' : 'PUT';

  // Pillar 1: Trend (EMA 20 vs EMA 50)
  const p1 = direction === 'CALL' ? indicators.ema20 >= indicators.ema50 : indicators.ema20 <= indicators.ema50;

  // Pillar 2: Value Zone (Bollinger 20,2 + EMA 20) - without extreme puncture of opposite band
  const p2 = direction === 'CALL'
    ? currentClose >= indicators.bollingerLower && currentClose <= indicators.bollingerUpper * 1.002
    : currentClose <= indicators.bollingerUpper && currentClose >= indicators.bollingerLower * 0.998;

  // Pillar 3: Momentum RSI 7 + Stochastic 5,3,3
  const p3 = direction === 'CALL'
    ? indicators.rsi >= 48 && indicators.rsi <= 72 && indicators.stochK >= indicators.stochD - 3
    : indicators.rsi >= 28 && indicators.rsi <= 52 && indicators.stochK <= indicators.stochD + 3;

  // Pillar 4: Trigger Candle (Price Action)
  const p4 = direction === 'CALL'
    ? currentClose >= currentCandle.open * 0.9998
    : currentClose <= currentCandle.open * 1.0002;

  const pillars: PillarCondition[] = [
    {
      id: 1,
      name: 'Pilar 1 — Tendencia EMA 20/50',
      description: direction === 'CALL' ? 'EMA 20 >= EMA 50 (Alcista)' : 'EMA 20 <= EMA 50 (Bajista)',
      met: p1,
      detail: `EMA20: ${indicators.ema20.toFixed(5)} | EMA50: ${indicators.ema50.toFixed(5)}`,
    },
    {
      id: 2,
      name: 'Pilar 2 — Zona de Valor (Bollinger)',
      description: 'Precio operando a favor de EMA 20 sin perforación extrema',
      met: p2,
      detail: `Precio: ${currentClose.toFixed(5)} | Banda Media: ${indicators.bollingerMiddle.toFixed(5)}`,
    },
    {
      id: 3,
      name: 'Pilar 3 — Momentum RSI 7 + Estocástico',
      description: direction === 'CALL' ? 'RSI 48-72 y %K >= %D' : 'RSI 28-52 y %K <= %D',
      met: p3,
      detail: `RSI: ${indicators.rsi.toFixed(1)} | %K: ${indicators.stochK.toFixed(1)} | %D: ${indicators.stochD.toFixed(1)}`,
    },
    {
      id: 4,
      name: 'Pilar 4 — Vela Gatillo (Acción Precio)',
      description: direction === 'CALL' ? 'Precio actual > Apertura de vela' : 'Precio actual < Apertura de vela',
      met: p4,
      detail: `Apertura: ${currentCandle.open.toFixed(5)} | Actual: ${currentClose.toFixed(5)}`,
    },
  ];

  const metCount = pillars.filter((p) => p.met).length;
  const score = (metCount / 4) * 100;
  const allMet = metCount === 4;

  return { pillars, direction, score, allMet };
}
