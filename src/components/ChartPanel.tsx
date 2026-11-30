import React, { useEffect, useState } from 'react';
import { ForexPair, Timeframe, SignalOrder } from '../types';
import { Wifi } from 'lucide-react';

interface ChartPanelProps {
  candles: any[];
  pair: ForexPair;
  timeframe: Timeframe;
  activeOrder: SignalOrder | null;
  currentPrice: number;
}

export const ChartPanel: React.FC<ChartPanelProps> = ({ pair, activeOrder, currentPrice }) => {
  const [candleTimer, setCandleTimer] = useState<string>('00:00s');
  const [isClosingSoon, setIsClosingSoon] = useState<boolean>(false);

  const isJPY = pair.includes('JPY');
  const decimals = isJPY ? 3 : 6;

  // Candle close timer (1 minute countdown)
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      const seconds = now.getSeconds();
      const remainingSeconds = 60 - seconds;
      const formatted = `00:${remainingSeconds < 10 ? '0' : ''}${remainingSeconds}s`;
      setCandleTimer(formatted);
      setIsClosingSoon(remainingSeconds <= 5);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Embed TradingView Advanced Widget
  useEffect(() => {
    const containerId = 'tradingview_widget_container';
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = '';

    const tvSymbol = 
      pair === 'EUR/USD' ? 'FX:EURUSD' :
      pair === 'GBP/USD' ? 'FX:GBPUSD' :
      pair === 'USD/JPY' ? 'FX:USDJPY' :
      pair === 'EUR/JPY' ? 'FX:EURJPY' :
      pair === 'AUD/USD' ? 'FX:AUDUSD' :
      pair === 'USD/CAD' ? 'FX:USDCAD' :
      pair === 'EUR/GBP' ? 'FX:EURGBP' :
      pair === 'GBP/JPY' ? 'FX:GBPJPY' : `FX:${(pair as string).replace('/', '')}`;

    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/tv.js';
    script.async = true;
    script.onload = () => {
      if ((window as any).TradingView) {
        new (window as any).TradingView.widget({
          autosize: true,
          symbol: tvSymbol,
          interval: '1',
          timezone: 'America/Bogota',
          theme: 'dark',
          style: '1',
          locale: 'es',
          toolbar_bg: '#131722',
          enable_publishing: false,
          hide_top_toolbar: false,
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
  }, [pair]);

  return (
    <div className="flex-1 bg-[#131722] border border-[#1E222D] rounded-xl flex flex-col overflow-hidden shadow-2xl min-h-[520px] lg:min-h-[620px]">
      {/* Chart Header Bar */}
      <div className="flex flex-wrap items-center justify-between px-4 py-3 bg-[#0B0E14] border-b border-[#1E222D] gap-3">
        <div className="flex items-center gap-3">
          <span className="font-mono font-bold text-white text-base tracking-wider">{pair}</span>
          <span className="text-xs font-mono px-2 py-0.5 rounded bg-cyan-950/60 text-cyan-400 border border-cyan-800/60">TF: 1M</span>
          <span className="text-xs font-mono text-gray-400">
            Precio: <strong className="text-emerald-400 font-bold">{currentPrice.toFixed(decimals)}</strong>
          </span>
        </div>

        <div className="flex items-center gap-4 font-mono text-xs">
          <div className="flex items-center gap-1.5 bg-[#131722] border border-[#1E222D] px-3 py-1 rounded-lg">
            <span className="text-gray-400">Cierre Vela:</span>
            <span className={`font-bold transition-colors ${isClosingSoon ? 'text-emerald-400 animate-pulse text-sm' : 'text-white'}`}>
              {candleTimer}
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-cyan-400 bg-cyan-950/30 px-2.5 py-1 rounded-lg border border-cyan-900/40">
            <Wifi className="w-3.5 h-3.5 animate-pulse text-emerald-400" />
            <span>TradingView Pro Live • UTC-5</span>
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
            <span>Entrada: <strong className="text-cyan-300">{activeOrder.entryPrice.toFixed(isJPY ? 3 : 6)}</strong></span>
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
