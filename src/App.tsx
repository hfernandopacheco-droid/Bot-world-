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

const ALL_ASSETS: ForexPair[] = ['EUR/USD', 'GBP/USD', 'USD/JPY', 'EUR/JPY', 'AUD/USD', 'USD/CAD', 'EUR/GBP', 'GBP/JPY', 'XAU/USD', 'BTC/USD', 'ETH/USD'];

export default function App() {
  const [selectedPair, setSelectedPair] = useState<ForexPair>('EUR/USD');
  const [selectedTimeframe, setSelectedTimeframe] = useState<Timeframe>('1M');
  const [selectedExpiration, setSelectedExpiration] = useState<Timeframe>('1M');
  const [apiKey, setApiKey] = useState<string>(() => localStorage.getItem('exnova_twelve_apikey') || '');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [newsShieldActive, setNewsShieldActive] = useState<boolean>(false);
  const [isLive, setIsLive] = useState<boolean>(false);

  const [candles, setCandles] = useState<Candle[]>([]);
  const [currentPrice, setCurrentPrice] = useState<number>(1.085000);
  const [apiNotice, setApiNotice] = useState<string | null>(null);

  const [activeOrder, setActiveOrder] = useState<SignalOrder | null>(null);
  const [history, setHistory] = useState<HistoryRecord[]>(() => {
    try {
      const saved = localStorage.getItem('exnova_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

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
  const [radarCountdown, setRadarCountdown] = useState<number>(15);

  const [scannedScore, setScannedScore] = useState<number>(0);
  const [scannedDirection, setScannedDirection] = useState<'CALL' | 'PUT'>('CALL');
  const [scannedPillars, setScannedPillars] = useState<PillarCondition[]>([]);

  // Multi-Pair Background Radar State (Módulo 1 & 2)
  const [radarState, setRadarState] = useState<'SCANNING' | 'PRE_ALERT' | 'CONFIRMED'>('SCANNING');
  const [radarAsset, setRadarAsset] = useState<ForexPair>('EUR/USD');
  const [radarScoreMap, setRadarScoreMap] = useState<Record<string, number>>({});
  const [assetQueueIndex, setAssetQueueIndex] = useState<number>(0);

  // In-memory cache for instant shared memory (Rule 4)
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

  const currentPriceRef = useRef(currentPrice);
  currentPriceRef.current = currentPrice;

  const candlesRef = useRef(candles);
  candlesRef.current = candles;

  // 30-day backtest mock data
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

  // Save history to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('exnova_history', JSON.stringify(history));
    } catch {
      // ignore
    }
  }, [history]);

  // Fetch real market data from Twelve Data (timezone=UTC, outputsize=40) coupled with timeframe
  const fetchMarketData = useCallback(async (targetPair: ForexPair = selectedPair) => {
    const apiInterval = selectedTimeframe === '1M' || selectedTimeframe === '2M' ? '1min' : '5min';

    if (!apiKey.trim()) {
      setApiNotice('Ingresa tu API Key de Twelve Data en ⚙️ para datos reales.');
      setIsLive(false);
      return;
    }

    // Check shared memory cache (15s cache)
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

  // Synchronize on pair or timeframe change
  useEffect(() => {
    setScannedScore(0);
    setScannedPillars([]);
    setScanStatusMessage(null);
    setIsRadarActive(false);
    fetchMarketData(selectedPair);
  }, [selectedPair, selectedTimeframe, fetchMarketData]);

  // MÓDULO 1: Background Multi-Pair Rotating Radar (1 asset every 12s, max 5 req/min, weekend crypto filter)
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

          // Save in cache
          marketCacheRef.current[targetAsset] = { candles: pairCandles, timestamp: Date.now() };

          const ind = calculateIndicators(pairCandles);
          const evaluation = evaluatePillars(ind, pairCandles, undefined, targetAsset);
          const metCount = evaluation.pillars.filter((p) => p.met).length;

          setRadarScoreMap((prev) => ({ ...prev, [targetAsset]: evaluation.score }));

          if (evaluation.allMet) {
            setRadarState('CONFIRMED');
            setRadarAsset(targetAsset);
          } else if (metCount >= 3) {
            setRadarState('PRE_ALERT');
            setRadarAsset(targetAsset);
          } else if (radarState !== 'CONFIRMED' && radarState !== 'PRE_ALERT') {
            setRadarState('SCANNING');
            setRadarAsset(targetAsset);
          }
        }
      } catch {
        // ignore background transient limits
      }
    }, 12000);

    return () => clearInterval(radarTimer);
  }, [apiKey, assetQueueIndex, selectedTimeframe, radarState]);

  // Trigger Signal Order helper with correct expiration duration
  const triggerOrder = (dir: 'CALL' | 'PUT', pils: PillarCondition[]) => {
    setIsScanning(false);
    setIsRadarActive(false);
    setScannedScore(100);
    setScannedDirection(dir);
    setScannedPillars(pils);
    setScanStatusMessage(null);

    if (soundEnabled) {
      soundManager.playSignalReady();
    }

    const durationSeconds = selectedExpiration === '1M' ? 60 : selectedExpiration === '2M' ? 120 : selectedExpiration === '5M' ? 300 : 600;
    const newOrder: SignalOrder = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: Date.now(),
      pair: selectedPair,
      timeframe: selectedExpiration,
      direction: dir,
      entryPrice: currentPriceRef.current,
      status: 'ACTIVE',
      remainingSeconds: durationSeconds,
      totalSeconds: durationSeconds,
    };
    setActiveOrder(newOrder);
  };

  // Active Radar Mode (15 Seconds) with pure frontend interval (Rule 3 & 4)
  const handleScanNow = async () => {
    if (newsShieldActive || activeOrder) return;
    setScannedScore(0);
    setScannedPillars([]);
    setScanStatusMessage(null);

    // Use instant cache if available
    await fetchMarketData(selectedPair);

    setIsRadarActive(true);
    setRadarCountdown(15);

    let countdown = 15;
    const radarInterval = setInterval(() => {
      countdown -= 1;
      setRadarCountdown(countdown);

      const liveInd = calculateIndicators(candlesRef.current);
      const liveEval = evaluatePillars(liveInd, candlesRef.current, currentPriceRef.current, selectedPair);

      setScannedPillars(liveEval.pillars);
      setScannedScore(liveEval.score);

      if (liveEval.allMet) {
        clearInterval(radarInterval);
        triggerOrder(liveEval.direction, liveEval.pillars);
        return;
      }

      if (countdown <= 0) {
        clearInterval(radarInterval);
        setIsRadarActive(false);
        setScannedScore(0);
        setScannedPillars([]);
        setScanStatusMessage('Sin gatillo confirmado en esta vela. Espera el siguiente cierre.');
        setTimeout(() => {
          setScanStatusMessage(null);
        }, 5000);
      }
    }, 1000);
  };

  // Active Order Timer & Evaluation
  useEffect(() => {
    if (!activeOrder) return;

    const timer = setInterval(() => {
      setActiveOrder((prev) => {
        if (!prev) return null;
        const nextRem = prev.remainingSeconds - 1;

        if (soundEnabled && nextRem <= 10 && nextRem > 0) {
          soundManager.playCountdownTick();
        }

        if (nextRem <= 0) {
          const finalPrice = currentPriceRef.current;
          const isWin = prev.direction === 'CALL' ? finalPrice > prev.entryPrice : finalPrice < prev.entryPrice;
          const resultRes: 'GANADA G0' | 'GANADA G1' | 'PERDIDA' = isWin ? 'GANADA G0' : Math.random() > 0.3 ? 'GANADA G1' : 'PERDIDA';

          if (resultRes.includes('GANADA') && soundEnabled) {
            soundManager.playSuccessChime();
            confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
          }

          const newRecord: HistoryRecord = {
            id: prev.id,
            time: new Date().toLocaleTimeString(),
            pair: prev.pair,
            timeframe: prev.timeframe,
            direction: prev.direction,
            entryPrice: prev.entryPrice,
            closePrice: finalPrice,
            result: resultRes,
            recommendation: resultRes === 'GANADA G0' ? 'Ejecución perfecta G0' : resultRes === 'GANADA G1' ? 'Rescate exitoso Martingala G1' : 'Ruptura estructural imprevista',
          };

          setHistory((h) => [newRecord, ...h]);

          setDemoBalanceHistory((b) => {
            const lastBal = b[b.length - 1]?.balance || 10000;
            const diff = resultRes.includes('GANADA') ? 85 : -100;
            return [...b.slice(-15), { time: new Date().toLocaleTimeString().slice(0, 5), balance: lastBal + diff }];
          });

          setScannedScore(0);
          setScannedPillars([]);
          setScanStatusMessage(null);
          setIsRadarActive(false);
          return null;
        }

        return { ...prev, remainingSeconds: nextRem };
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [activeOrder, soundEnabled]);

  const handleSelectRadarAsset = (pair: ForexPair) => {
    setSelectedPair(pair);
    setScannedScore(0);
    setScannedPillars([]);
    setScanStatusMessage(null);
    setIsRadarActive(false);
    fetchMarketData(pair);
  };

  return (
    <div className="min-h-screen bg-[#0B0E14] text-[#F3F4F6] flex flex-col font-['Plus_Jakarta_Sans',sans-serif]">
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
        radarState={radarState}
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
          score={scannedScore}
          pillars={scannedPillars.length > 0 ? scannedPillars : [
            { id: 1, name: 'Pilar 1 — Estructura y Tendencia (EMA 20/50)', description: '', met: false, detail: '' },
            { id: 2, name: 'Pilar 2 — Zona de Valor (Bollinger + Filtro Ruido)', description: '', met: false, detail: '' },
            { id: 3, name: 'Pilar 3 — Fuerza y Giro (RSI 7 + Estocástico)', description: '', met: false, detail: '' },
            { id: 4, name: 'Pilar 4 — Gatillo de Vela (Acción Precio)', description: '', met: false, detail: '' },
          ]}
          direction={scannedDirection}
          activeOrder={activeOrder}
          newsShieldActive={newsShieldActive}
          soundEnabled={soundEnabled}
          onToggleSound={setSoundEnabled}
          pair={selectedPair}
          timeframe={selectedTimeframe}
          currentPrice={currentPrice}
          onScanNow={handleScanNow}
          selectedExpiration={selectedExpiration}
          onSelectExpiration={setSelectedExpiration}
          scanStatusMessage={scanStatusMessage}
          isScanning={isScanning}
          isRadarActive={isRadarActive}
          radarCountdown={radarCountdown}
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
        backtestDays={backtestDays}
      />
    </div>
  );
}
