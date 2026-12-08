import React, { useState } from 'react';
import {
  Ban,
  Flag,
  MessageSquare,
  Phone,
  Search,
  UserPlus,
  Video,
} from 'lucide-react';
import { api } from '../services/api';
import type { PublicUser } from '../shared/types';

export interface DirectoryUser extends PublicUser {
  isContact: boolean;
  isBlockedByMe: boolean;
}

interface ContactsViewProps {
  currentUser: PublicUser;
  users: DirectoryUser[];
  onRefreshUsers: () => Promise<void>;
  onStartChat: (userId: string) => Promise<void>;
  onStartCall: (userId: string, type: 'voice' | 'video') => Promise<void>;
}

export const ContactsView: React.FC<ContactsViewProps> = ({
  currentUser,
  users,
  onRefreshUsers,
  onStartChat,
  onStartCall,
}) => {
  const [search, setSearch] = useState('');
  const [reportingUser, setReportingUser] = useState<DirectoryUser | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const filtered = users.filter((u) => {
    if (u.id === currentUser.id) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      (u.phone && u.phone.toLowerCase().includes(q))
    );
  });

  const handleAddContact = async (userId: string) => {
    await api.addContact(userId);
    await onRefreshUsers();
    setFeedback('Contacto agregado a tu libreta local.');
  };

  const handleToggleBlock = async (u: DirectoryUser) => {
    const res = await api.toggleBlockContact(u.id);
    await onRefreshUsers();
    setFeedback(res.blocked ? `${u.displayName} bloqueado.` : `${u.displayName} desbloqueado.`);
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingUser || reportReason.trim().length < 3) return;
    await api.reportContact(reportingUser.id, reportReason);
    setReportingUser(null);
    setReportReason('');
    setFeedback('Reporte enviado al administrador local.');
  };

  const presenceLabel = (p: PublicUser['presence']) => {
    if (p === 'available') return 'Disponible';
    if (p === 'busy') return 'Ocupado';
    return 'Desconectado';
  };

  return (
    <div className="flex-1 flex flex-col bg-[#070A09] overflow-hidden">
      <div className="px-6 py-5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-white">Directorio y Contactos LAN</h2>
          <p className="text-xs text-[#8B9A92] mt-0.5">
            {filtered.length} usuarios visibles en la red local
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#8B9A92] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Buscar contactos en red local"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, usuario o teléfono..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0F1412] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22C55E]"
          />
        </div>
      </div>

      {feedback && (
        <div className="mx-6 mt-4 px-4 py-2.5 rounded-xl bg-[#0B2E1B] border border-[#22C55E]/30 text-xs text-[#34D399] flex items-center justify-between">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="underline cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-6">
        {filtered.length === 0 ? (
          <div className="text-center py-16 text-sm text-[#8B9A92]">
            No hay usuarios que coincidan con tu búsqueda local.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((u) => (
              <div
                key={u.id}
                className="bg-[#0F1412] border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-3.5">
                  <img
                    src={u.avatarUrl}
                    alt={u.displayName}
                    className="w-12 h-12 rounded-xl object-cover border border-white/10 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-white truncate">{u.displayName}</h3>
                      <span
                        className={`text-[11px] font-medium whitespace-nowrap ${
                          u.presence === 'available'
                            ? 'text-[#22C55E]'
                            : u.presence === 'busy'
                              ? 'text-amber-400'
                              : 'text-[#8B9A92]'
                        }`}
                      >
                        {presenceLabel(u.presence)}
                      </span>
                    </div>
                    <p className="text-xs text-[#8B9A92] font-mono-tabular truncate">
                      @{u.username} {u.phone ? `· ${u.phone}` : ''}
                    </p>
                    <p className="text-xs text-[#94A39B] mt-2 line-clamp-2">{u.bio}</p>
                  </div>
                </div>

                <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onStartChat(u.id)}
                    aria-label={`Chatear con ${u.displayName}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-[#041208] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Mensaje
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartCall(u.id, 'voice')}
                    aria-label={`Llamada de voz a ${u.displayName}`}
                    className="p-2 rounded-lg bg-[#161D1A] hover:bg-[#1E2723] border border-white/10 text-white transition-colors cursor-pointer"
                  >
                    <Phone className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartCall(u.id, 'video')}
                    aria-label={`Videollamada a ${u.displayName}`}
                    className="p-2 rounded-lg bg-[#161D1A] hover:bg-[#1E2723] border border-white/10 text-white transition-colors cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5" />
                  </button>
                  {!u.isContact && (
                    <button
                      type="button"
                      onClick={() => handleAddContact(u.id)}
                      aria-label={`Agregar a ${u.displayName}`}
                      className="p-2 rounded-lg bg-[#161D1A] hover:bg-[#1E2723] border border-white/10 text-[#22C55E] transition-colors cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleToggleBlock(u)}
                    aria-label={u.isBlockedByMe ? `Desbloquear a ${u.displayName}` : `Bloquear a ${u.displayName}`}
                    className={`p-2 rounded-lg border text-xs transition-colors cursor-pointer ml-auto ${
                      u.isBlockedByMe
                        ? 'bg-red-950/50 border-red-500/40 text-red-300'
                        : 'bg-[#161D1A] border-white/10 text-[#8B9A92] hover:text-white'
                    }`}
                  >
                    <Ban className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportingUser(u)}
                    aria-label={`Reportar a ${u.displayName}`}
                    className="p-2 rounded-lg bg-[#161D1A] border border-white/10 text-[#8B9A92] hover:text-amber-300 transition-colors cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {reportingUser && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-md bg-[#0F1412] border border-white/15 rounded-2xl p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-white">
              Reportar a {reportingUser.displayName} al administrador
            </h3>
            <textarea
              required
              minLength={3}
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe el motivo del reporte interno..."
              className="w-full p-3 rounded-xl bg-[#070A09] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22C55E]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportingUser(null)}
                className="px-4 py-2 rounded-lg bg-[#161D1A] text-xs text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#22C55E] text-[#041208] text-xs font-semibold cursor-pointer"
              >
                Enviar reporte
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
