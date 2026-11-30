import React, { useEffect, useRef } from 'react';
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

  const isJPY = pair.includes('JPY');
  const decimals = isJPY ? 3 : 5;
  const minMove = isJPY ? 0.001 : 0.00001;

  useEffect(() => {
    if (!chartContainerRef.current) return;

    // Create chart
    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { color: '#0B0E14' },
        textColor: '#9CA3AF',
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

    const ema50Series = chart.addSeries(LineSeries, { color: '#06B6D4', lineWidth: 2, title: 'EMA 9', ...lineConfig });
    ema50SeriesRef.current = ema50Series as any;

    const ema200Series = chart.addSeries(LineSeries, { color: '#F97316', lineWidth: 2, title: 'EMA 21', ...lineConfig });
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
  }, [isJPY, decimals, minMove]);

  // Update chart data whenever candles change with strict ascending sorting and deduplication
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

    if (ema50SeriesRef.current) ema50SeriesRef.current.setData(calculateEMAArray(9));
    if (ema200SeriesRef.current) ema200SeriesRef.current.setData(calculateEMAArray(21));

    const bbPeriod = 14;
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

  const isWinning = activeOrder ? (activeOrder.direction === 'CALL' ? currentPrice >= activeOrder.entryPrice : currentPrice <= activeOrder.entryPrice) : true;

  return (
    <div className="flex-1 flex flex-col bg-[#131722] rounded-xl border border-[#1E222D] overflow-hidden relative shadow-xl">
      {/* Chart Top Bar Info */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#0B0E14] border-b border-[#1E222D] font-mono text-xs">
        <div className="flex items-center gap-4">
          <span className="font-bold text-white tracking-wider">{pair}</span>
          <span className="text-cyan-400">TF: {timeframe}</span>
          <span className="text-gray-400">Precio Actual: <strong className="text-white">{currentPrice.toFixed(decimals)}</strong></span>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-cyan-400" /> EMA 9</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-orange-500" /> EMA 21</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-blue-500" /> Bollinger 14,2</span>
        </div>
      </div>

      {/* Active Trade Banner Over Chart */}
      {activeOrder && (
        <div className={`px-4 py-2 flex items-center justify-between text-xs font-mono font-bold animate-pulse border-b ${
          isWinning ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
        }`}>
          <div className="flex items-center gap-2">
            <span>SEÑAL ACTIVA: {activeOrder.direction} ({activeOrder.pair})</span>
            <span>Entrada: {activeOrder.entryPrice.toFixed(decimals)}</span>
            <span>Actual: {currentPrice.toFixed(decimals)}</span>
          </div>
          <div>
            {isWinning ? '🟢 EN GANANCIA' : '🔴 EN PÉRDIDA'} | Quedan {activeOrder.remainingSeconds}s
          </div>
        </div>
      )}

      {/* Chart Container */}
      <div ref={chartContainerRef} className="flex-1 w-full min-h-[350px] lg:min-h-[480px]" />
    </div>
  );
};
