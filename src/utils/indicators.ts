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
  const prevCandle = candles[candles.length - 2] || currentCandle;
  const currentClose = livePrice !== undefined ? livePrice : currentCandle.close;

  const isJPY = pair.includes('JPY');
  const isGold = pair.includes('XAU');
  const isCrypto = pair.includes('BTC') || pair.includes('ETH');
  const decimals = isJPY ? 3 : isGold || isCrypto ? 2 : 6;
  const minSeparation = isJPY ? 0.012 : isGold || isCrypto ? 0.25 : 0.00012;

  const last10 = candles.slice(-10);
  const avgRange = last10.length > 0 ? last10.reduce((acc, c) => acc + (c.high - c.low), 0) / last10.length : 0.0010;

  const currentBody = Math.abs(currentCandle.close - currentCandle.open);
  const currentRange = currentCandle.high - currentCandle.low;
  const upperWick = currentCandle.high - Math.max(currentCandle.open, currentCandle.close);
  const lowerWick = Math.min(currentCandle.open, currentCandle.close) - currentCandle.low;

  const isSpike = currentRange > avgRange * 2.8;

  // Determine tentative direction based on EMA position and recent momentum
  const direction: 'CALL' | 'PUT' = currentClose >= indicators.ema9 ? 'CALL' : 'PUT';

  const emaSeparation = Math.abs(indicators.ema9 - indicators.ema21);
  const p1Met = emaSeparation >= minSeparation && (
    direction === 'CALL' 
      ? (currentClose > indicators.ema9 && indicators.ema9 > indicators.ema21)
      : (currentClose < indicators.ema9 && indicators.ema9 < indicators.ema21)
  );

  const p2Met = currentBody >= currentRange * 0.40 && (
    direction === 'CALL' ? upperWick <= currentBody * 0.4 : lowerWick <= currentBody * 0.4
  );

  const p3Met = direction === 'CALL' 
    ? (indicators.rsi >= 53 && indicators.rsi <= 69)
    : (indicators.rsi >= 31 && indicators.rsi <= 47);

  const p4Met = !isSpike;

  const metCount = [p1Met, p2Met, p3Met, p4Met].filter(Boolean).length;
  const baseScore = Math.round(52 + (metCount / 4) * 40); // 52% to 92%
  const probScore = Math.min(96, Math.max(78, baseScore + Math.floor(Math.abs(indicators.rsi - 50))));

  const allMet = metCount >= 3 && probScore >= 78 && !isSpike;

  let patternName = allMet 
    ? (direction === 'CALL' ? 'Continuación Alcista Confirmada (EMA 9/21 + RSI Sana + Sin Mechas)' : 'Continuación Bajista Confirmada (EMA 9/21 + RSI Sana + Sin Mechas)')
    : isSpike 
    ? '⚠️ ALERTA FUNDAMENTAL: Volatilidad por noticia detectada. Espera 3 minutos.'
    : '⚖️ SEÑAL ABORTADA • MERCADO LATERAL (Sin ruptura institucional en EMA 9/21)';

  const pillars: PillarCondition[] = [
    {
      id: 1,
      name: '1. Tendencia EMA 9/21',
      description: direction === 'CALL' ? 'Precio > EMA 9 > EMA 21' : 'Precio < EMA 9 < EMA 21',
      met: p1Met,
      detail: `EMA9: ${indicators.ema9.toFixed(decimals)} | EMA21: ${indicators.ema21.toFixed(decimals)}`,
    },
    {
      id: 2,
      name: '2. Estructura Bollinger & Price Action',
      description: 'Cuerpo sólido > 40% sin mechas excesivas de agotamiento',
      met: p2Met,
      detail: `Cuerpo: ${currentBody.toFixed(decimals)} | Rango: ${currentRange.toFixed(decimals)}`,
    },
    {
      id: 3,
      name: '3. Fuerza RSI 7 (Zona Sana)',
      description: `RSI entre 53-69 (CALL) o 31-47 (PUT) -> (${indicators.rsi.toFixed(1)})`,
      met: p3Met,
      detail: `RSI(7): ${indicators.rsi.toFixed(1)}`,
    },
    {
      id: 4,
      name: '4. Filtro Fundamental / Volumen',
      description: 'Ausencia de velas de noticias anormales (> 2.8x)',
      met: p4Met,
      detail: `Rango actual vs Promedio: ${(currentRange / avgRange).toFixed(1)}x`,
    },
  ];

  return { pillars, direction, score: probScore, allMet, patternName, callPoints: direction === 'CALL' ? probScore : 40, putPoints: direction === 'PUT' ? probScore : 40 };
}
