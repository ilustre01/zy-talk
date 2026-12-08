import React, { useEffect, useState } from 'react';
import { ArrowLeft, Camera, MessageSquare, Phone, Tv, Users, Video } from 'lucide-react';
import type { Conversation, PublicUser } from '../shared/types';
import { BrandLogo } from './BrandLogo';

interface TvModeViewProps {
  currentUser: PublicUser | null;
  conversations: Conversation[];
  usersById: Record<string, PublicUser>;
  onStartCall: (convId: string, type: 'voice' | 'video') => void;
  onOpenChat: (convId: string) => void;
  onExitTvMode: () => void;
}

export const TvModeView: React.FC<TvModeViewProps> = ({
  currentUser,
  conversations,
  usersById,
  onStartCall,
  onOpenChat,
  onExitTvMode,
}) => {
  const [selectedNav, setSelectedNav] = useState<'chats' | 'contacts' | 'usb'>('chats');
  const [usbSummary, setUsbSummary] = useState<string>('Sin explorar periféricos USB todavía.');

  const probeUsbDevices = async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cams = devices.filter((d) => d.kind === 'videoinput').length;
      const mics = devices.filter((d) => d.kind === 'audioinput').length;
      setUsbSummary(`Detectados: ${cams} cámara(s) y ${mics} micrófono(s) disponibles para TV.`);
    } catch {
      setUsbSummary('El navegador del televisor requiere permiso para consultar cámaras/micrófonos USB.');
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onExitTvMode();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onExitTvMode]);

  const contactList = Object.values(usersById).filter((u) => u.id !== currentUser?.id);

  return (
    <div className="min-h-screen bg-[#050807] text-white flex flex-col">
      {/* TV Header */}
      <header className="px-10 py-6 border-b border-white/10 bg-[#0B0F0D] flex items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <BrandLogo size={40} />
          <span className="text-sm text-[#22C55E] font-medium inline-flex items-center gap-2">
            <Tv className="w-4 h-4" />
            Modo Smart TV / Google TV (Navegación por mando)
          </span>
        </div>

        <button
          type="button"
          onClick={onExitTvMode}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#161D1A] border border-white/15 hover:border-[#22C55E] focus:outline-none focus:ring-4 focus:ring-[#22C55E]/50 text-sm font-medium cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Salir del Modo TV
        </button>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* Left D-Pad Rail */}
        <nav
          aria-label="Menú principal Smart TV"
          className="w-64 border-r border-white/10 bg-[#0B0F0D] p-6 flex flex-col gap-3"
        >
          <button
            type="button"
            onClick={() => setSelectedNav('chats')}
            className={`flex items-center gap-3 px-5 py-4 rounded-2xl text-base font-medium text-left focus:outline-none focus:ring-4 focus:ring-[#22C55E]/60 cursor-pointer ${
              selectedNav === 'chats'
                ? 'bg-[#0B2E1B] border border-[#22C55E] text-white'
                : 'bg-[#111714] border border-white/10 text-[#94A39B]'
            }`}
          >
            <MessageSquare className="w-5 h-5 text-[#22C55E]" />
            Salas y Chats
          </button>

          <button
            type="button"
            onClick={() => setSelectedNav('contacts')}
            className={`flex items-center gap-3 px-5 py-4 rounded-2xl text-base font-medium text-left focus:outline-none focus:ring-4 focus:ring-[#22C55E]/60 cursor-pointer ${
              selectedNav === 'contacts'
                ? 'bg-[#0B2E1B] border border-[#22C55E] text-white'
                : 'bg-[#111714] border border-white/10 text-[#94A39B]'
            }`}
          >
            <Users className="w-5 h-5 text-[#22C55E]" />
            Contactos LAN
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedNav('usb');
              probeUsbDevices();
            }}
            className={`flex items-center gap-3 px-5 py-4 rounded-2xl text-base font-medium text-left focus:outline-none focus:ring-4 focus:ring-[#22C55E]/60 cursor-pointer ${
              selectedNav === 'usb'
                ? 'bg-[#0B2E1B] border border-[#22C55E] text-white'
                : 'bg-[#111714] border border-white/10 text-[#94A39B]'
            }`}
          >
            <Camera className="w-5 h-5 text-[#22C55E]" />
            Cámara / Mic USB
          </button>
        </nav>

        {/* Main Horizontal TV Grid */}
        <main className="flex-1 p-10 overflow-y-auto">
          {selectedNav === 'chats' && (
            <div className="space-y-6">
              <h2 className="text-2xl font-semibold">Conversaciones y Salas de Vídeo</h2>
              {conversations.length === 0 ? (
                <p className="text-base text-[#8B9A92]">
                  Inicia sesión desde la pantalla principal para cargar tus conversaciones en el televisor.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {conversations.map((conv) => {
                    const peerId = conv.participantIds.find((id) => id !== currentUser?.id);
                    const title =
                      conv.type === 'group'
                        ? conv.name || 'Grupo LAN'
                        : (peerId && usersById[peerId]?.displayName) || 'Contacto LAN';
                    return (
                      <div
                        key={conv.id}
                        className="p-6 rounded-2xl bg-[#0F1412] border border-white/10 flex flex-col justify-between gap-5"
                      >
                        <div>
                          <h3 className="text-xl font-semibold text-white truncate">{title}</h3>
                          <p className="text-sm text-[#8B9A92] mt-1">
                            {conv.lastMessage?.content || `${conv.participantIds.length} participantes`}
                          </p>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onOpenChat(conv.id);
                              onExitTvMode();
                            }}
                            className="py-3 rounded-xl bg-[#161D1A] hover:bg-[#1E2723] focus:outline-none focus:ring-4 focus:ring-[#22C55E]/60 text-xs font-medium cursor-pointer"
                          >
                            Chat
                          </button>
                          <button
                            type="button"
                            onClick={() => onStartCall(conv.id, 'voice')}
                            className="py-3 rounded-xl bg-[#161D1A] hover:bg-[#1E2723] focus:outline-none focus:ring-4 focus:ring-[#22C55E]/60 inline-flex items-center justify-center gap-1 text-xs font-medium cursor-pointer"
                          >
                            <Phone className="w-4 h-4 text-[#22C55E]" />
                            Voz
                          </button>
                          <button
                            type="button"
                            onClick={() => onStartCall(conv.id, 'video')}
                            className="py-3 rounded-xl bg-[#22C55E] text-[#041208] focus:outline-none focus:ring-4 focus:ring-white inline-flex items-center justify-center gap-1 text-xs font-semibold cursor-pointer"
                          >
                            <Video className="w-4 h-4" />
                            Vídeo
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {selectedNav === 'contacts' && (
            <div className="space-y-6">
              <h2 className="text-2xl font-semibold">Contactos disponibles en LAN</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {contactList.map((u) => (
                  <div
                    key={u.id}
                    className="p-6 rounded-2xl bg-[#0F1412] border border-white/10 flex items-center gap-4"
                  >
                    <img
                      src={u.avatarUrl}
                      alt={u.displayName}
                      className="w-16 h-16 rounded-2xl object-cover border border-white/10"
                      referrerPolicy="no-referrer"
                    />
                    <div className="min-w-0">
                      <h3 className="text-lg font-semibold truncate">{u.displayName}</h3>
                      <p className="text-sm text-[#22C55E]">@{u.username}</p>
                      <p className="text-xs text-[#8B9A92] mt-1">{u.bio}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {selectedNav === 'usb' && (
            <div className="max-w-2xl bg-[#0F1412] border border-white/10 rounded-2xl p-8 space-y-5">
              <h2 className="text-2xl font-semibold">Compatibilidad USB en Smart TV / Android TV</h2>
              <p className="text-sm text-[#94A39B] leading-relaxed">
                Conecta una cámara web o micrófono USB compatible (UVC / UAC) al televisor para
                participar en videollamadas grupales desde el salón o sala de reuniones.
              </p>
              <div className="p-4 rounded-xl bg-[#070A09] border border-[#22C55E]/30 text-sm text-[#22C55E]">
                {usbSummary}
              </div>
              <button
                type="button"
                onClick={probeUsbDevices}
                className="px-6 py-3 rounded-xl bg-[#22C55E] text-[#041208] text-sm font-semibold focus:outline-none focus:ring-4 focus:ring-white cursor-pointer"
              >
                Detectar periféricos USB ahora
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
