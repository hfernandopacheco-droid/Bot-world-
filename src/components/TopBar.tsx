import React, { useEffect, useState } from 'react';
import { Settings, Shield, ShieldAlert, BarChart3, Wifi, WifiOff, ChevronDown, Globe, ChevronUp } from 'lucide-react';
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
  pairStrengths: Record<ForexPair, { type: 'Alcista' | 'Bajista' | 'Lateral'; label: string }>;
  radarAsset: ForexPair;
  radarScoreMap: Record<string, number>;
  onSelectRadarAsset: (pair: ForexPair) => void;
}

const ALL_ASSETS: ForexPair[] = ['EUR/USD', 'GBP/USD', 'USD/JPY', 'EUR/JPY', 'AUD/USD', 'USD/CAD', 'EUR/GBP', 'GBP/JPY', 'XAU/USD', 'BTC/USD', 'ETH/USD'];
const TIMEFRAMES: Timeframe[] = ['1M', '2M', '5M', '10M'];

const tabularStyle: React.CSSProperties = {
  fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
  fontVariantNumeric: 'tabular-nums',
  fontFeatureSettings: '"zero" 0',
};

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
  pairStrengths,
}) => {
  const [isSessionsOpen, setIsSessionsOpen] = useState<boolean>(false);
  const [nowTime, setNowTime] = useState<number>(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formatterUTC5 = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Bogota',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const timeStrUTC5 = formatterUTC5.format(nowTime);

  const hourUTC5 = parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Bogota', hour: 'numeric', hour12: false }).format(nowTime), 10);

  // 4 Global Sessions in UTC-5:
  // Sydney: 17:00 - 02:00
  // Tokyo: 19:00 - 04:00
  // London: 03:00 - 12:00
  // New York: 08:00 - 17:00
  const isSydneyOpen = hourUTC5 >= 17 || hourUTC5 < 2;
  const isTokyoOpen = hourUTC5 >= 19 || hourUTC5 < 4;
  const isLondonOpen = hourUTC5 >= 3 && hourUTC5 < 12;
  const isNYOpen = hourUTC5 >= 8 && hourUTC5 < 17;

  const overlapLondonNY = hourUTC5 >= 8 && hourUTC5 < 12;

  const currentLiquidity = overlapLondonNY ? '🔥 LIQUIDEZ ALTA (Solapamiento Londres/NY)' : (isLondonOpen || isNYOpen ? '⚡ LIQUIDEZ MEDIA' : '❄️ LIQUIDEZ BAJA');

  return (
    <header className="flex flex-col gap-3 bg-[#131722] border-b border-[#1E222D] px-6 py-3 select-none">
      {/* Top Header Row: Logo, Live Session Badge & Utilities */}
      <div className="flex flex-col lg:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-4 w-full lg:w-auto justify-between lg:justify-start">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center justify-center font-mono font-bold text-red-500">
              EX
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-wider text-white font-mono leading-tight">EXNOVA QUANT PRO</h1>
              <span className="text-[10px] text-gray-400 font-mono tracking-widest uppercase">QUANTUM SIGNAL BOT • ALGORITHMIC ENGINE</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isLive && apiKeySet ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-mono font-semibold text-emerald-400">
                <Wifi className="w-3 h-3 animate-pulse" /> EN VIVO
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-[10px] font-mono font-semibold text-amber-400">
                <WifiOff className="w-3 h-3" /> MODO SIMULACIÓN
              </span>
            )}
          </div>
        </div>

        {/* Interactive Sessions Panel Toggle */}
        <div className="relative">
          <button
            onClick={() => setIsSessionsOpen(!isSessionsOpen)}
            className="flex items-center gap-2 bg-[#0B0E14] border border-[#1E222D] px-3.5 py-1.5 rounded-lg text-xs font-mono text-cyan-300 hover:border-cyan-500/50 transition cursor-pointer"
            style={tabularStyle}
          >
            <Globe className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
            <span>🕒 UTC-5: {timeStrUTC5} • {currentLiquidity}</span>
            {isSessionsOpen ? <ChevronUp className="w-3.5 h-3.5 text-gray-400" /> : <ChevronDown className="w-3.5 h-3.5 text-gray-400" />}
          </button>

          {/* Sessions Dropdown Panel */}
          {isSessionsOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-[#131722] border border-[#1E222D] rounded-xl p-4 shadow-2xl z-50 flex flex-col gap-3 font-mono text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-[#1E222D]">
                <strong className="text-white text-xs">SESIONES DE LIQUIDEZ GLOBAL</strong>
                <span className="text-[10px] text-cyan-400">Hora Exnova (UTC-5)</span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between bg-[#0B0E14] p-2 rounded border border-[#1E222D]">
                  <div className="flex flex-col">
                    <span className="font-bold text-gray-200">🇦🇺 Sesión Sídney</span>
                    <span className="text-[10px] text-gray-400">17:00 – 02:00 (UTC-5)</span>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${isSydneyOpen ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-gray-800 text-gray-500'}`}>
                    {isSydneyOpen ? '🟢 ABIERTA' : '⚫ CERRADA'}
                  </span>
                </div>

                <div className="flex items-center justify-between bg-[#0B0E14] p-2 rounded border border-[#1E222D]">
                  <div className="flex flex-col">
                    <span className="font-bold text-gray-200">🇯🇵 Sesión Tokio (Asia)</span>
                    <span className="text-[10px] text-gray-400">19:00 – 04:00 (UTC-5)</span>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${isTokyoOpen ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-gray-800 text-gray-500'}`}>
                    {isTokyoOpen ? '🟢 ABIERTA' : '⚫ CERRADA'}
                  </span>
                </div>

                <div className="flex items-center justify-between bg-[#0B0E14] p-2 rounded border border-[#1E222D]">
                  <div className="flex flex-col">
                    <span className="font-bold text-gray-200">🇬🇧 Sesión Londres (Europa)</span>
                    <span className="text-[10px] text-gray-400">03:00 – 12:00 (UTC-5)</span>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${isLondonOpen ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-gray-800 text-gray-500'}`}>
                    {isLondonOpen ? '🟢 ABIERTA' : '⚫ CERRADA'}
                  </span>
                </div>

                <div className="flex items-center justify-between bg-[#0B0E14] p-2 rounded border border-[#1E222D]">
                  <div className="flex flex-col">
                    <span className="font-bold text-gray-200">🇺🇸 Sesión Nueva York (EE.UU.)</span>
                    <span className="text-[10px] text-gray-400">08:00 – 17:00 (UTC-5)</span>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${isNYOpen ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-gray-800 text-gray-500'}`}>
                    {isNYOpen ? '🟢 ABIERTA' : '⚫ CERRADA'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Utilities */}
        <div className="flex items-center gap-2 w-full lg:w-auto justify-end">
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

          <button
            onClick={onOpenBacktest}
            title="Estadísticas de Sesión"
            className="p-2 rounded-lg bg-[#0B0E14] border border-[#1E222D] text-gray-400 hover:text-cyan-400 transition"
          >
            <BarChart3 className="w-4 h-4" />
          </button>

          <button
            onClick={onOpenSettings}
            title="Configuración API y Audio"
            className="p-2 rounded-lg bg-[#0B0E14] border border-[#1E222D] text-gray-400 hover:text-white transition"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Second Row: Dropdown Pair Selector (Left) + Timeframe Buttons (Right) */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-[#1E222D]">
        {/* Left: Dropdown Pair Selector */}
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <select
              value={selectedPair}
              onChange={(e) => onSelectPair(e.target.value as ForexPair)}
              className="w-full appearance-none bg-[#0B0E14] border border-[#1E222D] text-white font-mono font-bold text-xs rounded-lg px-3.5 py-2.5 pr-8 focus:border-cyan-500 focus:outline-none cursor-pointer"
            >
              {ALL_ASSETS.map((pair) => {
                const str = pairStrengths[pair];
                const tag = str ? (str.type !== 'Lateral' ? '🔥' : '⚖️') : '';
                return (
                  <option key={pair} value={pair} className="bg-[#131722] text-white">
                    {pair} {tag}
                  </option>
                );
              })}
            </select>
            <ChevronDown className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        {/* Right: Timeframe Buttons (1 MIN, 2 MIN, 5 MIN, 10 MIN) */}
        <div className="flex items-center bg-[#0B0E14] border border-[#1E222D] rounded-lg p-1 w-full sm:w-auto justify-center">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              onClick={() => onSelectTimeframe(tf)}
              className={`px-4 py-1.5 text-xs font-mono font-bold rounded-md transition ${
                selectedTimeframe === tf ? 'bg-[#1E222D] text-cyan-400 border border-cyan-500/30 shadow' : 'text-gray-400 hover:text-white'
              }`}
            >
              {tf === '1M' ? '1 MIN' : tf === '2M' ? '2 MIN' : tf === '5M' ? '5 MIN' : '10 MIN'}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
};
