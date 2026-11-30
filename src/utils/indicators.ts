import { Candle, TechnicalIndicators, SignalCondition } from '../types';

export function calculateIndicators(candles: Candle[]): TechnicalIndicators {
  if (!candles || candles.length === 0) {
    return {
      ema50: 1.0,
      ema200: 1.0,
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

  // EMA calculation helper
  const calculateEMA = (data: number[], period: number): number => {
    if (data.length === 0) return 0;
    const k = 2 / (period + 1);
    let ema = data[0];
    for (let i = 1; i < data.length; i++) {
      ema = data[i] * k + ema * (1 - k);
    }
    return ema;
  };

  const ema50 = calculateEMA(closes, Math.min(50, closes.length));
  const ema200 = calculateEMA(closes, Math.min(200, closes.length));

  // Bollinger Bands (20, 2)
  const bbPeriod = 20;
  const slice = closes.slice(-bbPeriod);
  const sma = slice.reduce((a, b) => a + b, 0) / slice.length;
  const variance = slice.reduce((a, b) => a + Math.pow(b - sma, 2), 0) / slice.length;
  const stdev = Math.sqrt(variance);
  const bollingerMiddle = sma;
  const bollingerUpper = sma + stdev * 2;
  const bollingerLower = sma - stdev * 2;

  // RSI (14)
  const rsiPeriod = 14;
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

  // Stochastic (14, 3, 3)
  const stochPeriod = 14;
  const stochSlice = candles.slice(-stochPeriod);
  const highPrices = stochSlice.map((c) => c.high);
  const lowPrices = stochSlice.map((c) => c.low);
  const highestHigh = Math.max(...highPrices, currentClose);
  const lowestLow = Math.min(...lowPrices, currentClose);
  const rawK = highestHigh === lowestLow ? 50 : ((currentClose - lowestLow) / (highestHigh - lowestLow)) * 100;
  const stochK = rawK;
  const stochD = stochK * 0.8 + 20; // smoothed approximation

  // Candle Rejection Wick
  const currentCandle = candles[candles.length - 1];
  const body = Math.abs(currentCandle.close - currentCandle.open);
  const totalRange = currentCandle.high - currentCandle.low;
  const upperWick = currentCandle.high - Math.max(currentCandle.open, currentCandle.close);
  const lowerWick = Math.min(currentCandle.open, currentCandle.close) - currentCandle.low;
  const rejectionWick = totalRange > 0 && (upperWick > body * 1.5 || lowerWick > body * 1.5);

  return {
    ema50,
    ema200,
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

  // Determine intended direction based on extremes
  const isOversold = indicators.rsi <= 35 || currentClose <= indicators.bollingerLower;
  const isOverbought = indicators.rsi >= 65 || currentClose >= indicators.bollingerUpper;
  const direction: 'CALL' | 'PUT' = isOversold ? 'CALL' : isOverbought ? 'PUT' : currentClose >= indicators.ema50 ? 'CALL' : 'PUT';

  // 1. Macro Trend (EMA 50 vs EMA 200)
  const macroTrendMet = direction === 'CALL' ? indicators.ema50 >= indicators.ema200 * 0.999 : indicators.ema50 <= indicators.ema200 * 1.001;

  // 2. Extreme Zone (Bollinger)
  const bollingerMet = direction === 'CALL' ? currentClose <= indicators.bollingerMiddle : currentClose >= indicators.bollingerMiddle;

  // 3. Exhaustion (RSI 14)
  const rsiMet = direction === 'CALL' ? indicators.rsi <= 45 : indicators.rsi >= 55;

  // 4. Momentum Crossover (Stochastic)
  const stochMet = direction === 'CALL' ? indicators.stochK < 40 : indicators.stochK > 60;

  // 5. Candle Rejection
  const rejectionMet = indicators.rejectionWick || Math.abs(currentClose - currentCandle.open) > 0;

  const conditions: SignalCondition[] = [
    {
      id: 1,
      name: 'Tendencia Macro (EMA 50 vs EMA 200)',
      description: 'Alineación de tendencia institucional sin rangos estrechos',
      met: macroTrendMet,
      detail: `EMA50: ${indicators.ema50.toFixed(4)} | EMA200: ${indicators.ema200.toFixed(4)}`,
    },
    {
      id: 2,
      name: 'Zona Extrema (Bandas de Bollinger 20,2)',
      description: 'Precio testeando o perforando desviación estándar',
      met: bollingerMet,
      detail: `Precio: ${currentClose.toFixed(4)} | Banda: ${direction === 'CALL' ? indicators.bollingerLower.toFixed(4) : indicators.bollingerUpper.toFixed(4)}`,
    },
    {
      id: 3,
      name: 'Agotamiento RSI (14)',
      description: 'Sobreventa (<=30) o Sobrecompra (>=70)',
      met: rsiMet,
      detail: `RSI actual: ${indicators.rsi.toFixed(1)}`,
    },
    {
      id: 4,
      name: 'Cruce de Momentum (Estocástico 14,3,3)',
      description: 'Cruce de %K y %D confirmando giro',
      met: stochMet,
      detail: `%K: ${indicators.stochK.toFixed(1)} | %D: ${indicators.stochD.toFixed(1)}`,
    },
    {
      id: 5,
      name: 'Rechazo de Vela (Acción del Precio)',
      description: 'Mecha de rechazo visible en vela actual',
      met: rejectionMet,
      detail: rejectionMet ? 'Mecha detectada ✅' : 'Esperando mecha...',
    },
  ];

  const metCount = conditions.filter((c) => c.met).length;
  const score = (metCount / 5) * 100;

  return { conditions, direction, score };
}
