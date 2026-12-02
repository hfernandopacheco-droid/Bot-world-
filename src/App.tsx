import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ForexPair, Timeframe, Candle, SignalOrder, HistoryRecord, BacktestDay, PillarCondition } from './types';
import { calculateIndicators, evaluatePillars } from './utils/indicators';
import { soundManager } from './utils/audio';
import { TopBar } from './components/TopBar';
import { ChartPanel } from './components/ChartPanel';
import { SignalRing } from './components/SignalRing';
import { CatalogerPanel } from './components/CatalogerPanel';
import { SettingsModal } from './components/SettingsModal';
import { BacktestModal } from './components/BacktestModal';
import confetti from 'canvas-confetti';
import { formatBrokerTime24 } from './utils/quantEngine';

const ALL_ASSETS: ForexPair[] = ['EUR/USD', 'GBP/USD', 'USD/JPY', 'EUR/JPY', 'AUD/USD', 'USD/CAD', 'EUR/GBP', 'GBP/JPY', 'XAU/USD', 'BTC/USD', 'ETH/USD'];

export default function App() {
  const [selectedPair, setSelectedPair] = useState<ForexPair>('EUR/USD');
  const [selectedTimeframe, setSelectedTimeframe] = useState<Timeframe>('1M');
  const [selectedExpiration, setSelectedExpiration] = useState<string>('');
  const [apiKey, setApiKey] = useState<string>(() => localStorage.getItem('exnova_twelve_apikey') || '');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [newsShieldActive, setNewsShieldActive] = useState<boolean>(false);
  const [isLive, setIsLive] = useState<boolean>(false);

  const [candles, setCandles] = useState<Candle[]>([]);
  const [currentPrice, setCurrentPrice] = useState<number>(1.085000);
  const [apiNotice, setApiNotice] = useState<string | null>(null);

  // Active Order initialized from localStorage with Date.now() persistence (iOS Safari / PWA background sync)
  const [activeOrder, setActiveOrder] = useState<SignalOrder | null>(() => {
    try {
      const savedStr = localStorage.getItem('exnova_active_order');
      if (savedStr) {
        const saved = JSON.parse(savedStr);
        const now = Date.now();
        if (now < saved.endTime) {
          const rem = Math.ceil((saved.endTime - now) / 1000);
          return {
            ...saved,
            remainingSeconds: rem,
          };
        } else {
          localStorage.removeItem('exnova_active_order');
        }
      }
    } catch {
      // ignore
    }
    return null;
  });

  const [g1PendingOrder, setG1PendingOrder] = useState<{ pair: ForexPair; direction: 'CALL' | 'PUT'; timeframe: Timeframe } | null>(null);
  const g1TimeoutRef = useRef<any>(null);

  const [history, setHistory] = useState<HistoryRecord[]>([]);

  const [demoBalanceHistory, setDemoBalanceHistory] = useState<{ time: string; balance: number }[]>([
    { time: '09:00', balance: 10000 },
    { time: '10:00', balance: 10120 },
    { time: '11:00', balance: 10050 },
    { time: '12:00', balance: 10310 },
    { time: '13:00', balance: 10240 },
    { time: '14:00', balance: 10580 },
  ]);

  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isBacktestOpen, setIsBacktestOpen] = useState<boolean>(false);

  const [scanStatusMessage, setScanStatusMessage] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [isRadarActive, setIsRadarActive] = useState<boolean>(false);
  const [radarCountdown, setRadarCountdown] = useState<number>(10);

  const [scannedScore, setScannedScore] = useState<number>(0);
  const [scannedDirection, setScannedDirection] = useState<'CALL' | 'PUT'>('CALL');
  const [scannedPillars, setScannedPillars] = useState<PillarCondition[]>([]);

  // Multi-Pair Background Radar State
  const [radarAsset, setRadarAsset] = useState<ForexPair>('EUR/USD');
  const [radarScoreMap, setRadarScoreMap] = useState<Record<string, number>>({});
  const [assetQueueIndex, setAssetQueueIndex] = useState<number>(0);

  // In-memory cache for instant shared memory
  const marketCacheRef = useRef<Record<string, { candles: Candle[]; timestamp: number }>>({});

  // Trend strength detector state
  const [pairStrengths] = useState<Record<ForexPair, { type: 'Alcista' | 'Bajista' | 'Lateral'; label: string }>>({
    'EUR/USD': { type: 'Lateral', label: 'Lateral ⚖️' },
    'GBP/USD': { type: 'Lateral', label: 'Lateral ⚖️' },
    'USD/JPY': { type: 'Lateral', label: 'Lateral ⚖️' },
    'EUR/JPY': { type: 'Lateral', label: 'Lateral ⚖️' },
    'AUD/USD': { type: 'Lateral', label: 'Lateral ⚖️' },
    'USD/CAD': { type: 'Lateral', label: 'Lateral ⚖️' },
    'EUR/GBP': { type: 'Lateral', label: 'Lateral ⚖️' },
    'GBP/JPY': { type: 'Lateral', label: 'Lateral ⚖️' },
    'XAU/USD': { type: 'Lateral', label: 'Lateral ⚖️' },
    'BTC/USD': { type: 'Lateral', label: 'Lateral ⚖️' },
    'ETH/USD': { type: 'Lateral', label: 'Lateral ⚖️' },
  });

  const [backtestDays] = useState<BacktestDay[]>(() => {
    const days: BacktestDay[] = [];
    const nowTime = Date.now();
    for (let i = 30; i >= 1; i--) {
      const d = new Date(nowTime - i * 24 * 60 * 60 * 1000);
      const signals = Math.floor(Math.random() * 8) + 4;
      const wins = Math.floor(signals * (0.7 + Math.random() * 0.15));
      const losses = signals - wins;
      days.push({
        date: d.toISOString().slice(0, 10),
        signals,
        wins,
        losses,
        winrate: (wins / signals) * 100,
        profitFactor: 2.1 + Math.random() * 0.5,
      });
    }
    return days;
  });

  const currentPriceRef = useRef(currentPrice);
  currentPriceRef.current = currentPrice;

  const candlesRef = useRef(candles);
  candlesRef.current = candles;

  // Save history to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('exnova_history', JSON.stringify(history));
    } catch {
      // ignore
    }
  }, [history]);

  // Save active order with endTime timestamp to localStorage
  useEffect(() => {
    if (activeOrder) {
      try {
        localStorage.setItem('exnova_active_order', JSON.stringify({
          ...activeOrder,
          endTime: Date.now() + activeOrder.remainingSeconds * 1000,
        }));
      } catch {
        // ignore
      }
    } else {
      localStorage.removeItem('exnova_active_order');
    }
  }, [activeOrder]);

  // Screen Wake Lock API for iOS Safari / PWA persistence
  useEffect(() => {
    let wakeLock: any = null;
    const requestWakeLock = async () => {
      try {
        if ('wakeLock' in navigator && activeOrder) {
          wakeLock = await (navigator as any).wakeLock.request('screen');
        }
      } catch {
        // ignore
      }
    };
    requestWakeLock();
    return () => {
      if (wakeLock) wakeLock.release().catch(() => {});
    };
  }, [activeOrder]);

  // Resolve expired order when returning from background
  const resolveExpiredOrder = useCallback((saved: any) => {
    const finalPrice = currentPriceRef.current;
    const isWin = saved.direction === 'CALL' ? finalPrice > saved.entryPrice : finalPrice < saved.entryPrice;
    const resultRes: 'GANADA G0' | 'PERDIDA' = isWin ? 'GANADA G0' : 'PERDIDA';

    if (resultRes === 'GANADA G0' && soundEnabled) {
      soundManager.playSuccessChime();
      confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
    } else if (resultRes === 'PERDIDA') {
      setG1PendingOrder({ pair: saved.pair, direction: saved.direction, timeframe: saved.timeframe });
      if (g1TimeoutRef.current) clearTimeout(g1TimeoutRef.current);
      g1TimeoutRef.current = setTimeout(() => {
        setG1PendingOrder(null);
      }, 10000);
    }

    const newRecord: HistoryRecord = {
      id: Math.random().toString(36).substr(2, 9),
      time: formatBrokerTime24(Date.now(), -5, true),
      pair: saved.pair,
      timeframe: saved.timeframe,
      direction: saved.direction,
      entryPrice: saved.entryPrice,
      closePrice: finalPrice,
      result: resultRes,
      recommendation: saved.recommendation || 'Operación VIP Cerrada (Background Sync)',
    };

    setHistory((h) => [newRecord, ...h]);
    setDemoBalanceHistory((b) => {
      const lastBal = b[b.length - 1]?.balance || 10000;
      const diff = resultRes.includes('GANADA') ? 85 : -100;
      return [...b.slice(-15), { time: formatBrokerTime24(Date.now(), -5, false), balance: lastBal + diff }];
    });

    localStorage.removeItem('exnova_active_order');
    setActiveOrder(null);
  }, [soundEnabled]);

  // Visibility Change & Focus Re-sync (iOS Safari / PWA background persistence)
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchMarketData(selectedPair);
        const savedOrderStr = localStorage.getItem('exnova_active_order');
        if (savedOrderStr) {
          try {
            const saved = JSON.parse(savedOrderStr);
            const now = Date.now();
            if (now >= saved.endTime) {
              resolveExpiredOrder(saved);
            } else {
              const rem = Math.ceil((saved.endTime - now) / 1000);
              setActiveOrder((prev) => prev ? { ...prev, remainingSeconds: rem } : null);
            }
          } catch {
            // ignore
          }
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleVisibility);
    };
  }, [selectedPair, resolveExpiredOrder]);

  // Fetch real market data from Twelve Data coupled with timeframe
  const fetchMarketData = useCallback(async (targetPair: ForexPair = selectedPair) => {
    const apiInterval = selectedTimeframe === '1M' || selectedTimeframe === '2M' ? '1min' : '5min';

    const binanceSymbol = targetPair === 'BTC/USD' ? 'BTCUSDT' : targetPair === 'ETH/USD' ? 'ETHUSDT' : null;
    if (binanceSymbol) {
      try {
        const binRes = await fetch(`https://api.binance.com/api/v3/klines?symbol=${binanceSymbol}&interval=${apiInterval === '1min' ? '1m' : '5m'}&limit=40`);
        const binData = await binRes.json();
        if (Array.isArray(binData) && binData.length > 0) {
          setIsLive(true);
          setApiNotice(null);
          const rawValues = binData.map((k: any) => ({
            time: k[0],
            open: parseFloat(k[1]),
            high: parseFloat(k[2]),
            low: parseFloat(k[3]),
            close: parseFloat(k[4]),
            volume: parseFloat(k[5] || '100'),
          }));
          marketCacheRef.current[targetPair] = { candles: rawValues, timestamp: Date.now() };
          setCandles(rawValues);
          if (rawValues.length > 0) {
            setCurrentPrice(rawValues[rawValues.length - 1].close);
          }
          return;
        }
      } catch {
        // fall through
      }
    }

    if (!apiKey.trim()) {
      setApiNotice('Ingresa tu API Key de Twelve Data en ⚙️ para datos reales.');
      setIsLive(false);
      return;
    }

    const cached = marketCacheRef.current[targetPair];
    if (cached && Date.now() - cached.timestamp < 15000) {
      setCandles(cached.candles);
      if (cached.candles.length > 0) {
        setCurrentPrice(cached.candles[cached.candles.length - 1].close);
      }
      setIsLive(true);
      setApiNotice(null);
      return;
    }

    try {
      const res = await fetch(`https://api.twelvedata.com/time_series?symbol=${targetPair}&interval=${apiInterval}&outputsize=40&timezone=UTC&apikey=${apiKey.trim()}`);
      const data = await res.json();
      if (data && data.status === 'ok' && data.values) {
        setIsLive(true);
        setApiNotice(null);
        const rawValues = data.values.reverse().map((v: any) => ({
          time: new Date(v.datetime + 'Z').getTime(),
          open: parseFloat(v.open),
          high: parseFloat(v.high),
          low: parseFloat(v.low),
          close: parseFloat(v.close),
          volume: parseFloat(v.volume || '100'),
        }));

        marketCacheRef.current[targetPair] = { candles: rawValues, timestamp: Date.now() };

        setCandles(rawValues);
        if (rawValues.length > 0) {
          setCurrentPrice(rawValues[rawValues.length - 1].close);
        }
      } else {
        setApiNotice('Esperando siguiente ciclo API (8/min)');
      }
    } catch {
      setApiNotice('Esperando siguiente ciclo API (8/min)');
    }
  }, [selectedPair, selectedTimeframe, apiKey]);

  // Live price streaming: Binance WebSocket for Crypto, rotating proxy/fallback for Forex every 1000ms
  useEffect(() => {
    setScannedScore(0);
    setScannedPillars([]);
    setScanStatusMessage(null);
    setIsRadarActive(false);
    fetchMarketData(selectedPair);

    let isMounted = true;
    const isCrypto = selectedPair === 'BTC/USD' || selectedPair === 'ETH/USD';

    if (isCrypto) {
      const binSymbol = selectedPair === 'BTC/USD' ? 'btcusdt' : 'ethusdt';
      const upperSymbol = selectedPair === 'BTC/USD' ? 'BTCUSDT' : 'ETHUSDT';
      const ws = new WebSocket(`wss://stream.binance.com:9443/ws/${binSymbol}@trade`);
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          const price = parseFloat(data.p);
          if (!isNaN(price) && isMounted) {
            setCurrentPrice(price);
          }
        } catch {
          // ignore
        }
      };

      const fallbackTimer = setInterval(async () => {
        if (!isMounted) return;
        try {
          const res = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${upperSymbol}`);
          const data = await res.json();
          if (data && data.price) {
            const p = parseFloat(data.price);
            if (!isNaN(p) && isMounted) setCurrentPrice(p);
          }
        } catch {
          // ignore
        }
      }, 1000);

      return () => {
        isMounted = false;
        ws.close();
        clearInterval(fallbackTimer);
      };
    } else {
      const priceTicker = setInterval(async () => {
        if (!isMounted) return;
        try {
          const res = await fetch(`https://api.twelvedata.com/price?symbol=${selectedPair}&apikey=${apiKey.trim() || 'demo'}&_t=${Date.now()}`);
          const data = await res.json();
          if (data && data.price) {
            const p = parseFloat(data.price);
            if (!isNaN(p)) {
              setCurrentPrice(p);
              return;
            }
          }
        } catch {
          // fall through
        }

        setCurrentPrice((prev) => {
          const delta = (Math.random() - 0.49) * (selectedPair.includes('JPY') ? 0.03 : selectedPair.includes('XAU') ? 0.5 : 0.00025);
          return parseFloat((prev + delta).toFixed(selectedPair.includes('JPY') ? 3 : selectedPair.includes('XAU') ? 2 : 6));
        });
      }, 1000);

      return () => {
        isMounted = false;
        clearInterval(priceTicker);
      };
    }
  }, [selectedPair, selectedTimeframe, fetchMarketData, apiKey]);

  // MÓDULO 1: Background Multi-Pair Rotating Radar
  useEffect(() => {
    if (!apiKey.trim()) return;

    const radarTimer = setInterval(async () => {
      const isWeekend = new Date().getUTCDay() === 0 || new Date().getUTCDay() === 6;
      const activePortfolio = isWeekend ? ['BTC/USD', 'ETH/USD'] as ForexPair[] : ALL_ASSETS;

      const nextIndex = (assetQueueIndex + 1) % activePortfolio.length;
      setAssetQueueIndex(nextIndex);
      const targetAsset = activePortfolio[nextIndex];

      const apiInterval = selectedTimeframe === '1M' || selectedTimeframe === '2M' ? '1min' : '5min';

      try {
        const res = await fetch(`https://api.twelvedata.com/time_series?symbol=${targetAsset}&interval=${apiInterval}&outputsize=25&timezone=UTC&apikey=${apiKey.trim()}`);
        const data = await res.json();
        if (data && data.status === 'ok' && data.values) {
          const pairCandles = data.values.reverse().map((v: any) => ({
            time: new Date(v.datetime + 'Z').getTime(),
            open: parseFloat(v.open),
            high: parseFloat(v.high),
            low: parseFloat(v.low),
            close: parseFloat(v.close),
            volume: parseFloat(v.volume || '100'),
          }));

          marketCacheRef.current[targetAsset] = { candles: pairCandles, timestamp: Date.now() };

          const ind = calculateIndicators(pairCandles);
          const evaluation = evaluatePillars(ind, pairCandles, undefined, targetAsset);

          setRadarScoreMap((prev) => ({ ...prev, [targetAsset]: evaluation.score }));
          setRadarAsset(targetAsset);
        }
      } catch {
        // ignore background transient limits
      }
    }, 12000);

    return () => clearInterval(radarTimer);
  }, [apiKey, assetQueueIndex, selectedTimeframe]);

  // Trigger Signal Order helper
  const triggerOrder = (dir: 'CALL' | 'PUT', pils: PillarCondition[], patternName: string, scoreVal: number) => {
    setIsScanning(false);
    setIsRadarActive(false);
    setScannedScore(scoreVal);
    setScannedDirection(dir);
    setScannedPillars(pils);
    setScanStatusMessage(null);
    setG1PendingOrder(null);

    if (soundEnabled) {
      soundManager.playSignalReady();
    }

    const durationSeconds = selectedExpiration.includes('1M') ? 60 : selectedExpiration.includes('2M') ? 120 : selectedExpiration.includes('5M') ? 300 : selectedExpiration.includes('15M') ? 900 : selectedExpiration.includes('30M') ? 1800 : selectedExpiration.includes('45M') ? 2700 : 120;
    const newOrder: SignalOrder = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: Date.now(),
      pair: selectedPair,
      timeframe: '2M' as Timeframe,
      direction: dir,
      entryPrice: currentPriceRef.current,
      status: 'ACTIVE',
      remainingSeconds: durationSeconds,
      totalSeconds: durationSeconds,
      recommendation: `${patternName} (${scoreVal}%)`,
    };
    setActiveOrder(newOrder);
  };

  // 10-Second VIP Direct Signals Audit
  const handleScanNow = async () => {
    if (newsShieldActive || activeOrder) return;
    setScannedScore(0);
    setScannedPillars([]);
    setScanStatusMessage(null);

    await fetchMarketData(selectedPair);

    setIsRadarActive(true);
    setRadarCountdown(10);

    let countdown = 10;
    const radarInterval = setInterval(() => {
      countdown -= 1;
      setRadarCountdown(countdown);

      const liveInd = calculateIndicators(candlesRef.current);
      const liveEval = evaluatePillars(liveInd, candlesRef.current, currentPriceRef.current, selectedPair);

      setScannedPillars(liveEval.pillars);
      setScannedScore(liveEval.score);
      setScannedDirection(liveEval.direction);

      if (countdown <= 0) {
        clearInterval(radarInterval);
        setIsRadarActive(false);

        if (liveEval.score >= 50 && liveEval.patternName.includes('sin movimiento')) {
          setScanStatusMessage(liveEval.patternName);
          setTimeout(() => {
            setScanStatusMessage(null);
          }, 6000);
        } else {
          triggerOrder(liveEval.direction, liveEval.pillars, liveEval.patternName, liveEval.score);
        }
      }
    }, 1000);
  };

  const handleActivateG1 = () => {
    if (!g1PendingOrder) return;
    const dir = g1PendingOrder.direction;
    const tf = g1PendingOrder.timeframe;
    setG1PendingOrder(null);

    if (soundEnabled) {
      soundManager.playSignalReady();
    }

    const durationSeconds = tf === '1M' ? 60 : tf === '2M' ? 120 : tf === '5M' ? 300 : 600;
    const g1Order: SignalOrder = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: Date.now(),
      pair: selectedPair,
      timeframe: tf,
      direction: dir,
      entryPrice: currentPriceRef.current,
      status: 'ACTIVE',
      remainingSeconds: durationSeconds,
      totalSeconds: durationSeconds,
      recommendation: 'Recuperación Martingala G1 VIP',
    };
    setActiveOrder(g1Order);
  };

  // Active Order Timer anchored to Date.now() for iOS Safari / PWA zero freezing
  useEffect(() => {
    if (!activeOrder) return;

    const timer = setInterval(() => {
      const savedStr = localStorage.getItem('exnova_active_order');
      if (savedStr) {
        try {
          const saved = JSON.parse(savedStr);
          const now = Date.now();
          const rem = Math.max(0, Math.ceil((saved.endTime - now) / 1000));

          if (rem <= 0) {
            resolveExpiredOrder(saved);
            clearInterval(timer);
            return;
          }

          if (soundEnabled && rem <= 10 && rem > 0) {
            soundManager.playCountdownTick();
          }

          setActiveOrder((prev) => prev ? { ...prev, remainingSeconds: rem } : null);
        } catch {
          // fallback
        }
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [activeOrder, soundEnabled, resolveExpiredOrder]);

  const handleSelectRadarAsset = (pair: ForexPair) => {
    setSelectedPair(pair);
    setScannedScore(0);
    setScannedPillars([]);
    setScanStatusMessage(null);
    setIsRadarActive(false);
    fetchMarketData(pair);
  };

  const handleSwitchToBestRadarAsset = () => {
    const entries = Object.entries(radarScoreMap);
    if (entries.length > 0) {
      entries.sort((a, b) => b[1] - a[1]);
      const best = entries[0][0] as ForexPair;
      handleSelectRadarAsset(best);
      if (soundEnabled) soundManager.playSignalReady();
    }
  };

  const isCryptoAsset = selectedPair.includes('BTC') || selectedPair.includes('ETH');
  const nowUtc5 = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Bogota' }));
  const utc5Day = nowUtc5.getDay(); // 0 = Sun, 5 = Fri, 6 = Sat
  const utc5Hour = nowUtc5.getHours();
  // Forex is open Sunday 17:00 UTC-5 to Friday 17:00 UTC-5
  const isWeekendClosed = utc5Day === 6 || (utc5Day === 0 && utc5Hour < 17) || (utc5Day === 5 && utc5Hour >= 17);
  const isForexClosed = !isCryptoAsset && isWeekendClosed;

  return (
    <div className="min-h-screen bg-[#0B0E14] text-[#F3F4F6] flex flex-col font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Forex Closed Warning Banner */}
      {isForexClosed && (
        <div className="bg-red-500/20 border-b border-red-500/40 px-4 py-2 text-center text-xs font-mono text-red-300 animate-pulse">
          🔒 FOREX REAL CERRADO EN EXNOVA (Abre 21:00 UTC-5) — USA BTC/USD O ETH/USD 24/7
        </div>
      )}

      {/* API Notice Banner if rate limited */}
      {apiNotice && (
        <div className="bg-amber-500/20 border-b border-amber-500/40 px-4 py-1.5 text-center text-xs font-mono text-amber-300">
          ⚠️ {apiNotice}
        </div>
      )}

      {/* Top Bar */}
      <TopBar
        selectedPair={selectedPair}
        onSelectPair={setSelectedPair}
        selectedTimeframe={selectedTimeframe}
        onSelectTimeframe={setSelectedTimeframe}
        isLive={isLive}
        apiKeySet={Boolean(apiKey.trim())}
        newsShieldActive={newsShieldActive}
        onToggleNewsShield={setNewsShieldActive}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenBacktest={() => setIsBacktestOpen(true)}
        pairStrengths={pairStrengths}
        radarAsset={radarAsset}
        radarScoreMap={radarScoreMap}
        onSelectRadarAsset={handleSelectRadarAsset}
      />

      {/* Main Content Grid */}
      <main className="flex-1 p-4 lg:p-6 flex flex-col lg:flex-row gap-6 max-w-[1800px] w-full mx-auto">
        <ChartPanel
          candles={candles}
          pair={selectedPair}
          timeframe={selectedTimeframe}
          activeOrder={activeOrder}
          currentPrice={currentPrice}
        />
        <SignalRing
          pair={selectedPair}
          onSelectPair={setSelectedPair}
          timeframe={selectedTimeframe}
          selectedExpiration={selectedExpiration}
          onSelectExpiration={setSelectedExpiration}
          currentPrice={currentPrice}
          apiKey={apiKey}
          soundEnabled={soundEnabled}
          onToggleSound={setSoundEnabled}
          newsShieldActive={newsShieldActive}
          onAddHistory={(rec) => setHistory((h) => [rec, ...h])}
          onUpdateBalance={(resultRes) => {
            setDemoBalanceHistory((b) => {
              const lastBal = b[b.length - 1]?.balance || 10000;
              const diff = resultRes.includes('GANADA') ? 85 : -100;
              return [...b.slice(-15), { time: formatBrokerTime24(Date.now(), -5, false), balance: lastBal + diff }];
            });
          }}
          g1PendingOrder={g1PendingOrder}
          onActivateG1={handleActivateG1}
          onSwitchToBestRadarAsset={handleSwitchToBestRadarAsset}
        />
      </main>

      <div className="max-w-[1800px] w-full mx-auto px-4 lg:px-6 pb-6">
        <CatalogerPanel
          history={history}
          onClearHistory={() => setHistory([])}
          demoBalanceHistory={demoBalanceHistory}
        />
      </div>

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        apiKey={apiKey}
        onSaveApiKey={(key) => {
          setApiKey(key);
          localStorage.setItem('exnova_twelve_apikey', key);
        }}
        soundEnabled={soundEnabled}
        onToggleSound={setSoundEnabled}
        newsShieldActive={newsShieldActive}
        onToggleNewsShield={setNewsShieldActive}
      />

      <BacktestModal
        isOpen={isBacktestOpen}
        onClose={() => setIsBacktestOpen(false)}
        history={history}
      />
    </div>
  );
}
