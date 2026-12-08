import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BellOff,
  Check,
  CheckCheck,
  Clock,
  Download,
  Edit3,
  Info,
  LogOut,
  Paperclip,
  Phone,
  Plus,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Trash2,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import {
  filterConversations,
  formatBytes,
  getMessageDeliveryState,
} from '../shared/logic';
import type { Conversation, Message, PublicUser } from '../shared/types';

interface ChatWorkspaceProps {
  currentUser: PublicUser;
  conversations: Conversation[];
  activeConversationId: string | null;
  messagesByConv: Record<string, Message[]>;
  usersById: Record<string, PublicUser>;
  typingByConv: Record<string, string[]>;
  queuedClientIds: Set<string>;
  offlineSimulated: boolean;
  onSelectConversation: (convId: string) => void;
  onSendMessage: (
    convId: string,
    text: string,
    replyToId?: string,
    attachmentFile?: File,
    onUploadProgress?: (pct: number) => void,
  ) => Promise<void>;
  onEditMessage: (msgId: string, content: string) => Promise<void>;
  onDeleteMessage: (msgId: string) => Promise<void>;
  onReactMessage: (msgId: string, emoji: string) => Promise<void>;
  onTyping: (convId: string, isTyping: boolean) => void;
  onStartCall: (convId: string, type: 'voice' | 'video') => void;
  onCreateGroup: (name: string, description: string, memberIds: string[], onlyAdminsCanPost: boolean) => Promise<void>;
  onUpdateConversation: (convId: string, patch: Record<string, unknown>) => Promise<void>;
}

