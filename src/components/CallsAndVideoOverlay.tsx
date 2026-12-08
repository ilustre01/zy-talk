import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutGrid,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  RefreshCw,
  User as UserIcon,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CallSession, Conversation, PublicUser } from '../shared/types';

interface CallsHistoryViewProps {
  calls: CallSession[];
  usersById: Record<string, PublicUser>;
  conversationsById: Record<string, Conversation>;
  currentUserId: string;
  onStartCall: (conversationId: string, type: 'voice' | 'video') => void;
}

export const CallsHistoryView: React.FC<CallsHistoryViewProps> = ({
  calls,
  usersById,
  conversationsById,
  currentUserId,
  onStartCall,
}) => {
  const formatDuration = (sec?: number) => {
    if (!sec || sec <= 0) return '00:00';
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="flex-1 flex flex-col bg-[#070A09] overflow-hidden">
      <div className="px-6 py-5 border-b border-white/[0.08] flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-white">Llamadas de Voz y Videollamadas LAN</h2>
          <p className="text-xs text-[#8B9A92] mt-0.5">
            WebRTC local directo · Sin servidores externos
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {calls.length === 0 ? (
          <div className="text-center py-16 text-sm text-[#8B9A92]">
            Aún no hay llamadas registradas en la red local.
          </div>
        ) : (
          <div className="space-y-3 max-w-4xl">
            {calls.map((c) => {
              const conv = conversationsById[c.conversationId];
              const otherId = c.participantIds.find((id) => id !== currentUserId);
              const title =
                conv?.type === 'group'
                  ? conv.name || 'Llamada grupal'
                  : (otherId && usersById[otherId]?.displayName) || 'Contacto LAN';
              const caller = usersById[c.callerId]?.displayName || 'Usuario';
              return (
                <div
                  key={c.id}
                  className="bg-[#0F1412] border border-white/[0.08] rounded-xl px-5 py-4 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#0B2E1B] border border-[#22C55E]/30 flex items-center justify-center text-[#22C55E] shrink-0">
                      {c.type === 'video' ? <Video className="w-4 h-4" /> : <PhoneCall className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{title}</p>
                      <p className="text-xs text-[#8B9A92] font-mono-tabular">
                        Iniciada por {caller} · {new Date(c.startedAt).toLocaleString('es-ES')} ·{' '}
                        {formatDuration(c.durationSeconds)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onStartCall(c.conversationId, 'voice')}
                      aria-label={`Llamar por voz a ${title}`}
                      className="p-2.5 rounded-lg bg-[#161D1A] hover:bg-[#1E2723] border border-white/10 text-white cursor-pointer"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartCall(c.conversationId, 'video')}
                      aria-label={`Videollamada a ${title}`}
                      className="p-2.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-[#041208] cursor-pointer"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

interface ActiveCallModalProps {
  call: CallSession;
  incomingPrompt: boolean;
  currentUser: PublicUser;
  usersById: Record<string, PublicUser>;
  sendWsEvent: (event: string, payload: Record<string, unknown>) => void;
  incomingSignal: { event: string; payload: Record<string, unknown> } | null;
  onAccept: () => void;
  onReject: () => void;
  onHangUp: () => void;
}

export const ActiveCallModal: React.FC<ActiveCallModalProps> = ({
  call,
  incomingPrompt,
  currentUser,
  usersById,
  sendWsEvent,
  incomingSignal,
  onAccept,
  onReject,
  onHangUp,
}) => {
  const [micMuted, setMicMuted] = useState(false);
  const [camEnabled, setCamEnabled] = useState(call.type === 'video');
  const [speakerOn, setSpeakerOn] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [gridView, setGridView] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioId, setSelectedAudioId] = useState<string>('');
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Record<string, RTCPeerConnection>>({});
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Elapsed duration clock
  useEffect(() => {
    if (incomingPrompt) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [incomingPrompt]);

  // Create fallback synthetic local stream if hardware camera/mic is unavailable
  const createSyntheticLocalStream = (withVideo: boolean): MediaStream => {
    const stream = new MediaStream();
    if (withVideo) {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 360;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#0B120E';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#22C55E';
        ctx.font = '600 22px sans-serif';
        ctx.fillText(currentUser.displayName, 28, 175);
        ctx.fillStyle = '#8B9A92';
        ctx.font = '14px monospace';
        ctx.fillText('Cámara virtual LAN (sin hardware físico)', 28, 205);
      }
      const canvasStream = canvas.captureStream(10);
      canvasStream.getVideoTracks().forEach((t) => stream.addTrack(t));
    }
    return stream;
  };

  // Acquire local audio/video stream when active
  useEffect(() => {
    if (incomingPrompt) return;
    let cancelled = false;

    const initMedia = async () => {
      try {
        const devices = await navigator.mediaDevices?.enumerateDevices?.().catch(() => []);
        if (!cancelled && devices) {
          setAudioDevices(devices.filter((d) => d.kind === 'audioinput'));
        }
        const media = await navigator.mediaDevices.getUserMedia({
          audio: selectedAudioId ? { deviceId: { exact: selectedAudioId } } : true,
          video: camEnabled ? { facingMode } : false,
        });
        if (cancelled) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = media;
        setMediaNotice(null);
      } catch {
        if (cancelled) return;
        localStreamRef.current = createSyntheticLocalStream(camEnabled);
        setMediaNotice(
          'Cámara/micrófono físico no detectado; usando flujo local LAN de respaldo.',
        );
      }

      if (localVideoRef.current && localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }

      // Initiate WebRTC offers to active peers with higher userId lexicographically
      const peers = call.activePeerIds.filter((id) => id !== currentUser.id);
      for (const peerId of peers) {
        if (!peersRef.current[peerId] && currentUser.id < peerId) {
          const pc = createPeerConnection(peerId);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          sendWsEvent('webrtc:offer', {
            callId: call.id,
            targetUserId: peerId,
            sdp: offer,
          });
        }
      }
    };

    initMedia();

    return () => {
      cancelled = true;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      Object.values(peersRef.current).forEach((pc) => pc.close());
      peersRef.current = {};
    };
  }, [incomingPrompt, call.id, camEnabled, facingMode, selectedAudioId]);

  const createPeerConnection = (peerId: string): RTCPeerConnection => {
    if (peersRef.current[peerId]) return peersRef.current[peerId];
    // Pure LAN configuration: empty iceServers uses local host/LAN mDNS candidates only
    const pc = new RTCPeerConnection({ iceServers: [] });
    localStreamRef.current?.getTracks().forEach((track) => {
      if (localStreamRef.current) {
        pc.addTrack(track, localStreamRef.current);
      }
    });
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        sendWsEvent('webrtc:ice', {
          callId: call.id,
          targetUserId: peerId,
          candidate: ev.candidate,
        });
      }
    };
    pc.ontrack = (ev) => {
      const [stream] = ev.streams;
      if (stream) {
        setRemoteStreams((prev) => ({ ...prev, [peerId]: stream }));
      }
    };
    peersRef.current[peerId] = pc;
    return pc;
  };

  // Handle incoming WebRTC signaling events
  useEffect(() => {
    if (!incomingSignal || incomingPrompt) return;
    const { event, payload } = incomingSignal;
    if (payload.callId !== call.id) return;
    const fromId = String(payload.fromUserId || '');
    if (!fromId || fromId === currentUser.id) return;

    const handleSignal = async () => {
      const pc = createPeerConnection(fromId);
      if (event === 'webrtc:offer' && payload.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp as RTCSessionDescriptionInit));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendWsEvent('webrtc:answer', {
          callId: call.id,
          targetUserId: fromId,
          sdp: answer,
        });
      } else if (event === 'webrtc:answer' && payload.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp as RTCSessionDescriptionInit));
      } else if (event === 'webrtc:ice' && payload.candidate) {
        await pc.addIceCandidate(new RTCIceCandidate(payload.candidate as RTCIceCandidateInit)).catch(() => undefined);
      }
    };

    handleSignal();
  }, [incomingSignal, incomingPrompt, call.id]);

  const toggleMic = () => {
    const next = !micMuted;
    setMicMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    sendWsEvent('call:media-state', {
      callId: call.id,
      micMuted: next,
      camEnabled,
    });
  };

  const toggleCamera = () => {
    const next = !camEnabled;
    setCamEnabled(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    sendWsEvent('call:media-state', {
      callId: call.id,
      micMuted,
      camEnabled: next,
    });
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement && containerRef.current) {
      containerRef.current.requestFullscreen?.().catch(() => undefined);
      setFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => undefined);
      setFullscreen(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const caller = usersById[call.callerId];
  const remoteParticipants = call.participantIds.filter((id) => id !== currentUser.id);

  if (incomingPrompt) {
    return (
      <div
        role="dialog"
        aria-label="Llamada entrante local"
        className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      >
        <div className="w-full max-w-sm bg-[#0F1412] border border-[#22C55E]/40 rounded-2xl p-7 text-center space-y-5">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#0B2E1B] border border-[#22C55E]/40 flex items-center justify-center text-[#22C55E]">
            <PhoneIncoming className="w-7 h-7" />
          </div>
          <div>
            <p className="text-xs text-[#22C55E] font-medium">
              {call.type === 'video' ? 'Videollamada entrante LAN' : 'Llamada de voz entrante LAN'}
            </p>
            <h3 className="text-xl font-semibold text-white mt-1">
              {caller?.displayName || 'Usuario local'}
            </h3>
            <p className="text-xs text-[#8B9A92] mt-1">Conexión directa en red privada</p>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={onReject}
              className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              Rechazar
            </button>
            <button
              type="button"
              onClick={onAccept}
              className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#041208] text-sm font-semibold cursor-pointer"
            >
              <Phone className="w-4 h-4" />
              Aceptar
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-label="Llamada activa WebRTC"
      className="fixed inset-0 z-50 bg-[#050807] flex flex-col"
    >
      {/* Top Bar */}
      <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4 bg-[#0B0F0D]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">
              {call.type === 'video' ? 'Videollamada LAN' : 'Llamada de Voz LAN'} ·{' '}
              {call.participantIds.length} participantes
            </p>
            <p className="text-xs text-[#8B9A92] font-mono-tabular">
              Duración {formatTimer(elapsedSec)} · Calidad LAN Óptima (WebRTC directo)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {audioDevices.length > 0 && (
            <select
              aria-label="Seleccionar micrófono"
              value={selectedAudioId}
              onChange={(e) => setSelectedAudioId(e.target.value)}
              className="hidden sm:block px-3 py-1.5 rounded-lg bg-[#111714] border border-white/10 text-xs text-white"
            >
              <option value="">Micrófono predeterminado</option>
              {audioDevices.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Entrada de audio ${idx + 1}`}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => setGridView((v) => !v)}
            aria-label={gridView ? 'Cambiar a vista principal' : 'Cambiar a cuadrícula'}
            className="p-2.5 rounded-lg bg-[#161D1A] border border-white/10 text-white hover:border-[#22C55E]/40 cursor-pointer"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            className="p-2.5 rounded-lg bg-[#161D1A] border border-white/10 text-white hover:border-[#22C55E]/40 cursor-pointer"
          >
            {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {mediaNotice && (
        <div className="px-6 py-2 bg-[#0B2E1B] border-b border-[#22C55E]/30 text-xs text-[#34D399] text-center">
          {mediaNotice}
        </div>
      )}

      {/* Participant Grid / Spotlight */}
      <div className="flex-1 p-6 overflow-y-auto">
        <div
          className={`h-full grid gap-4 ${
            !gridView
              ? 'grid-cols-1 lg:grid-cols-4'
              : remoteParticipants.length <= 1
                ? 'grid-cols-1 md:grid-cols-2'
                : remoteParticipants.length <= 3
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-2 lg:grid-cols-4'
          }`}
        >
          {/* Local participant tile */}
          <div
            className={`relative rounded-2xl overflow-hidden bg-[#0F1412] border border-[#22C55E]/40 flex items-center justify-center min-h-[220px] ${
              !gridView ? 'lg:col-span-3' : ''
            }`}
          >
            {camEnabled ? (
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center gap-3">
                <img
                  src={currentUser.avatarUrl}
                  alt={currentUser.displayName}
                  className="w-20 h-20 rounded-2xl object-cover border border-white/15"
                  referrerPolicy="no-referrer"
                />
                <span className="text-sm font-medium text-white">Cámara desactivada</span>
              </div>
            )}
            <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-lg bg-black/75 border border-white/10 text-xs text-white flex items-center gap-2">
              <span>{currentUser.displayName} (Tú)</span>
              {micMuted && <MicOff className="w-3.5 h-3.5 text-red-400" />}
            </div>
          </div>

          {/* Remote participants */}
          {remoteParticipants.map((pid) => {
            const pUser = usersById[pid];
            const stream = remoteStreams[pid];
            const isActive = call.activePeerIds.includes(pid);
            return (
              <div
                key={pid}
                className="relative rounded-2xl overflow-hidden bg-[#0F1412] border border-white/[0.08] flex flex-col items-center justify-center min-h-[220px] p-4"
              >
                {stream ? (
                  <RemoteMediaPlayer stream={stream} speakerOn={speakerOn} />
                ) : (
                  <div className="flex flex-col items-center gap-3 text-center">
                    {pUser?.avatarUrl ? (
                      <img
                        src={pUser.avatarUrl}
                        alt={pUser.displayName}
                        className="w-16 h-16 rounded-2xl object-cover border border-white/10"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-[#161D1A] flex items-center justify-center">
                        <UserIcon className="w-7 h-7 text-[#8B9A92]" />
                      </div>
                    )}
                    <div>
                      <p className="text-sm font-medium text-white">
                        {pUser?.displayName || 'Participante LAN'}
                      </p>
                      <p className="text-xs text-[#8B9A92] mt-0.5">
                        {isActive ? 'Conectado por WebRTC' : 'Llamando en red local...'}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="px-6 py-5 border-t border-white/[0.08] bg-[#0B0F0D] flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={toggleMic}
          aria-label={micMuted ? 'Activar micrófono' : 'Silenciar micrófono'}
          className={`inline-flex items-center gap-2 px-4 py-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
            micMuted
              ? 'bg-red-950/60 border-red-500/40 text-red-200'
              : 'bg-[#161D1A] border-white/10 text-white hover:border-[#22C55E]/40'
          }`}
        >
          {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          {micMuted ? 'Micrófono silenciado' : 'Silenciar'}
        </button>

        <button
          type="button"
          onClick={toggleCamera}
          aria-label={camEnabled ? 'Desactivar cámara' : 'Activar cámara'}
          className={`inline-flex items-center gap-2 px-4 py-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
            !camEnabled
              ? 'bg-[#161D1A] border-white/10 text-[#8B9A92]'
              : 'bg-[#0B2E1B] border-[#22C55E]/40 text-[#22C55E]'
          }`}
        >
          {camEnabled ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
          {camEnabled ? 'Cámara activa' : 'Activar cámara'}
        </button>

        <button
          type="button"
          onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
          aria-label="Cambiar cámara frontal o trasera"
          className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-[#161D1A] border border-white/10 text-xs font-medium text-white hover:border-[#22C55E]/40 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          {facingMode === 'user' ? 'Cámara frontal' : 'Cámara trasera'}
        </button>

        <button
          type="button"
          onClick={() => setSpeakerOn((s) => !s)}
          aria-label={speakerOn ? 'Desactivar altavoz' : 'Activar altavoz'}
          className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-[#161D1A] border border-white/10 text-xs font-medium text-white hover:border-[#22C55E]/40 cursor-pointer"
        >
          {speakerOn ? <Volume2 className="w-4 h-4 text-[#22C55E]" /> : <VolumeX className="w-4 h-4" />}
          {speakerOn ? 'Altavoz activo' : 'Altavoz apagado'}
        </button>

        <button
          type="button"
          onClick={onHangUp}
          aria-label="Finalizar llamada"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
        >
          <PhoneOff className="w-4 h-4" />
          Finalizar llamada
        </button>
      </div>
    </div>
  );
};

const RemoteMediaPlayer: React.FC<{ stream: MediaStream; speakerOn: boolean }> = ({
  stream,
  speakerOn,
}) => {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream;
      ref.current.muted = !speakerOn;
    }
  }, [stream, speakerOn]);
  return <video ref={ref} autoPlay playsInline className="w-full h-full object-cover" />;
};
