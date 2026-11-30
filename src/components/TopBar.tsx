import React, { useEffect, useState } from 'react';
import { Settings, Shield, ShieldAlert, BarChart3, Wifi, WifiOff, ChevronDown, Radar, Globe } from 'lucide-react';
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
  radarState: 'SCANNING' | 'PRE_ALERT' | 'CONFIRMED';
  radarAsset: ForexPair;
  radarScoreMap: Record<string, number>;
  onSelectRadarAsset: (pair: ForexPair) => void;
}

const ALL_ASSETS: ForexPair[] = ['EUR/USD', 'GBP/USD', 'USD/JPY', 'EUR/JPY', 'AUD/USD', 'USD/CAD', 'EUR/GBP', 'GBP/JPY', 'XAU/USD', 'BTC/USD', 'ETH/USD'];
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
  pairStrengths,
  radarState,
  radarAsset,
  radarScoreMap,
  onSelectRadarAsset,
}) => {
  const [sessionBadge, setSessionBadge] = useState<string>('🇪🇺 SESIÓN LONDRES • ALTA LIQUIDEZ');
  const [isRadarDropdownOpen, setIsRadarDropdownOpen] = useState(false);

  // Calculate CET session based on Europe/Warsaw time
  useEffect(() => {
    const updateSession = () => {
      try {
        const formatter = new Intl.DateTimeFormat('en-US', {
          timeZone: 'Europe/Warsaw',
          hour: 'numeric',
          minute: 'numeric',
          hour12: false,
        });
        const parts = formatter.formatToParts(new Date());
        const hour = parseInt(parts.find((p) => p.type === 'hour')?.value || '9', 10);

        if (hour >= 1 && hour < 9) {
          setSessionBadge('🌏 SESIÓN TOKIO • PARES JPY (USD/JPY, EUR/JPY)');
        } else if (hour >= 9 && hour < 14) {
          setSessionBadge('🇪🇺 SESIÓN LONDRES • ALTA LIQUIDEZ (EUR/USD, GBP/USD)');
        } else if (hour >= 14 && hour < 17) {
          setSessionBadge('🔥 LONDRES + NY • VOLUMEN MÁXIMO (1M–5M)');
        } else if (hour >= 17 && hour < 22) {
          setSessionBadge('🇺🇸 SESIÓN NUEVA YORK • LIQUIDEZ MEDIA');
        } else {
          setSessionBadge('💤 MERCADO LENTO • EVITAR ENTRADAS');
        }
      } catch {
        setSessionBadge('🇪🇺 SESIÓN LONDRES • ALTA LIQUIDEZ (EUR/USD, GBP/USD)');
      }
    };
    updateSession();
    const interval = setInterval(updateSession, 60000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="flex flex-col gap-3 bg-[#131722] border-b border-[#1E222D] px-6 py-3 select-none">
      {/* Top Header Row: Logo, Live Session Badge & Utilities */}
      <div className="flex flex-col lg:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-4 w-full lg:w-auto justify-between lg:justify-start">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center font-mono font-bold text-cyan-400">
              EQ
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-wider text-white font-mono leading-tight">EXNOVA QUANT PRO</h1>
              <span className="text-[10px] text-gray-400 font-mono tracking-widest uppercase">Binary Options Terminal</span>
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

        {/* Dynamic CET Session Badge */}
        <div className="flex items-center gap-2 bg-[#0B0E14] border border-[#1E222D] px-3.5 py-1.5 rounded-lg text-xs font-mono text-cyan-300">
          <Globe className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
          <span>{sessionBadge}</span>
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
            title="Backtest 30 Días"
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

      {/* Second Row: Dropdown Pair Selector (Left) + Multi-Pair Radar & Timeframe Buttons (Right) */}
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

          {/* Multi-Pair Active Radar Button with Dropdown List */}
          <div className="relative">
            <button
              onClick={() => setIsRadarDropdownOpen(!isRadarDropdownOpen)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-mono font-bold transition shadow-md whitespace-nowrap ${
                radarState === 'CONFIRMED'
                  ? 'bg-emerald-500 text-black animate-bounce shadow-emerald-500/50'
                  : radarState === 'PRE_ALERT'
                  ? 'bg-amber-500 text-black animate-pulse shadow-amber-500/50'
                  : 'bg-gradient-to-r from-cyan-600/20 to-blue-600/20 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-600/30'
              }`}
            >
              <Radar className={`w-3.5 h-3.5 ${radarState !== 'SCANNING' ? 'animate-spin' : ''}`} />
              <span>
                {radarState === 'CONFIRMED'
                  ? `🔥 ¡SEÑAL LISTA!: ${radarAsset} (4/4) ▾`
                  : radarState === 'PRE_ALERT'
                  ? `⚡ A PUNTO DE SEÑAL: ${radarAsset} (3/4) ▾`
                  : '🔍 RADAR MULTI-PAR: ESCANEANDO... ▾'}
              </span>
            </button>

            {isRadarDropdownOpen && (
              <div className="absolute left-0 mt-2 w-72 bg-[#131722] border border-[#1E222D] rounded-xl shadow-2xl z-50 p-3 flex flex-col gap-2 font-mono text-xs">
                <div className="text-[10px] text-gray-400 uppercase tracking-wider pb-2 border-b border-[#1E222D] flex items-center justify-between">
                  <span>Activos Monitoreados en Vivo</span>
                  <span className="text-cyan-400">Rotación 12s</span>
                </div>
                <div className="flex flex-col gap-1 max-h-64 overflow-y-auto">
                  {ALL_ASSETS.map((asset) => {
                    const sc = radarScoreMap[asset] || 0;
                    const statusText = sc === 100 ? '4/4 Lista 🔥' : sc >= 75 ? '3/4 A punto ⚡' : `${Math.round(sc / 25)}/4 Escaneando`;
                    return (
                      <button
                        key={asset}
                        onClick={() => {
                          onSelectRadarAsset(asset);
                          setIsRadarDropdownOpen(false);
                        }}
                        className="flex items-center justify-between p-2 rounded hover:bg-[#1E222D] transition text-left"
                      >
                        <span className="font-bold text-white">{asset}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${sc === 100 ? 'bg-emerald-500/20 text-emerald-400' : sc >= 75 ? 'bg-amber-500/20 text-amber-400' : 'text-gray-400'}`}>
                          {statusText}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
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
