import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FolderOpen,
  MessageSquare,
  Phone,
  Radio,
  Settings,
  Shield,
  Tv,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { AdminConsole } from './components/AdminConsole';
import { BrandLogo } from './components/BrandLogo';
import { ActiveCallModal, CallsHistoryView } from './components/CallsAndVideoOverlay';
import { ChatWorkspace } from './components/ChatWorkspace';
import { ContactsView, type DirectoryUser } from './components/ContactsView';
import { FilesView } from './components/FilesView';
import { SettingsView } from './components/SettingsView';
import { StatusAndProfileView } from './components/StatusAndProfileView';
import { TvModeView } from './components/TvModeView';
import { WelcomeAuthScreen } from './components/WelcomeAuthScreen';
import { api, type ServerDiscoveryInfo } from './services/api';
import { mergeMessagesIdempotently } from './shared/logic';
import type {
  CallSession,
  Conversation,
  DeviceSession,
  Message,
  PublicUser,
  StatusPost,
  StoredFile,
} from './shared/types';

type AppTab = 'chats' | 'contacts' | 'calls' | 'statuses' | 'files' | 'settings';
type AppSurface = 'auth' | 'main' | 'admin' | 'tv';

interface OfflineDraft {
  clientMessageId: string;
  conversationId: string;
  content: string;
  replyToId?: string;
  createdAt: string;
}

