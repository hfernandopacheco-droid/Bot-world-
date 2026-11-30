import React, { useEffect, useState } from 'react';
import { Settings, Shield, ShieldAlert, BarChart3, Wifi, WifiOff, Download, ChevronDown } from 'lucide-react';
import { ForexPair, Timeframe } from '../types';

interface TopBarProps {
  selectedPair: ForexPair;
  onSelectPair: (pair: ForexPair) => void;
  selectedTimeframe: Timeframe;
  onSelectTimeframe: (tf: Timeframe) => void;
  isLive: boolean;
  apiKeySet: boolean;
  newsShieldActive: boolean;
  onToggleNewsShield: (active: boolean) => void;
  onOpenSettings: () => void;
  onOpenBacktest: () => void;
}

const PAIRS: ForexPair[] = ['EUR/USD', 'GBP/USD', 'USD/JPY', 'EUR/JPY', 'AUD/USD', 'USD/CAD', 'EUR/GBP', 'GBP/JPY'];
const TIMEFRAMES: Timeframe[] = ['1M', '2M', '5M', '10M'];

export const TopBar: React.FC<TopBarProps> = ({
  selectedPair,
  onSelectPair,
  selectedTimeframe,
  onSelectTimeframe,
  isLive,
  apiKeySet,
  newsShieldActive,
  onToggleNewsShield,
  onOpenSettings,
  onOpenBacktest,
}) => {
  const [currentTime, setCurrentTime] = useState<string>('');
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(false);

  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const handleAppInstalled = () => {
      setIsInstalled(true);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    if (window.matchMedia('(display-mode: standalone)').matches) {
      setIsInstalled(true);
    }

    const interval = setInterval(() => {
      const now = new Date();
      setCurrentTime(now.toTimeString().split(' ')[0]);

      const seconds = now.getSeconds();
      const currentTFSeconds = selectedTimeframe === '1M' ? 60 : selectedTimeframe === '2M' ? 120 : selectedTimeframe === '5M' ? 300 : 600;
      const currentSecondInTF = (now.getMinutes() * 60 + seconds) % currentTFSeconds;
      setProgressPercent((currentSecondInTF / currentTFSeconds) * 100);
    }, 1000);

    return () => {
      clearInterval(interval);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [selectedTimeframe]);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
    } else {
      alert('Para instalar la aplicación como PWA, usa el menú de tu navegador y selecciona "Agregar a la pantalla de inicio" o "Instalar aplicación".');
    }
  };

  return (
    <header className="flex flex-col lg:flex-row items-center justify-between gap-4 bg-[#131722] border-b border-[#1E222D] px-6 py-3 select-none">
      {/* Zone 1: Logo & Connection Status */}
      <div className="flex items-center gap-4 w-full lg:w-auto justify-between lg:justify-start">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center font-mono font-bold text-cyan-400">
            EQ
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-wider text-white font-mono leading-tight">EXNOVA QUANT</h1>
            <span className="text-[10px] text-gray-400 font-mono tracking-widest uppercase">Binary Scalping Terminal</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isLive && apiKeySet ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-mono font-semibold text-emerald-400">
              <Wifi className="w-3 h-3 animate-pulse" /> EN VIVO — TWELVE DATA
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-[10px] font-mono font-semibold text-amber-400">
              <WifiOff className="w-3 h-3" /> MODO SIMULACIÓN
            </span>
          )}
        </div>
      </div>

      {/* Zone 2: Dropdown Pair Selector & Timeframes */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        {/* Compact Dropdown Select for Pairs */}
        <div className="relative">
          <select
            value={selectedPair}
            onChange={(e) => onSelectPair(e.target.value as ForexPair)}
            className="appearance-none bg-[#0B0E14] border border-[#1E222D] text-white font-mono font-bold text-xs rounded-lg px-3 py-2 pr-8 focus:border-cyan-500 focus:outline-none cursor-pointer"
          >
            {PAIRS.map((pair) => (
              <option key={pair} value={pair} className="bg-[#131722] text-white">
                {pair} (Binarias)
              </option>
            ))}
          </select>
          <ChevronDown className="w-4 h-4 text-gray-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        {/* Timeframe Selector */}
        <div className="flex items-center bg-[#0B0E14] border border-[#1E222D] rounded-lg p-1">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              onClick={() => onSelectTimeframe(tf)}
              className={`px-3 py-1.5 text-xs font-mono font-semibold rounded-md transition ${
                selectedTimeframe === tf ? 'bg-[#1E222D] text-cyan-400 border border-cyan-500/30' : 'text-gray-400 hover:text-white'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* Zone 3: Clock, News Shield, Backtest, Settings, PWA Install */}
      <div className="flex items-center gap-3 w-full lg:w-auto justify-end">
        {/* Clock & Candle Progress */}
        <div className="hidden sm:flex flex-col items-end font-mono">
          <div className="text-sm font-bold text-white tracking-wider flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
            {currentTime || '00:00:00'}
          </div>
          <div className="w-24 h-1.5 bg-[#0B0E14] rounded-full overflow-hidden mt-1 border border-[#1E222D]">
            <div className="h-full bg-cyan-500 transition-all duration-1000" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>

        {/* News Shield Toggle Button */}
        <button
          onClick={() => onToggleNewsShield(!newsShieldActive)}
          title="Escudo Anti-Noticias"
          className={`p-2 rounded-lg border transition flex items-center gap-1.5 text-xs font-mono font-semibold ${
            newsShieldActive
              ? 'bg-amber-500/20 border-amber-500/50 text-amber-400 animate-pulse'
              : 'bg-[#0B0E14] border-[#1E222D] text-gray-400 hover:text-white'
          }`}
        >
          {newsShieldActive ? <ShieldAlert className="w-4 h-4" /> : <Shield className="w-4 h-4" />}
          <span className="hidden xl:inline">Escudo</span>
        </button>

        {/* Backtest Modal Button */}
        <button
          onClick={onOpenBacktest}
          title="Backtest 30 Días"
          className="p-2 rounded-lg bg-[#0B0E14] border border-[#1E222D] text-gray-400 hover:text-cyan-400 transition"
        >
          <BarChart3 className="w-4 h-4" />
        </button>

        {/* Settings Button */}
        <button
          onClick={onOpenSettings}
          title="Configuración API y Audio"
          className="p-2 rounded-lg bg-[#0B0E14] border border-[#1E222D] text-gray-400 hover:text-white transition"
        >
          <Settings className="w-4 h-4" />
        </button>

        {/* PWA Install Button */}
        {!isInstalled && (
          <button
            onClick={handleInstallClick}
            className="flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-2 text-xs font-semibold text-white hover:bg-cyan-500 transition shadow-md shadow-cyan-950/30 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Instalar App</span>
          </button>
        )}
      </div>
    </header>
  );
};
