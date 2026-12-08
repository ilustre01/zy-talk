import type {
  AuditLogEntry,
  CallSession,
  Conversation,
  DeviceSession,
  LanNetworkInterface,
  Message,
  MessageAttachment,
  PublicUser,
  ServerSettings,
  ServiceNodeStatus,
  StatusPost,
  StoredFile,
  UserReport,
} from '../shared/types';

export interface ServerDiscoveryInfo {
  serverName: string;
  localIp: string;
  configuredIp: string;
  httpPort: number;
  adminPort: number;
  openRegistration: boolean;
  allowDemoLogin: boolean;
  adminConfigured: boolean;
  maxUploadMb: number;
  mdnsServiceName: string;
  tlsEnabled: boolean;
  registeredUsers: number;
  maxCapacityUsers: number;
  connectedSockets: number;
  interfaces: LanNetworkInterface[];
  qrDataUrl: string;
  requestOriginHost: string;
}

export class ApiClient {
  private baseUrl = '';
  private userToken: string | null = null;
  private adminToken: string | null = null;

  setBaseUrl(url: string): void {
    const clean = url.trim().replace(/\/+$/, '');
    this.baseUrl = clean === window.location.origin ? '' : clean;
  }

  getBaseUrl(): string {
    return this.baseUrl || window.location.origin;
  }

  setUserToken(token: string | null): void {
    this.userToken = token;
  }

  getUserToken(): string | null {
    return this.userToken;
  }

  setAdminToken(token: string | null): void {
    this.adminToken = token;
  }

  getAdminToken(): string | null {
    return this.adminToken;
  }

