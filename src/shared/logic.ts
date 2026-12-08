import type {
  Conversation,
  Message,
  MessageDeliveryState,
  StatusPost,
  StoredFile,
} from './types';

export function validateUsername(username: string): { valid: boolean; reason?: string } {
  const trimmed = username.trim();
  if (trimmed.length < 3 || trimmed.length > 28) {
    return { valid: false, reason: 'El nombre de usuario debe tener entre 3 y 28 caracteres.' };
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(trimmed)) {
    return {
      valid: false,
      reason: 'Solo se permiten letras, números, puntos, guiones y guiones bajos.',
    };
  }
  return { valid: true };
}

export function validatePasswordStrength(password: string): { valid: boolean; reason?: string } {
  if (password.length < 6) {
    return { valid: false, reason: 'La contraseña debe tener al menos 6 caracteres.' };
  }
  return { valid: true };
}

export function isValidLocalIpv4(input: string): boolean {
  const parts = input.trim().split('.');
  if (parts.length !== 4) return false;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return false;
    const num = Number(part);
    if (num < 0 || num > 255) return false;
  }
  return true;
}

export function getMessageDeliveryState(
  msg: Message,
  currentUserId: string,
  participantIds: string[],
  isLocallyQueued = false,
): MessageDeliveryState {
  if (isLocallyQueued) return 'queued';
  if (msg.senderId !== currentUserId) return 'read';
  const others = participantIds.filter((id) => id !== currentUserId);
  if (others.length === 0) return 'read';
  const allRead = others.every((id) => msg.readByIds.includes(id));
  if (allRead) return 'read';
  const anyDelivered = others.some((id) => msg.deliveredToIds.includes(id));
  if (anyDelivered) return 'delivered';
  return 'sent';
}

export function mergeMessagesIdempotently(existing: Message[], incoming: Message[]): Message[] {
  const map = new Map<string, Message>();
  for (const msg of existing) {
    map.set(msg.id, msg);
  }
  for (const msg of incoming) {
    if (msg.clientMessageId) {
      for (const [key, value] of map.entries()) {
        if (value.clientMessageId && value.clientMessageId === msg.clientMessageId && key !== msg.id) {
          map.delete(key);
        }
      }
    }
    map.set(msg.id, msg);
  }
  return Array.from(map.values()).sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
}

export function filterConversations(
  conversations: Conversation[],
  messagesByConv: Record<string, Message[]>,
  userNamesById: Record<string, string>,
  query: string,
  filter: 'all' | 'unread' | 'groups',
  currentUserId: string,
): Conversation[] {
  const q = query.trim().toLowerCase();
  return conversations.filter((conv) => {
    if (filter === 'groups' && conv.type !== 'group') return false;
    if (filter === 'unread' && (conv.unreadCount ?? 0) === 0) return false;
    if (!q) return true;

    const title =
      conv.type === 'group'
        ? conv.name || ''
        : conv.participantIds
            .filter((id) => id !== currentUserId)
            .map((id) => userNamesById[id] || '')
            .join(' ');
    if (title.toLowerCase().includes(q)) return true;

    const msgs = messagesByConv[conv.id] || [];
    return msgs.some((m) => !m.deletedAt && m.content.toLowerCase().includes(q));
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function checkFileUploadAllowed(
  sizeBytes: number,
  maxUploadMb: number,
): { allowed: boolean; reason?: string } {
  const maxBytes = maxUploadMb * 1024 * 1024;
  if (sizeBytes <= 0) {
    return { allowed: false, reason: 'El archivo está vacío.' };
  }
  if (sizeBytes > maxBytes) {
    return {
      allowed: false,
      reason: `El archivo supera el límite configurado de ${maxUploadMb} MB.`,
    };
  }
  return { allowed: true };
}

export function filterActiveStatuses(statuses: StatusPost[], nowMs = Date.now()): StatusPost[] {
  return statuses
    .filter((s) => new Date(s.expiresAt).getTime() > nowMs)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function computeStorageStats(files: StoredFile[], quotaMb = 2048): {
  totalFiles: number;
  usedBytes: number;
  quotaBytes: number;
  usagePercent: number;
} {
  const usedBytes = files.reduce((sum, f) => sum + f.sizeBytes, 0);
  const quotaBytes = quotaMb * 1024 * 1024;
  const usagePercent = quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 1000) / 10) : 0;
  return {
    totalFiles: files.length,
    usedBytes,
    quotaBytes,
    usagePercent,
  };
}
