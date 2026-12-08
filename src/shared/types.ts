export type PresenceStatus = 'available' | 'busy' | 'offline';
export type UserRole = 'member' | 'admin';
export type ConversationType = 'direct' | 'group';
export type MessageDeliveryState = 'queued' | 'sent' | 'delivered' | 'read';
export type CallType = 'voice' | 'video';
export type CallStatus = 'ringing' | 'active' | 'ended' | 'rejected' | 'missed';
export type StatusPrivacy = 'all' | 'contacts';

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  phone?: string;
  bio: string;
  avatarUrl: string;
  presence: PresenceStatus;
  lastSeen: string;
  role: UserRole;
  blocked?: boolean;
  createdAt: string;
}

export interface DeviceSession {
  id: string;
  userId: string;
  deviceName: string;
  platform: 'web' | 'android' | 'windows' | 'tablet' | 'tv';
  ipAddress: string;
  createdAt: string;
  lastActiveAt: string;
  authorized: boolean;
}

export interface Conversation {
  id: string;
  type: ConversationType;
  name?: string;
  description?: string;
  avatarUrl?: string;
  participantIds: string[];
  adminIds: string[];
  onlyAdminsCanPost: boolean;
  onlyAdminsCanEditInfo: boolean;
  mutedByUserIds: string[];
  createdAt: string;
  updatedAt: string;
  lastMessage?: Message;
  unreadCount?: number;
}

export interface MessageReaction {
  emoji: string;
  userId: string;
}

export interface MessageAttachment {
  fileId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
}

export interface Message {
  id: string;
  clientMessageId?: string;
  conversationId: string;
  senderId: string;
  content: string;
  replyToId?: string;
  attachment?: MessageAttachment;
  reactions: MessageReaction[];
  deliveredToIds: string[];
  readByIds: string[];
  editedAt?: string;
  deletedAt?: string;
  createdAt: string;
}

export interface StoredFile {
  id: string;
  uploaderId: string;
  conversationId?: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface StatusPost {
  id: string;
  userId: string;
  kind: 'text' | 'image' | 'video';
  text?: string;
  mediaUrl?: string;
  backgroundHex?: string;
  privacy: StatusPrivacy;
  durationHours: number;
  viewerIds: string[];
  createdAt: string;
  expiresAt: string;
}

export interface CallSession {
  id: string;
  conversationId: string;
  callerId: string;
  type: CallType;
  status: CallStatus;
  participantIds: string[];
  activePeerIds: string[];
  startedAt: string;
  endedAt?: string;
  durationSeconds?: number;
}

export interface UserReport {
  id: string;
  reporterId: string;
  targetUserId: string;
  reason: string;
  createdAt: string;
  resolved: boolean;
}

export interface AuditLogEntry {
  id: string;
  actor: string;
  action: string;
  detail: string;
  ipAddress: string;
  createdAt: string;
}

export interface ServerSettings {
  serverName: string;
  localIp: string;
  httpPort: number;
  adminPort: number;
  openRegistration: boolean;
  allowDemoLogin: boolean;
  requireDeviceAuth: boolean;
  maxUploadMb: number;
  defaultStatusDurationHours: number;
  tlsEnabled: boolean;
  mdnsServiceName: string;
}

export interface ServiceNodeStatus {
  id: string;
  name: string;
  role: string;
  status: 'running' | 'stopped';
  port: number;
  uptimeSeconds: number;
}

export interface LanNetworkInterface {
  name: string;
  kind: 'ethernet' | 'wifi' | 'loopback' | 'other';
  address: string;
  netmask: string;
  mac: string;
}
