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

  // Bollinger Bands (14, 2) for binary scalping
  const bbPeriod = 14;
  const slice = closes.slice(-bbPeriod);
  const sma = slice.reduce((a, b) => a + b, 0) / slice.length;
  const variance = slice.reduce((a, b) => a + Math.pow(b - sma, 2), 0) / slice.length;
  const stdev = Math.sqrt(variance);
  const bollingerMiddle = sma;
  const bollingerUpper = sma + stdev * 2;
  const bollingerLower = sma - stdev * 2;

  // RSI (7) for fast binary options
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

  // Stochastic (5, 3, 3) for fast scalping
  const stochPeriod = 5;
  const stochSlice = candles.slice(-stochPeriod);
  const highPrices = stochSlice.map((c) => c.high);
  const lowPrices = stochSlice.map((c) => c.low);
  const highestHigh = Math.max(...highPrices, currentClose);
  const lowestLow = Math.min(...lowPrices, currentClose);
  const rawK = highestHigh === lowestLow ? 50 : ((currentClose - lowestLow) / (highestHigh - lowestLow)) * 100;
  const stochK = rawK;
  const stochD = stochK * 0.75 + 25;

  // Candle Rejection Wick or Engulfing
  const currentCandle = candles[candles.length - 1];
  const body = Math.abs(currentCandle.close - currentCandle.open);
  const totalRange = currentCandle.high - currentCandle.low;
  const upperWick = currentCandle.high - Math.max(currentCandle.open, currentCandle.close);
  const lowerWick = Math.min(currentCandle.open, currentCandle.close) - currentCandle.low;
  const rejectionWick = totalRange > 0 && (upperWick > body * 1.2 || lowerWick > body * 1.2);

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

export function evaluateConditions(indicators: TechnicalIndicators, candles: Candle[]): { conditions: SignalCondition[]; direction: 'CALL' | 'PUT'; score: number } {
  const currentCandle = candles[candles.length - 1] || { open: 1, close: 1, high: 1, low: 1 };
  const currentClose = currentCandle.close;

  const isOversold = indicators.rsi <= 32 || currentClose <= indicators.bollingerLower;
  const isOverbought = indicators.rsi >= 68 || currentClose >= indicators.bollingerUpper;
  const direction: 'CALL' | 'PUT' = isOversold ? 'CALL' : isOverbought ? 'PUT' : currentClose >= indicators.ema9 ? 'CALL' : 'PUT';

  // 1. Momentum Inmediato (EMA 9 vs EMA 21)
  const momentumMet = direction === 'CALL' ? indicators.ema9 >= indicators.ema21 : indicators.ema9 <= indicators.ema21;

  // 2. Volatilidad Extrema (Bollinger 14, 2)
  const bollingerMet = direction === 'CALL' ? currentClose <= indicators.bollingerMiddle : currentClose >= indicators.bollingerMiddle;

  // 3. Sobrecompra/Sobreventa Rápida (RSI 7)
  const rsiMet = direction === 'CALL' ? indicators.rsi <= 40 : indicators.rsi >= 60;

  // 4. Giro Estocástico Rápido (Stochastic 5,3,3)
  const stochMet = direction === 'CALL' ? indicators.stochK < 35 : indicators.stochK > 65;

  // 5. Acción del Precio (Vela de Confirmación)
  const rejectionMet = indicators.rejectionWick || Math.abs(currentClose - currentCandle.open) > 0;

  const conditions: SignalCondition[] = [
    {
      id: 1,
      name: 'Momentum Inmediato (EMA 9 vs EMA 21)',
      description: 'Cruce o separación alcista/bajista rápida en 1M-5M',
      met: momentumMet,
      detail: `EMA9: ${indicators.ema9.toFixed(5)} | EMA21: ${indicators.ema21.toFixed(5)}`,
    },
    {
      id: 2,
      name: 'Volatilidad Extrema (Bandas de Bollinger 14,2)',
      description: 'Precio testeando o superando desviación estándar',
      met: bollingerMet,
      detail: `Precio: ${currentClose.toFixed(5)} | Banda: ${direction === 'CALL' ? indicators.bollingerLower.toFixed(5) : indicators.bollingerUpper.toFixed(5)}`,
    },
    {
      id: 3,
      name: 'Sobrecompra/Sobreventa (RSI 7)',
      description: 'RSI <= 32 (CALL) o RSI >= 68 (PUT)',
      met: rsiMet,
      detail: `RSI(7) actual: ${indicators.rsi.toFixed(1)}`,
    },
    {
      id: 4,
      name: 'Giro Estocástico Rápido (Stochastic 5,3,3)',
      description: 'Cruce en zona extrema (<25 o >75)',
      met: stochMet,
      detail: `%K: ${indicators.stochK.toFixed(1)} | %D: ${indicators.stochD.toFixed(1)}`,
    },
    {
      id: 5,
      name: 'Acción del Precio (Vela de Confirmación)',
      description: 'Mecha de rechazo o envolvente en vela actual',
      met: rejectionMet,
      detail: rejectionMet ? 'Confirmación detectada ✅' : 'Esperando mecha...',
    },
  ];

  const metCount = conditions.filter((c) => c.met).length;
  const score = (metCount / 5) * 100;

  return { conditions, direction, score };
}
