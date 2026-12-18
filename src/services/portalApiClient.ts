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
      if (options.requireFirebaseAuth) {
        throw new PortalApiError(
          'Sesi akun Google gagal diverifikasi. Silakan login ulang dengan Google.',
          401
        );
      }
    }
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
