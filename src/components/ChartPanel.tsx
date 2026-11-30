import React, { useEffect, useRef, useState } from 'react';
import { createChart, IChartApi, ISeriesApi, CandlestickData, LineData, CandlestickSeries, LineSeries } from 'lightweight-charts';
import { Candle, ForexPair, Timeframe, SignalOrder } from '../types';

interface ChartPanelProps {
  candles: Candle[];
  pair: ForexPair;
  timeframe: Timeframe;
  activeOrder: SignalOrder | null;
  currentPrice: number;
}

export const ChartPanel: React.FC<ChartPanelProps> = ({ candles, pair, timeframe, activeOrder, currentPrice }) => {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candlestickSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const ema50SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const ema200SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bbUpperSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bbLowerSeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const entryLineRef = useRef<ISeriesApi<'Line'> | null>(null);

  const [candleTimer, setCandleTimer] = useState<string>('00:00s');
  const [isClosingSoon, setIsClosingSoon] = useState<boolean>(false);
  const [timezone, setTimezone] = useState<'auto' | 'utc-5' | 'utc0'>('auto');

  const isJPY = pair.includes('JPY');
  const decimals = isJPY ? 3 : 5;
  const minMove = isJPY ? 0.001 : 0.00001;

  // Candle close timer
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

  // Timezone exact offset formatter
  const formatTimeWithTimezone = (utcUnixSeconds: number, tz: 'auto' | 'utc-5' | 'utc0'): string => {
    let offsetSeconds = 3600; // Auto: Poland UTC+1 (+1h)
    if (tz === 'utc-5') offsetSeconds = -18000; // Exnova UTC-5 (-5h)
    else if (tz === 'utc0') offsetSeconds = 0; // Londres UTC+0 (0h)

    const adjustedSeconds = utcUnixSeconds + offsetSeconds;
    const date = new Date(adjustedSeconds * 1000);

    const hours = date.getUTCHours().toString().padStart(2, '0');
    const minutes = date.getUTCMinutes().toString().padStart(2, '0');
    const seconds = date.getUTCSeconds().toString().padStart(2, '0');

    return `${hours}:${minutes}:${seconds}`;
  };

  useEffect(() => {
    if (!chartContainerRef.current) return;

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { color: '#0B0E14' },
        textColor: '#9CA3AF',
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: '#1E222D' },
        horzLines: { color: '#1E222D' },
      },
      crosshair: {
        mode: 1,
      },
      rightPriceScale: {
        borderColor: '#1E222D',
      },
      timeScale: {
        borderColor: '#1E222D',
        timeVisible: true,
        secondsVisible: false,
        tickMarkFormatter: (time: number) => formatTimeWithTimezone(time, timezone),
      },
      width: chartContainerRef.current.clientWidth,
      height: chartContainerRef.current.clientHeight || 500,
    });

    chartRef.current = chart;

    const candlestickSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#10B981',
      downColor: '#EF4444',
      borderVisible: false,
      wickUpColor: '#10B981',
      wickDownColor: '#EF4444',
      priceFormat: {
        type: 'price',
        precision: decimals,
        minMove: minMove,
      },
    });
    candlestickSeriesRef.current = candlestickSeries as any;

    const lineConfig = {
      priceFormat: {
        type: 'price' as const,
        precision: decimals,
        minMove: minMove,
      },
    };

    const ema50Series = chart.addSeries(LineSeries, { color: '#06B6D4', lineWidth: 2, title: 'EMA 20', ...lineConfig });
    ema50SeriesRef.current = ema50Series as any;

    const ema200Series = chart.addSeries(LineSeries, { color: '#F97316', lineWidth: 2, title: 'EMA 50', ...lineConfig });
    ema200SeriesRef.current = ema200Series as any;

    const bbUpperSeries = chart.addSeries(LineSeries, { color: 'rgba(59, 130, 246, 0.5)', lineWidth: 1, lineStyle: 2, title: 'BB Upper', ...lineConfig });
    bbUpperSeriesRef.current = bbUpperSeries as any;

    const bbLowerSeries = chart.addSeries(LineSeries, { color: 'rgba(59, 130, 246, 0.5)', lineWidth: 1, lineStyle: 2, title: 'BB Lower', ...lineConfig });
    bbLowerSeriesRef.current = bbLowerSeries as any;

    const entryLine = chart.addSeries(LineSeries, { color: '#EAB308', lineWidth: 2, lineStyle: 1, title: 'Precio de Entrada', ...lineConfig });
    entryLineRef.current = entryLine as any;

    const handleResize = () => {
      if (chartContainerRef.current && chartRef.current) {
        chartRef.current.applyOptions({
          width: chartContainerRef.current.clientWidth,
          height: chartContainerRef.current.clientHeight || 500,
        });
      }
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.remove();
    };
  }, [isJPY, decimals, minMove, timezone]);

  useEffect(() => {
    if (!candles || candles.length === 0) return;
    if (!candlestickSeriesRef.current) return;

    const formattedCandles: CandlestickData[] = candles.map((c) => ({
      time: (typeof c.time === 'number' ? Math.floor(c.time / 1000) : c.time) as any,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    }));

    const sorted = [...formattedCandles].sort((a, b) => (a.time as number) - (b.time as number));
    const uniqueCandles: CandlestickData[] = [];
    for (let i = 0; i < sorted.length; i++) {
      if (i === 0 || sorted[i].time !== sorted[i - 1].time) {
        uniqueCandles.push(sorted[i]);
      }
    }

    candlestickSeriesRef.current.setData(uniqueCandles);

    const closes = uniqueCandles.map((c) => c.close as number);
    const times = uniqueCandles.map((c) => c.time);

    const calculateEMAArray = (period: number) => {
      const k = 2 / (period + 1);
      let ema = closes[0];
      const result: LineData[] = [];
      for (let i = 0; i < closes.length; i++) {
        if (i === 0) ema = closes[0];
        else ema = closes[i] * k + ema * (1 - k);
        result.push({ time: times[i], value: ema });
      }
      return result;
    };

    if (ema50SeriesRef.current) ema50SeriesRef.current.setData(calculateEMAArray(20));
    if (ema200SeriesRef.current) ema200SeriesRef.current.setData(calculateEMAArray(50));

    const bbPeriod = 20;
    const upperData: LineData[] = [];
    const lowerData: LineData[] = [];
    const entryData: LineData[] = [];

    for (let i = 0; i < closes.length; i++) {
      const start = Math.max(0, i - bbPeriod + 1);
      const slice = closes.slice(start, i + 1);
      const sma = slice.reduce((a, b) => a + b, 0) / slice.length;
      const variance = slice.reduce((a, b) => a + Math.pow(b - sma, 2), 0) / slice.length;
      const stdev = Math.sqrt(variance);
      upperData.push({ time: times[i], value: sma + stdev * 2 });
      lowerData.push({ time: times[i], value: sma - stdev * 2 });

      if (activeOrder && i === closes.length - 1) {
        entryData.push({ time: times[i], value: activeOrder.entryPrice });
      }
    }

    if (bbUpperSeriesRef.current) bbUpperSeriesRef.current.setData(upperData);
    if (bbLowerSeriesRef.current) bbLowerSeriesRef.current.setData(lowerData);

    if (entryLineRef.current) {
      if (activeOrder && times.length > 0) {
        entryData.push({ time: times[times.length - 1], value: activeOrder.entryPrice });
        entryLineRef.current.setData(entryData);
      } else {
        entryLineRef.current.setData([]);
      }
    }
  }, [candles, activeOrder]);

  return (
    <div className="flex-1 flex flex-col bg-[#131722] rounded-xl border border-[#1E222D] overflow-hidden relative shadow-xl">
      {/* Chart Top Header with Interbank Feed Transparency Indicator */}
      <div className="flex flex-wrap items-center justify-between px-4 py-2.5 bg-[#0B0E14] border-b border-[#1E222D] font-mono text-xs gap-3">
        <div className="flex items-center gap-4">
          <span className="font-bold text-white tracking-wider">{pair}</span>
          <span className="text-cyan-400">TF: {timeframe}</span>
          <span className="text-gray-400">Precio Actual: <strong className="text-white">{currentPrice.toFixed(decimals)}</strong></span>
          <span className="text-[10px] text-emerald-400/90 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-800/40 hidden sm:inline">
            Feed Interbancario • Sync 12s
          </span>
        </div>

        <div className="flex items-center gap-4">
          {/* Timezone Selector */}
          <div className="flex items-center gap-1.5">
            <span className="text-gray-400 text-[11px]">Zona Horaria:</span>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value as 'auto' | 'utc-5' | 'utc0')}
              className="bg-[#1E222D] text-white border border-gray-700 rounded px-2 py-1 text-xs focus:outline-none focus:border-cyan-500 cursor-pointer"
            >
              <option value="auto">Auto (Polonia UTC+1)</option>
              <option value="utc-5">Exnova (UTC-5)</option>
              <option value="utc0">Londres (UTC+0)</option>
            </select>
          </div>

          {/* Candle Timer */}
          <div className="flex items-center gap-2">
            <span className="text-gray-400">Cierre Vela:</span>
            <span className={`px-2 py-0.5 rounded border font-bold ${
              isClosingSoon
                ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400 animate-pulse text-sm'
                : 'bg-[#1E222D] border-gray-700 text-white'
            }`}>
              {candleTimer}
            </span>
          </div>
        </div>
      </div>

      {/* Chart Container */}
      <div ref={chartContainerRef} className="flex-1 w-full min-h-[350px] lg:min-h-[480px]" />
    </div>
  );
};
