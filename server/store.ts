import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const configPath = process.env.ZY_CONFIG_FILE?.trim();
if (configPath) dotenv.config({ path: configPath });
else dotenv.config();
import type {
  AuditLogEntry,
  CallSession,
  Conversation,
  DeviceSession,
  Message,
  PublicUser,
  ServerSettings,
  ServiceNodeStatus,
  StatusPost,
  StoredFile,
  UserReport,
  UserRole,
} from '../src/shared/types';

export interface StoredUserRecord {
  id: string;
  username: string;
  displayName: string;
  phone?: string;
  bio: string;
  avatarUrl: string;
  presence: 'available' | 'busy' | 'offline';
  lastSeen: string;
  role: UserRole;
  passwordHash?: string;
  blocked: boolean;
  contactIds: string[];
  blockedUserIds: string[];
  createdAt: string;
}

export interface DatabaseState {
  adminPasswordHash: string | null;
  users: StoredUserRecord[];
  sessions: DeviceSession[];
  conversations: Conversation[];
  messages: Message[];
  files: StoredFile[];
  statuses: StatusPost[];
  calls: CallSession[];
  reports: UserReport[];
  auditLogs: AuditLogEntry[];
  settings: ServerSettings;
  services: ServiceNodeStatus[];
}

export const DATA_DIR = path.resolve(process.env.ZY_DATA_DIR?.trim() || path.join(process.cwd(), 'data'));
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const DB_FILE = path.join(DATA_DIR, 'zytalk-db.json');

function ensureDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

