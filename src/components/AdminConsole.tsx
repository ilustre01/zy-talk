import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Database,
  Download,
  HardDrive,
  Lock,
  Network,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Shield,
  Square,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { api } from '../services/api';
import { formatBytes } from '../shared/logic';
import type {
  AuditLogEntry,
  DeviceSession,
  LanNetworkInterface,
  PublicUser,
  ServerSettings,
  ServiceNodeStatus,
  UserReport,
} from '../shared/types';
import { BrandLogo } from './BrandLogo';

interface AdminConsoleProps {
  adminConfigured: boolean;
  onBackToClient: () => void;
}

type AdminSection = 'dashboard' | 'users' | 'server' | 'security' | 'storage' | 'network';

export const AdminConsole: React.FC<AdminConsoleProps> = ({
  adminConfigured: initialConfigured,
  onBackToClient,
}) => {
  const [adminConfigured, setAdminConfigured] = useState(initialConfigured);
  const [authenticated, setAuthenticated] = useState(Boolean(api.getAdminToken()));

  useEffect(() => {
    setAdminConfigured(initialConfigured);
  }, [initialConfigured]);
  const [passInput, setPassInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [section, setSection] = useState<AdminSection>('dashboard');

  // Admin overview data
  const [overview, setOverview] = useState<{
    stats: {
      registeredUsers: number;
      maxUsers: number;
      onlineUsers: number;
      connectedSockets: number;
      activeConversations: number;
      totalMessages: number;
      activeCalls: number;
      storage: { totalFiles: number; usedBytes: number; quotaBytes: number; usagePercent: number };
      hardware: {
        hostname: string;
        platform: string;
        cpuModel: string;
        cpuCores: number;
        cpuPercent: number;
        ramTotalMb: number;
        ramUsedMb: number;
        ramPercent: number;
        uptimeSeconds: number;
      };
    };
    users: PublicUser[];
    sessions: DeviceSession[];
    settings: ServerSettings;
    services: ServiceNodeStatus[];
    reports: UserReport[];
    auditLogs: AuditLogEntry[];
  } | null>(null);

  const [networkInfo, setNetworkInfo] = useState<{
    primaryIp: string;
    interfaces: LanNetworkInterface[];
    qrDataUrl: string;
    connectedClients: Array<{ userId: string; sessionId: string; ipAddress: string; connectedAt: string }>;
    diagnostics: {
      ethernetDetected: boolean;
      wifiDetected: boolean;
      websocketListening: boolean;
      localLoopbackOk: boolean;
      wanRequired: boolean;
    };
  } | null>(null);

  const [backups, setBackups] = useState<Array<{ name: string; sizeBytes: number; createdAt: string }>>([]);
  const [deliverables, setDeliverables] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  // Create user modal form
  const [newUsername, setNewUsername] = useState('');
  const [newDisplay, setNewDisplay] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Editable settings draft
  const [settingsDraft, setSettingsDraft] = useState<ServerSettings | null>(null);

  const loadAllAdminData = async () => {
    try {
      const [ov, net, bkp, deliv] = await Promise.all([
        api.getAdminOverview(),
        api.getAdminNetwork(),
        api.getBackups(),
        api.getDeliverables(),
      ]);
      setOverview(ov);
      setSettingsDraft(ov.settings);
      setNetworkInfo(net);
      setBackups(bkp.backups);
      setDeliverables(deliv.files);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sesión administrativa expirada.');
      setAuthenticated(false);
    }
  };

  useEffect(() => {
    if (authenticated) {
      loadAllAdminData();
    }
  }, [authenticated]);

  const handleClaimOrLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = adminConfigured
        ? await api.loginAdmin(passInput)
        : await api.claimAdminPassword(passInput);
      api.setAdminToken(res.token);
      setAdminConfigured(true);
      setAuthenticated(true);
      setPassInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Error de autenticación administrativa.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await api.adminCreateUser({
        username: newUsername,
        displayName: newDisplay,
        password: newPassword,
        role: 'member',
      });
      setNewUsername('');
      setNewDisplay('');
      setNewPassword('');
      setNotice('Usuario local creado correctamente.');
      await loadAllAdminData();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Error al crear usuario.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsDraft) return;
    await api.adminUpdateSettings(settingsDraft);
    setNotice('Parámetros del servidor local actualizados.');
    await loadAllAdminData();
  };

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-[#070A09] text-white flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md bg-[#0F1412] border border-white/[0.08] rounded-2xl p-8 space-y-6">
          <div className="flex items-center justify-between">
            <BrandLogo />
            <button
              type="button"
              onClick={onBackToClient}
              className="text-xs text-[#8B9A92] hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Volver
            </button>
          </div>

          <div>
            <h1 className="text-xl font-semibold text-white">
              {adminConfigured
                ? 'Acceso al Panel Administrativo LAN'
                : 'Configuración inicial de Administrador'}
            </h1>
            <p className="text-xs text-[#8B9A92] mt-1.5 leading-relaxed">
              {adminConfigured
                ? 'Introduce tu clave maestra administrativa para gestionar usuarios, red y copias de seguridad.'
                : 'Aún no se ha definido una contraseña maestra. Establece una contraseña (mínimo 6 caracteres) para reclamar el control administrativo de este servidor.'}
            </p>
          </div>

          <form onSubmit={handleClaimOrLogin} className="space-y-4">
            <div>
              <label htmlFor="admin-pass" className="block text-xs text-[#94A39B] mb-1.5">
                {adminConfigured ? 'Clave administrativa' : 'Nueva clave maestra de administrador'}
              </label>
              <input
                id="admin-pass"
                type="password"
                required
                minLength={6}
                value={passInput}
                onChange={(e) => setPassInput(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-2.5 rounded-xl bg-[#070A09] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22C55E]"
              />
            </div>

            {authError && (
              <p role="alert" className="text-xs text-red-400">
                {authError}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#041208] text-sm font-semibold cursor-pointer"
            >
              {adminConfigured ? 'Entrar al Panel Admin' : 'Guardar clave y abrir panel'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070A09] text-white flex flex-col">
      {/* Top Bar */}
      <header className="px-6 py-3.5 border-b border-white/[0.08] bg-[#0B0F0D] flex items-center justify-between gap-8">
        <BrandLogo />

        <nav aria-label="Secciones administrativas" className="hidden lg:flex items-center gap-6 text-xs text-[#94A39B]">
          <button
            type="button"
            onClick={() => setSection('dashboard')}
            className={`whitespace-nowrap shrink-0 cursor-pointer ${section === 'dashboard' ? 'text-[#22C55E] font-medium' : 'hover:text-white'}`}
          >
            Dashboard
          </button>
          <button
            type="button"
            onClick={() => setSection('users')}
            className={`whitespace-nowrap shrink-0 cursor-pointer ${section === 'users' ? 'text-[#22C55E] font-medium' : 'hover:text-white'}`}
          >
            Usuarios
          </button>
          <button
            type="button"
            onClick={() => setSection('server')}
            className={`whitespace-nowrap shrink-0 cursor-pointer ${section === 'server' ? 'text-[#22C55E] font-medium' : 'hover:text-white'}`}
          >
            Servidor
          </button>
          <button
            type="button"
            onClick={() => setSection('network')}
            className={`whitespace-nowrap shrink-0 cursor-pointer ${section === 'network' ? 'text-[#22C55E] font-medium' : 'hover:text-white'}`}
          >
            Red LAN
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={loadAllAdminData}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#161D1A] border border-white/10 text-xs text-white cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#22C55E]" />
            Actualizar
          </button>
          <button
            type="button"
            onClick={onBackToClient}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#22C55E] text-[#041208] text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Volver al cliente
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Sidebar */}
        <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-white/[0.08] bg-[#0B0F0D] p-4 flex md:flex-col gap-1.5 overflow-x-auto shrink-0">
          {(
            [
              ['dashboard', 'Dashboard', Activity],
              ['users', 'Usuarios', Users],
              ['server', 'Servidor', Server],
              ['security', 'Seguridad', Shield],
              ['storage', 'Almacenamiento', HardDrive],
              ['network', 'Red LAN y Despliegue', Network],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                section === id
                  ? 'bg-[#0B2E1B] border border-[#22C55E]/40 text-white'
                  : 'text-[#8B9A92] hover:text-white hover:bg-white/[0.03]'
              }`}
            >
              <Icon className="w-4 h-4 text-[#22C55E] shrink-0" />
              {label}
            </button>
          ))}
        </aside>

        {/* Main Viewport */}
        <main className="flex-1 overflow-y-auto p-6 space-y-6">
          {notice && (
            <div className="px-4 py-3 rounded-xl bg-[#0B2E1B] border border-[#22C55E]/30 text-xs text-[#34D399] flex items-center justify-between">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice(null)} className="underline cursor-pointer">
                Cerrar
              </button>
            </div>
          )}

          {overview && section === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#0F1412] border border-white/[0.08] rounded-xl p-4">
                  <p className="text-xs text-[#8B9A92]">Usuarios registrados</p>
                  <p className="text-2xl font-semibold text-white font-mono-tabular mt-1">
                    {overview.stats.registeredUsers} / {overview.stats.maxUsers}
                  </p>
                </div>
                <div className="bg-[#0F1412] border border-white/[0.08] rounded-xl p-4">
                  <p className="text-xs text-[#8B9A92]">Conectados ahora</p>
                  <p className="text-2xl font-semibold text-[#22C55E] font-mono-tabular mt-1">
                    {overview.stats.onlineUsers} ({overview.stats.connectedSockets} WS)
                  </p>
                </div>
                <div className="bg-[#0F1412] border border-white/[0.08] rounded-xl p-4">
                  <p className="text-xs text-[#8B9A92]">Chats / Llamadas en curso</p>
                  <p className="text-2xl font-semibold text-white font-mono-tabular mt-1">
                    {overview.stats.activeConversations} · {overview.stats.activeCalls}
                  </p>
                </div>
                <div className="bg-[#0F1412] border border-white/[0.08] rounded-xl p-4">
                  <p className="text-xs text-[#8B9A92]">CPU / RAM del nodo</p>
                  <p className="text-2xl font-semibold text-white font-mono-tabular mt-1">
                    {overview.stats.hardware.cpuPercent}% · {overview.stats.hardware.ramPercent}%
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#0F1412] border border-white/[0.08] rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-white">Estado de servicios locales</h2>
                  <div className="divide-y divide-white/[0.06]">
                    {overview.services.map((svc) => (
                      <div key={svc.id} className="py-2.5 flex items-center justify-between text-xs">
                        <div>
                          <p className="text-white font-medium">{svc.name}</p>
                          <p className="text-[#8B9A92]">
                            {svc.role}{svc.port > 0 ? ` · Puerto ${svc.port}` : ''}
                          </p>
                        </div>
                        <span
                          className={`font-medium ${
                            svc.status === 'running' ? 'text-[#22C55E]' : 'text-red-400'
                          }`}
                        >
                          {svc.status === 'running' ? 'Activo' : 'Detenido'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-[#0F1412] border border-white/[0.08] rounded-2xl p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-white">Registro reciente de actividad</h2>
                  <div className="divide-y divide-white/[0.06] max-h-64 overflow-y-auto">
                    {overview.auditLogs.map((log) => (
                      <div key={log.id} className="py-2.5 text-xs">
                        <div className="flex justify-between text-[#8B9A92] font-mono-tabular">
                          <span className="text-[#22C55E]">{log.action}</span>
                          <span>{new Date(log.createdAt).toLocaleTimeString('es-ES')}</span>
                        </div>
                        <p className="text-white mt-0.5">{log.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {overview && section === 'users' && (
            <div className="space-y-6">
              <form
                onSubmit={handleCreateUser}
                className="bg-[#0F1412] border border-white/[0.08] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
              >
                <div>
                  <label htmlFor="adm-new-user" className="block text-xs text-[#94A39B] mb-1">
                    Usuario
                  </label>
                  <input
                    id="adm-new-user"
                    required
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="ej. ana.sistemas"
                    className="w-full px-3 py-2 rounded-lg bg-[#070A09] border border-white/10 text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="adm-new-disp" className="block text-xs text-[#94A39B] mb-1">
                    Nombre visible
                  </label>
                  <input
                    id="adm-new-disp"
                    required
                    value={newDisplay}
                    onChange={(e) => setNewDisplay(e.target.value)}
                    placeholder="Ana Gómez"
                    className="w-full px-3 py-2 rounded-lg bg-[#070A09] border border-white/10 text-xs text-white"
                  />
                </div>
                <div>
                  <label htmlFor="adm-new-pass" className="block text-xs text-[#94A39B] mb-1">
                    Contraseña
                  </label>
                  <input
                    id="adm-new-pass"
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mín. 6 caracteres"
                    className="w-full px-3 py-2 rounded-lg bg-[#070A09] border border-white/10 text-xs text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg bg-[#22C55E] text-[#041208] text-xs font-semibold cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Crear usuario
                </button>
              </form>

              <div className="bg-[#0F1412] border border-white/[0.08] rounded-2xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-[#8B9A92]">
                      <th className="py-3 px-4">Usuario</th>
                      <th className="py-3 px-4">Estado</th>
                      <th className="py-3 px-4">Rol</th>
                      <th className="py-3 px-4 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {overview.users.map((u) => (
                      <tr key={u.id}>
                        <td className="py-3 px-4">
                          <p className="text-white font-medium">{u.displayName}</p>
                          <p className="text-[#8B9A92] font-mono-tabular">@{u.username}</p>
                        </td>
                        <td className="py-3 px-4">
                          <span className={u.blocked ? 'text-red-400' : 'text-[#22C55E]'}>
                            {u.blocked ? 'Bloqueado' : u.presence}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-[#94A39B]">{u.role}</td>
                        <td className="py-3 px-4 text-right space-x-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await api.adminUpdateUser(u.id, { blocked: !u.blocked });
                              await loadAllAdminData();
                            }}
                            className="px-2.5 py-1 rounded bg-[#161D1A] text-white cursor-pointer"
                          >
                            {u.blocked ? 'Desbloquear' : 'Bloquear'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.adminUpdateUser(u.id, { revokeDevices: true });
                              setNotice(`Sesiones de ${u.username} revocadas.`);
                              await loadAllAdminData();
                            }}
                            className="px-2.5 py-1 rounded bg-[#161D1A] text-amber-300 cursor-pointer"
                          >
                            Revocar sesiones
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.adminDeleteUser(u.id);
                              await loadAllAdminData();
                            }}
                            aria-label={`Eliminar usuario ${u.username}`}
                            className="p-1.5 rounded bg-[#161D1A] text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bg-[#0F1412] border border-white/[0.08] rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-white">
                  Reportes internos de usuarios ({overview.reports.length})
                </h3>
                {overview.reports.length === 0 ? (
                  <p className="text-xs text-[#8B9A92]">No hay reportes pendientes de revisión.</p>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {overview.reports.map((rep) => (
                      <div key={rep.id} className="py-2.5 flex items-center justify-between text-xs">
                        <div>
                          <p className="text-white font-medium">
                            Objetivo: {rep.targetUserId} · Motivo: {rep.reason}
                          </p>
                          <p className="text-[#8B9A92] font-mono-tabular">
                            Reportado por {rep.reporterId} · {new Date(rep.createdAt).toLocaleString('es-ES')}
                          </p>
                        </div>
                        <span className="text-[#22C55E]">Registrado</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {overview && settingsDraft && section === 'server' && (
            <div className="space-y-6">
              <form
                onSubmit={handleSaveSettings}
                className="bg-[#0F1412] border border-white/[0.08] rounded-2xl p-6 space-y-4 max-w-2xl"
              >
                <h2 className="text-base font-semibold text-white">Configuración del Servidor LAN</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="srv-name" className="block text-xs text-[#94A39B] mb-1">
                      Nombre del servidor
                    </label>
                    <input
                      id="srv-name"
                      value={settingsDraft.serverName}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, serverName: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#070A09] border border-white/10 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="srv-ip" className="block text-xs text-[#94A39B] mb-1">
                      IP local anunciada
                    </label>
                    <input
                      id="srv-ip"
                      value={settingsDraft.localIp}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, localIp: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#070A09] border border-white/10 text-xs text-white font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label htmlFor="srv-http" className="block text-xs text-[#94A39B] mb-1">
                      Puerto HTTP cliente
                    </label>
                    <input
                      id="srv-http"
                      type="number"
                      value={settingsDraft.httpPort}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, httpPort: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#070A09] border border-white/10 text-xs text-white font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label htmlFor="srv-adm" className="block text-xs text-[#94A39B] mb-1">
                      Puerto Panel Admin
                    </label>
                    <input
                      id="srv-adm"
                      type="number"
                      value={settingsDraft.adminPort}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, adminPort: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#070A09] border border-white/10 text-xs text-white font-mono-tabular"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#22C55E] text-[#041208] text-xs font-semibold cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  Guardar configuración
                </button>
              </form>

              <div className="bg-[#0F1412] border border-white/[0.08] rounded-2xl p-6 space-y-3">
                <h3 className="text-sm font-semibold text-white">Control de módulos del servidor</h3>
                <div className="space-y-2">
                  {overview.services.map((svc) => (
                    <div
                      key={svc.id}
                      className="p-3 rounded-xl bg-[#070A09] border border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="text-white font-medium">{svc.name}</p>
                        <p className="text-[#8B9A92]">
                          {svc.role} · Puerto {svc.port}
                        </p>
                      </div>
                      {svc.id !== 'srv_api' && svc.id !== 'srv_storage' ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await api.adminControlService(svc.id, 'start');
                              await loadAllAdminData();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#161D1A] text-[#22C55E] cursor-pointer"
                          >
                            <Play className="w-3 h-3" /> Iniciar
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.adminControlService(svc.id, 'restart');
                              await loadAllAdminData();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#161D1A] text-white cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" /> Reiniciar
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.adminControlService(svc.id, 'stop');
                              await loadAllAdminData();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#161D1A] text-red-400 cursor-pointer"
                          >
                            <Square className="w-3 h-3" /> Detener
                          </button>
                        </div>
                      ) : (
                        <span className="text-[#8B9A92]">Administrado por Windows</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {overview && settingsDraft && section === 'security' && (
            <div className="space-y-6 max-w-3xl">
              <div className="bg-[#0F1412] border border-white/[0.08] rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-white">Políticas de Seguridad LAN</h2>
                <label className="flex items-center justify-between p-3 rounded-xl bg-[#070A09] border border-white/[0.06] text-xs cursor-pointer">
                  <span>Permitir registro abierto dentro de la red local</span>
                  <input
                    type="checkbox"
                    checked={settingsDraft.openRegistration}
                    onChange={async (e) => {
                      const next = { ...settingsDraft, openRegistration: e.target.checked };
                      setSettingsDraft(next);
                      await api.adminUpdateSettings({ openRegistration: e.target.checked });
                      await loadAllAdminData();
                    }}
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl bg-[#070A09] border border-white/[0.06] text-xs cursor-pointer">
                  <span>Autorización obligatoria de nuevos dispositivos por administrador</span>
                  <input
                    type="checkbox"
                    checked={settingsDraft.requireDeviceAuth}
                    onChange={async (e) => {
                      const next = { ...settingsDraft, requireDeviceAuth: e.target.checked };
                      setSettingsDraft(next);
                      await api.adminUpdateSettings({ requireDeviceAuth: e.target.checked });
                      await loadAllAdminData();
                    }}
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl bg-[#070A09] border border-white/[0.06] text-xs cursor-pointer">
                  <span>TLS local con certificados configurados</span>
                  <input
                    type="checkbox"
                    checked={settingsDraft.tlsEnabled}
                    onChange={async (e) => {
                      const next = { ...settingsDraft, tlsEnabled: e.target.checked };
                      setSettingsDraft(next);
                      await api.adminUpdateSettings({ tlsEnabled: e.target.checked });
                      await loadAllAdminData();
                    }}
                  />
                </label>
              </div>

              <div className="bg-[#0F1412] border border-white/[0.08] rounded-2xl p-6 space-y-3">
                <h3 className="text-sm font-semibold text-white">
                  Sesiones y dispositivos activos ({overview.sessions.length})
                </h3>
                {overview.sessions.map((s) => (
                  <div
                    key={s.id}
                    className="p-3 rounded-xl bg-[#070A09] border border-white/[0.06] flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="text-white font-medium">{s.deviceName}</p>
                      <p className="text-[#8B9A92] font-mono-tabular">
                        Usuario {s.userId} · IP {s.ipAddress}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.adminRevokeSession(s.id);
                        await loadAllAdminData();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-red-950/50 text-red-300 cursor-pointer"
                    >
                      Revocar acceso
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {overview && settingsDraft && section === 'storage' && (
            <div className="space-y-6 max-w-4xl">
              <div className="bg-[#0F1412] border border-white/[0.08] rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-white">Almacenamiento y Copias de Seguridad</h2>
                  <p className="text-xs text-[#8B9A92] mt-1 font-mono-tabular">
                    {overview.stats.storage.totalFiles} archivos ·{' '}
                    {formatBytes(overview.stats.storage.usedBytes)} usados · Límite por archivo:{' '}
                    {settingsDraft.maxUploadMb} MB
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await api.createBackup();
                    setNotice('Copia de seguridad local generada en data/backups/.');
                    await loadAllAdminData();
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#22C55E] text-[#041208] text-xs font-semibold cursor-pointer"
                >
                  <Database className="w-4 h-4" />
                  Crear copia de seguridad
                </button>
              </div>

              <div className="bg-[#0F1412] border border-white/[0.08] rounded-2xl p-6 space-y-3">
                <h3 className="text-sm font-semibold text-white">Respaldos disponibles ({backups.length})</h3>
                {backups.length === 0 ? (
                  <p className="text-xs text-[#8B9A92]">
                    Aún no has creado copias de seguridad manuales.
                  </p>
                ) : (
                  backups.map((b) => (
                    <div
                      key={b.name}
                      className="p-3 rounded-xl bg-[#070A09] border border-white/[0.06] flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="text-white font-mono-tabular">{b.name}</p>
                        <p className="text-[#8B9A92] font-mono-tabular">
                          {formatBytes(b.sizeBytes)} · {new Date(b.createdAt).toLocaleString('es-ES')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            api.downloadProtected(
                              `/api/admin/backups/${encodeURIComponent(b.name)}/download`,
                              b.name,
                              true,
                            )
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#161D1A] text-[#22C55E] cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Descargar
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.restoreBackup(b.name);
                            setNotice(`Respaldo ${b.name} restaurado.`);
                            await loadAllAdminData();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#161D1A] text-white cursor-pointer"
                        >
                          Restaurar
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {networkInfo && section === 'network' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-[#0F1412] border border-white/[0.08] rounded-2xl p-6 space-y-4">
                  <h2 className="text-base font-semibold text-white">
                    Interfaces Ethernet y Wi-Fi detectadas
                  </h2>
                  <div className="space-y-2">
                    {networkInfo.interfaces.map((iface, idx) => (
                      <div
                        key={`${iface.name}-${idx}`}
                        className="p-3 rounded-xl bg-[#070A09] border border-white/[0.06] flex items-center justify-between text-xs"
                      >
                        <div>
                          <p className="text-white font-medium">
                            {iface.name} ({iface.kind.toUpperCase()})
                          </p>
                          <p className="text-[#8B9A92] font-mono-tabular">
                            MAC {iface.mac} · Máscara {iface.netmask}
                          </p>
                        </div>
                        <span className="font-mono-tabular text-[#22C55E] font-medium">
                          {iface.address}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-5 bg-[#0F1412] border border-white/[0.08] rounded-2xl p-6 flex flex-col items-center justify-center text-center space-y-3">
                  <img
                    src={networkInfo.qrDataUrl}
                    alt="QR de conexión directa LAN"
                    className="w-40 h-40 rounded-xl border border-white/10"
                    referrerPolicy="no-referrer"
                  />
                  <p className="text-sm font-medium text-white">QR de conexión directa</p>
                  <p className="text-xs text-[#22C55E] font-mono-tabular">
                    http://{networkInfo.primaryIp}
                  </p>
                </div>
              </div>

              <div className="bg-[#0F1412] border border-white/[0.08] rounded-2xl p-6 space-y-3">
                <h3 className="text-sm font-semibold text-white">
                  Archivos de infraestructura, scripts Windows (.ps1) y cliente Flutter ({deliverables.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {deliverables.map((filePath) => (
                    <button
                      key={filePath}
                      type="button"
                      onClick={() =>
                        api.downloadProtected(
                          `/api/admin/deliverables/download?path=${encodeURIComponent(filePath)}`,
                          filePath.split('/').pop() || 'file',
                          true,
                        )
                      }
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#070A09] border border-white/[0.06] hover:border-[#22C55E]/40 text-xs text-left cursor-pointer"
                    >
                      <span className="text-white font-mono-tabular truncate">{filePath}</span>
                      <Download className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
