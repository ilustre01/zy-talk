import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Monitor,
  QrCode,
  RefreshCw,
  Server,
  Shield,
  Tv,
  Wifi,
} from 'lucide-react';
import { api, type ServerDiscoveryInfo } from '../services/api';
import type { PublicUser } from '../shared/types';
import { BrandLogo } from './BrandLogo';

interface WelcomeAuthScreenProps {
  onAuthenticated: (token: string, user: PublicUser) => void;
  onOpenAdmin: () => void;
  onOpenTvMode: () => void;
}

export const WelcomeAuthScreen: React.FC<WelcomeAuthScreenProps> = ({
  onAuthenticated,
  onOpenAdmin,
  onOpenTvMode,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'server'>('login');
  const [serverUrlInput, setServerUrlInput] = useState<string>(window.location.origin);
  const [discovery, setDiscovery] = useState<ServerDiscoveryInfo | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [checkingServer, setCheckingServer] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [showQrModal, setShowQrModal] = useState(false);

  // Auth form fields
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const probeServer = async (targetUrl?: string) => {
    setCheckingServer(true);
    setServerError(null);
    if (targetUrl) {
      api.setBaseUrl(targetUrl);
    }
    try {
      const { info, latencyMs: ms } = await api.getServerInfo();
      setDiscovery(info);
      setLatencyMs(ms);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Error al conectar con el servidor LAN.');
      setDiscovery(null);
    } finally {
      setCheckingServer(false);
    }
  };

  useEffect(() => {
    probeServer();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      const res = await api.login({
        username,
        password,
        platform: 'web',
        deviceName: 'Navegador LAN',
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      const res = await api.register({
        username,
        displayName,
        phone: phone || undefined,
        password,
        platform: 'web',
        deviceName: 'Navegador LAN',
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'No se pudo completar el registro.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoAccess = async (userId: string) => {
    setAuthError(null);
    setSubmitting(true);
    try {
      const res = await api.demoLogin(userId);
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'No se pudo abrir la sesión rápida.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070A09] text-[#F4F7F5] flex flex-col">
      {/* Top 3-zone header */}
      <header className="w-full border-b border-white/[0.08] bg-[#0B0F0D]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <BrandLogo />
          <nav className="hidden md:flex items-center gap-6 text-sm text-[#94A39B]">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                mode === 'login' ? 'text-[#22C55E] font-medium' : 'hover:text-white'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                mode === 'register' ? 'text-[#22C55E] font-medium' : 'hover:text-white'
              }`}
            >
              Crear cuenta
            </button>
            <button
              type="button"
              onClick={() => setMode('server')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                mode === 'server' ? 'text-[#22C55E] font-medium' : 'hover:text-white'
              }`}
            >
              Servidor LAN
            </button>
            <button
              type="button"
              onClick={onOpenTvMode}
              className="whitespace-nowrap shrink-0 hover:text-white transition-colors cursor-pointer"
            >
              Modo Smart TV
            </button>
          </nav>
          <div className="shrink-0">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-white/15 bg-[#111714] hover:border-[#22C55E]/60 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5 text-[#22C55E]" />
              Panel Admin
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left: Welcome & Local LAN Node Status */}
        <section className="lg:col-span-7 flex flex-col justify-between bg-[#0F1412] border border-white/[0.08] rounded-2xl p-8">
          <div>
            <p className="text-xs font-medium text-[#22C55E] tracking-wide mb-3">
              Red Privada Local · Sin Internet ni Servicios en la Nube
            </p>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white leading-tight [text-wrap:balance]">
              Mensajería, archivos y videollamadas en tu propia red LAN.
            </h1>
            <p className="mt-4 text-sm sm:text-base text-[#94A39B] leading-relaxed max-w-xl">
              Conecta teléfonos Android, PC Windows, tablets y televisores directamente al servidor
              local mediante Ethernet o Wi-Fi. Opera al 100% incluso con el enlace de Internet
              desconectado.
            </p>

            {/* Server Status Strip */}
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-white/[0.08] pt-6">
              <div>
                <p className="text-xs text-[#8B9A92]">Servidor detectado</p>
                <p className="mt-1 text-sm font-medium text-white font-mono-tabular">
                  {discovery ? discovery.serverName : 'Sin conexión'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#8B9A92]">IP LAN y latencia</p>
                <p className="mt-1 text-sm font-medium text-[#22C55E] font-mono-tabular whitespace-nowrap">
                  {discovery ? `${discovery.localIp}:${discovery.httpPort}` : '—'}
                </p>
                {discovery && (
                  <p className="text-[11px] text-[#8B9A92] font-mono-tabular mt-0.5">
                    Latencia {latencyMs ?? 1} ms
                  </p>
                )}
              </div>
              <div>
                <p className="text-xs text-[#8B9A92]">Cuentas locales</p>
                <p className="mt-1 text-sm font-medium text-white font-mono-tabular">
                  {discovery ? `${discovery.registeredUsers} / ${discovery.maxCapacityUsers}` : '0 / 100'}
                </p>
              </div>
            </div>

            {serverError && (
              <div
                role="alert"
                className="mt-6 p-4 rounded-xl bg-red-950/40 border border-red-500/30 flex items-start gap-3 text-sm text-red-200"
              >
                <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium">No se pudo alcanzar el servidor local</p>
                  <p className="text-xs text-red-300 mt-1">{serverError}</p>
                </div>
              </div>
            )}
          </div>

          <div className="mt-8 pt-6 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-xs text-[#8B9A92]">
              <Wifi className="w-4 h-4 text-[#22C55E]" />
              <span>mDNS {discovery?.mdnsServiceName || '_zytalk._tcp.local'}</span>
              <span aria-hidden="true">·</span>
              <Monitor className="w-4 h-4 text-[#94A39B]" />
              <span>WebRTC LAN</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowQrModal((prev) => !prev)}
                className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg bg-[#161D1A] hover:bg-[#1D2622] border border-white/10 text-white transition-colors cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-[#22C55E]" />
                {showQrModal ? 'Ocultar QR LAN' : 'Conectar por QR'}
              </button>
              <button
                type="button"
                onClick={onOpenTvMode}
                className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg bg-[#161D1A] hover:bg-[#1D2622] border border-white/10 text-white transition-colors cursor-pointer"
              >
                <Tv className="w-3.5 h-3.5 text-[#22C55E]" />
                Abrir Modo TV
              </button>
            </div>
          </div>

          {showQrModal && discovery?.qrDataUrl && (
            <div className="mt-4 p-4 rounded-xl bg-[#070A09] border border-[#22C55E]/30 flex items-center gap-4">
              <img
                src={discovery.qrDataUrl}
                alt="Código QR para conectar clientes Android y Tablets al servidor LAN"
                className="w-24 h-24 rounded-lg border border-white/10 shrink-0"
                referrerPolicy="no-referrer"
              />
              <div className="text-xs text-[#94A39B] space-y-1">
                <p className="text-sm font-medium text-white">Escanea desde Android o Tablet</p>
                <p className="font-mono-tabular text-[#22C55E]">
                  http://{discovery.localIp}:{discovery.httpPort}
                </p>
                <p>Asegúrate de estar en el mismo Wi-Fi del router local.</p>
              </div>
            </div>
          )}
        </section>

        {/* Right: Auth / Server Connection Card */}
        <section className="lg:col-span-5 bg-[#0F1412] border border-white/[0.08] rounded-2xl p-8 flex flex-col justify-between">
          <div>
            {/* Mode Switch */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#070A09] rounded-xl border border-white/[0.06] mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setAuthError(null);
                }}
                className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-[#161D1A] text-white border border-white/10'
                    : 'text-[#8B9A92] hover:text-white'
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setAuthError(null);
                }}
                className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-[#161D1A] text-white border border-white/10'
                    : 'text-[#8B9A92] hover:text-white'
                }`}
              >
                Registrarse
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('server');
                  setAuthError(null);
                }}
                className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  mode === 'server'
                    ? 'bg-[#161D1A] text-white border border-white/10'
                    : 'text-[#8B9A92] hover:text-white'
                }`}
              >
                Conexión IP
              </button>
            </div>

            {mode === 'server' && (
              <div className="space-y-4">
                <div>
                  <label htmlFor="lan-url" className="block text-xs font-medium text-[#94A39B] mb-1.5">
                    Dirección del servidor local (IP o puerto LAN)
                  </label>
                  <input
                    id="lan-url"
                    type="url"
                    value={serverUrlInput}
                    onChange={(e) => setServerUrlInput(e.target.value)}
                    placeholder="http://192.168.1.100:3000"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#070A09] border border-white/10 text-sm text-white font-mono-tabular focus:outline-none focus:border-[#22C55E]"
                  />
                </div>
                <button
                  type="button"
                  disabled={checkingServer}
                  onClick={() => probeServer(serverUrlInput)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#041208] font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${checkingServer ? 'animate-spin' : ''}`} />
                  {checkingServer ? 'Comprobando nodo LAN...' : 'Probar conexión local'}
                </button>

                {discovery && (
                  <div className="p-4 rounded-xl bg-[#070A09] border border-white/[0.08] space-y-2 text-xs">
                    <div className="flex items-center gap-2 text-[#22C55E] font-medium">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Servidor en línea sin Internet</span>
                    </div>
                    <p className="text-[#94A39B]">
                      Interfaces detectadas: {discovery.interfaces.map((i) => `${i.name} (${i.address})`).join(', ')}
                    </p>
                  </div>
                )}
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label htmlFor="login-username" className="block text-xs font-medium text-[#94A39B] mb-1.5">
                    Nombre de usuario
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="ej. carlos.mendoza"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#070A09] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22C55E]"
                  />
                </div>
                <div>
                  <label htmlFor="login-password" className="block text-xs font-medium text-[#94A39B] mb-1.5">
                    Contraseña local
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#070A09] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22C55E]"
                  />
                </div>

                {authError && (
                  <p role="alert" className="text-xs text-red-400">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#041208] font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Verificando...' : 'Entrar a la red local'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}

            {mode === 'register' && (
              <form onSubmit={handleRegister} className="space-y-3.5">
                {discovery && !discovery.openRegistration && (
                  <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/30 text-xs text-amber-200">
                    El registro abierto está desactivado por el administrador.
                  </div>
                )}
                <div>
                  <label htmlFor="reg-username" className="block text-xs font-medium text-[#94A39B] mb-1">
                    Usuario único (sin espacios)
                  </label>
                  <input
                    id="reg-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="ej. lucia.redes"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#070A09] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22C55E]"
                  />
                </div>
                <div>
                  <label htmlFor="reg-display" className="block text-xs font-medium text-[#94A39B] mb-1">
                    Nombre visible
                  </label>
                  <input
                    id="reg-display"
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="ej. Lucía Torres"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#070A09] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22C55E]"
                  />
                </div>
                <div>
                  <label htmlFor="reg-phone" className="block text-xs font-medium text-[#94A39B] mb-1">
                    Teléfono interno (opcional)
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+34 600 000 000"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#070A09] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22C55E]"
                  />
                </div>
                <div>
                  <label htmlFor="reg-pass" className="block text-xs font-medium text-[#94A39B] mb-1">
                    Contraseña (mín. 6 caracteres)
                  </label>
                  <input
                    id="reg-pass"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#070A09] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22C55E]"
                  />
                </div>

                {authError && (
                  <p role="alert" className="text-xs text-red-400">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || (discovery ? !discovery.openRegistration : false)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#041208] font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Registrando...' : 'Crear cuenta local'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>

          {discovery?.allowDemoLogin && (
            <div className="mt-6 pt-5 border-t border-white/[0.08]">
              <p className="text-xs text-[#8B9A92] mb-2.5">
                Acceso rápido de prueba LAN (sesión en memoria):
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoAccess('usr_elena')}
                  className="px-3 py-2 rounded-xl bg-[#161D1A] hover:bg-[#1E2723] border border-white/10 text-xs font-medium text-white text-left transition-colors cursor-pointer"
                >
                  <span className="block truncate">Elena Vargas</span>
                  <span className="text-[11px] text-[#22C55E]">elena.vargas</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoAccess('usr_mateo')}
                  className="px-3 py-2 rounded-xl bg-[#161D1A] hover:bg-[#1E2723] border border-white/10 text-xs font-medium text-white text-left transition-colors cursor-pointer"
                >
                  <span className="block truncate">Mateo Silva</span>
                  <span className="text-[11px] text-[#22C55E]">mateo.silva</span>
                </button>
              </div>
            </div>
          )}

          <div className="mt-4 flex items-center justify-between text-[11px] text-[#8B9A92]">
            <span className="inline-flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5" />
              Puerto 3000 / Admin 8080
            </span>
            <span>Sin tráfico WAN</span>
          </div>
        </section>
      </main>
    </div>
  );
};