function createInitialState(): DatabaseState {
  const now = new Date();
  const iso = (minutesAgo: number) =>
    new Date(now.getTime() - minutesAgo * 60_000).toISOString();
  const futureHours = (hours: number) =>
    new Date(now.getTime() + hours * 3_600_000).toISOString();

  const elenaId = 'usr_elena';
  const mateoId = 'usr_mateo';
  const sofiaId = 'usr_sofia';
  const carlosId = 'usr_carlos';

  const users: StoredUserRecord[] = [
    {
      id: elenaId,
      username: 'elena.vargas',
      displayName: 'Elena Vargas',
      phone: '+34 611 040 102',
      bio: 'Ingeniera de Red LAN · Nodo Principal Ethernet',
      avatarUrl: '/src/assets/images/avatar_elena_1796713813387.jpg',
      presence: 'available',
      lastSeen: iso(0),
      role: 'member',
      blocked: false,
      contactIds: [mateoId, sofiaId, carlosId],
      blockedUserIds: [],
      createdAt: iso(1440),
    },
    {
      id: mateoId,
      username: 'mateo.silva',
      displayName: 'Mateo Silva',
      phone: '+34 611 040 108',
      bio: 'Arquitectura WebRTC y LiveKit autohospedado',
      avatarUrl: '/src/assets/images/avatar_mateo_1796713813458.jpg',
      presence: 'available',
      lastSeen: iso(2),
      role: 'member',
      blocked: false,
      contactIds: [elenaId, sofiaId, carlosId],
      blockedUserIds: [],
      createdAt: iso(1420),
    },
    {
      id: sofiaId,
      username: 'sofia.navarro',
      displayName: 'Sofía Navarro',
      phone: '+34 611 040 115',
      bio: 'Telecomunicaciones · Sala de Operaciones TV',
      avatarUrl: '/src/assets/images/avatar_sofia_1796713813141.jpg',
      presence: 'busy',
      lastSeen: iso(8),
      role: 'member',
      blocked: false,
      contactIds: [elenaId, mateoId, carlosId],
      blockedUserIds: [],
      createdAt: iso(1300),
    },
    {
      id: carlosId,
      username: 'carlos.admin',
      displayName: 'Carlos Méndez',
      phone: '+34 611 040 101',
      bio: 'Administrador de Sistemas Windows Server LAN',
      avatarUrl: '/src/assets/images/avatar_admin_1796713814807.jpg',
      presence: 'available',
      lastSeen: iso(1),
      role: 'admin',
      blocked: false,
      contactIds: [elenaId, mateoId, sofiaId],
      blockedUserIds: [],
      createdAt: iso(1500),
    },
  ];

  const convDirectElenaMateo = 'conv_elena_mateo';
  const convDirectElenaSofia = 'conv_elena_sofia';
  const convGroupInfra = 'conv_grp_lan';

  const conversations: Conversation[] = [
    {
      id: convDirectElenaMateo,
      type: 'direct',
      participantIds: [elenaId, mateoId],
      adminIds: [],
      onlyAdminsCanPost: false,
      onlyAdminsCanEditInfo: false,
      mutedByUserIds: [],
      createdAt: iso(180),
      updatedAt: iso(12),
    },
    {
      id: convDirectElenaSofia,
      type: 'direct',
      participantIds: [elenaId, sofiaId],
      adminIds: [],
      onlyAdminsCanPost: false,
      onlyAdminsCanEditInfo: false,
      mutedByUserIds: [],
      createdAt: iso(240),
      updatedAt: iso(34),
    },
    {
      id: convGroupInfra,
      type: 'group',
      name: 'Equipo Red Local LAN',
      description: 'Canal de coordinación interna sin conexión a Internet.',
      participantIds: [elenaId, mateoId, sofiaId, carlosId],
      adminIds: [elenaId, carlosId],
      onlyAdminsCanPost: false,
      onlyAdminsCanEditInfo: true,
      mutedByUserIds: [],
      createdAt: iso(360),
      updatedAt: iso(6),
    },
  ];

  const messages: Message[] = [
    {
      id: 'msg_1',
      conversationId: convDirectElenaMateo,
      senderId: mateoId,
      content: 'El nodo Coturn y LiveKit en la subred 192.168.1.100 ya responden en menos de 2 ms.',
      reactions: [{ emoji: '👍', userId: elenaId }],
      deliveredToIds: [elenaId],
      readByIds: [elenaId],
      createdAt: iso(25),
    },
    {
      id: 'msg_2',
      conversationId: convDirectElenaMateo,
      senderId: elenaId,
      content: 'Confirmado, desconecté el enlace WAN del router y las videollamadas locales siguen estables.',
      reactions: [],
      deliveredToIds: [mateoId],
      readByIds: [mateoId],
      createdAt: iso(12),
    },
    {
      id: 'msg_3',
      conversationId: convDirectElenaSofia,
      senderId: sofiaId,
      content: 'Probando interfaz horizontal en Android TV con mando Bluetooth desde la sala B.',
      reactions: [],
      deliveredToIds: [elenaId],
      readByIds: [],
      createdAt: iso(34),
    },
    {
      id: 'msg_4',
      conversationId: convGroupInfra,
      senderId: carlosId,
      content: 'Copia de seguridad local programada. Capacidad verificada para 100 cuentas LAN.',
      reactions: [{ emoji: '✅', userId: elenaId }],
      deliveredToIds: [elenaId, mateoId, sofiaId],
      readByIds: [elenaId, mateoId],
      createdAt: iso(18),
    },
    {
      id: 'msg_5',
      conversationId: convGroupInfra,
      senderId: mateoId,
      content: 'Si alguien sube los planos PDF de la red, queden guardados en el repositorio local del servidor.',
      reactions: [],
      deliveredToIds: [elenaId, sofiaId, carlosId],
      readByIds: [elenaId],
      createdAt: iso(6),
    },
  ];

  const statuses: StatusPost[] = [
    {
      id: 'st_1',
      userId: mateoId,
      kind: 'text',
      text: 'Router en modo 100% intranet. Cero tráfico saliente hacia WAN.',
      backgroundHex: '#0B2E1B',
      privacy: 'all',
      durationHours: 24,
      viewerIds: [elenaId],
      createdAt: iso(90),
      expiresAt: futureHours(22),
    },
    {
      id: 'st_2',
      userId: sofiaId,
      kind: 'text',
      text: 'Sala de control lista para llamada grupal de 6 nodos.',
      backgroundHex: '#13241C',
      privacy: 'contacts',
      durationHours: 12,
      viewerIds: [],
      createdAt: iso(45),
      expiresAt: futureHours(11),
    },
  ];

  const calls: CallSession[] = [
    {
      id: 'call_hist_1',
      conversationId: convGroupInfra,
      callerId: carlosId,
      type: 'video',
      status: 'ended',
      participantIds: [carlosId, elenaId, mateoId],
      activePeerIds: [],
      startedAt: iso(180),
      endedAt: iso(168),
      durationSeconds: 720,
    },
    {
      id: 'call_hist_2',
      conversationId: convDirectElenaMateo,
      callerId: elenaId,
      type: 'voice',
      status: 'ended',
      participantIds: [elenaId, mateoId],
      activePeerIds: [],
      startedAt: iso(70),
      endedAt: iso(65),
      durationSeconds: 312,
    },
  ];

  const settings: ServerSettings = {
    serverName: process.env.ZY_SERVER_NAME?.trim() || 'ZY-TALK-LAN-01',
    localIp: process.env.ZY_LOCAL_IP?.trim() || '192.168.1.100',
    httpPort: 3000,
    adminPort: 8080,
    openRegistration: true,
    allowDemoLogin: true,
    requireDeviceAuth: false,
    maxUploadMb: Number(process.env.ZY_MAX_UPLOAD_MB || '100') || 100,
    defaultStatusDurationHours: 24,
    tlsEnabled: false,
    mdnsServiceName: '_zytalk._tcp.local',
  };

  const standaloneMode = process.env.ZY_STANDALONE === '1';
  const services: ServiceNodeStatus[] = standaloneMode
    ? [
        {
          id: 'srv_api',
          name: 'ZY TALK LOCAL Server',
          role: 'Node.js integrado · Servicio de Windows',
          status: 'running',
          port: Number(process.env.PORT || 3000),
          uptimeSeconds: 0,
        },
        {
          id: 'srv_storage',
          name: 'Almacenamiento local',
          role: 'Base JSON · Archivos y copias persistentes',
          status: 'running',
          port: 0,
          uptimeSeconds: 0,
        },
      ]
    : [
        { id: 'srv_api', name: 'Backend API & Socket LAN', role: 'Node.js / Express + WS', status: 'running', port: 3000, uptimeSeconds: 18420 },
        { id: 'srv_pg', name: 'Base de Datos Local', role: 'PostgreSQL / Almacén Atómico', status: 'running', port: 5432, uptimeSeconds: 18420 },
        { id: 'srv_redis', name: 'Caché & Presencia', role: 'Redis LAN', status: 'running', port: 6379, uptimeSeconds: 18420 },
        { id: 'srv_livekit', name: 'Servidor Multimedia', role: 'LiveKit SFU Autohospedado', status: 'running', port: 7880, uptimeSeconds: 18415 },
        { id: 'srv_coturn', name: 'Relé ICE LAN', role: 'Coturn STUN/TURN Local', status: 'running', port: 3478, uptimeSeconds: 18415 },
        { id: 'srv_nginx', name: 'Proxy Inverso LAN', role: 'Proxy inverso LAN', status: 'running', port: 80, uptimeSeconds: 18420 },
      ];

  const auditLogs: AuditLogEntry[] = [
    {
      id: 'aud_1',
      actor: 'Sistema',
      action: 'SERVER_BOOT',
      detail: 'Servidor local ZY TALK LOCAL inicializado en modo intranet sin dependencias externas.',
      ipAddress: '127.0.0.1',
      createdAt: iso(180),
    },
  ];

  return {
    adminPasswordHash: null,
    users,
    sessions: [],
    conversations,
    messages,
    files: [],
    statuses,
    calls,
    reports: [],
    auditLogs,
    settings,
    services,
  };
}

