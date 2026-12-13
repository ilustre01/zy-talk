import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import dgram from 'node:dgram';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { WebSocket, WebSocketServer } from 'ws';
import {
  checkLoginRateLimit,
  hashPassword,
  recordLoginFailure,
  resetLoginFailures,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './server/crypto';
import {
  detectLanInterfaces,
  generateLanConnectionQr,
  getHostHardwareTelemetry,
  resolvePrimaryLanIp,
} from './server/network';
import { BACKUPS_DIR, store, UPLOADS_DIR } from './server/store';
import {
  checkFileUploadAllowed,
  computeStorageStats,
  filterActiveStatuses,
  isValidLocalIpv4,
  validatePasswordStrength,
  validateUsername,
} from './src/shared/logic';
import type {
  CallSession,
  Conversation,
  DeviceSession,
  Message,
  StatusPost,
  StoredFile,
} from './src/shared/types';

const configPath = process.env.ZY_CONFIG_FILE?.trim();
if (configPath) dotenv.config({ path: configPath });
else dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const ADMIN_PORT = Number(process.env.ADMIN_PORT || 8080);
const STANDALONE_MODE = process.env.ZY_STANDALONE === '1';
const DEPLOY_ROOT = path.resolve(process.cwd(), 'deploy');
const CLIENTS_ROOT = path.resolve(process.cwd(), 'clients');

interface AuthedRequest extends Request {
  auth?: {
    sessionId: string;
    userId: string;
    role: 'member' | 'admin';
  };
}

interface WsClientMeta {
  ws: WebSocket;
  userId: string;
  sessionId: string;
  role: 'member' | 'admin';
  ipAddress: string;
  connectedAt: string;
}

const activeSockets = new Set<WsClientMeta>();

function sendWs(ws: WebSocket, event: string, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ event, payload }));
  }
}

function broadcastToUsers(userIds: string[], event: string, payload: unknown, excludeSessionId?: string): void {
  const targets = new Set(userIds);
  for (const client of activeSockets) {
    if (targets.has(client.userId) && client.sessionId !== excludeSessionId) {
      sendWs(client.ws, event, payload);
    }
  }
}

function broadcastToAll(event: string, payload: unknown): void {
  for (const client of activeSockets) {
    sendWs(client.ws, event, payload);
  }
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || '127.0.0.1';
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesión requerida. Inicia sesión en la red local.' });
    return;
  }
  const token = header.slice(7).trim();
  const decoded = verifySessionToken(token);
  if (!decoded) {
    res.status(401).json({ error: 'Token de sesión inválido o expirado.' });
    return;
  }

  const db = store.getState();
  if (decoded.role === 'admin' && decoded.uid === 'admin_console') {
    const sess = db.sessions.find((s) => s.id === decoded.sid && s.authorized);
    if (!sess) {
      res.status(401).json({ error: 'Sesión administrativa revocada.' });
      return;
    }
    sess.lastActiveAt = new Date().toISOString();
    req.auth = { sessionId: sess.id, userId: 'admin_console', role: 'admin' };
    next();
    return;
  }

  const sess = db.sessions.find((s) => s.id === decoded.sid && s.userId === decoded.uid);
  if (!sess || !sess.authorized) {
    res.status(401).json({ error: 'Dispositivo no autorizado o sesión cerrada.' });
    return;
  }
  const user = db.users.find((u) => u.id === decoded.uid);
  if (!user || user.blocked) {
    res.status(403).json({ error: 'Tu cuenta ha sido suspendida por el administrador.' });
    return;
  }

  sess.lastActiveAt = new Date().toISOString();
  req.auth = { sessionId: sess.id, userId: user.id, role: user.role };
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.auth || req.auth.role !== 'admin') {
    res.status(403).json({ error: 'Acceso restringido al administrador del servidor.' });
    return;
  }
  next();
}

function isAdminConfigured(): boolean {
  const envPass = process.env.ZY_ADMIN_PASSCODE?.trim();
  if (envPass && envPass.length > 0) return true;
  return Boolean(store.getState().adminPasswordHash);
}

function buildConversationSummaries(userId: string) {
  const db = store.getState();
  const userConvs = db.conversations.filter((c) => c.participantIds.includes(userId));
  return userConvs
    .map((conv) => {
      const convMessages = db.messages
        .filter((m) => m.conversationId === conv.id)
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      const lastMessage = convMessages[convMessages.length - 1];
      const unreadCount = convMessages.filter(
        (m) => m.senderId !== userId && !m.deletedAt && !m.readByIds.includes(userId),
      ).length;
      return {
        ...conv,
        lastMessage,
        unreadCount,
      };
    })
    .sort((a, b) => {
      const aTime = new Date(a.lastMessage?.createdAt || a.updatedAt).getTime();
      const bTime = new Date(b.lastMessage?.createdAt || b.updatedAt).getTime();
      return bTime - aTime;
    });
}

function listFilesRecursive(dirPath: string, baseRoot: string): string[] {
  if (!fs.existsSync(dirPath)) return [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full, baseRoot));
    } else {
      results.push(path.relative(baseRoot, full).replace(/\\/g, '/'));
    }
  }
  return results;
}

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const safeExt = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
    cb(null, `${Date.now()}_${crypto.randomUUID().slice(0, 8)}${safeExt}`);
  },
});

