import React, { useState } from 'react';
import { Laptop, RefreshCw, Server, Smartphone, Tv, WifiOff } from 'lucide-react';
import { api, type ServerDiscoveryInfo } from '../services/api';
import type { DeviceSession } from '../shared/types';

interface SettingsViewProps {
  sessions: DeviceSession[];
  serverInfo: ServerDiscoveryInfo | null;
  offlineSimulated: boolean;
  queuedCount: number;
  onToggleOfflineSimulation: () => void;
  onOpenTvMode: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  sessions,
  serverInfo,
  offlineSimulated,
  queuedCount,
  onToggleOfflineSimulation,
  onOpenTvMode,
  onOpenAdmin,
  onLogout,
}) => {
  const [pingResult, setPingResult] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const handleTestLan = async () => {
    setChecking(true);
    try {
      const { info, latencyMs } = await api.getServerInfo();
      setPingResult(
        `Conectividad LAN verificada: ${info.serverName} (${info.localIp}:${info.httpPort}) respondió en ${latencyMs} ms sin Internet.`,
      );
    } catch (err) {
      setPingResult(err instanceof Error ? err.message : 'Fallo de conexión LAN.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="flex-1 bg-[#070A09] overflow-y-auto p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h2 className="text-xl font-semibold text-white">Configuración del Cliente y Red Local</h2>
          <p className="text-xs text-[#8B9A92] mt-0.5">
            Diagnóstico LAN, sesiones activas y modo televisor
          </p>
        </div>

        {/* Server Node & LAN Diagnostic */}
        <section className="bg-[#0F1412] border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Server className="w-5 h-5 text-[#22C55E]" />
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Servidor local: {serverInfo?.serverName || 'ZY-TALK-LAN-01'}
                </h3>
                <p className="text-xs text-[#8B9A92] font-mono-tabular">
                  {api.getBaseUrl()} · mDNS {serverInfo?.mdnsServiceName || '_zytalk._tcp.local'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={checking}
              onClick={handleTestLan}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#161D1A] hover:bg-[#1E2723] border border-white/10 text-xs font-medium text-white cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
              Comprobar latencia LAN
            </button>
          </div>
          {pingResult && (
            <p className="text-xs text-[#22C55E] bg-[#0B2E1B] border border-[#22C55E]/30 rounded-xl px-4 py-2.5">
              {pingResult}
            </p>
          )}
        </section>

        {/* Offline Resilience Test */}
        <section className="bg-[#0F1412] border border-white/[0.08] rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 max-w-xl">
            <WifiOff className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                Prueba de desconexión temporal de Wi-Fi / LAN
              </h3>
              <p className="text-xs text-[#8B9A92] mt-1">
                Activa este modo para poner en cola mensajes localmente y comprobar la
                sincronización automática al reconectar. Mensajes en cola actual: {queuedCount}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleOfflineSimulation}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
              offlineSimulated
                ? 'bg-amber-500 text-black'
                : 'bg-[#161D1A] border border-white/10 text-white hover:border-[#22C55E]/40'
            }`}
          >
            {offlineSimulated ? 'Reconectar a la LAN' : 'Simular corte LAN'}
          </button>
        </section>

        {/* Active Device Sessions */}
        <section className="bg-[#0F1412] border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <h3 className="text-sm font-semibold text-white">
            Tus dispositivos conectados ({sessions.length})
          </h3>
          <div className="space-y-2.5">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="p-3.5 rounded-xl bg-[#070A09] border border-white/[0.06] flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3">
                  {s.platform === 'android' || s.platform === 'tablet' ? (
                    <Smartphone className="w-4 h-4 text-[#22C55E]" />
                  ) : s.platform === 'tv' ? (
                    <Tv className="w-4 h-4 text-[#22C55E]" />
                  ) : (
                    <Laptop className="w-4 h-4 text-[#22C55E]" />
                  )}
                  <div>
                    <p className="text-xs font-medium text-white">{s.deviceName}</p>
                    <p className="text-[11px] text-[#8B9A92] font-mono-tabular">
                      IP {s.ipAddress} · Plataforma {s.platform}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] text-[#22C55E]">Autorizado</span>
              </div>
            ))}
          </div>
        </section>

        {/* Quick Switches */}
        <section className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenTvMode}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#161D1A] border border-white/10 text-xs font-medium text-white hover:border-[#22C55E]/40 cursor-pointer"
            >
              <Tv className="w-4 h-4 text-[#22C55E]" />
              Cambiar a interfaz Smart TV
            </button>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#161D1A] border border-white/10 text-xs font-medium text-white hover:border-[#22C55E]/40 cursor-pointer"
            >
              Abrir Panel Administrativo
            </button>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="px-4 py-2.5 rounded-xl bg-red-950/50 border border-red-500/30 text-xs font-medium text-red-200 hover:bg-red-900/50 cursor-pointer"
          >
            Cerrar sesión local
          </button>
        </section>
      </div>
    </div>
  );
};
