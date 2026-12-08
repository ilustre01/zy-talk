import crypto from 'node:crypto';

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const configured = process.env.ZY_TOKEN_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_FALLBACK_KEY;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, originalHex] = parts;
  const candidate = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (candidate.length !== original.length) return false;
  return crypto.timingSafeEqual(candidate, original);
}

export function signSessionToken(sessionId: string, userId: string, role: string): string {
  const payload = Buffer.from(
    JSON.stringify({ sid: sessionId, uid: userId, role, iat: Date.now() }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(
  token: string,
): { sid: string; uid: string; role: string; iat: number } | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!decoded.sid || !decoded.uid) return null;
    return decoded;
  } catch {
    return null;
  }
}

interface AttemptRecord {
  failures: number;
  lockedUntilMs: number;
}

const attemptBuckets = new Map<string, AttemptRecord>();

export function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSec?: number } {
  const rec = attemptBuckets.get(key);
  if (!rec) return { allowed: true };
  const now = Date.now();
  if (rec.lockedUntilMs > now) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((rec.lockedUntilMs - now) / 1000),
    };
  }
  return { allowed: true };
}

export function recordLoginFailure(key: string): void {
  const now = Date.now();
  const existing = attemptBuckets.get(key);
  if (!existing || (existing.lockedUntilMs > 0 && existing.lockedUntilMs <= now)) {
    attemptBuckets.set(key, { failures: 1, lockedUntilMs: 0 });
    return;
  }
  const failures = existing.failures + 1;
  const lockedUntilMs = failures >= 5 ? now + 5 * 60 * 1000 : 0;
  attemptBuckets.set(key, { failures, lockedUntilMs });
}

export function resetLoginFailures(key: string): void {
  attemptBuckets.delete(key);
}
