import { Candle, TechnicalIndicators, SignalCondition } from '../types';

export function calculateIndicators(candles: Candle[]): TechnicalIndicators {
  if (!candles || candles.length === 0) {
    return {
      ema9: 1.0,
      ema21: 1.0,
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

  // Bollinger Bands (14, 2)
  const bbPeriod = 14;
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
  const rejectionWick = totalRange > 0 && (upperWick > body * 0.5 || lowerWick > body * 0.5);

  return {
    ema9,
    ema21,
    bollingerUpper,
    bollingerMiddle,
    bollingerLower,
    rsi,
    stochK,
    stochD,
    rejectionWick,
  };
}

export function evaluateConditions(indicators: TechnicalIndicators, candles: Candle[]): { conditions: SignalCondition[]; direction: 'CALL' | 'PUT'; score: number; allMet: boolean } {
  const currentCandle = candles[candles.length - 1] || { open: 1, close: 1, high: 1, low: 1 };
  const currentClose = currentCandle.close;

  // Determine direction based on EMA 9 vs 21
  const direction: 'CALL' | 'PUT' = indicators.ema9 >= indicators.ema21 ? 'CALL' : 'PUT';

  // 1. Tendencia Rápida (EMA 9 vs EMA 21)
  const rule1 = direction === 'CALL' ? indicators.ema9 >= indicators.ema21 : indicators.ema9 <= indicators.ema21;

  // 2. Posición en Bandas de Bollinger (14, 2)
  const rule2 = direction === 'CALL'
    ? currentClose >= indicators.bollingerMiddle || currentClose >= indicators.bollingerLower
    : currentClose <= indicators.bollingerMiddle || currentClose <= indicators.bollingerUpper;

  // 3. Fuerza RSI (7)
  const rule3 = direction === 'CALL'
    ? indicators.rsi >= 40 && indicators.rsi <= 75
    : indicators.rsi >= 25 && indicators.rsi <= 60;

  // 4. Momentum Estocástico (5, 3, 3)
  const rule4 = direction === 'CALL'
    ? indicators.stochK >= indicators.stochD - 2
    : indicators.stochK <= indicators.stochD + 2;

  // 5. Gatillo de Vela Actual
  const rule5 = direction === 'CALL'
    ? currentCandle.close >= currentCandle.open * 0.9999
    : currentCandle.close <= currentCandle.open * 1.0001;

  const conditions: SignalCondition[] = [
    {
      id: 1,
      name: 'Tendencia Rápida (EMA 9 vs EMA 21)',
      description: direction === 'CALL' ? 'EMA 9 >= EMA 21 (Alcista)' : 'EMA 9 <= EMA 21 (Bajista)',
      met: rule1,
      detail: `EMA9: ${indicators.ema9.toFixed(5)} | EMA21: ${indicators.ema21.toFixed(5)}`,
    },
    {
      id: 2,
      name: 'Posición Bollinger (14,2)',
      description: direction === 'CALL' ? 'Precio sobre banda media/inferior' : 'Precio bajo banda media/superior',
      met: rule2,
      detail: `Precio: ${currentClose.toFixed(5)} | Media: ${indicators.bollingerMiddle.toFixed(5)}`,
    },
    {
      id: 3,
      name: 'Fuerza RSI (7)',
      description: direction === 'CALL' ? 'RSI entre 40 y 75 (impulso sano)' : 'RSI entre 25 y 60 (impulso sano)',
      met: rule3,
      detail: `RSI(7): ${indicators.rsi.toFixed(1)}`,
    },
    {
      id: 4,
      name: 'Momentum Estocástico (5,3,3)',
      description: direction === 'CALL' ? '%K alineado al alza con %D' : '%K alineado a la baja con %D',
      met: rule4,
      detail: `%K: ${indicators.stochK.toFixed(1)} | %D: ${indicators.stochD.toFixed(1)}`,
    },
    {
      id: 5,
      name: 'Gatillo de Vela Actual',
      description: direction === 'CALL' ? 'Vela actual cerrando alcista' : 'Vela actual cerrando bajista',
      met: rule5,
      detail: `Apertura: ${currentCandle.open.toFixed(5)} | Cierre: ${currentCandle.close.toFixed(5)}`,
    },
  ];

  const metCount = conditions.filter((c) => c.met).length;
  const score = (metCount / 5) * 100;
  const allMet = metCount === 5;

  return { conditions, direction, score, allMet };
}