class LocalStore {
  private state: DatabaseState;

  constructor() {
    ensureDirs();
    this.state = this.load();
  }

  private load(): DatabaseState {
    if (fs.existsSync(DB_FILE)) {
      try {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw) as DatabaseState;
        if (parsed && Array.isArray(parsed.users) && parsed.settings) {
          return parsed;
        }
      } catch {
        // Fallback to clean seed if corrupted
      }
    }
    const fresh = createInitialState();
    this.persistState(fresh);
    return fresh;
  }

  private persistState(next: DatabaseState): void {
    ensureDirs();
    const tmp = `${DB_FILE}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf8');
    fs.renameSync(tmp, DB_FILE);
  }

  getState(): DatabaseState {
    return this.state;
  }

  save(): void {
    this.persistState(this.state);
  }

  replaceState(next: DatabaseState): void {
    this.state = next;
    this.persistState(next);
  }

  toPublicUser(u: StoredUserRecord): PublicUser {
    return {
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      phone: u.phone,
      bio: u.bio,
      avatarUrl: u.avatarUrl,
      presence: u.presence,
      lastSeen: u.lastSeen,
      role: u.role,
      blocked: u.blocked,
      createdAt: u.createdAt,
    };
  }

  addAuditLog(actor: string, action: string, detail: string, ipAddress = '127.0.0.1'): void {
    this.state.auditLogs.unshift({
      id: `aud_${crypto.randomUUID().slice(0, 8)}`,
      actor,
      action,
      detail,
      ipAddress,
      createdAt: new Date().toISOString(),
    });
    if (this.state.auditLogs.length > 250) {
      this.state.auditLogs = this.state.auditLogs.slice(0, 250);
    }
    this.save();
  }
}

export const store = new LocalStore();