export default function App() {
  const [surface, setSurface] = useState<AppSurface>('auth');
  const [activeTab, setActiveTab] = useState<AppTab>('chats');
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [sessions, setSessions] = useState<DeviceSession[]>([]);
  const [serverInfo, setServerInfo] = useState<ServerDiscoveryInfo | null>(null);

  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messagesByConv, setMessagesByConv] = useState<Record<string, Message[]>>({});
  const [typingByConv, setTypingByConv] = useState<Record<string, string[]>>({});
  const [statuses, setStatuses] = useState<StatusPost[]>([]);
  const [calls, setCalls] = useState<CallSession[]>([]);
  const [filesData, setFilesData] = useState<{
    files: StoredFile[];
    stats: { totalFiles: number; usedBytes: number; quotaBytes: number; usagePercent: number };
    maxUploadMb: number;
  }>({
    files: [],
    stats: { totalFiles: 0, usedBytes: 0, quotaBytes: 2048 * 1024 * 1024, usagePercent: 0 },
    maxUploadMb: 100,
  });

  // Offline queue & simulation
  const [offlineSimulated, setOfflineSimulated] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<OfflineDraft[]>([]);
  const [wsConnected, setWsConnected] = useState(false);

  // Active WebRTC Call State
  const [activeCall, setActiveCall] = useState<CallSession | null>(null);
  const [incomingCallPrompt, setIncomingCallPrompt] = useState(false);
  const [latestCallSignal, setLatestCallSignal] = useState<{
    event: string;
    payload: Record<string, unknown>;
  } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const activeConvRef = useRef<string | null>(null);
  activeConvRef.current = activeConversationId;

  const usersById = useMemo(() => {
    const map: Record<string, PublicUser> = {};
    users.forEach((u) => {
      map[u.id] = u;
    });
    if (currentUser) map[currentUser.id] = currentUser;
    return map;
  }, [users, currentUser]);

  const conversationsById = useMemo(() => {
    const map: Record<string, Conversation> = {};
    conversations.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [conversations]);

  const queuedClientIds = useMemo(
    () => new Set(offlineQueue.map((q) => q.clientMessageId)),
    [offlineQueue],
  );

  const refreshServerInfo = useCallback(async () => {
    try {
      const { info } = await api.getServerInfo();
      setServerInfo(info);
    } catch {
      // Ignore transient discovery failure
    }
  }, []);

  const refreshAllWorkspaceData = useCallback(async () => {
    const [meRes, usersRes, convsRes, statusesRes, callsRes, filesRes] = await Promise.all([
      api.getMe(),
      api.getUsers(),
      api.getConversations(),
      api.getStatuses(),
      api.getCalls(),
      api.getFiles(),
    ]);

    if (meRes.user) setCurrentUser(meRes.user);
    setSessions(meRes.sessions);
    setUsers(usersRes.users);
    setConversations(convsRes.conversations);
    setStatuses(statusesRes.statuses);
    setCalls(callsRes.calls);
    setFilesData(filesRes);

    const firstConvId = activeConvRef.current || convsRes.conversations[0]?.id || null;
    if (firstConvId) {
      setActiveConversationId(firstConvId);
      const msgsRes = await api.getMessages(firstConvId);
      setMessagesByConv((prev) => ({
        ...prev,
        [firstConvId]: mergeMessagesIdempotently(prev[firstConvId] || [], msgsRes.messages),
      }));
    }
  }, []);

  const handleAuthenticated = useCallback(
    async (token: string, user: PublicUser) => {
      api.setUserToken(token);
      setCurrentUser(user);
      setSurface('main');
      await refreshAllWorkspaceData();
    },
    [refreshAllWorkspaceData],
  );

  // Initial URL flags (?autostart=1, ?view=tv, ?view=admin)
  useEffect(() => {
    refreshServerInfo();
    const params = new URLSearchParams(window.location.search);
    const view = params.get('view');
    const autostart = params.get('autostart');

    if (view === 'admin') {
      setSurface('admin');
      return;
    }
    if (view === 'tv') {
      setSurface('tv');
    }

    if (autostart === '1') {
      api
        .demoLogin('usr_elena')
        .then((res) => handleAuthenticated(res.token, res.user))
        .catch(() => undefined);
    }
  }, [refreshServerInfo, handleAuthenticated]);

  // WebSocket Real-time Connection + Reconnect
  useEffect(() => {
    const token = api.getUserToken();
    if (!token || !currentUser || offlineSimulated) {
      wsRef.current?.close();
      wsRef.current = null;
      setWsConnected(false);
      return;
    }

    let closedByEffect = false;
    let reconnectTimer: number | undefined;

    const connect = () => {
      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const base = api.getBaseUrl().replace(/^https?:/, wsProto);
      const ws = new WebSocket(`${base}/ws?token=${encodeURIComponent(token)}`);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
      };

      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data) as { event: string; payload: Record<string, unknown> };
          const { event, payload } = parsed;

          if (event === 'message:new' || event === 'message:updated') {
            const msg = payload as unknown as Message;
            setMessagesByConv((prev) => ({
              ...prev,
              [msg.conversationId]: mergeMessagesIdempotently(prev[msg.conversationId] || [], [msg]),
            }));
            api.getConversations().then((r) => setConversations(r.conversations)).catch(() => undefined);
          } else if (event === 'message:read') {
            const convId = String(payload.conversationId || '');
            const readerId = String(payload.userId || '');
            setMessagesByConv((prev) => ({
              ...prev,
              [convId]: (prev[convId] || []).map((m) =>
                m.readByIds.includes(readerId)
                  ? m
                  : { ...m, readByIds: [...m.readByIds, readerId] },
              ),
            }));
          } else if (event === 'presence:update') {
            const uid = String(payload.userId || '');
            setUsers((prev) =>
              prev.map((u) =>
                u.id === uid
                  ? {
                      ...u,
                      presence: (payload.presence as PublicUser['presence']) || u.presence,
                      lastSeen: String(payload.lastSeen || u.lastSeen),
                    }
                  : u,
              ),
            );
          } else if (event === 'typing:update') {
            const convId = String(payload.conversationId || '');
            const uid = String(payload.userId || '');
            const isTyping = Boolean(payload.isTyping);
            setTypingByConv((prev) => {
              const current = prev[convId] || [];
              const next = isTyping
                ? Array.from(new Set([...current, uid]))
                : current.filter((id) => id !== uid);
              return { ...prev, [convId]: next };
            });
          } else if (event === 'conversation:updated') {
            api.getConversations().then((r) => setConversations(r.conversations)).catch(() => undefined);
          } else if (event === 'status:new') {
            api.getStatuses().then((r) => setStatuses(r.statuses)).catch(() => undefined);
          } else if (event === 'call:incoming') {
            const call = payload.call as unknown as CallSession;
            setActiveCall(call);
            setIncomingCallPrompt(true);
            api.getCalls().then((r) => setCalls(r.calls)).catch(() => undefined);
          } else if (event === 'call:updated') {
            const call = payload as unknown as CallSession;
            setCalls((prev) => prev.map((c) => (c.id === call.id ? call : c)));
            setActiveCall((prev) => {
              if (!prev || prev.id !== call.id) return prev;
              if (call.status === 'ended' || call.status === 'rejected') {
                setIncomingCallPrompt(false);
                return null;
              }
              return call;
            });
          } else if (
            event === 'webrtc:offer' ||
            event === 'webrtc:answer' ||
            event === 'webrtc:ice' ||
            event === 'call:media-state'
          ) {
            setLatestCallSignal({ event, payload });
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!closedByEffect && !offlineSimulated) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
    };

    connect();
    return () => {
      closedByEffect = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [currentUser?.id, offlineSimulated]);

  // Flush offline queued messages when reconnected
  useEffect(() => {
    if (offlineSimulated || !wsConnected || offlineQueue.length === 0) return;

    const flush = async () => {
      const pending = [...offlineQueue];
      for (const item of pending) {
        try {
          const res = await api.sendMessage(item.conversationId, {
            content: item.content,
            replyToId: item.replyToId,
            clientMessageId: item.clientMessageId,
          });
          setMessagesByConv((prev) => ({
            ...prev,
            [item.conversationId]: mergeMessagesIdempotently(
              prev[item.conversationId] || [],
              [res.message],
            ),
          }));
          setOfflineQueue((prev) =>
            prev.filter((q) => q.clientMessageId !== item.clientMessageId),
          );
        } catch {
          break;
        }
      }
      api.getConversations().then((r) => setConversations(r.conversations)).catch(() => undefined);
    };

    flush();
  }, [offlineSimulated, wsConnected, offlineQueue]);

  const sendWsEvent = useCallback((event: string, payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ event, payload }));
    }
  }, []);

  const handleSelectConversation = async (convId: string) => {
    setActiveConversationId(convId);
    const res = await api.getMessages(convId);
    setMessagesByConv((prev) => ({
      ...prev,
      [convId]: mergeMessagesIdempotently(prev[convId] || [], res.messages),
    }));
    await api.markConversationRead(convId).catch(() => undefined);
    const convs = await api.getConversations();
    setConversations(convs.conversations);
  };

  const handleSendMessage = async (
    convId: string,
    text: string,
    replyToId?: string,
    attachmentFile?: File,
    onUploadProgress?: (pct: number) => void,
  ) => {
    if (!currentUser) return;
    const clientMessageId = `cli_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    if (offlineSimulated && !attachmentFile) {
      const optimistic: Message = {
        id: clientMessageId,
        clientMessageId,
        conversationId: convId,
        senderId: currentUser.id,
        content: text,
        replyToId,
        reactions: [],
        deliveredToIds: [],
        readByIds: [],
        createdAt: new Date().toISOString(),
      };
      setOfflineQueue((prev) => [
        ...prev,
        {
          clientMessageId,
          conversationId: convId,
          content: text,
          replyToId,
          createdAt: optimistic.createdAt,
        },
      ]);
      setMessagesByConv((prev) => ({
        ...prev,
        [convId]: mergeMessagesIdempotently(prev[convId] || [], [optimistic]),
      }));
      return;
    }

    let attachment;
    if (attachmentFile) {
      const uploaded = await api.uploadFileWithProgress(
        attachmentFile,
        convId,
        onUploadProgress || (() => undefined),
      );
      attachment = uploaded.attachment;
      const filesRes = await api.getFiles();
      setFilesData(filesRes);
    }

    const res = await api.sendMessage(convId, {
      content: text,
      replyToId,
      attachment,
      clientMessageId,
    });
    setMessagesByConv((prev) => ({
      ...prev,
      [convId]: mergeMessagesIdempotently(prev[convId] || [], [res.message]),
    }));
    const convs = await api.getConversations();
    setConversations(convs.conversations);
  };

  const handleStartCallForConversation = async (convId: string, type: 'voice' | 'video') => {
    const res = await api.startCall(convId, type);
    setActiveCall(res.call);
    setIncomingCallPrompt(false);
    const callsRes = await api.getCalls();
    setCalls(callsRes.calls);
  };

  const handleStartCallForUser = async (userId: string, type: 'voice' | 'video') => {
    const convRes = await api.openDirectConversation(userId);
    await handleStartCallForConversation(convRes.conversation.id, type);
  };

  const handleLogout = async () => {
    await api.logout();
    setCurrentUser(null);
    setConversations([]);
    setMessagesByConv({});
    setSurface('auth');
  };

  if (surface === 'admin') {
    return (
      <AdminConsole
        adminConfigured={serverInfo?.adminConfigured ?? false}
        onBackToClient={() => {
          refreshServerInfo();
          setSurface(currentUser ? 'main' : 'auth');
        }}
      />
    );
  }

  if (surface === 'tv') {
    return (
      <>
        <TvModeView
          currentUser={currentUser}
          conversations={conversations}
          usersById={usersById}
          onStartCall={handleStartCallForConversation}
          onOpenChat={(convId) => handleSelectConversation(convId)}
          onExitTvMode={() => setSurface(currentUser ? 'main' : 'auth')}
        />
        {activeCall && currentUser && (
          <ActiveCallModal
            call={activeCall}
            incomingPrompt={incomingCallPrompt}
            currentUser={currentUser}
            usersById={usersById}
            sendWsEvent={sendWsEvent}
            incomingSignal={latestCallSignal}
            onAccept={async () => {
              const res = await api.callAction(activeCall.id, 'accept');
              setActiveCall(res.call);
              setIncomingCallPrompt(false);
            }}
            onReject={async () => {
              await api.callAction(activeCall.id, 'reject');
              setActiveCall(null);
              setIncomingCallPrompt(false);
            }}
            onHangUp={async () => {
              await api.callAction(activeCall.id, 'end');
              setActiveCall(null);
              const callsRes = await api.getCalls();
              setCalls(callsRes.calls);
            }}
          />
        )}
      </>
    );
  }

  if (surface === 'auth' || !currentUser) {
    return (
      <WelcomeAuthScreen
        onAuthenticated={handleAuthenticated}
        onOpenAdmin={() => setSurface('admin')}
        onOpenTvMode={() => setSurface('tv')}
      />
    );
  }

  const navItems: Array<{ id: AppTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'chats', label: 'Chats', icon: MessageSquare },
    { id: 'contacts', label: 'Contactos', icon: Users },
    { id: 'calls', label: 'Llamadas', icon: Phone },
    { id: 'statuses', label: 'Estados', icon: Radio },
    { id: 'files', label: 'Archivos', icon: FolderOpen },
    { id: 'settings', label: 'Ajustes', icon: Settings },
  ];

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#070A09] text-[#F4F7F5] flex flex-col md:flex-row">
      {/* Mobile Compact Header (<= 48px) */}
      <header className="md:hidden h-12 px-4 border-b border-white/[0.08] bg-[#0B0F0D] flex items-center justify-between shrink-0">
        <BrandLogo size={26} />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSurface('tv')}
            aria-label="Modo Smart TV"
            className="p-2 rounded-lg text-[#94A39B] hover:text-white cursor-pointer"
          >
            <Tv className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSurface('admin')}
            aria-label="Panel Administrativo"
            className="p-2 rounded-lg text-[#22C55E] cursor-pointer"
          >
            <Shield className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Desktop Left Navigation Rail */}
      <aside className="hidden md:flex w-[72px] border-r border-white/[0.08] bg-[#0B0F0D] flex-col items-center justify-between py-4 shrink-0">
        <div className="flex flex-col items-center gap-4 w-full">
          <button
            type="button"
            onClick={() => setActiveTab('chats')}
            aria-label="ZY TALK LOCAL Inicio"
            className="cursor-pointer"
          >
            <BrandLogo size={34} showWordmark={false} />
          </button>

          <nav aria-label="Navegación principal" className="flex flex-col items-center gap-2 w-full px-2 mt-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-label={item.label}
                  title={item.label}
                  className={`w-full py-2.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0B2E1B] text-[#22C55E] border border-[#22C55E]/30'
                      : 'text-[#8B9A92] hover:text-white hover:bg-white/[0.03]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-[10px] font-medium">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2 w-full px-2">
          <button
            type="button"
            onClick={() => setSurface('tv')}
            aria-label="Modo Smart TV"
            title="Modo Smart TV"
            className="w-full py-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[#8B9A92] hover:text-white hover:bg-white/[0.03] cursor-pointer"
          >
            <Tv className="w-4 h-4" />
            <span className="text-[10px]">TV</span>
          </button>
          <button
            type="button"
            onClick={() => setSurface('admin')}
            aria-label="Panel Admin"
            title="Panel Administrativo"
            className="w-full py-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[#22C55E] hover:bg-[#0B2E1B]/60 cursor-pointer"
          >
            <Shield className="w-4 h-4" />
            <span className="text-[10px]">Admin</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('statuses')}
            aria-label="Mi perfil"
            title={currentUser.displayName}
            className="mt-1 rounded-xl overflow-hidden border border-white/15 cursor-pointer"
          >
            {currentUser.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.displayName}
                className="w-9 h-9 object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <UserIcon className="w-5 h-5 m-2" />
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden pb-14 md:pb-0">
        {activeTab === 'chats' && (
          <ChatWorkspace
            currentUser={currentUser}
            conversations={conversations}
            activeConversationId={activeConversationId}
            messagesByConv={messagesByConv}
            usersById={usersById}
            typingByConv={typingByConv}
            queuedClientIds={queuedClientIds}
            offlineSimulated={offlineSimulated}
            onSelectConversation={handleSelectConversation}
            onSendMessage={handleSendMessage}
            onEditMessage={async (msgId, content) => {
              const res = await api.editMessage(msgId, content);
              setMessagesByConv((prev) => ({
                ...prev,
                [res.message.conversationId]: mergeMessagesIdempotently(
                  prev[res.message.conversationId] || [],
                  [res.message],
                ),
              }));
            }}
            onDeleteMessage={async (msgId) => {
              const res = await api.deleteMessage(msgId);
              setMessagesByConv((prev) => ({
                ...prev,
                [res.message.conversationId]: mergeMessagesIdempotently(
                  prev[res.message.conversationId] || [],
                  [res.message],
                ),
              }));
            }}
            onReactMessage={async (msgId, emoji) => {
              const res = await api.reactMessage(msgId, emoji);
              setMessagesByConv((prev) => ({
                ...prev,
                [res.message.conversationId]: mergeMessagesIdempotently(
                  prev[res.message.conversationId] || [],
                  [res.message],
                ),
              }));
            }}
            onTyping={(convId, isTyping) => sendWsEvent('typing:update', { conversationId: convId, isTyping })}
            onStartCall={handleStartCallForConversation}
            onCreateGroup={async (name, description, memberIds, onlyAdminsCanPost) => {
              const res = await api.createGroup({ name, description, memberIds, onlyAdminsCanPost });
              const convs = await api.getConversations();
              setConversations(convs.conversations);
              await handleSelectConversation(res.conversation.id);
            }}
            onUpdateConversation={async (convId, patch) => {
              await api.updateConversation(convId, patch);
              const convs = await api.getConversations();
              setConversations(convs.conversations);
            }}
          />
        )}

        {activeTab === 'contacts' && (
          <ContactsView
            currentUser={currentUser}
            users={users}
            onRefreshUsers={async () => {
              const res = await api.getUsers();
              setUsers(res.users);
            }}
            onStartChat={async (userId) => {
              const res = await api.openDirectConversation(userId);
              const convs = await api.getConversations();
              setConversations(convs.conversations);
              setActiveTab('chats');
              await handleSelectConversation(res.conversation.id);
            }}
            onStartCall={handleStartCallForUser}
          />
        )}

        {activeTab === 'calls' && (
          <CallsHistoryView
            calls={calls}
            usersById={usersById}
            conversationsById={conversationsById}
            currentUserId={currentUser.id}
            onStartCall={handleStartCallForConversation}
          />
        )}

        {activeTab === 'statuses' && (
          <StatusAndProfileView
            currentUser={currentUser}
            statuses={statuses}
            usersById={usersById}
            onUserUpdated={(u) => setCurrentUser(u)}
            onRefreshStatuses={async () => {
              const res = await api.getStatuses();
              setStatuses(res.statuses);
            }}
          />
        )}

        {activeTab === 'files' && (
          <FilesView
            files={filesData.files}
            stats={filesData.stats}
            maxUploadMb={filesData.maxUploadMb}
            currentUser={currentUser}
            usersById={usersById}
            onRefreshFiles={async () => {
              const res = await api.getFiles();
              setFilesData(res);
            }}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            sessions={sessions}
            serverInfo={serverInfo}
            offlineSimulated={offlineSimulated}
            queuedCount={offlineQueue.length}
            onToggleOfflineSimulation={() => setOfflineSimulated((prev) => !prev)}
            onOpenTvMode={() => setSurface('tv')}
            onOpenAdmin={() => setSurface('admin')}
            onLogout={handleLogout}
          />
        )}
      </main>

      {/* Mobile Compact Bottom Tab Bar (56px) */}
      <nav
        aria-label="Navegación móvil"
        className="md:hidden fixed bottom-0 left-0 right-0 h-14 z-40 bg-[#0B0F0D]/95 backdrop-blur-md border-t border-white/[0.08] grid grid-cols-6 items-center"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                active ? 'text-[#22C55E]' : 'text-[#8B9A92]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-medium">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Real WebRTC Call Overlay */}
      {activeCall && (
        <ActiveCallModal
          call={activeCall}
          incomingPrompt={incomingCallPrompt}
          currentUser={currentUser}
          usersById={usersById}
          sendWsEvent={sendWsEvent}
          incomingSignal={latestCallSignal}
          onAccept={async () => {
            const res = await api.callAction(activeCall.id, 'accept');
            setActiveCall(res.call);
            setIncomingCallPrompt(false);
          }}
          onReject={async () => {
            await api.callAction(activeCall.id, 'reject');
            setActiveCall(null);
            setIncomingCallPrompt(false);
          }}
          onHangUp={async () => {
            await api.callAction(activeCall.id, 'end');
            setActiveCall(null);
            const callsRes = await api.getCalls();
            setCalls(callsRes.calls);
          }}
        />
      )}
    </div>
  );
}