const uploadMiddleware = multer({
  storage: uploadStorage,
  limits: {
    fileSize: 250 * 1024 * 1024,
  },
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // Public LAN discovery & health endpoint
  app.get('/api/server/info', async (req, res) => {
    const db = store.getState();
    const interfaces = detectLanInterfaces();
    const effectiveIp = resolvePrimaryLanIp(db.settings.localIp);
    const localUrl = `http://${effectiveIp}:${db.settings.httpPort}`;
    const qrDataUrl = await generateLanConnectionQr(localUrl);
    res.json({
      serverName: db.settings.serverName,
      localIp: effectiveIp,
      configuredIp: db.settings.localIp,
      httpPort: db.settings.httpPort,
      adminPort: db.settings.adminPort,
      openRegistration: db.settings.openRegistration,
      allowDemoLogin: db.settings.allowDemoLogin,
      adminConfigured: isAdminConfigured(),
      maxUploadMb: db.settings.maxUploadMb,
      mdnsServiceName: db.settings.mdnsServiceName,
      tlsEnabled: db.settings.tlsEnabled,
      registeredUsers: db.users.length,
      maxCapacityUsers: 100,
      connectedSockets: activeSockets.size,
      interfaces,
      qrDataUrl,
      requestOriginHost: req.headers.host || '',
    });
  });

  // Auth: Register local LAN account
  app.post('/api/auth/register', (req, res) => {
    const db = store.getState();
    if (!db.settings.openRegistration) {
      res.status(403).json({
        error: 'El registro abierto está desactivado por el administrador de red local.',
      });
      return;
    }
    if (db.users.length >= 100) {
      res.status(403).json({
        error: 'Se alcanzó el límite de 100 cuentas locales registradas en el servidor.',
      });
      return;
    }

    const username = String(req.body?.username || '').trim().toLowerCase();
    const displayName = String(req.body?.displayName || '').trim();
    const phone = String(req.body?.phone || '').trim() || undefined;
    const password = String(req.body?.password || '');
    const platform = (['web', 'android', 'windows', 'tablet', 'tv'].includes(req.body?.platform)
      ? req.body.platform
      : 'web') as DeviceSession['platform'];
    const deviceName = String(req.body?.deviceName || 'Navegador LAN').trim().slice(0, 60);

    const uCheck = validateUsername(username);
    if (!uCheck.valid) {
      res.status(400).json({ error: uCheck.reason });
      return;
    }
    if (displayName.length < 2 || displayName.length > 50) {
      res.status(400).json({ error: 'El nombre visible debe tener entre 2 y 50 caracteres.' });
      return;
    }
    const pCheck = validatePasswordStrength(password);
    if (!pCheck.valid) {
      res.status(400).json({ error: pCheck.reason });
      return;
    }
    if (db.users.some((u) => u.username.toLowerCase() === username)) {
      res.status(409).json({ error: 'Ese nombre de usuario ya existe en el servidor local.' });
      return;
    }

    const now = new Date().toISOString();
    const newUserId = `usr_${crypto.randomUUID().slice(0, 8)}`;
    const newUser = {
      id: newUserId,
      username,
      displayName,
      phone,
      bio: 'Conectado a ZY TALK LOCAL',
      avatarUrl: '/src/assets/images/avatar_elena_1796713813387.jpg',
      presence: 'available' as const,
      lastSeen: now,
      role: 'member' as const,
      passwordHash: hashPassword(password),
      blocked: false,
      contactIds: db.users.map((u) => u.id),
      blockedUserIds: [],
      createdAt: now,
    };

    db.users.push(newUser);
    // Add to main LAN team group so user immediately has an active room
    const mainGroup = db.conversations.find((c) => c.id === 'conv_grp_lan');
    if (mainGroup && !mainGroup.participantIds.includes(newUserId)) {
      mainGroup.participantIds.push(newUserId);
    }

    const sessionId = `ses_${crypto.randomUUID().slice(0, 10)}`;
    const session: DeviceSession = {
      id: sessionId,
      userId: newUserId,
      deviceName,
      platform,
      ipAddress: getClientIp(req),
      createdAt: now,
      lastActiveAt: now,
      authorized: !db.settings.requireDeviceAuth,
    };
    db.sessions.push(session);
    store.addAuditLog(username, 'USER_REGISTER', `Nueva cuenta local registrada (${platform})`, getClientIp(req));

    const token = signSessionToken(sessionId, newUserId, newUser.role);
    res.status(201).json({
      token,
      session,
      user: store.toPublicUser(newUser),
    });
  });

  // Auth: Standard Password Login with Rate Limiting
  app.post('/api/auth/login', (req, res) => {
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const platform = (['web', 'android', 'windows', 'tablet', 'tv'].includes(req.body?.platform)
      ? req.body.platform
      : 'web') as DeviceSession['platform'];
    const deviceName = String(req.body?.deviceName || 'Cliente LAN').trim().slice(0, 60);

    if (!username || !password) {
      res.status(400).json({ error: 'Introduce tu usuario y contraseña local.' });
      return;
    }

    const ip = getClientIp(req);
    const rateKey = `${ip}:${username}`;
    const limit = checkLoginRateLimit(rateKey);
    if (!limit.allowed) {
      res.status(429).json({
        error: `Demasiados intentos fallidos. Espera ${limit.retryAfterSec} segundos.`,
      });
      return;
    }

    const db = store.getState();
    const user = db.users.find((u) => u.username.toLowerCase() === username);
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      recordLoginFailure(rateKey);
      res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
      return;
    }
    if (user.blocked) {
      res.status(403).json({ error: 'Cuenta bloqueada por el administrador.' });
      return;
    }

    resetLoginFailures(rateKey);
    const now = new Date().toISOString();
    user.presence = 'available';
    user.lastSeen = now;

    const sessionId = `ses_${crypto.randomUUID().slice(0, 10)}`;
    const session: DeviceSession = {
      id: sessionId,
      userId: user.id,
      deviceName,
      platform,
      ipAddress: ip,
      createdAt: now,
      lastActiveAt: now,
      authorized: true,
    };
    db.sessions.push(session);
    store.save();

    broadcastToAll('presence:update', { userId: user.id, presence: user.presence, lastSeen: now });
    const token = signSessionToken(sessionId, user.id, user.role);
    res.json({
      token,
      session,
      user: store.toPublicUser(user),
    });
  });

  // Auth: Quick LAN Preview Sign-In for seeded non-admin member (Elena Vargas)
  app.post('/api/auth/demo', (req, res) => {
    const db = store.getState();
    if (!db.settings.allowDemoLogin) {
      res.status(403).json({ error: 'El acceso de demostración LAN fue desactivado.' });
      return;
    }
    const requestedId = String(req.body?.userId || 'usr_elena');
    const user = db.users.find((u) => u.id === requestedId && u.role === 'member' && !u.blocked);
    if (!user) {
      res.status(404).json({ error: 'Perfil de prueba no disponible.' });
      return;
    }

    const now = new Date().toISOString();
    user.presence = 'available';
    user.lastSeen = now;
    const platform = (['web', 'android', 'windows', 'tablet', 'tv'].includes(req.body?.platform)
      ? req.body.platform
      : 'web') as DeviceSession['platform'];

    const sessionId = `ses_${crypto.randomUUID().slice(0, 10)}`;
    const session: DeviceSession = {
      id: sessionId,
      userId: user.id,
      deviceName: String(req.body?.deviceName || 'Sesión LAN Rápida'),
      platform,
      ipAddress: getClientIp(req),
      createdAt: now,
      lastActiveAt: now,
      authorized: true,
    };
    db.sessions.push(session);
    store.save();

    const token = signSessionToken(sessionId, user.id, user.role);
    res.json({
      token,
      session,
      user: store.toPublicUser(user),
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    db.sessions = db.sessions.filter((s) => s.id !== req.auth!.sessionId);
    const user = db.users.find((u) => u.id === req.auth!.userId);
    if (user) {
      const stillConnected = db.sessions.some((s) => s.userId === user.id);
      if (!stillConnected) {
        user.presence = 'offline';
        user.lastSeen = new Date().toISOString();
        broadcastToAll('presence:update', {
          userId: user.id,
          presence: 'offline',
          lastSeen: user.lastSeen,
        });
      }
    }
    store.save();
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = db.users.find((u) => u.id === req.auth!.userId);
    const sessions = db.sessions.filter((s) => s.userId === req.auth!.userId);
    res.json({
      user: user ? store.toPublicUser(user) : null,
      role: req.auth!.role,
      sessions,
    });
  });

  // Users & Contacts
  app.get('/api/users', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const me = db.users.find((u) => u.id === req.auth!.userId);
    const q = String(req.query.q || '').trim().toLowerCase();
    const users = db.users
      .filter((u) => {
        if (!q) return true;
        return (
          u.username.toLowerCase().includes(q) ||
          u.displayName.toLowerCase().includes(q) ||
          (u.phone && u.phone.toLowerCase().includes(q))
        );
      })
      .map((u) => ({
        ...store.toPublicUser(u),
        isContact: me ? me.contactIds.includes(u.id) : false,
        isBlockedByMe: me ? me.blockedUserIds.includes(u.id) : false,
      }));
    res.json({ users });
  });

  app.post('/api/users/me', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const me = db.users.find((u) => u.id === req.auth!.userId);
    if (!me) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    if (typeof req.body?.displayName === 'string' && req.body.displayName.trim().length >= 2) {
      me.displayName = req.body.displayName.trim().slice(0, 50);
    }
    if (typeof req.body?.bio === 'string') {
      me.bio = req.body.bio.trim().slice(0, 140);
    }
    if (typeof req.body?.phone === 'string') {
      me.phone = req.body.phone.trim().slice(0, 28) || undefined;
    }
    if (['available', 'busy', 'offline'].includes(req.body?.presence)) {
      me.presence = req.body.presence;
      me.lastSeen = new Date().toISOString();
    }
    if (typeof req.body?.avatarUrl === 'string' && req.body.avatarUrl.startsWith('/')) {
      me.avatarUrl = req.body.avatarUrl;
    }
    store.save();
    broadcastToAll('presence:update', {
      userId: me.id,
      presence: me.presence,
      lastSeen: me.lastSeen,
      displayName: me.displayName,
      bio: me.bio,
    });
    res.json({ user: store.toPublicUser(me) });
  });

  app.post('/api/contacts/:id/add', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const me = db.users.find((u) => u.id === req.auth!.userId);
    const target = db.users.find((u) => u.id === req.params.id);
    if (!me || !target) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    if (!me.contactIds.includes(target.id)) {
      me.contactIds.push(target.id);
      store.save();
    }
    res.json({ ok: true, contactIds: me.contactIds });
  });

  app.post('/api/contacts/:id/block', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const me = db.users.find((u) => u.id === req.auth!.userId);
    if (!me) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    const targetId = String(req.params.id);
    const idx = me.blockedUserIds.indexOf(targetId);
    if (idx >= 0) {
      me.blockedUserIds.splice(idx, 1);
    } else {
      me.blockedUserIds.push(targetId);
    }
    store.save();
    res.json({ blocked: idx < 0, blockedUserIds: me.blockedUserIds });
  });

  app.post('/api/contacts/:id/report', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 3) {
      res.status(400).json({ error: 'Describe brevemente el motivo del reporte.' });
      return;
    }
    const report = {
      id: `rep_${crypto.randomUUID().slice(0, 8)}`,
      reporterId: req.auth!.userId,
      targetUserId: target.id,
      reason: reason.slice(0, 300),
      createdAt: new Date().toISOString(),
      resolved: false,
    };
    db.reports.unshift(report);
    store.addAuditLog(req.auth!.userId, 'USER_REPORTED', `Reporte contra ${target.username}: ${reason}`, getClientIp(req));
    res.status(201).json({ report });
  });

  // Conversations & Groups
  app.get('/api/conversations', requireAuth, (req: AuthedRequest, res) => {
    res.json({ conversations: buildConversationSummaries(req.auth!.userId) });
  });

  app.post('/api/conversations/direct', requireAuth, (req: AuthedRequest, res) => {
    const targetUserId = String(req.body?.targetUserId || '');
    const db = store.getState();
    const target = db.users.find((u) => u.id === targetUserId);
    if (!target) {
      res.status(404).json({ error: 'Contacto no encontrado.' });
      return;
    }
    const existing = db.conversations.find(
      (c) =>
        c.type === 'direct' &&
        c.participantIds.includes(req.auth!.userId) &&
        c.participantIds.includes(targetUserId),
    );
    if (existing) {
      res.json({ conversation: existing });
      return;
    }
    const now = new Date().toISOString();
    const conv: Conversation = {
      id: `conv_${crypto.randomUUID().slice(0, 8)}`,
      type: 'direct',
      participantIds: [req.auth!.userId, targetUserId],
      adminIds: [],
      onlyAdminsCanPost: false,
      onlyAdminsCanEditInfo: false,
      mutedByUserIds: [],
      createdAt: now,
      updatedAt: now,
    };
    db.conversations.unshift(conv);
    store.save();
    broadcastToUsers(conv.participantIds, 'conversation:updated', conv);
    res.status(201).json({ conversation: conv });
  });

  app.post('/api/conversations/group', requireAuth, (req: AuthedRequest, res) => {
    const name = String(req.body?.name || '').trim();
    const description = String(req.body?.description || '').trim();
    const memberIds: string[] = Array.isArray(req.body?.memberIds) ? req.body.memberIds : [];
    const onlyAdminsCanPost = Boolean(req.body?.onlyAdminsCanPost);

    if (name.length < 2) {
      res.status(400).json({ error: 'El nombre del grupo debe tener al menos 2 caracteres.' });
      return;
    }
    const participants = Array.from(new Set([req.auth!.userId, ...memberIds]));
    const now = new Date().toISOString();
    const conv: Conversation = {
      id: `conv_grp_${crypto.randomUUID().slice(0, 8)}`,
      type: 'group',
      name: name.slice(0, 60),
      description: description.slice(0, 180),
      participantIds: participants,
      adminIds: [req.auth!.userId],
      onlyAdminsCanPost,
      onlyAdminsCanEditInfo: true,
      mutedByUserIds: [],
      createdAt: now,
      updatedAt: now,
    };
    const db = store.getState();
    db.conversations.unshift(conv);
    store.save();
    broadcastToUsers(participants, 'conversation:updated', conv);
    res.status(201).json({ conversation: conv });
  });

  app.patch('/api/conversations/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const conv = db.conversations.find((c) => c.id === req.params.id);
    if (!conv || !conv.participantIds.includes(req.auth!.userId)) {
      res.status(404).json({ error: 'Conversación no encontrada.' });
      return;
    }
    const uid = req.auth!.userId;
    const isGroupAdmin = conv.adminIds.includes(uid) || req.auth!.role === 'admin';

    if (typeof req.body?.toggleMute === 'boolean') {
      if (req.body.toggleMute && !conv.mutedByUserIds.includes(uid)) {
        conv.mutedByUserIds.push(uid);
      } else if (!req.body.toggleMute) {
        conv.mutedByUserIds = conv.mutedByUserIds.filter((id) => id !== uid);
      }
    }

    if (req.body?.leaveGroup === true && conv.type === 'group') {
      conv.participantIds = conv.participantIds.filter((id) => id !== uid);
      conv.adminIds = conv.adminIds.filter((id) => id !== uid);
      if (conv.adminIds.length === 0 && conv.participantIds.length > 0) {
        conv.adminIds.push(conv.participantIds[0]);
      }
      store.save();
      broadcastToUsers([...conv.participantIds, uid], 'conversation:updated', conv);
      res.json({ conversation: conv, left: true });
      return;
    }

    if (conv.type === 'group') {
      const canEditInfo = !conv.onlyAdminsCanEditInfo || isGroupAdmin;
      if (typeof req.body?.name === 'string' && canEditInfo && req.body.name.trim().length >= 2) {
        conv.name = req.body.name.trim().slice(0, 60);
      }
      if (typeof req.body?.description === 'string' && canEditInfo) {
        conv.description = req.body.description.trim().slice(0, 180);
      }
      if (isGroupAdmin) {
        if (typeof req.body?.onlyAdminsCanPost === 'boolean') {
          conv.onlyAdminsCanPost = req.body.onlyAdminsCanPost;
        }
        if (typeof req.body?.onlyAdminsCanEditInfo === 'boolean') {
          conv.onlyAdminsCanEditInfo = req.body.onlyAdminsCanEditInfo;
        }
        if (typeof req.body?.addParticipantId === 'string') {
          const pid = req.body.addParticipantId;
          if (!conv.participantIds.includes(pid) && db.users.some((u) => u.id === pid)) {
            conv.participantIds.push(pid);
          }
        }
        if (typeof req.body?.removeParticipantId === 'string') {
          const pid = req.body.removeParticipantId;
          conv.participantIds = conv.participantIds.filter((id) => id !== pid);
          conv.adminIds = conv.adminIds.filter((id) => id !== pid);
        }
        if (typeof req.body?.toggleAdminId === 'string') {
          const pid = req.body.toggleAdminId;
          if (conv.participantIds.includes(pid)) {
            if (conv.adminIds.includes(pid)) {
              conv.adminIds = conv.adminIds.filter((id) => id !== pid);
            } else {
              conv.adminIds.push(pid);
            }
          }
        }
      }
    }

    conv.updatedAt = new Date().toISOString();
    store.save();
    broadcastToUsers(conv.participantIds, 'conversation:updated', conv);
    res.json({ conversation: conv });
  });

  // Messages
  app.get('/api/conversations/:id/messages', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const conv = db.conversations.find((c) => c.id === req.params.id);
    if (!conv || !conv.participantIds.includes(req.auth!.userId)) {
      res.status(404).json({ error: 'Conversación no encontrada.' });
      return;
    }
    const q = String(req.query.q || '').trim().toLowerCase();
    const msgs = db.messages
      .filter((m) => m.conversationId === conv.id)
      .filter((m) => (!q ? true : !m.deletedAt && m.content.toLowerCase().includes(q)))
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    res.json({ messages: msgs });
  });

  app.post('/api/conversations/:id/messages', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const conv = db.conversations.find((c) => c.id === req.params.id);
    if (!conv || !conv.participantIds.includes(req.auth!.userId)) {
      res.status(404).json({ error: 'Conversación no encontrada.' });
      return;
    }
    if (conv.type === 'group' && conv.onlyAdminsCanPost && !conv.adminIds.includes(req.auth!.userId)) {
      res.status(403).json({ error: 'Solo los administradores del grupo pueden publicar mensajes.' });
      return;
    }

    const content = String(req.body?.content || '').trim();
    const attachment = req.body?.attachment;
    const replyToId = typeof req.body?.replyToId === 'string' ? req.body.replyToId : undefined;
    const clientMessageId =
      typeof req.body?.clientMessageId === 'string' ? req.body.clientMessageId : undefined;

    if (!content && !attachment) {
      res.status(400).json({ error: 'El mensaje no puede estar vacío.' });
      return;
    }

    // Idempotency guard for offline queue sync
    if (clientMessageId) {
      const duplicate = db.messages.find(
        (m) => m.conversationId === conv.id && m.clientMessageId === clientMessageId,
      );
      if (duplicate) {
        res.json({ message: duplicate });
        return;
      }
    }

    const onlinePeerIds = Array.from(activeSockets)
      .map((s) => s.userId)
      .filter((uid) => uid !== req.auth!.userId && conv.participantIds.includes(uid));

    const now = new Date().toISOString();
    const msg: Message = {
      id: `msg_${crypto.randomUUID().slice(0, 10)}`,
      clientMessageId,
      conversationId: conv.id,
      senderId: req.auth!.userId,
      content: content.slice(0, 4000),
      replyToId,
      attachment,
      reactions: [],
      deliveredToIds: Array.from(new Set(onlinePeerIds)),
      readByIds: [],
      createdAt: now,
    };

    db.messages.push(msg);
    conv.updatedAt = now;
    store.save();

    broadcastToUsers(conv.participantIds, 'message:new', msg);
    res.status(201).json({ message: msg });
  });

  app.patch('/api/messages/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const msg = db.messages.find((m) => m.id === req.params.id);
    if (!msg) {
      res.status(404).json({ error: 'Mensaje no encontrado.' });
      return;
    }
    if (msg.senderId !== req.auth!.userId) {
      res.status(403).json({ error: 'Solo el autor puede editar este mensaje.' });
      return;
    }
    const content = String(req.body?.content || '').trim();
    if (!content) {
      res.status(400).json({ error: 'El texto editado no puede estar vacío.' });
      return;
    }
    msg.content = content.slice(0, 4000);
    msg.editedAt = new Date().toISOString();
    store.save();

    const conv = db.conversations.find((c) => c.id === msg.conversationId);
    if (conv) broadcastToUsers(conv.participantIds, 'message:updated', msg);
    res.json({ message: msg });
  });

  app.delete('/api/messages/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const msg = db.messages.find((m) => m.id === req.params.id);
    if (!msg) {
      res.status(404).json({ error: 'Mensaje no encontrado.' });
      return;
    }
    if (msg.senderId !== req.auth!.userId && req.auth!.role !== 'admin') {
      res.status(403).json({ error: 'No tienes permiso para eliminar este mensaje.' });
      return;
    }
    msg.content = 'Mensaje eliminado';
    msg.attachment = undefined;
    msg.deletedAt = new Date().toISOString();
    store.save();

    const conv = db.conversations.find((c) => c.id === msg.conversationId);
    if (conv) broadcastToUsers(conv.participantIds, 'message:updated', msg);
    res.json({ message: msg });
  });

  app.post('/api/messages/:id/react', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const msg = db.messages.find((m) => m.id === req.params.id);
    if (!msg) {
      res.status(404).json({ error: 'Mensaje no encontrado.' });
      return;
    }
    const emoji = String(req.body?.emoji || '').trim().slice(0, 8);
    if (!emoji) {
      res.status(400).json({ error: 'Emoji requerido.' });
      return;
    }
    const existingIdx = msg.reactions.findIndex(
      (r) => r.userId === req.auth!.userId && r.emoji === emoji,
    );
    if (existingIdx >= 0) {
      msg.reactions.splice(existingIdx, 1);
    } else {
      msg.reactions.push({ emoji, userId: req.auth!.userId });
    }
    store.save();

    const conv = db.conversations.find((c) => c.id === msg.conversationId);
    if (conv) broadcastToUsers(conv.participantIds, 'message:updated', msg);
    res.json({ message: msg });
  });

  app.post('/api/conversations/:id/read', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const conv = db.conversations.find((c) => c.id === req.params.id);
    if (!conv || !conv.participantIds.includes(req.auth!.userId)) {
      res.status(404).json({ error: 'Conversación no encontrada.' });
      return;
    }
    const uid = req.auth!.userId;
    let updatedCount = 0;
    for (const m of db.messages) {
      if (m.conversationId === conv.id && m.senderId !== uid) {
        if (!m.deliveredToIds.includes(uid)) m.deliveredToIds.push(uid);
        if (!m.readByIds.includes(uid)) {
          m.readByIds.push(uid);
          updatedCount += 1;
        }
      }
    }
    if (updatedCount > 0) {
      store.save();
      broadcastToUsers(conv.participantIds, 'message:read', {
        conversationId: conv.id,
        userId: uid,
      });
    }
    res.json({ ok: true, updatedCount });
  });

  // Files & Local Storage
  app.get('/api/files', requireAuth, (_req: AuthedRequest, res) => {
    const db = store.getState();
    const stats = computeStorageStats(db.files, 2048);
    res.json({
      files: db.files.slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
      stats,
      maxUploadMb: db.settings.maxUploadMb,
    });
  });

  app.post('/api/files/upload', requireAuth, uploadMiddleware.single('file'), (req: AuthedRequest, res) => {
    const uploaded = req.file;
    if (!uploaded) {
      res.status(400).json({ error: 'No se recibió ningún archivo.' });
      return;
    }
    const db = store.getState();
    const check = checkFileUploadAllowed(uploaded.size, db.settings.maxUploadMb);
    if (!check.allowed) {
      fs.rmSync(uploaded.path, { force: true });
      res.status(413).json({ error: check.reason });
      return;
    }

    const record: StoredFile = {
      id: `fil_${crypto.randomUUID().slice(0, 10)}`,
      uploaderId: req.auth!.userId,
      conversationId: typeof req.body?.conversationId === 'string' ? req.body.conversationId : undefined,
      originalName: uploaded.originalname.slice(0, 180),
      storedName: uploaded.filename,
      mimeType: uploaded.mimetype || 'application/octet-stream',
      sizeBytes: uploaded.size,
      createdAt: new Date().toISOString(),
    };
    db.files.unshift(record);
    store.save();

    res.status(201).json({
      file: record,
      attachment: {
        fileId: record.id,
        filename: record.originalName,
        mimeType: record.mimeType,
        sizeBytes: record.sizeBytes,
        url: `/api/files/${record.id}/download`,
      },
    });
  });

  app.get('/api/files/:id/download', (req, res) => {
    const db = store.getState();
    const file = db.files.find((f) => f.id === req.params.id);
    if (!file) {
      res.status(404).json({ error: 'Archivo no encontrado.' });
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, file.storedName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Archivo no disponible en disco.' });
      return;
    }
    const inline = req.query.inline === '1';
    res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${inline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(file.originalName)}"`,
    );
    res.sendFile(resolved);
  });

  app.delete('/api/files/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const idx = db.files.findIndex((f) => f.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Archivo no encontrado.' });
      return;
    }
    const file = db.files[idx];
    if (file.uploaderId !== req.auth!.userId && req.auth!.role !== 'admin') {
      res.status(403).json({ error: 'No tienes permiso para eliminar este archivo.' });
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, file.storedName);
    if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
      fs.rmSync(resolved, { force: true });
    }
    db.files.splice(idx, 1);
    store.save();
    res.json({ ok: true });
  });

  // Statuses (Estados)
  app.get('/api/statuses', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const me = db.users.find((u) => u.id === req.auth!.userId);
    const active = filterActiveStatuses(db.statuses).filter((st) => {
      if (st.userId === req.auth!.userId) return true;
      if (st.privacy === 'all') return true;
      const author = db.users.find((u) => u.id === st.userId);
      return Boolean(author && me && author.contactIds.includes(me.id));
    });
    res.json({ statuses: active });
  });

  app.post('/api/statuses', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const kind = ['text', 'image', 'video'].includes(req.body?.kind) ? req.body.kind : 'text';
    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 400) : undefined;
    const mediaUrl = typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl : undefined;
    const backgroundHex =
      typeof req.body?.backgroundHex === 'string' ? req.body.backgroundHex : '#0B2E1B';
    const privacy = req.body?.privacy === 'contacts' ? 'contacts' : 'all';
    const durationHours = Math.min(72, Math.max(1, Number(req.body?.durationHours || db.settings.defaultStatusDurationHours)));

    if (kind === 'text' && !text) {
      res.status(400).json({ error: 'Escribe el texto de tu estado.' });
      return;
    }

    const now = Date.now();
    const post: StatusPost = {
      id: `st_${crypto.randomUUID().slice(0, 8)}`,
      userId: req.auth!.userId,
      kind,
      text,
      mediaUrl,
      backgroundHex,
      privacy,
      durationHours,
      viewerIds: [],
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + durationHours * 3_600_000).toISOString(),
    };
    db.statuses.unshift(post);
    store.save();
    broadcastToAll('status:new', post);
    res.status(201).json({ status: post });
  });

  app.post('/api/statuses/:id/view', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const st = db.statuses.find((s) => s.id === req.params.id);
    if (!st) {
      res.status(404).json({ error: 'Estado no encontrado.' });
      return;
    }
    if (!st.viewerIds.includes(req.auth!.userId)) {
      st.viewerIds.push(req.auth!.userId);
      store.save();
    }
    res.json({ status: st });
  });

  // Calls & WebRTC Signaling
  app.get('/api/calls', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const calls = db.calls
      .filter((c) => c.participantIds.includes(req.auth!.userId) || req.auth!.role === 'admin')
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
    res.json({ calls });
  });

  app.post('/api/calls/start', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const conversationId = String(req.body?.conversationId || '');
    const type = req.body?.type === 'video' ? 'video' : 'voice';
    const conv = db.conversations.find((c) => c.id === conversationId);
    if (!conv || !conv.participantIds.includes(req.auth!.userId)) {
      res.status(404).json({ error: 'Conversación no encontrada para iniciar llamada.' });
      return;
    }

    const call: CallSession = {
      id: `call_${crypto.randomUUID().slice(0, 8)}`,
      conversationId: conv.id,
      callerId: req.auth!.userId,
      type,
      status: 'active',
      participantIds: [...conv.participantIds],
      activePeerIds: [req.auth!.userId],
      startedAt: new Date().toISOString(),
    };
    db.calls.unshift(call);
    store.save();

    broadcastToUsers(
      conv.participantIds,
      'call:incoming',
      { call, conversationName: conv.name || null },
      req.auth!.sessionId,
    );
    res.status(201).json({ call });
  });

  app.post('/api/calls/:id/action', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const call = db.calls.find((c) => c.id === req.params.id);
    if (!call) {
      res.status(404).json({ error: 'Llamada no encontrada.' });
      return;
    }
    const action = String(req.body?.action || '');
    const uid = req.auth!.userId;

    if (action === 'accept' || action === 'join') {
      call.status = 'active';
      if (!call.activePeerIds.includes(uid)) {
        call.activePeerIds.push(uid);
      }
    } else if (action === 'reject') {
      if (call.participantIds.length <= 2) {
        call.status = 'rejected';
        call.endedAt = new Date().toISOString();
        call.durationSeconds = 0;
        call.activePeerIds = [];
      } else {
        call.activePeerIds = call.activePeerIds.filter((id) => id !== uid);
      }
    } else if (action === 'leave') {
      call.activePeerIds = call.activePeerIds.filter((id) => id !== uid);
      if (call.activePeerIds.length === 0) {
        call.status = 'ended';
        call.endedAt = new Date().toISOString();
        call.durationSeconds = Math.max(
          1,
          Math.round((Date.now() - new Date(call.startedAt).getTime()) / 1000),
        );
      }
    } else if (action === 'end') {
      call.status = 'ended';
      call.endedAt = new Date().toISOString();
      call.durationSeconds = Math.max(
        1,
        Math.round((Date.now() - new Date(call.startedAt).getTime()) / 1000),
      );
      call.activePeerIds = [];
    }

    store.save();
    broadcastToUsers(call.participantIds, 'call:updated', call);
    res.json({ call });
  });

  // Admin: First-Run Claim & Authentication
  app.post('/api/admin/claim', (req, res) => {
    const envPass = process.env.ZY_ADMIN_PASSCODE?.trim();
    if (envPass) {
      res.status(409).json({
        error: 'La clave administrativa ya está configurada mediante variable de entorno.',
      });
      return;
    }
    const db = store.getState();
    if (db.adminPasswordHash) {
      res.status(409).json({ error: 'La contraseña maestra de administrador ya fue configurada.' });
      return;
    }
    const password = String(req.body?.password || '');
    const pCheck = validatePasswordStrength(password);
    if (!pCheck.valid) {
      res.status(400).json({ error: pCheck.reason });
      return;
    }
    db.adminPasswordHash = hashPassword(password);
    const now = new Date().toISOString();
    const sessionId = `adm_${crypto.randomUUID().slice(0, 10)}`;
    const session: DeviceSession = {
      id: sessionId,
      userId: 'admin_console',
      deviceName: 'Consola Administrativa Web',
      platform: 'web',
      ipAddress: getClientIp(req),
      createdAt: now,
      lastActiveAt: now,
      authorized: true,
    };
    db.sessions.push(session);
    store.addAuditLog('Administrador', 'ADMIN_CLAIM', 'Clave maestra inicial configurada.', getClientIp(req));
    const token = signSessionToken(sessionId, 'admin_console', 'admin');
    res.status(201).json({ token });
  });

  app.post('/api/admin/login', (req, res) => {
    const passcode = String(req.body?.password || '');
    const ip = getClientIp(req);
    const rateKey = `admin:${ip}`;
    const limit = checkLoginRateLimit(rateKey);
    if (!limit.allowed) {
      res.status(429).json({
        error: `Acceso bloqueado temporalmente. Reintenta en ${limit.retryAfterSec}s.`,
      });
      return;
    }

    const db = store.getState();
    const envPass = process.env.ZY_ADMIN_PASSCODE?.trim();
    let valid = false;
    if (envPass && envPass.length > 0) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPass);
      valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (db.adminPasswordHash) {
      valid = verifyPassword(passcode, db.adminPasswordHash);
    } else {
      res.status(400).json({ error: 'Primero configura la clave de administrador inicial.' });
      return;
    }

    if (!valid) {
      recordLoginFailure(rateKey);
      res.status(401).json({ error: 'Clave de administrador incorrecta.' });
      return;
    }

    resetLoginFailures(rateKey);
    const now = new Date().toISOString();
    const sessionId = `adm_${crypto.randomUUID().slice(0, 10)}`;
    const session: DeviceSession = {
      id: sessionId,
      userId: 'admin_console',
      deviceName: 'Consola Administrativa Web',
      platform: 'web',
      ipAddress: ip,
      createdAt: now,
      lastActiveAt: now,
      authorized: true,
    };
    db.sessions.push(session);
    store.addAuditLog('Administrador', 'ADMIN_LOGIN', 'Acceso concedido al panel administrativo.', ip);
    const token = signSessionToken(sessionId, 'admin_console', 'admin');
    res.json({ token });
  });

  // Admin: Overview, Users, Settings, Services, Network, Backups, Deliverables
  app.get('/api/admin/overview', requireAuth, requireAdmin, (_req: AuthedRequest, res) => {
    const db = store.getState();
    const activeCalls = db.calls.filter((c) => c.status === 'active' || c.status === 'ringing');
    const storage = computeStorageStats(db.files, 2048);
    const hardware = getHostHardwareTelemetry();
    const connectedUserIds = Array.from(new Set(Array.from(activeSockets).map((s) => s.userId)));

    res.json({
      stats: {
        registeredUsers: db.users.length,
        maxUsers: 100,
        onlineUsers: db.users.filter((u) => u.presence !== 'offline').length,
        connectedSockets: activeSockets.size,
        connectedUserIds,
        activeConversations: db.conversations.length,
        totalMessages: db.messages.length,
        activeCalls: activeCalls.length,
        storage,
        hardware,
      },
      users: db.users.map((u) => store.toPublicUser(u)),
      sessions: db.sessions,
      settings: db.settings,
      services: db.services,
      reports: db.reports,
      auditLogs: db.auditLogs.slice(0, 50),
    });
  });

  app.post('/api/admin/users', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const db = store.getState();
    if (db.users.length >= 100) {
      res.status(400).json({ error: 'Capacidad máxima de 100 usuarios alcanzada.' });
      return;
    }
    const username = String(req.body?.username || '').trim().toLowerCase();
    const displayName = String(req.body?.displayName || '').trim();
    const phone = String(req.body?.phone || '').trim() || undefined;
    const password = String(req.body?.password || '');
    const role = req.body?.role === 'admin' ? 'admin' : 'member';

    const uCheck = validateUsername(username);
    if (!uCheck.valid) {
      res.status(400).json({ error: uCheck.reason });
      return;
    }
    const pCheck = validatePasswordStrength(password);
    if (!pCheck.valid) {
      res.status(400).json({ error: pCheck.reason });
      return;
    }
    if (db.users.some((u) => u.username.toLowerCase() === username)) {
      res.status(409).json({ error: 'El nombre de usuario ya está registrado.' });
      return;
    }

    const now = new Date().toISOString();
    const user = {
      id: `usr_${crypto.randomUUID().slice(0, 8)}`,
      username,
      displayName: displayName || username,
      phone,
      bio: 'Cuenta creada por administración local',
      avatarUrl: '/src/assets/images/avatar_mateo_1796713813458.jpg',
      presence: 'offline' as const,
      lastSeen: now,
      role: role as 'member' | 'admin',
      passwordHash: hashPassword(password),
      blocked: false,
      contactIds: db.users.map((u) => u.id),
      blockedUserIds: [],
      createdAt: now,
    };
    db.users.push(user);
    store.addAuditLog('Administrador', 'ADMIN_CREATE_USER', `Usuario creado: ${username}`, getClientIp(req));
    res.status(201).json({ user: store.toPublicUser(user) });
  });

  app.patch('/api/admin/users/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    if (typeof req.body?.displayName === 'string' && req.body.displayName.trim().length >= 2) {
      user.displayName = req.body.displayName.trim().slice(0, 50);
    }
    if (typeof req.body?.phone === 'string') {
      user.phone = req.body.phone.trim() || undefined;
    }
    if (typeof req.body?.blocked === 'boolean') {
      user.blocked = req.body.blocked;
      if (user.blocked) {
        db.sessions = db.sessions.filter((s) => s.userId !== user.id);
      }
    }
    if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length > 0) {
      const pCheck = validatePasswordStrength(req.body.newPassword);
      if (!pCheck.valid) {
        res.status(400).json({ error: pCheck.reason });
        return;
      }
      user.passwordHash = hashPassword(req.body.newPassword);
    }
    if (req.body?.revokeDevices === true) {
      db.sessions = db.sessions.filter((s) => s.userId !== user.id);
    }
    store.addAuditLog('Administrador', 'ADMIN_UPDATE_USER', `Actualización sobre ${user.username}`, getClientIp(req));
    res.json({ user: store.toPublicUser(user) });
  });

  app.delete('/api/admin/users/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const db = store.getState();
    const idx = db.users.findIndex((u) => u.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    const [removed] = db.users.splice(idx, 1);
    db.sessions = db.sessions.filter((s) => s.userId !== removed.id);
    store.addAuditLog('Administrador', 'ADMIN_DELETE_USER', `Usuario eliminado: ${removed.username}`, getClientIp(req));
    res.json({ ok: true });
  });

  app.delete('/api/admin/sessions/:sessionId', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const db = store.getState();
    db.sessions = db.sessions.filter((s) => s.id !== req.params.sessionId);
    store.addAuditLog('Administrador', 'REVOKE_SESSION', `Sesión revocada ${req.params.sessionId}`, getClientIp(req));
    res.json({ ok: true });
  });

  app.patch('/api/admin/settings', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const db = store.getState();
    const s = db.settings;

    if (typeof req.body?.serverName === 'string' && req.body.serverName.trim()) {
      s.serverName = req.body.serverName.trim().slice(0, 48);
    }
    if (typeof req.body?.localIp === 'string' && req.body.localIp.trim()) {
      if (!isValidLocalIpv4(req.body.localIp)) {
        res.status(400).json({ error: 'Dirección IPv4 local no válida.' });
        return;
      }
      s.localIp = req.body.localIp.trim();
    }
    if (typeof req.body?.httpPort === 'number' && req.body.httpPort >= 80 && req.body.httpPort <= 65535) {
      s.httpPort = req.body.httpPort;
    }
    if (typeof req.body?.adminPort === 'number' && req.body.adminPort >= 80 && req.body.adminPort <= 65535) {
      s.adminPort = req.body.adminPort;
    }
    if (typeof req.body?.openRegistration === 'boolean') {
      s.openRegistration = req.body.openRegistration;
    }
    if (typeof req.body?.allowDemoLogin === 'boolean') {
      s.allowDemoLogin = req.body.allowDemoLogin;
    }
    if (typeof req.body?.requireDeviceAuth === 'boolean') {
      s.requireDeviceAuth = req.body.requireDeviceAuth;
    }
    if (typeof req.body?.tlsEnabled === 'boolean') {
      s.tlsEnabled = req.body.tlsEnabled;
    }
    if (typeof req.body?.maxUploadMb === 'number' && req.body.maxUploadMb >= 1 && req.body.maxUploadMb <= 2048) {
      s.maxUploadMb = req.body.maxUploadMb;
    }

    store.addAuditLog('Administrador', 'UPDATE_SETTINGS', `Configuración actualizada (${s.serverName} · ${s.localIp})`, getClientIp(req));
    res.json({ settings: s });
  });

  app.post('/api/admin/services/:serviceId/:action', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const db = store.getState();
    const svc = db.services.find((item) => item.id === req.params.serviceId);
    if (!svc) {
      res.status(404).json({ error: 'Servicio no encontrado.' });
      return;
    }
    const action = req.params.action;
    if (action === 'stop') {
      svc.status = 'stopped';
      svc.uptimeSeconds = 0;
    } else if (action === 'start' || action === 'restart') {
      svc.status = 'running';
      svc.uptimeSeconds = action === 'restart' ? 1 : Math.max(1, svc.uptimeSeconds);
    } else {
      res.status(400).json({ error: 'Acción inválida.' });
      return;
    }
    store.addAuditLog('Administrador', 'SERVICE_CONTROL', `${svc.name}: ${action}`, getClientIp(req));
    res.json({ service: svc });
  });

  app.get('/api/admin/network', requireAuth, requireAdmin, async (_req: AuthedRequest, res) => {
    const db = store.getState();
    const interfaces = detectLanInterfaces();
    const primaryIp = resolvePrimaryLanIp(db.settings.localIp);
    const qrDataUrl = await generateLanConnectionQr(`http://${primaryIp}:${db.settings.httpPort}`);
    const connectedClients = Array.from(activeSockets).map((s) => ({
      userId: s.userId,
      sessionId: s.sessionId,
      ipAddress: s.ipAddress,
      connectedAt: s.connectedAt,
    }));

    res.json({
      primaryIp,
      interfaces,
      qrDataUrl,
      connectedClients,
      diagnostics: {
        ethernetDetected: interfaces.some((i) => i.kind === 'ethernet'),
        wifiDetected: interfaces.some((i) => i.kind === 'wifi'),
        websocketListening: true,
        localLoopbackOk: true,
        wanRequired: false,
      },
    });
  });

  // Backups & Restore
  app.get('/api/admin/backups', requireAuth, requireAdmin, (_req: AuthedRequest, res) => {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    const files = fs
      .readdirSync(BACKUPS_DIR)
      .filter((f) => f.endsWith('.json'))
      .map((name) => {
        const stat = fs.statSync(path.join(BACKUPS_DIR, name));
        return {
          name,
          sizeBytes: stat.size,
          createdAt: stat.mtime.toISOString(),
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json({ backups: files });
  });

  app.post('/api/admin/backups', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `zytalk-backup-${stamp}.json`;
    const dest = path.resolve(BACKUPS_DIR, filename);
    fs.writeFileSync(dest, JSON.stringify(store.getState(), null, 2), 'utf8');
    store.addAuditLog('Administrador', 'BACKUP_CREATED', `Copia local generada: ${filename}`, getClientIp(req));
    res.status(201).json({
      backup: {
        name: filename,
        sizeBytes: fs.statSync(dest).size,
        createdAt: new Date().toISOString(),
      },
    });
  });

  app.get('/api/admin/backups/:name/download', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const safeName = path.basename(String(req.params.name));
    const resolved = path.resolve(BACKUPS_DIR, safeName);
    if (!resolved.startsWith(BACKUPS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Copia de seguridad no encontrada.' });
      return;
    }
    res.download(resolved, safeName);
  });

  app.post('/api/admin/restore', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const safeName = path.basename(String(req.body?.name || ''));
    const resolved = path.resolve(BACKUPS_DIR, safeName);
    if (!resolved.startsWith(BACKUPS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Archivo de respaldo no encontrado.' });
      return;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
      if (!parsed || !Array.isArray(parsed.users) || !parsed.settings) {
        res.status(400).json({ error: 'Formato de respaldo inválido.' });
        return;
      }
      store.replaceState(parsed);
      store.addAuditLog('Administrador', 'BACKUP_RESTORED', `Base restaurada desde ${safeName}`, getClientIp(req));
      res.json({ ok: true });
    } catch {
      res.status(400).json({ error: 'Error al leer el archivo de respaldo.' });
    }
  });

  // Deliverables browser (Docker, PowerShell, Nginx, LiveKit, Coturn, SQL, Flutter, Docs)
  app.get('/api/admin/deliverables', requireAuth, requireAdmin, (_req: AuthedRequest, res) => {
    const deployFiles = listFilesRecursive(DEPLOY_ROOT, process.cwd());
    const clientFiles = listFilesRecursive(CLIENTS_ROOT, process.cwd());
    res.json({ files: [...deployFiles, ...clientFiles] });
  });

  app.get('/api/admin/deliverables/download', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const rel = String(req.query.path || '');
    const workspaceRoot = process.cwd();
    const resolved = path.resolve(workspaceRoot, rel);
    const inDeploy = resolved.startsWith(DEPLOY_ROOT + path.sep);
    const inClients = resolved.startsWith(CLIENTS_ROOT + path.sep);
    if ((!inDeploy && !inClients) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Archivo de despliegue no encontrado.' });
      return;
    }
    res.download(resolved, path.basename(resolved));
  });

  // Vite middleware or built SPA static files
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const adminServer = STANDALONE_MODE && ADMIN_PORT !== PORT ? http.createServer(app) : null;
  const wss = new WebSocketServer({ noServer: true });
  const httpListeners = adminServer ? [server, adminServer] : [server];

  // Both standalone ports share the same authenticated WebSocket signalling.
  for (const listener of httpListeners) {
    listener.on('upgrade', (req, socket, head) => {
      const requestUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (requestUrl.pathname !== '/ws') {
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    });
  }

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url || '/ws', `http://${req.headers.host || 'localhost'}`);
    const token = url.searchParams.get('token') || '';
    const decoded = verifySessionToken(token);
    if (!decoded) {
      ws.close(4001, 'Unauthorized');
      return;
    }

    const db = store.getState();
    const sess = db.sessions.find((s) => s.id === decoded.sid && s.authorized);
    if (!sess) {
      ws.close(4001, 'Session revoked');
      return;
    }

    const meta: WsClientMeta = {
      ws,
      userId: decoded.uid,
      sessionId: decoded.sid,
      role: decoded.role as 'member' | 'admin',
      ipAddress: req.socket.remoteAddress || '127.0.0.1',
      connectedAt: new Date().toISOString(),
    };
    activeSockets.add(meta);

    const user = db.users.find((u) => u.id === decoded.uid);
    if (user && user.presence === 'offline') {
      user.presence = 'available';
      user.lastSeen = new Date().toISOString();
      store.save();
      broadcastToAll('presence:update', {
        userId: user.id,
        presence: 'available',
        lastSeen: user.lastSeen,
      });
    }

    sendWs(ws, 'ws:ready', {
      userId: meta.userId,
      sessionId: meta.sessionId,
      serverTime: new Date().toISOString(),
    });

    ws.on('message', (raw) => {
      try {
        const data = JSON.parse(raw.toString()) as { event?: string; payload?: Record<string, unknown> };
        if (!data.event) return;

        if (data.event === 'typing:update' && data.payload?.conversationId) {
          const conv = store
            .getState()
            .conversations.find((c) => c.id === String(data.payload!.conversationId));
          if (conv && conv.participantIds.includes(meta.userId)) {
            broadcastToUsers(
              conv.participantIds,
              'typing:update',
              {
                conversationId: conv.id,
                userId: meta.userId,
                isTyping: Boolean(data.payload.isTyping),
              },
              meta.sessionId,
            );
          }
        }

        // WebRTC direct P2P / local SFU signaling relay
        if (
          (data.event === 'webrtc:offer' ||
            data.event === 'webrtc:answer' ||
            data.event === 'webrtc:ice' ||
            data.event === 'call:media-state') &&
          data.payload?.callId
        ) {
          const call = store.getState().calls.find((c) => c.id === String(data.payload!.callId));
          if (!call || !call.participantIds.includes(meta.userId)) return;

          const targetUserId =
            typeof data.payload.targetUserId === 'string' ? data.payload.targetUserId : null;
          const recipients = targetUserId ? [targetUserId] : call.participantIds;
          broadcastToUsers(
            recipients,
            data.event,
            {
              ...data.payload,
              fromUserId: meta.userId,
            },
            meta.sessionId,
          );
        }
      } catch {
        // Ignore malformed socket frames
      }
    });

    ws.on('close', () => {
      activeSockets.delete(meta);
      const stillOnline = Array.from(activeSockets).some((s) => s.userId === meta.userId);
      if (!stillOnline) {
        const u = store.getState().users.find((item) => item.id === meta.userId);
        if (u) {
          u.presence = 'offline';
          u.lastSeen = new Date().toISOString();
          store.save();
          broadcastToAll('presence:update', {
            userId: u.id,
            presence: 'offline',
            lastSeen: u.lastSeen,
          });
        }
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ZY TALK LOCAL activo en http://0.0.0.0:${PORT} (Modo LAN sin Internet)`);
  });

  if (adminServer) {
    adminServer.listen(ADMIN_PORT, '0.0.0.0', () => {
      console.log(`Panel ZY TALK LOCAL disponible en http://0.0.0.0:${ADMIN_PORT}`);
    });
  }

  if (STANDALONE_MODE) {
    const discovery = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    discovery.on('error', (error) => {
      console.error('Descubrimiento UDP LAN no disponible:', error.message);
    });
    discovery.on('message', (message, remote) => {
      try {
        const request = JSON.parse(message.toString('utf8')) as { discover?: string };
        if (request.discover !== 'zytalk-local') return;
        const settings = store.getState().settings;
        const response = Buffer.from(JSON.stringify({
          service: 'zytalk-local',
          port: PORT,
          serverName: settings.serverName,
        }));
        discovery.send(response, remote.port, remote.address);
      } catch {
        // Ignore packets that are not valid discovery requests.
      }
    });
    discovery.bind(41234, '0.0.0.0', () => {
      console.log('Descubrimiento ZY TALK LAN activo en UDP 41234.');
    });
  }
}

startServer().catch((err) => {
  console.error('Error al iniciar ZY TALK LOCAL:', err);
  process.exit(1);
});
