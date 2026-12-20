import { auth } from '../firebase';

const SESSION_STORAGE_KEY_OP_TOKEN = 'portal_sultra_operator_token_ss_v1';

function isTokenStillValid(token: string | null): boolean {
  if (!token || !token.startsWith('op.')) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const parsed = JSON.parse(atob(padded)) as { npsn?: string; exp?: number };
    if (!parsed.npsn || !/^[0-9]{8}$/.test(parsed.npsn)) return false;
    if (typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) return false;
    return true;
  } catch {
    return false;
  }
}

function readTokenFromSessionStorage(): string | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY_OP_TOKEN);
    if (isTokenStillValid(raw)) {
      return raw!.trim();
    }
    if (raw) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY_OP_TOKEN);
    }
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }
  return null;
}

// Token sesi operator disimpan di memori JS + sessionStorage (khusus tab ini, otomatis hilang saat tab/browser ditutup, namun tahan refresh F5)
let inMemoryOperatorToken: string | null = readTokenFromSessionStorage();

export function setOperatorAuthToken(token: string | null): void {
  const clean = token && token.trim() ? token.trim() : null;
  inMemoryOperatorToken = clean;
  try {
    if (clean) {
      sessionStorage.setItem(SESSION_STORAGE_KEY_OP_TOKEN, clean);
    } else {
      sessionStorage.removeItem(SESSION_STORAGE_KEY_OP_TOKEN);
    }
  } catch {
    // Abaikan
  }
}

export function getOperatorAuthToken(): string | null {
  if (inMemoryOperatorToken && isTokenStillValid(inMemoryOperatorToken)) {
    return inMemoryOperatorToken;
  }
  const restored = readTokenFromSessionStorage();
  inMemoryOperatorToken = restored;
  return restored;
}

export function clearOperatorAuthToken(): void {
  inMemoryOperatorToken = null;
  try {
    sessionStorage.removeItem(SESSION_STORAGE_KEY_OP_TOKEN);
  } catch {
    // Abaikan
  }
}

export type ClientAdminRole = 'admin' | 'viewer';

interface ParsedAdminTokenPayload {
  role: ClientAdminRole;
  exp: number;
  label?: string;
}

function parseAdminTokenPayload(token: string | null): ParsedAdminTokenPayload | null {
  if (!token || !token.startsWith('adm.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const parsed = JSON.parse(atob(padded)) as { role?: string; exp?: number; label?: string };
    if (parsed.role !== 'admin' && parsed.role !== 'viewer') return null;
    if (typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) return null;
    return {
      role: parsed.role,
      exp: parsed.exp,
      label: typeof parsed.label === 'string' ? parsed.label : undefined,
    };
  } catch {
    return null;
  }
}

const SESSION_STORAGE_KEY_ADMIN_TOKEN = 'portal_sultra_admin_token_ss_v1';

function readAdminTokenFromSessionStorage(): string | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY_ADMIN_TOKEN);
    if (raw && parseAdminTokenPayload(raw)) {
      return raw.trim();
    }
    if (raw) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY_ADMIN_TOKEN);
    }
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }
  return null;
}

// Token sesi Admin / Presentasi disimpan di memori JS + sessionStorage
// (tahan refresh F5 di tab yang sama, namun otomatis logout saat tab/browser ditutup).
let inMemoryAdminToken: string | null = readAdminTokenFromSessionStorage();

export function setAdminAuthToken(token: string | null): void {
  const clean = token && token.trim() ? token.trim() : null;
  if (clean && parseAdminTokenPayload(clean)) {
    inMemoryAdminToken = clean;
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY_ADMIN_TOKEN, clean);
    } catch {
      // Abaikan jika sessionStorage tidak tersedia
    }
  } else {
    inMemoryAdminToken = null;
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY_ADMIN_TOKEN);
    } catch {
      // Abaikan
    }
  }
}

export function getAdminAuthToken(): string | null {
  if (inMemoryAdminToken && parseAdminTokenPayload(inMemoryAdminToken)) {
    return inMemoryAdminToken;
  }
  const restored = readAdminTokenFromSessionStorage();
  inMemoryAdminToken = restored;
  return restored;
}

export function getAdminTokenRole(): ClientAdminRole | null {
  const token = getAdminAuthToken();
  const payload = parseAdminTokenPayload(token);
  if (!payload) {
    clearAdminAuthToken();
    return null;
  }
  return payload.role;
}

export function clearAdminAuthToken(): void {
  inMemoryAdminToken = null;
  try {
    sessionStorage.removeItem(SESSION_STORAGE_KEY_ADMIN_TOKEN);
  } catch {
    // Abaikan
  }
}

export class PortalApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'PortalApiError';
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    requireFirebaseAuth?: boolean;
    keepalive?: boolean;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const activeAdminToken = getAdminAuthToken();
  if (activeAdminToken) {
    headers['X-Admin-Token'] = activeAdminToken;
  }

  try {
    await auth.authStateReady();
  } catch {
    // Abaikan jika authStateReady tidak tersedia
  }

  const user = auth.currentUser;
  if (user) {
    try {
      const idToken = await user.getIdToken();
      if (idToken) {
        headers['Authorization'] = `Bearer ${idToken}`;
      }
    } catch {
      if (options.requireFirebaseAuth && !activeAdminToken) {
        throw new PortalApiError(
          'Sesi akun Google gagal diverifikasi. Silakan login ulang dengan Google atau Sandi Admin.',
          401
        );
      }
    }
  }

  if (!headers['Authorization'] && activeAdminToken) {
    headers['Authorization'] = `Bearer ${activeAdminToken}`;
  }

  const activeOpToken = getOperatorAuthToken();
  if (activeOpToken) {
    headers['X-Operator-Token'] = activeOpToken;
  }

  const response = await fetch(`/api${path}`, {
    method: options.method || 'GET',
    headers,
    cache: 'no-store',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    keepalive: options.keepalive,
  });

  const contentType = response.headers.get('content-type') || '';
  let data: Record<string, unknown> = {};
  if (contentType.includes('application/json')) {
    try {
      data = (await response.json()) as Record<string, unknown>;
    } catch {
      data = {};
    }
  }

  if (!response.ok) {
    const errMsg =
      (typeof data.error === 'string' && data.error) ||
      (typeof data.message === 'string' && data.message) ||
      `Permintaan ke server gagal (HTTP ${response.status}).`;
    const errCode = typeof data.code === 'string' ? data.code : undefined;
    throw new PortalApiError(errMsg, response.status, errCode);
  }

  return data as T;
}