const EMOJI_PALETTE = ['👍', '✅', '🔥', '❤️', '👏', '😂', '⚡', '📡'];

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  currentUser,
  conversations,
  activeConversationId,
  messagesByConv,
  usersById,
  typingByConv,
  queuedClientIds,
  offlineSimulated,
  onSelectConversation,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onReactMessage,
  onTyping,
  onStartCall,
  onCreateGroup,
  onUpdateConversation,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [msgSearchQuery, setMsgSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'unread' | 'groups'>('all');
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [reactingToMsgId, setReactingToMsgId] = useState<string | null>(null);
  const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [showGroupCreate, setShowGroupCreate] = useState(false);
  const [showGroupDrawer, setShowGroupDrawer] = useState(false);

  // Group create form
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupMembers, setNewGroupMembers] = useState<string[]>([]);
  const [newGroupAdminsOnly, setNewGroupAdminsOnly] = useState(false);

  // Mobile pane state: show list if no active conversation on small screens
  const [mobileShowThread, setMobileShowThread] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const userNamesById: Record<string, string> = {};
  Object.values(usersById).forEach((u) => {
    userNamesById[u.id] = u.displayName;
  });

  const visibleConversations = filterConversations(
    conversations,
    messagesByConv,
    userNamesById,
    searchQuery,
    filterTab,
    currentUser.id,
  );

  const activeConv = conversations.find((c) => c.id === activeConversationId) || null;
  const rawMessages = activeConv ? messagesByConv[activeConv.id] || [] : [];
  const visibleMessages = msgSearchQuery.trim()
    ? rawMessages.filter(
        (m) => !m.deletedAt && m.content.toLowerCase().includes(msgSearchQuery.trim().toLowerCase()),
      )
    : rawMessages;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversationId, visibleMessages.length]);

  const getConversationDisplay = (conv: Conversation) => {
    if (conv.type === 'group') {
      return {
        title: conv.name || 'Grupo LAN',
        subtitle: `${conv.participantIds.length} participantes`,
        avatar: '/src/assets/images/avatar_admin_1796713814807.jpg',
        presence: 'available' as const,
      };
    }
    const peerId = conv.participantIds.find((id) => id !== currentUser.id);
    const peer = peerId ? usersById[peerId] : undefined;
    return {
      title: peer?.displayName || 'Contacto local',
      subtitle:
        peer?.presence === 'available'
          ? 'Disponible en LAN'
          : peer?.presence === 'busy'
            ? 'Ocupado'
            : `Últ. vez ${peer ? new Date(peer.lastSeen).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : ''}`,
      avatar: peer?.avatarUrl || '/src/assets/images/avatar_mateo_1796713813458.jpg',
      presence: peer?.presence || 'offline',
    };
  };

  const handleSubmitMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv) return;
    const text = draft.trim();
    if (!text) return;

    if (editingMsg) {
      await onEditMessage(editingMsg.id, text);
      setEditingMsg(null);
      setDraft('');
      return;
    }

    setDraft('');
    const replyId = replyTo?.id;
    setReplyTo(null);
    onTyping(activeConv.id, false);
    await onSendMessage(activeConv.id, text, replyId);
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeConv) return;
    setUploadProgress(0);
    try {
      await onSendMessage(
        activeConv.id,
        draft.trim() || `Archivo compartido: ${file.name}`,
        replyTo?.id,
        file,
        (pct) => setUploadProgress(pct),
      );
      setDraft('');
      setReplyTo(null);
    } finally {
      setUploadProgress(null);
      e.target.value = '';
    }
  };

  const handleSubmitGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newGroupName.trim().length < 2) return;
    await onCreateGroup(newGroupName.trim(), newGroupDesc.trim(), newGroupMembers, newGroupAdminsOnly);
    setShowGroupCreate(false);
    setNewGroupName('');
    setNewGroupDesc('');
    setNewGroupMembers([]);
    setNewGroupAdminsOnly(false);
  };

  const activeInfo = activeConv ? getConversationDisplay(activeConv) : null;
  const activeTypingUsers = activeConv ? typingByConv[activeConv.id] || [] : [];
  const isGroupAdmin =
    activeConv?.type === 'group' &&
    (activeConv.adminIds.includes(currentUser.id) || currentUser.role === 'admin');
  const canPostInActive =
    !activeConv ||
    activeConv.type === 'direct' ||
    !activeConv.onlyAdminsCanPost ||
    activeConv.adminIds.includes(currentUser.id);

  return (
    <div className="flex-1 flex h-full overflow-hidden bg-[#070A09]">
      {/* Left Pane: Conversations List */}
      <aside
        className={`${
          mobileShowThread ? 'hidden md:flex' : 'flex'
        } w-full md:w-80 lg:w-96 border-r border-white/[0.08] bg-[#0B0F0D] flex-col shrink-0`}
      >
        <div className="p-4 border-b border-white/[0.08] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-white">Conversaciones</h2>
            <button
              type="button"
              onClick={() => setShowGroupCreate(true)}
              aria-label="Crear grupo local"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161D1A] hover:bg-[#1E2723] border border-white/10 text-xs font-medium text-[#22C55E] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Nuevo grupo
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#8B9A92] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Buscar conversaciones y mensajes"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar chats o mensajes..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#070A09] border border-white/10 text-xs text-white focus:outline-none focus:border-[#22C55E]"
            />
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#070A09] border border-white/[0.06]">
            {(['all', 'unread', 'groups'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterTab(tab)}
                className={`py-1.5 text-xs font-medium rounded-lg cursor-pointer transition-colors ${
                  filterTab === tab
                    ? 'bg-[#161D1A] text-white'
                    : 'text-[#8B9A92] hover:text-white'
                }`}
              >
                {tab === 'all' ? 'Todos' : tab === 'unread' ? 'No leídos' : 'Grupos'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
          {visibleConversations.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#8B9A92]">
              No hay conversaciones que coincidan con el filtro actual.
            </div>
          ) : (
            visibleConversations.map((conv) => {
              const meta = getConversationDisplay(conv);
              const isSelected = conv.id === activeConversationId;
              const isMuted = conv.mutedByUserIds.includes(currentUser.id);
              const lastMsg = conv.lastMessage;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => {
                    onSelectConversation(conv.id);
                    setMobileShowThread(true);
                  }}
                  className={`w-full text-left px-4 py-3.5 flex items-center gap-3 transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#121A16]' : 'hover:bg-white/[0.02]'
                  }`}
                >
                  <div className="relative shrink-0">
                    {conv.type === 'group' ? (
                      <div className="w-11 h-11 rounded-xl bg-[#0B2E1B] border border-[#22C55E]/30 flex items-center justify-center text-[#22C55E]">
                        <Users className="w-5 h-5" />
                      </div>
                    ) : (
                      <img
                        src={meta.avatar}
                        alt={meta.title}
                        className="w-11 h-11 rounded-xl object-cover border border-white/10"
                        referrerPolicy="no-referrer"
                      />
                    )}
                    {conv.type === 'direct' && meta.presence === 'available' && (
                      <span
                        className="w-2.5 h-2.5 rounded-full bg-[#22C55E] border-2 border-[#0B0F0D] absolute -bottom-0.5 -right-0.5"
                        aria-hidden="true"
                      />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-white truncate">{meta.title}</span>
                      <span className="text-[11px] text-[#8B9A92] font-mono-tabular shrink-0">
                        {lastMsg
                          ? new Date(lastMsg.createdAt).toLocaleTimeString('es-ES', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : ''}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-xs text-[#8B9A92] truncate">
                        {lastMsg ? lastMsg.content : meta.subtitle}
                      </p>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isMuted && <BellOff className="w-3 h-3 text-[#8B9A92]" />}
                        {(conv.unreadCount ?? 0) > 0 && (
                          <span className="text-[11px] font-semibold text-[#22C55E] font-mono-tabular">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Pane: Active Chat Thread */}
      <section
        className={`${
          mobileShowThread ? 'flex' : 'hidden md:flex'
        } flex-1 flex-col bg-[#070A09] min-w-0`}
      >
        {!activeConv || !activeInfo ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#0F1412] border border-white/10 flex items-center justify-center text-[#22C55E] mb-4">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-semibold text-white">Selecciona una conversación local</h3>
            <p className="text-xs text-[#8B9A92] max-w-sm mt-1">
              Todos tus mensajes, archivos y llamadas se procesan exclusivamente dentro de tu red
              LAN.
            </p>
          </div>
        ) : (
          <>
            {/* Chat Header */}
            <header className="px-5 py-3.5 border-b border-white/[0.08] bg-[#0B0F0D] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  aria-label="Volver a lista de conversaciones"
                  className="md:hidden p-2 rounded-lg bg-[#161D1A] text-white cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                {activeConv.type === 'group' ? (
                  <div className="w-10 h-10 rounded-xl bg-[#0B2E1B] border border-[#22C55E]/30 flex items-center justify-center text-[#22C55E] shrink-0">
                    <Users className="w-5 h-5" />
                  </div>
                ) : (
                  <img
                    src={activeInfo.avatar}
                    alt={activeInfo.title}
                    className="w-10 h-10 rounded-xl object-cover border border-white/10 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                )}
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-white truncate">{activeInfo.title}</h3>
                  <p className="text-[11px] text-[#8B9A92] truncate">
                    {activeTypingUsers.length > 0
                      ? 'Escribiendo en LAN...'
                      : activeInfo.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="search"
                  aria-label="Buscar en este chat"
                  value={msgSearchQuery}
                  onChange={(e) => setMsgSearchQuery(e.target.value)}
                  placeholder="Buscar texto..."
                  className="hidden lg:block w-40 px-3 py-1.5 rounded-lg bg-[#070A09] border border-white/10 text-xs text-white focus:outline-none focus:border-[#22C55E]"
                />
                <button
                  type="button"
                  onClick={() => onStartCall(activeConv.id, 'voice')}
                  aria-label="Iniciar llamada de voz"
                  className="p-2.5 rounded-xl bg-[#161D1A] hover:bg-[#1E2723] border border-white/10 text-white cursor-pointer"
                >
                  <Phone className="w-4 h-4 text-[#22C55E]" />
                </button>
                <button
                  type="button"
                  onClick={() => onStartCall(activeConv.id, 'video')}
                  aria-label="Iniciar videollamada"
                  className="p-2.5 rounded-xl bg-[#161D1A] hover:bg-[#1E2723] border border-white/10 text-white cursor-pointer"
                >
                  <Video className="w-4 h-4 text-[#22C55E]" />
                </button>
                {activeConv.type === 'group' && (
                  <button
                    type="button"
                    onClick={() => setShowGroupDrawer((prev) => !prev)}
                    aria-label="Información y permisos del grupo"
                    className="p-2.5 rounded-xl bg-[#161D1A] hover:bg-[#1E2723] border border-white/10 text-white cursor-pointer"
                  >
                    <Info className="w-4 h-4" />
                  </button>
                )}
              </div>
            </header>

            {offlineSimulated && (
              <div className="px-5 py-2 bg-amber-950/50 border-b border-amber-500/30 text-xs text-amber-200 text-center">
                Sin enlace temporal a la LAN: los mensajes nuevos quedarán en cola y se
                sincronizarán al reconectar.
              </div>
            )}

            {/* Message Thread + Optional Group Info Drawer */}
            <div className="flex-1 flex overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {visibleMessages.map((msg) => {
                  const isMine = msg.senderId === currentUser.id;
                  const sender = usersById[msg.senderId];
                  const isQueued = Boolean(
                    msg.clientMessageId && queuedClientIds.has(msg.clientMessageId),
                  );
                  const delivery = getMessageDeliveryState(
                    msg,
                    currentUser.id,
                    activeConv.participantIds,
                    isQueued,
                  );
                  const replied = msg.replyToId
                    ? rawMessages.find((r) => r.id === msg.replyToId)
                    : undefined;

                  // Group reactions by emoji
                  const reactionCounts: Record<string, number> = {};
                  msg.reactions.forEach((r) => {
                    reactionCounts[r.emoji] = (reactionCounts[r.emoji] || 0) + 1;
                  });

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        onClick={() =>
                          setSelectedMsgId((prev) => (prev === msg.id ? null : msg.id))
                        }
                        className={`group relative max-w-[82%] sm:max-w-[68%] rounded-2xl px-4 py-2.5 border ${
                          isMine
                            ? 'bg-[#0B2E1B] border-[#22C55E]/25 text-white'
                            : 'bg-[#111714] border-white/[0.08] text-[#F4F7F5]'
                        }`}
                      >
                        {activeConv.type === 'group' && !isMine && (
                          <p className="text-[11px] font-semibold text-[#22C55E] mb-1">
                            {sender?.displayName || 'Miembro LAN'}
                          </p>
                        )}

                        {replied && (
                          <div className="mb-2 px-3 py-1.5 rounded-lg bg-black/30 border border-white/10 text-[11px] text-[#94A39B]">
                            <span className="font-medium text-white block">
                              {usersById[replied.senderId]?.displayName || 'Respuesta'}
                            </span>
                            <span className="truncate block">{replied.content}</span>
                          </div>
                        )}

                        <p
                          className={`text-sm leading-relaxed whitespace-pre-wrap break-words ${
                            msg.deletedAt ? 'italic text-[#8B9A92]' : ''
                          }`}
                        >
                          {msg.content}
                        </p>

                        {msg.attachment && !msg.deletedAt && (
                          <div className="mt-2 p-2.5 rounded-xl bg-black/35 border border-white/10 space-y-2">
                            {msg.attachment.mimeType.startsWith('image/') && (
                              <img
                                src={`${msg.attachment.url}?inline=1`}
                                alt={msg.attachment.filename}
                                className="max-h-56 rounded-lg object-cover"
                                referrerPolicy="no-referrer"
                              />
                            )}
                            <div className="flex items-center justify-between gap-3 text-xs">
                              <div className="min-w-0">
                                <p className="text-white font-medium truncate">
                                  {msg.attachment.filename}
                                </p>
                                <p className="text-[11px] text-[#8B9A92] font-mono-tabular">
                                  {formatBytes(msg.attachment.sizeBytes)}
                                </p>
                              </div>
                              <a
                                href={msg.attachment.url}
                                download={msg.attachment.filename}
                                className="p-2 rounded-lg bg-[#161D1A] text-[#22C55E] shrink-0"
                                aria-label={`Descargar ${msg.attachment.filename}`}
                              >
                                <Download className="w-4 h-4" />
                              </a>
                            </div>
                          </div>
                        )}

                        <div className="mt-1.5 flex items-center justify-end gap-1.5 text-[10px] text-[#8B9A92] font-mono-tabular">
                          {msg.editedAt && <span>editado</span>}
                          <span>
                            {new Date(msg.createdAt).toLocaleTimeString('es-ES', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {isMine && (
                            <span aria-label={`Estado: ${delivery}`}>
                              {delivery === 'queued' && <Clock className="w-3 h-3 text-amber-400" />}
                              {delivery === 'sent' && <Check className="w-3 h-3" />}
                              {delivery === 'delivered' && <CheckCheck className="w-3 h-3" />}
                              {delivery === 'read' && (
                                <CheckCheck className="w-3 h-3 text-[#22C55E]" />
                              )}
                            </span>
                          )}
                        </div>

                        {/* Quick Hover / Tap Actions */}
                        {!msg.deletedAt && (
                          <div
                            className={`${
                              selectedMsgId === msg.id
                                ? 'opacity-100'
                                : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                            } transition-opacity flex items-center gap-1 mt-1.5 pt-1.5 border-t border-white/[0.06]`}
                          >
                            <button
                              type="button"
                              onClick={() => setReplyTo(msg)}
                              aria-label="Responder mensaje"
                              className="p-1 text-[#8B9A92] hover:text-white cursor-pointer"
                            >
                              <Reply className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setReactingToMsgId(reactingToMsgId === msg.id ? null : msg.id)
                              }
                              aria-label="Reaccionar con emoji"
                              className="p-1 text-[#8B9A92] hover:text-[#22C55E] cursor-pointer"
                            >
                              <Smile className="w-3.5 h-3.5" />
                            </button>
                            {isMine && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMsg(msg);
                                    setDraft(msg.content);
                                  }}
                                  aria-label="Editar mensaje"
                                  className="p-1 text-[#8B9A92] hover:text-white cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteMessage(msg.id)}
                                  aria-label="Eliminar mensaje"
                                  className="p-1 text-[#8B9A92] hover:text-red-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        )}

                        {reactingToMsgId === msg.id && (
                          <div className="mt-2 flex flex-wrap gap-1 p-1.5 rounded-xl bg-[#070A09] border border-white/15">
                            {EMOJI_PALETTE.map((em) => (
                              <button
                                key={em}
                                type="button"
                                onClick={() => {
                                  onReactMessage(msg.id, em);
                                  setReactingToMsgId(null);
                                }}
                                className="px-1.5 py-0.5 hover:bg-white/10 rounded cursor-pointer text-sm"
                              >
                                {em}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {Object.keys(reactionCounts).length > 0 && (
                        <div className="flex items-center gap-1.5 mt-1 px-1 text-xs">
                          {Object.entries(reactionCounts).map(([emoji, count]) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => onReactMessage(msg.id, emoji)}
                              className="px-2 py-0.5 rounded-md bg-[#111714] border border-white/10 text-white cursor-pointer font-mono-tabular"
                            >
                              {emoji} {count}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Group Info & Permissions Drawer */}
              {showGroupDrawer && activeConv.type === 'group' && (
                <aside className="w-72 border-l border-white/[0.08] bg-[#0B0F0D] p-4 overflow-y-auto space-y-5 shrink-0">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-white">Detalles del grupo</h4>
                    <button
                      type="button"
                      onClick={() => setShowGroupDrawer(false)}
                      aria-label="Cerrar panel de grupo"
                      className="text-[#8B9A92] hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    <p className="text-sm font-medium text-white">{activeConv.name}</p>
                    <p className="text-xs text-[#8B9A92]">
                      {activeConv.description || 'Grupo privado LAN'}
                    </p>
                  </div>

                  <div className="space-y-2 pt-3 border-t border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateConversation(activeConv.id, {
                          toggleMute: !activeConv.mutedByUserIds.includes(currentUser.id),
                        })
                      }
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-[#161D1A] text-xs text-white cursor-pointer"
                    >
                      <span>Silenciar grupo</span>
                      <span className="text-[#22C55E]">
                        {activeConv.mutedByUserIds.includes(currentUser.id) ? 'Sí' : 'No'}
                      </span>
                    </button>

                    {isGroupAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateConversation(activeConv.id, {
                            onlyAdminsCanPost: !activeConv.onlyAdminsCanPost,
                          })
                        }
                        className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-[#161D1A] text-xs text-white cursor-pointer"
                      >
                        <span>Solo admins publican</span>
                        <span className="text-[#22C55E]">
                          {activeConv.onlyAdminsCanPost ? 'Activo' : 'Todos'}
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-2 pt-3 border-t border-white/[0.08]">
                    <p className="text-xs font-medium text-[#94A39B]">
                      Participantes ({activeConv.participantIds.length})
                    </p>
                    {activeConv.participantIds.map((pid) => {
                      const pUser = usersById[pid];
                      const pAdmin = activeConv.adminIds.includes(pid);
                      return (
                        <div key={pid} className="flex items-center justify-between gap-2 text-xs py-1">
                          <span className="text-white truncate">
                            {pUser?.displayName || pid}
                            {pAdmin ? ' · Admin' : ''}
                          </span>
                          {isGroupAdmin && pid !== currentUser.id && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateConversation(activeConv.id, { toggleAdminId: pid })
                                }
                                className="text-[11px] text-[#22C55E] cursor-pointer"
                              >
                                {pAdmin ? 'Quitar' : 'Admin'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateConversation(activeConv.id, { removeParticipantId: pid })
                                }
                                className="text-[11px] text-red-400 cursor-pointer"
                              >
                                Sacar
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {isGroupAdmin && (
                      <div className="pt-2">
                        <select
                          aria-label="Agregar participante al grupo"
                          defaultValue=""
                          onChange={(e) => {
                            if (e.target.value) {
                              onUpdateConversation(activeConv.id, {
                                addParticipantId: e.target.value,
                              });
                              e.target.value = '';
                            }
                          }}
                          className="w-full px-2.5 py-2 rounded-lg bg-[#070A09] border border-white/10 text-xs text-white"
                        >
                          <option value="">+ Agregar contacto...</option>
                          {Object.values(usersById)
                            .filter((u) => !activeConv.participantIds.includes(u.id))
                            .map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.displayName}
                              </option>
                            ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onUpdateConversation(activeConv.id, { leaveGroup: true });
                      setShowGroupDrawer(false);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-red-950/50 border border-red-500/30 text-xs text-red-200 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Abandonar grupo
                  </button>
                </aside>
              )}
            </div>

            {/* Composer */}
            <div className="p-4 border-t border-white/[0.08] bg-[#0B0F0D] space-y-2">
              {uploadProgress !== null && (
                <div className="px-3 py-2 rounded-lg bg-[#111714] border border-[#22C55E]/30 text-xs text-white font-mono-tabular">
                  Subiendo archivo local: {uploadProgress}%
                </div>
              )}

              {(replyTo || editingMsg) && (
                <div className="px-3 py-2 rounded-lg bg-[#111714] border border-white/10 flex items-center justify-between text-xs">
                  <span className="text-[#94A39B] truncate">
                    {editingMsg
                      ? `Editando: ${editingMsg.content}`
                      : `Respondiendo a ${usersById[replyTo!.senderId]?.displayName || 'mensaje'}: ${replyTo!.content}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTo(null);
                      setEditingMsg(null);
                      setDraft('');
                    }}
                    aria-label="Cancelar respuesta o edición"
                    className="text-[#8B9A92] hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {showEmojiPicker && (
                <div className="flex flex-wrap gap-1.5 p-2 rounded-xl bg-[#111714] border border-white/10">
                  {EMOJI_PALETTE.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        setDraft((prev) => `${prev}${em}`);
                        setShowEmojiPicker(false);
                      }}
                      className="px-2 py-1 rounded hover:bg-white/10 text-base cursor-pointer"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              {canPostInActive ? (
                <form onSubmit={handleSubmitMessage} className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    onChange={handleFilePicked}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Adjuntar archivo local"
                    className="p-2.5 rounded-xl bg-[#161D1A] hover:bg-[#1E2723] border border-white/10 text-[#94A39B] hover:text-white cursor-pointer shrink-0"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowEmojiPicker((s) => !s)}
                    aria-label="Insertar emoji"
                    className="p-2.5 rounded-xl bg-[#161D1A] hover:bg-[#1E2723] border border-white/10 text-[#94A39B] hover:text-white cursor-pointer shrink-0"
                  >
                    <Smile className="w-4 h-4" />
                  </button>
                  <input
                    type="text"
                    aria-label="Escribir mensaje"
                    value={draft}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      onTyping(activeConv.id, e.target.value.length > 0);
                    }}
                    placeholder="Escribe un mensaje en la red local..."
                    className="flex-1 px-4 py-2.5 rounded-xl bg-[#070A09] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22C55E]"
                  />
                  <button
                    type="submit"
                    aria-label="Enviar mensaje"
                    className="inline-flex items-center justify-center p-2.5 px-4 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#041208] font-semibold cursor-pointer shrink-0"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <div className="p-3 rounded-xl bg-[#111714] border border-white/10 text-xs text-[#8B9A92] text-center">
                  Solo los administradores de este grupo pueden enviar mensajes.
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* Modal: Create Group */}
      {showGroupCreate && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitGroup}
            className="w-full max-w-md bg-[#0F1412] border border-white/15 rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">Crear grupo en red local</h3>
              <button
                type="button"
                onClick={() => setShowGroupCreate(false)}
                aria-label="Cerrar modal"
                className="text-[#8B9A92] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label htmlFor="grp-name" className="block text-xs text-[#94A39B] mb-1">
                Nombre del grupo
              </label>
              <input
                id="grp-name"
                type="text"
                required
                minLength={2}
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="ej. Soporte Planta Norte"
                className="w-full px-3.5 py-2 rounded-xl bg-[#070A09] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22C55E]"
              />
            </div>

            <div>
              <label htmlFor="grp-desc" className="block text-xs text-[#94A39B] mb-1">
                Descripción
              </label>
              <input
                id="grp-desc"
                type="text"
                value={newGroupDesc}
                onChange={(e) => setNewGroupDesc(e.target.value)}
                placeholder="Coordinación técnica LAN"
                className="w-full px-3.5 py-2 rounded-xl bg-[#070A09] border border-white/10 text-sm text-white focus:outline-none focus:border-[#22C55E]"
              />
            </div>

            <div>
              <span className="block text-xs text-[#94A39B] mb-1.5">Participantes</span>
              <div className="max-h-36 overflow-y-auto space-y-1.5 p-2 rounded-xl bg-[#070A09] border border-white/10">
                {Object.values(usersById)
                  .filter((u) => u.id !== currentUser.id)
                  .map((u) => {
                    const checked = newGroupMembers.includes(u.id);
                    return (
                      <label key={u.id} className="flex items-center gap-2.5 text-xs text-white cursor-pointer py-1">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setNewGroupMembers((prev) =>
                              checked ? prev.filter((id) => id !== u.id) : [...prev, u.id],
                            )
                          }
                        />
                        <span>{u.displayName}</span>
                        <span className="text-[#8B9A92]">@{u.username}</span>
                      </label>
                    );
                  })}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[#94A39B] cursor-pointer">
              <input
                type="checkbox"
                checked={newGroupAdminsOnly}
                onChange={(e) => setNewGroupAdminsOnly(e.target.checked)}
              />
              <span>Solo administradores pueden enviar mensajes</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowGroupCreate(false)}
                className="px-4 py-2 rounded-xl bg-[#161D1A] text-xs text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#22C55E] text-[#041208] text-xs font-semibold cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Crear grupo
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
