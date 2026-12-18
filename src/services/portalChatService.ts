import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  isVerifiedAdminGoogleUser,
} from '../firebase';
import { apiFetch } from './portalApiClient';

export type ChatSenderRole = 'operator' | 'admin';
export type ChatThreadStatus = 'open' | 'resolved';

export function getOperatorNpsnThreadId(npsn: string): string {
  const digits = (npsn || '').replace(/\D/g, '');
  if (!/^[0-9]{8}$/.test(digits)) return '';
  return `op_${digits}`;
}

export interface PortalChatThread {
  threadId: string;
  ownerId: string;
  senderName: string;
  npsn: string;
  namaSekolah: string;
  lastMessage: string;
  lastSenderRole: ChatSenderRole;
  status: ChatThreadStatus;
  unreadByAdmin: number;
  unreadByOperator: number;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface PortalChatMessage {
  id: string;
  threadId: string;
  ownerId: string;
  senderUid: string;
  senderName: string;
  senderRole: ChatSenderRole;
  text: string;
  createdAt: Date | null;
}

interface RawThread {
  threadId: string;
  ownerId: string;
  senderName: string;
  npsn: string;
  namaSekolah: string;
  lastMessage: string;
  lastSenderRole: ChatSenderRole;
  status: ChatThreadStatus;
  unreadByAdmin: number;
  unreadByOperator: number;
  createdAt: string | null;
  updatedAt: string | null;
}

interface RawMessage {
  id: string;
  threadId: string;
  ownerId: string;
  senderUid: string;
  senderName: string;
  senderRole: ChatSenderRole;
  text: string;
  createdAt: string | null;
}

function toDateOrNull(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date) return val;
  if (typeof val === 'string') {
    const parsed = new Date(val);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

function mapThread(raw: RawThread): PortalChatThread {
  return {
    threadId: String(raw.threadId || ''),
    ownerId: String(raw.ownerId || raw.threadId || ''),
    senderName: String(raw.senderName || 'Pengguna Portal'),
    npsn: String(raw.npsn || ''),
    namaSekolah: String(raw.namaSekolah || ''),
    lastMessage: String(raw.lastMessage || ''),
    lastSenderRole: raw.lastSenderRole === 'admin' ? 'admin' : 'operator',
    status: raw.status === 'resolved' ? 'resolved' : 'open',
    unreadByAdmin: Number(raw.unreadByAdmin || 0),
    unreadByOperator: Number(raw.unreadByOperator || 0),
    createdAt: toDateOrNull(raw.createdAt),
    updatedAt: toDateOrNull(raw.updatedAt),
  };
}

function mapMessage(raw: RawMessage): PortalChatMessage {
  return {
    id: String(raw.id || ''),
    threadId: String(raw.threadId || ''),
    ownerId: String(raw.ownerId || ''),
    senderUid: String(raw.senderUid || ''),
    senderName: String(raw.senderName || 'Pengguna'),
    senderRole: raw.senderRole === 'admin' ? 'admin' : 'operator',
    text: String(raw.text || ''),
    createdAt: toDateOrNull(raw.createdAt),
  };
}

const CHAT_POLL_INTERVAL_MS = 5000;

export function subscribeOperatorThread(
  uid: string,
  onThread: (thread: PortalChatThread | null) => void,
  onError?: (err: Error) => void
): () => void {
  let active = true;

  const poll = async () => {
    try {
      const res = await apiFetch<{ ok: boolean; thread: RawThread | null }>(
        `/chat/threads/${encodeURIComponent(uid)}`
      );
      if (!active) return;
      onThread(res.thread ? mapThread(res.thread) : null);
    } catch (err) {
      if (!active) return;
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  };

  void poll();
  const id = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void poll();
    }
  }, CHAT_POLL_INTERVAL_MS);

  return () => {
    active = false;
    window.clearInterval(id);
  };
}

const ADMIN_THREADS_POLL_INTERVAL_MS = 8000;

