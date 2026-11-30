export type ForexPair = 'EUR/USD' | 'GBP/USD' | 'USD/JPY' | 'EUR/JPY' | 'AUD/USD' | 'USD/CAD' | 'EUR/GBP' | 'GBP/JPY' | 'XAU/USD' | 'BTC/USD' | 'ETH/USD';

export type Timeframe = '1M' | '2M' | '5M' | '10M';

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface TechnicalIndicators {
  ema20: number;
  ema50: number;
  ema9: number;
  ema21: number;
  bollingerUpper: number;
  bollingerMiddle: number;
  bollingerLower: number;
  rsi: number;
  stochK: number;
  stochD: number;
  rejectionWick: boolean;
}

export interface PillarCondition {
  id: number;
  name: string;
  description: string;
  met: boolean;
  detail: string;
}

export type SignalDirection = 'CALL' | 'PUT';

export interface SignalOrder {
  id: string;
  timestamp: number;
  pair: ForexPair;
  timeframe: Timeframe;
  direction: SignalDirection;
  entryPrice: number;
  closePrice?: number;
  status: 'ACTIVE' | 'WON_G0' | 'WON_G1' | 'LOST';
  recommendation?: string;
  remainingSeconds: number;
  totalSeconds: number;
}

export interface HistoryRecord {
  id: string;
  time: string;
  pair: ForexPair;
  timeframe: Timeframe;
  direction: SignalDirection;
  entryPrice: number;
  closePrice: number;
  result: 'GANADA G0' | 'GANADA G1' | 'PERDIDA';
  recommendation: string;
}

export interface BacktestDay {
  date: string;
  signals: number;
  wins: number;
  losses: number;
  winrate: number;
  profitFactor: number;
}