  private async request<T>(
    path: string,
    options: RequestInit = {},
    useAdminToken = false,
  ): Promise<T> {
    const headers = new Headers(options.headers || {});
    if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }
    const token = useAdminToken ? this.adminToken : this.userToken;
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        ...options,
        headers,
      });
    } catch {
      throw new Error(
        'Servidor no disponible en la red local. Verifica la IP, puerto, o si el router tiene aislamiento de clientes Wi-Fi activado.',
      );
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Error HTTP ${res.status}`);
    }
    return data as T;
  }

  async getServerInfo(): Promise<{ info: ServerDiscoveryInfo; latencyMs: number }> {
    const t0 = performance.now();
    const info = await this.request<ServerDiscoveryInfo>('/api/server/info');
    const latencyMs = Math.max(1, Math.round(performance.now() - t0));
    return { info, latencyMs };
  }

  async register(body: {
    username: string;
    displayName: string;
    phone?: string;
    password: string;
    platform?: string;
    deviceName?: string;
  }): Promise<{ token: string; user: PublicUser; session: DeviceSession }> {
    return this.request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async login(body: {
    username: string;
    password: string;
    platform?: string;
    deviceName?: string;
  }): Promise<{ token: string; user: PublicUser; session: DeviceSession }> {
    return this.request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async demoLogin(userId = 'usr_elena'): Promise<{
    token: string;
    user: PublicUser;
    session: DeviceSession;
  }> {
    return this.request('/api/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ userId, platform: 'web', deviceName: 'Navegador Web LAN' }),
    });
  }

  async logout(): Promise<void> {
    if (!this.userToken) return;
    await this.request('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    this.userToken = null;
  }

  async getMe(): Promise<{ user: PublicUser; sessions: DeviceSession[] }> {
    return this.request('/api/auth/me');
  }

  async updateProfile(body: {
    displayName?: string;
    bio?: string;
    phone?: string;
    presence?: 'available' | 'busy' | 'offline';
    avatarUrl?: string;
  }): Promise<{ user: PublicUser }> {
    return this.request('/api/users/me', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async getUsers(query = ''): Promise<{
    users: Array<PublicUser & { isContact: boolean; isBlockedByMe: boolean }>;
  }> {
    const q = query ? `?q=${encodeURIComponent(query)}` : '';
    return this.request(`/api/users${q}`);
  }

  async addContact(userId: string): Promise<void> {
    await this.request(`/api/contacts/${encodeURIComponent(userId)}/add`, { method: 'POST' });
  }

  async toggleBlockContact(userId: string): Promise<{ blocked: boolean }> {
    return this.request(`/api/contacts/${encodeURIComponent(userId)}/block`, { method: 'POST' });
  }

  async reportContact(userId: string, reason: string): Promise<void> {
    await this.request(`/api/contacts/${encodeURIComponent(userId)}/report`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  async getConversations(): Promise<{ conversations: Conversation[] }> {
    return this.request('/api/conversations');
  }

  async openDirectConversation(targetUserId: string): Promise<{ conversation: Conversation }> {
    return this.request('/api/conversations/direct', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    });
  }

  async createGroup(body: {
    name: string;
    description?: string;
    memberIds: string[];
    onlyAdminsCanPost?: boolean;
  }): Promise<{ conversation: Conversation }> {
    return this.request('/api/conversations/group', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async updateConversation(
    conversationId: string,
    body: Record<string, unknown>,
  ): Promise<{ conversation: Conversation; left?: boolean }> {
    return this.request(`/api/conversations/${encodeURIComponent(conversationId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  async getMessages(conversationId: string, query = ''): Promise<{ messages: Message[] }> {
    const q = query ? `?q=${encodeURIComponent(query)}` : '';
    return this.request(`/api/conversations/${encodeURIComponent(conversationId)}/messages${q}`);
  }

  async sendMessage(
    conversationId: string,
    body: {
      content: string;
      replyToId?: string;
      attachment?: MessageAttachment;
      clientMessageId?: string;
    },
  ): Promise<{ message: Message }> {
    return this.request(`/api/conversations/${encodeURIComponent(conversationId)}/messages`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async editMessage(messageId: string, content: string): Promise<{ message: Message }> {
    return this.request(`/api/messages/${encodeURIComponent(messageId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ content }),
    });
  }

  async deleteMessage(messageId: string): Promise<{ message: Message }> {
    return this.request(`/api/messages/${encodeURIComponent(messageId)}`, {
      method: 'DELETE',
    });
  }

  async reactMessage(messageId: string, emoji: string): Promise<{ message: Message }> {
    return this.request(`/api/messages/${encodeURIComponent(messageId)}/react`, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    });
  }

  async markConversationRead(conversationId: string): Promise<void> {
    await this.request(`/api/conversations/${encodeURIComponent(conversationId)}/read`, {
      method: 'POST',
    });
  }

  uploadFileWithProgress(
    file: File,
    conversationId: string | undefined,
    onProgress: (percent: number) => void,
  ): Promise<{ file: StoredFile; attachment: MessageAttachment }> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${this.baseUrl}/api/files/upload`);
      if (this.userToken) {
        xhr.setRequestHeader('Authorization', `Bearer ${this.userToken}`);
      }
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          onProgress(Math.round((ev.loaded / ev.total) * 100));
        }
      };
      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(parsed);
          } else {
            reject(new Error(parsed.error || `Error al subir archivo (${xhr.status})`));
          }
        } catch {
          reject(new Error('Respuesta inválida del servidor al subir archivo.'));
        }
      };
      xhr.onerror = () => reject(new Error('Error de red local durante la subida del archivo.'));
      const form = new FormData();
      form.append('file', file);
      if (conversationId) form.append('conversationId', conversationId);
      xhr.send(form);
    });
  }

  async getFiles(): Promise<{
    files: StoredFile[];
    stats: { totalFiles: number; usedBytes: number; quotaBytes: number; usagePercent: number };
    maxUploadMb: number;
  }> {
    return this.request('/api/files');
  }

  async deleteFile(fileId: string): Promise<void> {
    await this.request(`/api/files/${encodeURIComponent(fileId)}`, { method: 'DELETE' });
  }

  async getStatuses(): Promise<{ statuses: StatusPost[] }> {
    return this.request('/api/statuses');
  }

  async createStatus(body: {
    kind: 'text' | 'image' | 'video';
    text?: string;
    mediaUrl?: string;
    backgroundHex?: string;
    privacy: 'all' | 'contacts';
    durationHours: number;
  }): Promise<{ status: StatusPost }> {
    return this.request('/api/statuses', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async viewStatus(statusId: string): Promise<{ status: StatusPost }> {
    return this.request(`/api/statuses/${encodeURIComponent(statusId)}/view`, {
      method: 'POST',
    });
  }

  async getCalls(): Promise<{ calls: CallSession[] }> {
    return this.request('/api/calls');
  }

  async startCall(conversationId: string, type: 'voice' | 'video'): Promise<{ call: CallSession }> {
    return this.request('/api/calls/start', {
      method: 'POST',
      body: JSON.stringify({ conversationId, type }),
    });
  }

  async callAction(
    callId: string,
    action: 'accept' | 'reject' | 'join' | 'leave' | 'end',
  ): Promise<{ call: CallSession }> {
    return this.request(`/api/calls/${encodeURIComponent(callId)}/action`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  }

  // Admin APIs
  async claimAdminPassword(password: string): Promise<{ token: string }> {
    return this.request('/api/admin/claim', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  }

  async loginAdmin(password: string): Promise<{ token: string }> {
    return this.request('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  }

  async getAdminOverview(): Promise<{
    stats: {
      registeredUsers: number;
      maxUsers: number;
      onlineUsers: number;
      connectedSockets: number;
      connectedUserIds: string[];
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
  }> {
    return this.request('/api/admin/overview', {}, true);
  }

  async adminCreateUser(body: {
    username: string;
    displayName: string;
    phone?: string;
    password: string;
    role: 'member' | 'admin';
  }): Promise<{ user: PublicUser }> {
    return this.request('/api/admin/users', { method: 'POST', body: JSON.stringify(body) }, true);
  }

  async adminUpdateUser(userId: string, body: Record<string, unknown>): Promise<{ user: PublicUser }> {
    return this.request(
      `/api/admin/users/${encodeURIComponent(userId)}`,
      { method: 'PATCH', body: JSON.stringify(body) },
      true,
    );
  }

  async adminDeleteUser(userId: string): Promise<void> {
    await this.request(`/api/admin/users/${encodeURIComponent(userId)}`, { method: 'DELETE' }, true);
  }

  async adminRevokeSession(sessionId: string): Promise<void> {
    await this.request(
      `/api/admin/sessions/${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' },
      true,
    );
  }

  async adminUpdateSettings(body: Partial<ServerSettings>): Promise<{ settings: ServerSettings }> {
    return this.request('/api/admin/settings', { method: 'PATCH', body: JSON.stringify(body) }, true);
  }

  async adminControlService(
    serviceId: string,
    action: 'start' | 'stop' | 'restart',
  ): Promise<{ service: ServiceNodeStatus }> {
    return this.request(
      `/api/admin/services/${encodeURIComponent(serviceId)}/${action}`,
      { method: 'POST' },
      true,
    );
  }

  async getAdminNetwork(): Promise<{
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
  }> {
    return this.request('/api/admin/network', {}, true);
  }

  async getBackups(): Promise<{
    backups: Array<{ name: string; sizeBytes: number; createdAt: string }>;
  }> {
    return this.request('/api/admin/backups', {}, true);
  }

  async createBackup(): Promise<{ backup: { name: string; sizeBytes: number; createdAt: string } }> {
    return this.request('/api/admin/backups', { method: 'POST' }, true);
  }

  async restoreBackup(name: string): Promise<void> {
    await this.request('/api/admin/restore', { method: 'POST', body: JSON.stringify({ name }) }, true);
  }

  async getDeliverables(): Promise<{ files: string[] }> {
    return this.request('/api/admin/deliverables', {}, true);
  }

  async downloadProtected(urlPath: string, filename: string, useAdmin = false): Promise<void> {
    const headers = new Headers();
    const token = useAdmin ? this.adminToken : this.userToken;
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const res = await fetch(`${this.baseUrl}${urlPath}`, { headers });
    if (!res.ok) throw new Error('No se pudo descargar el archivo.');
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objUrl);
  }
}

export const api = new ApiClient();
