import React, { useEffect, useState } from 'react';
import { ForexPair, Timeframe, SignalOrder } from '../types';
import { Wifi, Clock, ChevronDown } from 'lucide-react';

interface ChartPanelProps {
  candles: any[];
  pair: ForexPair;
  timeframe: Timeframe;
  activeOrder: SignalOrder | null;
  currentPrice: number;
}

export const ChartPanel: React.FC<ChartPanelProps> = ({ pair, timeframe, activeOrder, currentPrice }) => {
  const [candleTimer, setCandleTimer] = useState<string>('00:00s');
  const [isClosingSoon, setIsClosingSoon] = useState<boolean>(false);
  const [selectedTz, setSelectedTz] = useState<string>('America/Bogota');

  const isJPY = pair.includes('JPY');
  const isGold = pair.includes('XAU');
  const isCrypto = pair.includes('BTC') || pair.includes('ETH');
  const decimals = isJPY ? 3 : isGold || isCrypto ? 2 : 6;

  // Candle close timer (1 minute or 5 minute countdown)
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      const seconds = now.getSeconds();
      const tfMinutes = timeframe === '5M' || timeframe === '10M' ? 5 : 1;
      const currentMinute = now.getMinutes();
      const remainingSeconds = (tfMinutes - (currentMinute % tfMinutes)) * 60 - seconds - 1;
      const safeRem = Math.max(0, remainingSeconds);
      const mins = Math.floor(safeRem / 60);
      const secs = safeRem % 60;
      const formatted = `${mins > 0 ? `0${mins}:` : '00:'}${secs < 10 ? '0' : ''}${secs}s`;
      setCandleTimer(formatted);
      setIsClosingSoon(safeRem <= 5);
    }, 1000);
    return () => clearInterval(timer);
  }, [timeframe]);

  // Embed TradingView Advanced Widget with clean configuration (locale "en", hide_legend true)
  useEffect(() => {
    const containerId = 'tradingview_widget_container';
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = '';

    const tvSymbol = 
      pair === 'EUR/USD' ? 'OANDA:EURUSD' :
      pair === 'GBP/USD' ? 'OANDA:GBPUSD' :
      pair === 'USD/JPY' ? 'OANDA:USDJPY' :
      pair === 'EUR/JPY' ? 'OANDA:EURJPY' :
      pair === 'AUD/USD' ? 'OANDA:AUDUSD' :
      pair === 'USD/CAD' ? 'OANDA:USDCAD' :
      pair === 'EUR/GBP' ? 'OANDA:EURGBP' :
      pair === 'GBP/JPY' ? 'OANDA:GBPJPY' :
      pair === 'XAU/USD' ? 'OANDA:XAUUSD' :
      pair === 'BTC/USD' ? 'BINANCE:BTCUSDT' :
      pair === 'ETH/USD' ? 'BINANCE:ETHUSDT' : `OANDA:${(pair as string).replace('/', '')}`;

    const tvInterval = timeframe === '1M' || timeframe === '2M' ? '1' : '5';

    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/tv.js';
    script.async = true;
    script.onload = () => {
      if ((window as any).TradingView) {
        new (window as any).TradingView.widget({
          autosize: true,
          symbol: tvSymbol,
          interval: tvInterval,
          timezone: selectedTz,
          theme: 'dark',
          style: '1',
          locale: 'en',
          toolbar_bg: '#131722',
          enable_publishing: false,
          hide_top_toolbar: false,
          hide_legend: true,
          save_image: false,
          container_id: containerId,
          studies: [
            'Moving Average@tv-basicstudies',
            'Moving Average@tv-basicstudies',
            'BollingerBands@tv-basicstudies'
          ]
        });
      }
    };
    document.head.appendChild(script);

    return () => {
      script.remove();
    };
  }, [pair, timeframe, selectedTz]);

  return (
    <div className="flex-1 bg-[#131722] border border-[#1E222D] rounded-xl flex flex-col overflow-hidden shadow-2xl min-h-[520px] lg:min-h-[620px]">
      {/* Chart Header Bar with Timezone Selector */}
      <div className="flex flex-wrap items-center justify-between px-4 py-3 bg-[#0B0E14] border-b border-[#1E222D] gap-3">
        <div className="flex items-center gap-3">
          <span className="font-mono font-bold text-white text-base tracking-wider">{pair}</span>
          <span className="text-xs font-mono px-2 py-0.5 rounded bg-cyan-950/60 text-cyan-400 border border-cyan-800/60">TF: {timeframe}</span>
          <span className="text-xs font-mono text-gray-400">
            Precio: <strong className="text-emerald-400 font-bold">{currentPrice.toFixed(decimals)}</strong>
          </span>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs">
          {/* Timezone Selector */}
          <div className="relative">
            <select
              value={selectedTz}
              onChange={(e) => setSelectedTz(e.target.value)}
              className="appearance-none bg-[#131722] border border-[#1E222D] text-cyan-300 font-mono text-xs rounded-lg px-3 py-1.5 pr-7 focus:outline-none focus:border-cyan-500 cursor-pointer"
            >
              <option value="America/Bogota">Exnova (UTC-5)</option>
              <option value="Europe/Warsaw">Polonia (UTC+1)</option>
              <option value="Etc/UTC">Londres (UTC+0)</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-gray-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="flex items-center gap-1.5 bg-[#131722] border border-[#1E222D] px-3 py-1.5 rounded-lg">
            <Clock className="w-3.5 h-3.5 text-gray-400" />
            <span className="text-gray-400">Cierre:</span>
            <span className={`font-bold transition-colors ${isClosingSoon ? 'text-emerald-400 animate-pulse text-sm' : 'text-white'}`}>
              {candleTimer}
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-cyan-400 bg-cyan-950/30 px-2.5 py-1.5 rounded-lg border border-cyan-900/40">
            <Wifi className="w-3.5 h-3.5 animate-pulse text-emerald-400" />
            <span>Pro Live</span>
          </div>
        </div>
      </div>

      {/* Active Trade Overlay Banner if trade active */}
      {activeOrder && (
        <div className="bg-gradient-to-r from-blue-900/80 via-cyan-900/80 to-blue-900/80 border-b border-cyan-500/40 px-4 py-2 flex items-center justify-between font-mono text-xs text-white">
          <div className="flex items-center gap-2">
            <span className="animate-ping w-2 h-2 rounded-full bg-cyan-400"></span>
            <span>OPERACIÓN ACTIVA EN CURSO ({activeOrder.pair} - {activeOrder.direction})</span>
          </div>
          <div className="flex items-center gap-4">
            <span>Entrada: <strong className="text-cyan-300">{activeOrder.entryPrice.toFixed(decimals)}</strong></span>
            <span>Tiempo: <strong className="text-amber-300">{activeOrder.remainingSeconds}s</strong></span>
          </div>
        </div>
      )}

      {/* TradingView Widget Container */}
      <div className="flex-1 w-full relative bg-[#0B0E14]">
        <div id="tradingview_widget_container" className="w-full h-full absolute inset-0"></div>
      </div>
    </div>
  );
};
