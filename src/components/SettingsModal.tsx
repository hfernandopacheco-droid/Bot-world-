import React, { useState } from 'react';
import { X, Key, CheckCircle2, AlertCircle, Volume2, VolumeX, Shield } from 'lucide-react';
import { soundManager } from '../utils/audio';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  apiKey: string;
  onSaveApiKey: (key: string) => void;
  soundEnabled: boolean;
  onToggleSound: (enabled: boolean) => void;
  newsShieldActive: boolean;
  onToggleNewsShield: (active: boolean) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  apiKey,
  onSaveApiKey,
  soundEnabled,
  onToggleSound,
  newsShieldActive,
  onToggleNewsShield,
}) => {
  const [inputKey, setInputKey] = useState(apiKey);
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');

  if (!isOpen) return null;

  const handleTestAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputKey.trim()) {
      onSaveApiKey('');
      onClose();
      return;
    }

    setTestStatus('testing');
    try {
      const res = await fetch(`https://api.twelvedata.com/time_series?symbol=EUR/USD&interval=1min&outputsize=1&apikey=${inputKey.trim()}`);
      const data = await res.json();
      if (data && data.status === 'ok') {
        setTestStatus('success');
        onSaveApiKey(inputKey.trim());
        setTimeout(() => {
          onClose();
        }, 1000);
      } else {
        setTestStatus('error');
      }
    } catch {
      setTestStatus('error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-xl bg-[#131722] border border-[#1E222D] p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-[#1E222D]">
          <div className="flex items-center gap-2">
            <Key className="w-5 h-5 text-cyan-400" />
            <h2 className="text-lg font-bold text-white font-mono">CONFIGURACIÓN DE TERMINAL</h2>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleTestAndSave} className="mt-6 space-y-5">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
              Twelve Data API Key (Lunes a Viernes Datos Reales)
            </label>
            <input
              type="text"
              value={inputKey}
              onChange={(e) => setInputKey(e.target.value)}
              placeholder="Ingresa tu API Key (ej. abc123xyz)"
              className="w-full rounded-lg bg-[#0B0E14] border border-[#1E222D] px-4 py-2.5 text-sm font-mono text-white placeholder-gray-600 focus:border-cyan-500 focus:outline-none"
            />
            <p className="mt-1.5 text-xs text-gray-400">
              Obtén tu clave gratuita en <a href="https://twelvedata.com" target="_blank" rel="noreferrer" className="text-cyan-400 underline">twelvedata.com</a> (5 req/min). Si está vacío, opera en Modo Simulación realista.
            </p>
          </div>

          {testStatus === 'success' && (
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-medium">
              <CheckCircle2 className="w-4 h-4" /> Conexión con Twelve Data exitosa.
            </div>
          )}
          {testStatus === 'error' && (
            <div className="flex items-center gap-2 text-rose-400 text-xs font-medium">
              <AlertCircle className="w-4 h-4" /> Error al verificar clave o API agotada.
            </div>
          )}

          <div className="pt-2 border-t border-[#1E222D] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {soundEnabled ? <Volume2 className="w-4 h-4 text-cyan-400" /> : <VolumeX className="w-4 h-4 text-gray-500" />}
                <span className="text-sm font-medium text-gray-200">Alertas Sonoras (Web Audio)</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onToggleSound(!soundEnabled);
                  soundManager.enabled = !soundEnabled;
                }}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${soundEnabled ? 'bg-cyan-500' : 'bg-gray-700'}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${soundEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className={`w-4 h-4 ${newsShieldActive ? 'text-amber-400' : 'text-gray-500'}`} />
                <div>
                  <span className="text-sm font-medium text-gray-200">Escudo Anti-Noticias (Alta Volatilidad)</span>
                  <p className="text-xs text-gray-400">Bloquea señales en eventos macroeconómicos</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleNewsShield(!newsShieldActive)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${newsShieldActive ? 'bg-amber-500' : 'bg-gray-700'}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${newsShieldActive ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={() => {
                setInputKey('');
                onSaveApiKey('');
              }}
              className="flex-1 rounded-lg bg-[#1E222D] py-2.5 text-xs font-semibold text-gray-300 hover:bg-gray-800 transition"
            >
              Limpiar Clave
            </button>
            <button
              type="submit"
              disabled={testStatus === 'testing'}
              className="flex-1 rounded-lg bg-cyan-600 py-2.5 text-xs font-semibold text-white hover:bg-cyan-500 transition shadow-lg shadow-cyan-900/40"
            >
              {testStatus === 'testing' ? 'Verificando...' : 'Guardar y Aplicar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
