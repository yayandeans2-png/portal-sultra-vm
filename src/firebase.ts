import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  User,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
] as const;

const app = initializeApp(firebaseConfig);
const firestoreDatabaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-5139f3b2-bad2-45aa-bb57-3dfd37c6fe59';
export const db = getFirestore(app, firestoreDatabaseId);
export const auth = getAuth(app);

// Login dasar hanya meminta profil & email Google (tanpa izin Drive/Sheets),
// agar semua akun Google operator dapat langsung masuk tanpa terblokir izin Workspace.
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// In-memory access token cache ONLY (never persisted in localStorage/sessionStorage)
let cachedSheetsAccessToken: string | null = null;
let cachedTokenUid: string | null = null;

export function getSheetsAccessToken(): string | null {
  if (!auth.currentUser || auth.currentUser.uid !== cachedTokenUid) {
    cachedSheetsAccessToken = null;
    cachedTokenUid = null;
    return null;
  }
  return cachedSheetsAccessToken;
}

export function clearSheetsAccessToken(): void {
  cachedSheetsAccessToken = null;
  cachedTokenUid = null;
}

export async function signInWithGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string | null;
}> {
  const result = await signInWithPopup(auth, googleProvider);
  // Pertahankan token Google Sheets di memori bila akun Google yang sama masih aktif
  if (result.user.uid !== cachedTokenUid) {
    cachedSheetsAccessToken = null;
    cachedTokenUid = result.user.uid;
  }
  return {
    user: result.user,
    accessToken: cachedSheetsAccessToken,
  };
}

export async function signInAdminWithGoogleSheets(): Promise<{
  user: User;
  accessToken: string | null;
}> {
  const adminProvider = new GoogleAuthProvider();
  adminProvider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, adminProvider);
  if (result.user.uid !== cachedTokenUid) {
    cachedSheetsAccessToken = null;
    cachedTokenUid = result.user.uid;
  }
  return {
    user: result.user,
    accessToken: cachedSheetsAccessToken,
  };
}

export async function requestGoogleSheetsAccess(): Promise<string> {
  const sheetsProvider = new GoogleAuthProvider();
  SCOPES.forEach((scope) => sheetsProvider.addScope(scope));
  sheetsProvider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, sheetsProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Token akses Google Sheets tidak diterima. Silakan coba masuk kembali.');
  }
  cachedSheetsAccessToken = credential.accessToken;
  cachedTokenUid = result.user.uid;
  return credential.accessToken;
}

export async function signOutApp(): Promise<void> {
  clearSheetsAccessToken();
  await firebaseSignOut(auth);
}

export const BOOTSTRAPPED_ADMIN_EMAILS = [
  'yayandeans@gmail.com',
  'yayandeans2@gmail.com',
] as const;

export const BOOTSTRAPPED_ADMIN_EMAIL = 'yayandeans@gmail.com / yayandeans2@gmail.com';

export function isAdminEmail(email: string | null | undefined): boolean {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) return false;
  return (BOOTSTRAPPED_ADMIN_EMAILS as readonly string[]).includes(clean);
}

export function isVerifiedAdminGoogleUser(user: User | null | undefined): boolean {
  if (!user || !user.emailVerified) return false;
  return isAdminEmail(user.email);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export const FIRESTORE_UPGRADE_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firestoreDatabaseId}/data?openUpgradeDialog=true`;

export const QUOTA_EXCEEDED_FRIENDLY_MESSAGE =
  'Kuota tulis harian gratis Firestore telah habis (batas paket gratis Enterprise: 40.000 write unit/hari, reset otomatis besok sekitar pukul 15.00–16.00 WITA). ' +
  `Untuk melanjutkan penyimpanan hari ini tanpa menunggu reset, upgrade database Anda di: ${FIRESTORE_UPGRADE_URL}`;

let writeQuotaExhausted = false;

export function isFirestoreWriteQuotaExhausted(): boolean {
  return writeQuotaExhausted;
}

export function markFirestoreWriteQuotaExhausted(): void {
  writeQuotaExhausted = true;
}

export function isQuotaExceededError(error: unknown): boolean {
  if (!error) return false;
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    code.includes('resource-exhausted') ||
    msg.includes('resource-exhausted') ||
    msg.includes('quota limit exceeded') ||
    msg.includes('quota exceeded') ||
    msg.includes('free daily write units') ||
    msg.includes('free daily read units')
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  if (isQuotaExceededError(error)) {
    markFirestoreWriteQuotaExhausted();
    console.warn('Firestore quota exceeded:', path, operationType);
    throw new Error(QUOTA_EXCEEDED_FRIENDLY_MESSAGE);
  }
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Penyimpanan utama telah dimigrasikan ke PostgreSQL (via /api/*).
// Firebase tetap digunakan khusus untuk autentikasi Google Admin & token Google Sheets.

