import crypto from 'crypto';
import type { Request } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };
import { resolveDatabaseUrl } from './db.ts';

const adminApp =
  getApps().length > 0
    ? getApp()
    : initializeApp({ projectId: firebaseConfig.projectId });

const adminAuth = getAuth(adminApp);

const DEFAULT_ADMIN_EMAILS = ['yayandeans@gmail.com', 'yayandeans2@gmail.com'];
const EXTRA_ADMIN_EMAILS = (process.env.ADMIN_EMAIL || '')
  .split(/[,;\s]+/)
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export const ADMIN_EMAILS: string[] = Array.from(
  new Set([...DEFAULT_ADMIN_EMAILS, ...EXTRA_ADMIN_EMAILS])
);

export const ADMIN_EMAIL = ADMIN_EMAILS.join(' / ');

function resolveSessionSecret(): string {
  const explicit = (process.env.SESSION_SECRET || '').trim();
  if (explicit) return explicit;
  const dbUrl = resolveDatabaseUrl();
  if (dbUrl) {
    return crypto
      .createHmac('sha256', 'portal-sultra-operator-session-v1')
      .update(`${dbUrl}::${firebaseConfig.projectId || 'sultra'}`)
      .digest('hex');
  }
  return crypto
    .createHmac('sha256', 'portal-sultra-operator-session-fallback-v1')
    .update(firebaseConfig.projectId || 'sultra')
    .digest('hex');
}

const SESSION_SECRET = resolveSessionSecret();

const OPERATOR_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  isAdmin: boolean;
}

export interface VerifiedOperatorToken {
  npsn: string;
  exp: number;
}

export interface RequestAuthContext {
  firebaseUser: VerifiedFirebaseUser | null;
  operator: VerifiedOperatorToken | null;
  isAdmin: boolean;
}

// =============================================================================
// PASSWORD HASHING (SCRYPT + TIMING-SAFE COMPARE)
// =============================================================================

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password.trim(), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPasswordHash(
  plainPassword: string,
  storedHash: string,
  legacySalt?: string
): boolean {
  const clean = plainPassword.trim();
  if (!storedHash) return false;

  if (storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const [, salt, hexKey] = parts;
    if (!salt || !hexKey) return false;
    try {
      const derived = crypto.scryptSync(clean, salt, 64);
      const expected = Buffer.from(hexKey, 'hex');
      if (derived.length !== expected.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }

  // Kompatibilitas hash lama jika ada data migrasi dari format sebelumnya
  if (legacySalt) {
    const legacy = legacyHashCredential(clean, legacySalt);
    const a = Buffer.from(legacy, 'utf8');
    const b = Buffer.from(storedHash, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return true;
    }
  }
  return false;
}

function legacyHashCredential(raw: string, salt: string): string {
  const input = `${salt}::${raw.trim()}`;
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

// =============================================================================
// OPERATOR STATELESS SIGNED BEARER TOKEN (HMAC-SHA256)
// =============================================================================

export function createOperatorToken(npsn: string): string {
  const payloadObj: VerifiedOperatorToken = {
    npsn,
    exp: Date.now() + OPERATOR_TOKEN_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `op.${payloadB64}.${sig}`;
}

export function verifyOperatorToken(rawToken: string | undefined | null): VerifiedOperatorToken | null {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const trimmed = rawToken.trim();
  if (!trimmed.startsWith('op.')) return null;
  const parts = trimmed.split('.');
  if (parts.length !== 3) return null;
  const [, payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as Partial<VerifiedOperatorToken>;
    if (!parsed.npsn || !/^[0-9]{8}$/.test(parsed.npsn)) return null;
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    return { npsn: parsed.npsn, exp: parsed.exp };
  } catch {
    return null;
  }
}

// =============================================================================
// FIREBASE ID TOKEN VERIFICATION (CRYPTOGRAPHIC, ZERO IAM REQUIRED)
// =============================================================================

export async function verifyFirebaseBearer(
  authHeader: string | undefined
): Promise<VerifiedFirebaseUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token || token.startsWith('op.')) return null;

  try {
    const decoded: DecodedIdToken = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || '').trim().toLowerCase();
    const emailVerified = Boolean(decoded.email_verified);
    return {
      uid: decoded.uid,
      email,
      emailVerified,
      name: typeof decoded.name === 'string' ? decoded.name : email.split('@')[0] || 'Pengguna',
      isAdmin: emailVerified && ADMIN_EMAILS.includes(email),
    };
  } catch {
    return null;
  }
}

export async function resolveRequestAuth(req: Request): Promise<RequestAuthContext> {
  const authHeader = req.headers.authorization;
  const opHeader =
    typeof req.headers['x-operator-token'] === 'string'
      ? req.headers['x-operator-token']
      : authHeader?.startsWith('Bearer op.')
        ? authHeader.slice(7).trim()
        : undefined;

  const [firebaseUser, operator] = await Promise.all([
    verifyFirebaseBearer(authHeader),
    Promise.resolve(verifyOperatorToken(opHeader)),
  ]);

  return {
    firebaseUser,
    operator,
    isAdmin: Boolean(firebaseUser?.isAdmin),
  };
}