export function subscribeAdminThreads(
  onThreads: (threads: PortalChatThread[]) => void,
  onError?: (err: Error) => void
): () => void {
  let active = true;
  let lastFingerprint = '';

  const poll = async () => {
    try {
      const res = await apiFetch<{ ok: boolean; threads: RawThread[] }>('/chat/threads', {
        requireFirebaseAuth: true,
      });
      if (!active) return;
      const rawList = res.threads || [];
      const fingerprint = rawList
        .map(
          (t) =>
            `${t.threadId}|${t.updatedAt || ''}|${t.unreadByAdmin}|${t.status}|${t.lastMessage.slice(0, 40)}`
        )
        .join('\n');
      if (fingerprint === lastFingerprint) return;
      lastFingerprint = fingerprint;
      onThreads(rawList.map(mapThread));
    } catch (err) {
      if (!active) return;
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  };

  void poll();
  const id = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void poll();
    }
  }, ADMIN_THREADS_POLL_INTERVAL_MS);

  return () => {
    active = false;
    window.clearInterval(id);
  };
}

export function subscribeThreadMessages(
  threadId: string,
  onMessages: (messages: PortalChatMessage[]) => void,
  onError?: (err: Error) => void
): () => void {
  let active = true;

  const poll = async () => {
    try {
      const res = await apiFetch<{ ok: boolean; messages: RawMessage[] }>(
        `/chat/threads/${encodeURIComponent(threadId)}/messages`
      );
      if (!active) return;
      onMessages((res.messages || []).map(mapMessage));
    } catch (err) {
      if (!active) return;
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  };

  void poll();
  const id = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void poll();
    }
  }, CHAT_POLL_INTERVAL_MS);

  return () => {
    active = false;
    window.clearInterval(id);
  };
}

export async function sendOperatorChatMessage(params: {
  text: string;
  senderName?: string;
  npsn?: string;
  namaSekolah?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Silakan masuk dengan akun Google terlebih dahulu untuk mengirim pesan ke Admin.');
  }

  const cleanText = params.text.trim().slice(0, 1000);
  if (!cleanText) {
    throw new Error('Isi pesan tidak boleh kosong.');
  }

  await apiFetch('/chat/operator-message', {
    method: 'POST',
    requireFirebaseAuth: true,
    body: {
      mode: 'google',
      text: cleanText,
      senderName: params.senderName,
      npsn: params.npsn,
      namaSekolah: params.namaSekolah,
    },
  });
}

export async function sendAdminChatReply(
  threadId: string,
  text: string,
  _currentUnreadByOperator = 0
): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedAdminGoogleUser(user) || !user) {
    throw new Error(
      user?.email
        ? `Akun Google aktif (${user.email}) bukan akun Admin Dinas. Silakan ganti ke akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) untuk membalas chat.`
        : `Hubungkan akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) terlebih dahulu untuk membalas chat.`
    );
  }

  const cleanText = text.trim().slice(0, 1000);
  if (!cleanText) {
    throw new Error('Balasan tidak boleh kosong.');
  }

  await apiFetch('/chat/admin-reply', {
    method: 'POST',
    requireFirebaseAuth: true,
    body: { threadId, text: cleanText },
  });
}

export async function markThreadReadByOperator(uid: string): Promise<void> {
  try {
    await apiFetch(`/chat/threads/${encodeURIComponent(uid)}/read`, {
      method: 'POST',
      body: { by: 'operator' },
    });
  } catch {
    // Non-critical
  }
}

export async function markThreadReadByAdmin(threadId: string): Promise<void> {
  if (!isVerifiedAdminGoogleUser(auth.currentUser)) return;
  try {
    await apiFetch(`/chat/threads/${encodeURIComponent(threadId)}/read`, {
      method: 'POST',
      requireFirebaseAuth: true,
      body: { by: 'admin' },
    });
  } catch {
    // Non-critical
  }
}

