import React, { useState } from 'react';
import { Clock, Eye, Plus, Save, Upload } from 'lucide-react';
import { api } from '../services/api';
import type { PublicUser, StatusPost } from '../shared/types';

interface StatusAndProfileViewProps {
  currentUser: PublicUser;
  statuses: StatusPost[];
  usersById: Record<string, PublicUser>;
  onUserUpdated: (user: PublicUser) => void;
  onRefreshStatuses: () => Promise<void>;
}

const AVATAR_PRESETS = [
  '/src/assets/images/avatar_elena_1796713813387.jpg',
  '/src/assets/images/avatar_mateo_1796713813458.jpg',
  '/src/assets/images/avatar_sofia_1796713813141.jpg',
  '/src/assets/images/avatar_admin_1796713814807.jpg',
];

export const StatusAndProfileView: React.FC<StatusAndProfileViewProps> = ({
  currentUser,
  statuses,
  usersById,
  onUserUpdated,
  onRefreshStatuses,
}) => {
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [bio, setBio] = useState(currentUser.bio);
  const [phone, setPhone] = useState(currentUser.phone || '');
  const [presence, setPresence] = useState<PublicUser['presence']>(currentUser.presence);
  const [avatarUrl, setAvatarUrl] = useState(currentUser.avatarUrl);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<string | null>(null);

  // Status creation state
  const [statusKind, setStatusKind] = useState<'text' | 'image' | 'video'>('text');
  const [statusText, setStatusText] = useState('');
  const [statusMediaUrl, setStatusMediaUrl] = useState('');
  const [statusPrivacy, setStatusPrivacy] = useState<'all' | 'contacts'>('all');
  const [durationHours, setDurationHours] = useState(24);
  const [statusBg, setStatusBg] = useState('#0B2E1B');
  const [postingStatus, setPostingStatus] = useState(false);
  const [activeStatusModal, setActiveStatusModal] = useState<StatusPost | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileFeedback(null);
    try {
      const res = await api.updateProfile({
        displayName,
        bio,
        phone,
        presence,
        avatarUrl,
      });
      onUserUpdated(res.user);
      setProfileFeedback('Perfil local actualizado correctamente.');
    } catch (err) {
      setProfileFeedback(err instanceof Error ? err.message : 'Error al actualizar perfil.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUploadStatusMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await api.uploadFileWithProgress(file, undefined, () => undefined);
    setStatusMediaUrl(res.attachment.url);
    if (file.type.startsWith('video/')) setStatusKind('video');
    else setStatusKind('image');
  };

  const handlePublishStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    setPostingStatus(true);
    try {
      await api.createStatus({
        kind: statusKind,
        text: statusText || undefined,
        mediaUrl: statusMediaUrl || undefined,
        backgroundHex: statusBg,
        privacy: statusPrivacy,
        durationHours,
      });
      setStatusText('');
      setStatusMediaUrl('');
      await onRefreshStatuses();
    } finally {
      setPostingStatus(false);
    }
  };

  const handleOpenStatus = async (st: StatusPost) => {
    setActiveStatusModal(st);
    await api.viewStatus(st.id).catch(() => undefined);
    await onRefreshStatuses();
  };

  return (
    <div className="flex-1 bg-[#070A09] overflow-y-auto p-6">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Profile Editor */}
        <section className="lg:col-span-5 bg-[#0F1412] border border-white/[0.08] rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-white">Perfil de Usuario LAN</h2>
            <p className="text-xs text-[#8B9A92] mt-0.5">
              Identidad local @{currentUser.username}
            </p>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <span className="block text-xs font-medium text-[#94A39B] mb-2">
                Fotografía de perfil
              </span>
              <div className="flex items-center gap-3">
                {AVATAR_PRESETS.map((src, idx) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setAvatarUrl(src)}
                    aria-label={`Seleccionar avatar ${idx + 1}`}
                    className={`rounded-xl overflow-hidden border-2 cursor-pointer transition-all ${
                      avatarUrl === src ? 'border-[#22C55E] scale-105' : 'border-transparent opacity-70'
                    }`}
                  >
                    <img
                      src={src}
                      alt={`Avatar predefinido ${idx + 1}`}
                      className="w-12 h-12 object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="prof-name" className="block text-xs font-medium text-[#94A39B] mb-1">
                Nombre visible
              </label>
              <input
                id="prof-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#070A09] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22C55E]"
              />
            </div>

            <div>
              <label htmlFor="prof-phone" className="block text-xs font-medium text-[#94A39B] mb-1">
                Teléfono interno
              </label>
              <input
                id="prof-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#070A09] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22C55E]"
              />
            </div>

            <div>
              <label htmlFor="prof-bio" className="block text-xs font-medium text-[#94A39B] mb-1">
                Descripción personal
              </label>
              <textarea
                id="prof-bio"
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#070A09] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22C55E]"
              />
            </div>

            <div>
              <label htmlFor="prof-presence" className="block text-xs font-medium text-[#94A39B] mb-1">
                Estado de actividad
              </label>
              <select
                id="prof-presence"
                value={presence}
                onChange={(e) => setPresence(e.target.value as PublicUser['presence'])}
                className="w-full px-3.5 py-2 rounded-xl bg-[#070A09] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22C55E]"
              >
                <option value="available">Disponible</option>
                <option value="busy">Ocupado</option>
                <option value="offline">Desconectado (invisible)</option>
              </select>
            </div>

            {profileFeedback && <p className="text-xs text-[#22C55E]">{profileFeedback}</p>}

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#041208] text-xs font-semibold cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {savingProfile ? 'Guardando...' : 'Guardar perfil'}
            </button>
          </form>
        </section>

        {/* Right: Status Composer & Active Feed */}
        <section className="lg:col-span-7 space-y-6">
          <div className="bg-[#0F1412] border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-white">Publicar Estado Local</h2>
            <form onSubmit={handlePublishStatus} className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {(['text', 'image', 'video'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setStatusKind(k)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      statusKind === k
                        ? 'bg-[#22C55E] text-[#041208]'
                        : 'bg-[#161D1A] text-[#94A39B] hover:text-white'
                    }`}
                  >
                    {k === 'text' ? 'Estado de texto' : k === 'image' ? 'Fotografía' : 'Vídeo'}
                  </button>
                ))}
              </div>

              {statusKind !== 'text' && (
                <div>
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#161D1A] border border-white/10 text-xs text-white cursor-pointer hover:border-[#22C55E]/40">
                    <Upload className="w-4 h-4 text-[#22C55E]" />
                    <span>Seleccionar archivo multimedia local</span>
                    <input
                      type="file"
                      accept={statusKind === 'image' ? 'image/*' : 'video/*'}
                      onChange={handleUploadStatusMedia}
                      className="hidden"
                    />
                  </label>
                  {statusMediaUrl && (
                    <p className="text-xs text-[#22C55E] mt-1.5">Archivo cargado en el servidor local.</p>
                  )}
                </div>
              )}

              <textarea
                rows={2}
                value={statusText}
                onChange={(e) => setStatusText(e.target.value)}
                placeholder="Comparte una actualización con tu red local..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070A09] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22C55E]"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="st-privacy" className="block text-[11px] text-[#8B9A92] mb-1">
                    Privacidad
                  </label>
                  <select
                    id="st-privacy"
                    value={statusPrivacy}
                    onChange={(e) => setStatusPrivacy(e.target.value as 'all' | 'contacts')}
                    className="w-full px-3 py-2 rounded-lg bg-[#070A09] border border-white/10 text-xs text-white"
                  >
                    <option value="all">Toda la red local</option>
                    <option value="contacts">Solo mis contactos</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="st-hours" className="block text-[11px] text-[#8B9A92] mb-1">
                    Duración (horas)
                  </label>
                  <select
                    id="st-hours"
                    value={durationHours}
                    onChange={(e) => setDurationHours(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-[#070A09] border border-white/10 text-xs text-white"
                  >
                    <option value={6}>6 horas</option>
                    <option value={12}>12 horas</option>
                    <option value={24}>24 horas</option>
                    <option value={48}>48 horas</option>
                  </select>
                </div>

                <div>
                  <span className="block text-[11px] text-[#8B9A92] mb-1">Fondo</span>
                  <div className="flex items-center gap-2 pt-1">
                    {['#0B2E1B', '#111714', '#1E293B', '#142E27'].map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Color de fondo ${hex}`}
                        onClick={() => setStatusBg(hex)}
                        style={{ backgroundColor: hex }}
                        className={`w-6 h-6 rounded-md border cursor-pointer ${
                          statusBg === hex ? 'border-[#22C55E]' : 'border-white/15'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={postingStatus}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#041208] text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {postingStatus ? 'Publicando...' : 'Publicar estado'}
              </button>
            </form>
          </div>

          <div className="bg-[#0F1412] border border-white/[0.08] rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-white">Estados recientes ({statuses.length})</h3>
            {statuses.length === 0 ? (
              <p className="text-xs text-[#8B9A92]">No hay estados activos actualmente.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {statuses.map((st) => {
                  const author = usersById[st.userId];
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => handleOpenStatus(st)}
                      className="text-left p-4 rounded-xl bg-[#070A09] border border-white/[0.08] hover:border-[#22C55E]/40 transition-colors cursor-pointer space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white truncate">
                          {author?.displayName || 'Usuario LAN'}
                        </span>
                        <span className="text-[11px] text-[#8B9A92] inline-flex items-center gap-1 font-mono-tabular">
                          <Eye className="w-3 h-3" /> {st.viewerIds.length}
                        </span>
                      </div>
                      <p className="text-xs text-[#C6D1CB] line-clamp-2">
                        {st.text || `Estado multimedia (${st.kind})`}
                      </p>
                      <p className="text-[11px] text-[#8B9A92] inline-flex items-center gap-1 font-mono-tabular">
                        <Clock className="w-3 h-3" /> Expira{' '}
                        {new Date(st.expiresAt).toLocaleTimeString('es-ES', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {activeStatusModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            className="w-full max-w-md rounded-2xl border border-white/15 p-6 space-y-4"
            style={{ backgroundColor: activeStatusModal.backgroundHex || '#0B2E1B' }}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white">
                {usersById[activeStatusModal.userId]?.displayName || 'Usuario'}
              </span>
              <button
                type="button"
                onClick={() => setActiveStatusModal(null)}
                className="px-3 py-1 rounded-lg bg-black/40 text-xs text-white cursor-pointer"
              >
                Cerrar
              </button>
            </div>
            {activeStatusModal.mediaUrl && activeStatusModal.kind === 'image' && (
              <img
                src={`${activeStatusModal.mediaUrl}?inline=1`}
                alt="Estado visual"
                className="w-full max-h-72 object-cover rounded-xl"
                referrerPolicy="no-referrer"
              />
            )}
            {activeStatusModal.mediaUrl && activeStatusModal.kind === 'video' && (
              <video
                src={`${activeStatusModal.mediaUrl}?inline=1`}
                controls
                className="w-full max-h-72 rounded-xl"
              />
            )}
            {activeStatusModal.text && (
              <p className="text-base text-white leading-relaxed py-4">{activeStatusModal.text}</p>
            )}
            <p className="text-[11px] text-white/70 font-mono-tabular">
              Visto por {activeStatusModal.viewerIds.length} personas · Privacidad:{' '}
              {activeStatusModal.privacy === 'all' ? 'Toda la LAN' : 'Solo contactos'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
