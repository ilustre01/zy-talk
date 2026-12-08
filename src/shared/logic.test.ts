import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkFileUploadAllowed,
  computeStorageStats,
  filterActiveStatuses,
  filterConversations,
  formatBytes,
  getMessageDeliveryState,
  isValidLocalIpv4,
  mergeMessagesIdempotently,
  validatePasswordStrength,
  validateUsername,
} from './logic';
import type { Conversation, Message, StatusPost, StoredFile } from './types';

test('validateUsername accepts valid LAN handles and rejects invalid characters', () => {
  assert.equal(validateUsername('elena.vargas').valid, true);
  assert.equal(validateUsername('ab').valid, false);
  assert.equal(validateUsername('user with spaces').valid, false);
});

test('validatePasswordStrength enforces minimum length', () => {
  assert.equal(validatePasswordStrength('12345').valid, false);
  assert.equal(validatePasswordStrength('ClaveSegura26').valid, true);
});

test('isValidLocalIpv4 validates private and local IPv4 ranges properly', () => {
  assert.equal(isValidLocalIpv4('192.168.1.100'), true);
  assert.equal(isValidLocalIpv4('10.0.0.15'), true);
  assert.equal(isValidLocalIpv4('192.168.1.300'), false);
  assert.equal(isValidLocalIpv4('not-an-ip'), false);
});

test('getMessageDeliveryState distinguishes queued, sent, delivered, and read', () => {
  const base: Message = {
    id: 'm1',
    conversationId: 'c1',
    senderId: 'u1',
    content: 'Hola',
    reactions: [],
    deliveredToIds: [],
    readByIds: [],
    createdAt: '2026-12-07T10:00:00.000Z',
  };
  assert.equal(getMessageDeliveryState(base, 'u1', ['u1', 'u2'], true), 'queued');
  assert.equal(getMessageDeliveryState(base, 'u1', ['u1', 'u2']), 'sent');
  assert.equal(
    getMessageDeliveryState({ ...base, deliveredToIds: ['u2'] }, 'u1', ['u1', 'u2']),
    'delivered',
  );
  assert.equal(
    getMessageDeliveryState({ ...base, deliveredToIds: ['u2'], readByIds: ['u2'] }, 'u1', ['u1', 'u2']),
    'read',
  );
});

test('mergeMessagesIdempotently deduplicates offline clientMessageId reconciliation', () => {
  const optimistic: Message = {
    id: 'temp-1',
    clientMessageId: 'cli-abc',
    conversationId: 'c1',
    senderId: 'u1',
    content: 'Offline msg',
    reactions: [],
    deliveredToIds: [],
    readByIds: [],
    createdAt: '2026-12-07T10:00:00.000Z',
  };
  const confirmed: Message = {
    ...optimistic,
    id: 'srv-99',
  };
  const merged = mergeMessagesIdempotently([optimistic], [confirmed]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, 'srv-99');
});

test('filterConversations supports unread, groups, and message body search', () => {
  const convs: Conversation[] = [
    {
      id: 'c1',
      type: 'direct',
      participantIds: ['u1', 'u2'],
      adminIds: [],
      onlyAdminsCanPost: false,
      onlyAdminsCanEditInfo: false,
      mutedByUserIds: [],
      createdAt: '2026-12-07T09:00:00.000Z',
      updatedAt: '2026-12-07T09:00:00.000Z',
      unreadCount: 2,
    },
    {
      id: 'c2',
      type: 'group',
      name: 'Redes Planta 2',
      participantIds: ['u1', 'u2', 'u3'],
      adminIds: ['u1'],
      onlyAdminsCanPost: false,
      onlyAdminsCanEditInfo: true,
      mutedByUserIds: [],
      createdAt: '2026-12-07T09:00:00.000Z',
      updatedAt: '2026-12-07T09:00:00.000Z',
      unreadCount: 0,
    },
  ];
  const msgs: Record<string, Message[]> = {
    c1: [
      {
        id: 'm1',
        conversationId: 'c1',
        senderId: 'u2',
        content: 'Revisa el router Ethernet',
        reactions: [],
        deliveredToIds: ['u1'],
        readByIds: [],
        createdAt: '2026-12-07T09:05:00.000Z',
      },
    ],
    c2: [],
  };
  assert.equal(filterConversations(convs, msgs, { u2: 'Elena' }, '', 'groups', 'u1').length, 1);
  assert.equal(filterConversations(convs, msgs, { u2: 'Elena' }, '', 'unread', 'u1').length, 1);
  assert.equal(filterConversations(convs, msgs, { u2: 'Elena' }, 'router', 'all', 'u1').length, 1);
});

test('file upload limits, formatBytes, status expiration, and storage stats calculate accurately', () => {
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(checkFileUploadAllowed(5 * 1024 * 1024, 10).allowed, true);
  assert.equal(checkFileUploadAllowed(15 * 1024 * 1024, 10).allowed, false);

  const now = new Date('2026-12-07T12:00:00.000Z').getTime();
  const statuses: StatusPost[] = [
    {
      id: 's1',
      userId: 'u2',
      kind: 'text',
      text: 'Activo',
      privacy: 'all',
      durationHours: 24,
      viewerIds: [],
      createdAt: '2026-12-07T10:00:00.000Z',
      expiresAt: '2026-12-08T10:00:00.000Z',
    },
    {
      id: 's2',
      userId: 'u3',
      kind: 'text',
      text: 'Expirado',
      privacy: 'all',
      durationHours: 1,
      viewerIds: [],
      createdAt: '2026-12-07T09:00:00.000Z',
      expiresAt: '2026-12-07T10:00:00.000Z',
    },
  ];
  assert.equal(filterActiveStatuses(statuses, now).length, 1);

  const files: StoredFile[] = [
    {
      id: 'f1',
      uploaderId: 'u1',
      originalName: 'manual.pdf',
      storedName: '1.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024 * 1024,
      createdAt: '2026-12-07T10:00:00.000Z',
    },
  ];
  const stats = computeStorageStats(files, 100);
  assert.equal(stats.totalFiles, 1);
  assert.equal(stats.usagePercent, 1);
});