export async function updateThreadStatusByAdmin(
  threadId: string,
  status: ChatThreadStatus
): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedAdminGoogleUser(user)) {
    throw new Error(
      user?.email
        ? `Akun Google aktif (${user.email}) bukan akun Admin Dinas. Silakan ganti ke akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}).`
        : `Hubungkan akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) terlebih dahulu.`
    );
  }
  await apiFetch(`/chat/threads/${encodeURIComponent(threadId)}/status`, {
    method: 'PATCH',
    requireFirebaseAuth: true,
    body: { status },
  });
}

export async function sendAdminDirectMessageToOperator(params: {
  npsn: string;
  namaSekolah: string;
  text: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!isVerifiedAdminGoogleUser(user) || !user) {
    throw new Error(
      user?.email
        ? `Akun Google aktif (${user.email}) bukan akun Admin Dinas. Silakan ganti ke akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}).`
        : `Hubungkan akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) terlebih dahulu untuk mengirim pesan ke operator.`
    );
  }

  const res = await apiFetch<{ ok: boolean; threadId: string }>('/chat/admin-direct', {
    method: 'POST',
    requireFirebaseAuth: true,
    body: params,
  });
  return res.threadId;
}

export async function sendNpsnOperatorChatMessage(params: {
  npsn: string;
  namaSekolah: string;
  text: string;
  senderName?: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 1000);
  if (!cleanText) {
    throw new Error('Isi pesan tidak boleh kosong.');
  }

  await apiFetch('/chat/operator-message', {
    method: 'POST',
    body: {
      mode: 'npsn',
      npsn: params.npsn,
      namaSekolah: params.namaSekolah,
      senderName: params.senderName,
      text: cleanText,
    },
  });
}

export type BroadcastTargetType = 'all' | 'online' | 'reported' | 'unreported';

export interface BroadcastLogEntry {
  id: string;
  text: string;
  target: BroadcastTargetType;
  jenjang: string;
  kabupatenKota: string;
  sentCount: number;
  senderName: string;
  sentAt: string;
}

export async function sendAdminBroadcastMessage(params: {
  text: string;
  target: BroadcastTargetType;
  jenjang?: string;
  kabupatenKota?: string;
}): Promise<{ sentCount: number; broadcastId: string; sentAt: string }> {
  const user = auth.currentUser;
  if (!isVerifiedAdminGoogleUser(user) || !user) {
    throw new Error(
      user?.email
        ? `Akun Google aktif (${user.email}) bukan akun Admin Dinas. Silakan ganti ke akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}).`
        : `Hubungkan akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) terlebih dahulu untuk mengirim pesan broadcast.`
    );
  }

  const cleanText = params.text.trim().slice(0, 940);
  if (!cleanText) {
    throw new Error('Isi pesan broadcast tidak boleh kosong.');
  }

  const res = await apiFetch<{
    ok: boolean;
    sentCount: number;
    broadcastId: string;
    sentAt: string;
  }>('/chat/admin-broadcast', {
    method: 'POST',
    requireFirebaseAuth: true,
    body: {
      text: cleanText,
      target: params.target,
      jenjang: params.jenjang || 'Semua',
      kabupatenKota: params.kabupatenKota || 'Semua',
    },
  });

  return {
    sentCount: Number(res.sentCount || 0),
    broadcastId: res.broadcastId || '',
    sentAt: res.sentAt || new Date().toISOString(),
  };
}

export async function fetchAdminBroadcastHistory(): Promise<BroadcastLogEntry[]> {
  if (!isVerifiedAdminGoogleUser(auth.currentUser)) return [];
  try {
    const res = await apiFetch<{ ok: boolean; items: BroadcastLogEntry[] }>(
      '/chat/broadcast-history',
      { requireFirebaseAuth: true }
    );
    return Array.isArray(res.items) ? res.items : [];
  } catch {
    return [];
  }
}

