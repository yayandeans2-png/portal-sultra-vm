import * as XLSX from 'xlsx';
import * as XLSXStyle from 'xlsx-js-style';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  isVerifiedAdminGoogleUser,
} from '../firebase';
import {
  apiFetch,
  clearAdminAuthToken,
  clearOperatorAuthToken,
  ClientAdminRole,
  getAdminAuthToken,
  getAdminTokenRole,
  getOperatorAuthToken,
  PortalApiError,
  setAdminAuthToken,
  setOperatorAuthToken,
} from './portalApiClient';
import {
  computeRekapSiswa,
  createDefaultGedungRows,
  EkstrakurikulerRow,
  GedungRuangRow,
  generateRowId,
  getKelasOptionsByJenjang,
  IdentitasSekolahData,
  Jenjang,
  JenisKelamin,
  MASTER_SEKOLAH_NORMALIZED,
  normalizeKabupatenResmi,
  NormalizedMasterSchool,
  PeralatanRow,
  PortalSchoolRecord,
  RekapSiswaSummary,
  SiswaIndividuRow,
  StatusBantuanSiswa,
  StatusKeluarga,
  StatusSekolah,
  UsulanKebutuhanRow,
} from '../types/portal';

// Kunci legacy localStorage (hanya untuk migrasi satu-klik ke database PostgreSQL)
const LEGACY_STORAGE_KEY_SCHOOLS = 'portal_sultra_schools_v1';
const LEGACY_STORAGE_KEY_MASTER_PATOKAN = 'portal_sultra_master_patokan_v1';
const LEGACY_STORAGE_KEY_OPERATOR_SESSION = 'portal_sultra_operator_session_v1';

// =============================================================================
// LIGHTWEIGHT DETERMINISTIC HASH FOR OPERATOR SCHOOL PASSWORD (LEGACY MIGRATION)
// =============================================================================

export function hashCredential(raw: string, salt = 'sultra_portal_v1'): string {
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
// SERVER-VERIFIED ADMIN & PRESENTATION PASSWORD AUTHENTICATION
// =============================================================================

export interface AdminAuthStatus {
  adminPasswordConfigured: boolean;
  presentationPasswordConfigured: boolean;
  requiresInitialSetup: boolean;
  envManagedAdmin: boolean;
  envManagedPresentation: boolean;
  updatedAt: string | null;
  session: {
    isAdmin: boolean;
    isAdminViewer: boolean;
    role: ClientAdminRole | null;
    viaGoogle: boolean;
    viaPassword: boolean;
  };
}

export async function fetchAdminAuthStatus(): Promise<AdminAuthStatus> {
  const res = await apiFetch<AdminAuthStatus & { ok: boolean }>('/admin/auth/status');
  return {
    adminPasswordConfigured: Boolean(res.adminPasswordConfigured),
    presentationPasswordConfigured: Boolean(res.presentationPasswordConfigured),
    requiresInitialSetup: Boolean(res.requiresInitialSetup),
    envManagedAdmin: Boolean(res.envManagedAdmin),
    envManagedPresentation: Boolean(res.envManagedPresentation),
    updatedAt: res.updatedAt || null,
    session: {
      isAdmin: Boolean(res.session?.isAdmin),
      isAdminViewer: Boolean(res.session?.isAdminViewer),
      role:
        res.session?.role === 'admin' || res.session?.role === 'viewer'
          ? res.session.role
          : null,
      viaGoogle: Boolean(res.session?.viaGoogle),
      viaPassword: Boolean(res.session?.viaPassword),
    },
  };
}

export async function setupInitialAdminCredentials(params: {
  adminPassword: string;
  presentationPassword?: string;
}): Promise<{
  ok: boolean;
  role?: ClientAdminRole;
  presentationConfigured?: boolean;
  error?: string;
}> {
  try {
    const res = await apiFetch<{
      ok: boolean;
      role: ClientAdminRole;
      token: string;
      presentationConfigured?: boolean;
    }>('/admin/auth/setup', {
      method: 'POST',
      body: {
        adminPassword: params.adminPassword,
        presentationPassword: params.presentationPassword || '',
      },
    });
    if (res.token) {
      setAdminAuthToken(res.token);
    }
    return {
      ok: true,
      role: res.role || 'admin',
      presentationConfigured: Boolean(res.presentationConfigured),
    };
  } catch (err) {
    return { ok: false, error: formatWriteError(err) };
  }
}

export async function loginWithAdminPassword(
  password: string,
  mode: 'auto' | 'admin' | 'viewer' = 'auto'
): Promise<{
  ok: boolean;
  role?: ClientAdminRole;
  label?: string;
  error?: string;
  code?: string;
}> {
  try {
    const res = await apiFetch<{
      ok: boolean;
      role: ClientAdminRole;
      token: string;
      label?: string;
    }>('/admin/auth/login', {
      method: 'POST',
      body: { password, mode },
    });
    if (res.token) {
      setAdminAuthToken(res.token);
    }
    return {
      ok: true,
      role: res.role,
      label: res.label,
    };
  } catch (err) {
    const code = err instanceof PortalApiError ? err.code : undefined;
    return { ok: false, error: formatWriteError(err), code };
  }
}

export async function updateServerAdminCredentials(params: {
  adminPassword?: string;
  presentationPassword?: string;
  clearPresentation?: boolean;
}): Promise<{
  ok: boolean;
  adminPasswordConfigured?: boolean;
  presentationPasswordConfigured?: boolean;
  updatedAt?: string;
  error?: string;
}> {
  try {
    const res = await apiFetch<{
      ok: boolean;
      adminPasswordConfigured: boolean;
      presentationPasswordConfigured: boolean;
      updatedAt: string;
    }>('/admin/auth/credentials', {
      method: 'POST',
      body: params,
    });
    return {
      ok: true,
      adminPasswordConfigured: Boolean(res.adminPasswordConfigured),
      presentationPasswordConfigured: Boolean(res.presentationPasswordConfigured),
      updatedAt: res.updatedAt,
    };
  } catch (err) {
    return { ok: false, error: formatWriteError(err) };
  }
}

export function logoutAdminPasswordSession(): void {
  clearAdminAuthToken();
}

export function isCurrentUserAdmin(): boolean {
  return isVerifiedAdminGoogleUser(auth.currentUser) || getAdminTokenRole() === 'admin';
}

export function isCurrentUserAdminOrViewer(): boolean {
  return isCurrentUserAdmin() || getAdminTokenRole() === 'viewer';
}

// =============================================================================
// SANITIZERS & ERROR FORMATTER
// =============================================================================

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : String(val ?? '').trim();
  const base = s || fallback;
  return base.length > maxLen ? base.slice(0, maxLen) : base;
}

function normalizeJenjang(raw: unknown): Jenjang {
  const u = String(raw || '').toUpperCase().trim();
  if (u === 'SMK') return 'SMK';
  if (u === 'SLB') return 'SLB';
  return 'SMA';
}

function normalizeStatusSekolah(raw: unknown): StatusSekolah {
  const u = String(raw || '').toLowerCase().trim();
  return u.includes('swasta') ? 'Swasta' : 'Negeri';
}

function getVerifiedUidOrNull(): string | null {
  const u = auth.currentUser;
  if (!u || !u.emailVerified) return null;
  return u.uid;
}

function formatWriteError(err: unknown): string {
  if (err instanceof Error && err.name === 'PortalApiError') {
    return err.message;
  }
  console.warn('PostgreSQL API warning:', err);
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Terjadi gangguan saat menghubungi database PostgreSQL.';
}

// =============================================================================
// POSTGRESQL CLOUD DATABASE OPERATIONS (VIA /api/*)
// =============================================================================

export async function listPortalSchools(): Promise<PortalSchoolRecord[]> {
  const res = await apiFetch<{ ok: boolean; schools: PortalSchoolRecord[] }>(
    `/schools?_ts=${Date.now()}`
  );
  return Array.isArray(res.schools) ? res.schools : [];
}

export async function loadSchoolStudents(npsn: string): Promise<SiswaIndividuRow[]> {
  const cleanNpsn = npsn.replace(/\D/g, '');
  if (!/^[0-9]{8}$/.test(cleanNpsn)) return [];
  try {
    const res = await apiFetch<{ ok: boolean; students: SiswaIndividuRow[] }>(
      `/schools/${cleanNpsn}/students?_ts=${Date.now()}`
    );
    return Array.isArray(res.students) ? res.students : [];
  } catch {
    return [];
  }
}

export async function loadSchoolPrivateOperator(
  npsn: string
): Promise<{
  namaOperator: string;
  waOperator: string;
  passwordEnabled: boolean;
  operatorPasswordHash: string;
  lastLoginAt?: string | null;
} | null> {
  const cleanNpsn = npsn.replace(/\D/g, '');
  if (!/^[0-9]{8}$/.test(cleanNpsn)) return null;
  try {
    const res = await apiFetch<{
      ok: boolean;
      operator: {
        namaOperator: string;
        waOperator: string;
        passwordEnabled: boolean;
        operatorPasswordHash: string;
        lastLoginAt?: string | null;
      } | null;
    }>(`/schools/${cleanNpsn}/private-operator?_ts=${Date.now()}`);
    return res.operator || null;
  } catch {
    return null;
  }
}

export async function loadAllPrivateOperatorsForAdmin(): Promise<
  Record<string, { namaOperator: string; waOperator: string }>
> {
  try {
    const res = await apiFetch<{
      ok: boolean;
      operators?: Record<string, { namaOperator: string; waOperator: string }>;
    }>(`/admin/private-operators?_ts=${Date.now()}`);
    return res.operators || {};
  } catch {
    return {};
  }
}

export async function loadAllStudentsForAdmin(
  schools: PortalSchoolRecord[],
  onProgress?: (loaded: number, total: number) => void
): Promise<Map<string, SiswaIndividuRow[]>> {
  const result = new Map<string, SiswaIndividuRow[]>();

  const targets = schools.filter((s) =>
    typeof s.studentChunkCount === 'number'
      ? s.studentChunkCount > 0
      : s.rekapSiswa.totalSiswa > 0
  );
  const total = targets.length;
  let loaded = 0;
  if (onProgress) onProgress(0, total);

  const concurrency = 12;
  for (let i = 0; i < targets.length; i += concurrency) {
    const slice = targets.slice(i, i + concurrency);
    const settled = await Promise.all(
      slice.map(async (s) => {
        try {
          const rows = await loadSchoolStudents(s.npsn);
          return { npsn: s.npsn, rows };
        } catch {
          return { npsn: s.npsn, rows: [] as SiswaIndividuRow[] };
        }
      })
    );
    for (const item of settled) {
      result.set(item.npsn, item.rows);
      loaded += 1;
    }
    if (onProgress) onProgress(loaded, total);
  }

  return result;
}

export interface KmStudentServerRow {
  rowId: string;
  npsn: string;
  namaSekolah: string;
  jenjang: Jenjang;
  kabupatenKota: string;
  nisn: string;
  namaSiswa: string;
  tanggalLahir: string;
  jenisKelamin: 'L' | 'P';
  kelas: string;
  statusKeluarga: 'Mampu' | 'Kurang Mampu';
  statusBantuan: 'PIP' | 'KIP' | 'Tidak';
  isMampuPenerimaBantuan: boolean;
}

export interface KmStudentCounts {
  total: number;
  pip: number;
  kip: number;
  belum: number;
  mampuBantuan: number;
  mampuTidak: number;
}

export interface KmStudentQueryParams {
  jenjang: 'Semua' | Jenjang;
  kab: string;
  bantuan: 'Semua' | 'PIP' | 'KIP' | 'Tidak' | 'MampuBantuan' | 'MampuTidak';
  q: string;
  sortKey: string;
  sortDir: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface KmStudentPageResult {
  counts: KmStudentCounts;
  filteredTotal: number;
  page: number;
  pageSize: number;
  items: KmStudentServerRow[];
}

function buildKmStudentQueryString(
  params: Omit<KmStudentQueryParams, 'page' | 'pageSize'> & {
    page?: number;
    pageSize?: number;
    exportAll?: boolean;
  }
): string {
  const sp = new URLSearchParams();
  if (params.jenjang && params.jenjang !== 'Semua') sp.set('jenjang', params.jenjang);
  if (params.kab && params.kab !== 'Semua') sp.set('kab', params.kab);
  if (params.bantuan && params.bantuan !== 'Semua') sp.set('bantuan', params.bantuan);
  if (params.q.trim()) sp.set('q', params.q.trim());
  if (params.sortKey) sp.set('sortKey', params.sortKey);
  if (params.sortDir) sp.set('sortDir', params.sortDir);
  if (params.exportAll) {
    sp.set('exportAll', '1');
  } else {
    if (params.page) sp.set('page', String(params.page));
    if (params.pageSize) sp.set('pageSize', String(params.pageSize));
  }
  return sp.toString();
}

export async function fetchKmStudentsPage(
  params: KmStudentQueryParams
): Promise<KmStudentPageResult> {
  const qs = buildKmStudentQueryString(params);
  const res = await apiFetch<{
    ok: boolean;
    counts: KmStudentCounts;
    filteredTotal: number;
    page: number;
    pageSize: number;
    items: KmStudentServerRow[];
  }>(`/students/km-bantuan?${qs}`, { requireFirebaseAuth: true });
  return {
    counts: res.counts || { total: 0, pip: 0, kip: 0, belum: 0, mampuBantuan: 0, mampuTidak: 0 },
    filteredTotal: Number(res.filteredTotal || 0),
    page: Number(res.page || params.page),
    pageSize: Number(res.pageSize || params.pageSize),
    items: Array.isArray(res.items) ? res.items : [],
  };
}

export async function fetchKmStudentsForExport(
  params: Omit<KmStudentQueryParams, 'page' | 'pageSize'>
): Promise<string[][]> {
  const qs = buildKmStudentQueryString({ ...params, exportAll: true });
  const res = await apiFetch<{ ok: boolean; rows: string[][] }>(
    `/students/km-bantuan?${qs}`,
    { requireFirebaseAuth: true }
  );
  return Array.isArray(res.rows) ? res.rows : [];
}

export async function getPortalSchoolByNpsn(
  npsn: string,
  jenjang?: Jenjang
): Promise<{
  record: PortalSchoolRecord | null;
  masterRef: NormalizedMasterSchool | null;
  jenjangMismatch?: Jenjang;
}> {
  const cleanNpsn = npsn.replace(/\D/g, '');
  const masterRef = getActiveMasterSchoolByNpsn(cleanNpsn);
  if (!/^[0-9]{8}$/.test(cleanNpsn)) {
    return { record: null, masterRef };
  }

  const res = await apiFetch<{ ok: boolean; record: PortalSchoolRecord | null }>(
    `/schools/${cleanNpsn}?_ts=${Date.now()}`
  );
  const record = res.record || null;
  const jenjangMismatch =
    record && jenjang && record.identitas.jenjang !== jenjang
      ? record.identitas.jenjang
      : undefined;

  return { record, masterRef, jenjangMismatch };
}

export interface ImportedPortalSections {
  identitas?: boolean;
  rekapSiswa?: boolean;
  siswa?: boolean;
  gedung?: boolean;
  peralatan?: boolean;
  usulan?: boolean;
  ekskul?: boolean;
  operatorContactsOnly?: boolean;
}

export async function importPortalSchoolRecords(
  incoming: PortalSchoolRecord[],
  mode: 'merge' | 'replace',
  onProgress?: (done: number, total: number) => void,
  importedSections?: ImportedPortalSections
): Promise<{ total: number; added: number; updated: number; storageNote?: string }> {
  const uid = getVerifiedUidOrNull();
  if (!uid) {
    throw new Error(
      'Silakan masuk dengan akun Google Admin terlebih dahulu untuk menyimpan data ke database PostgreSQL.'
    );
  }

  if (onProgress) onProgress(0, incoming.length);

  // Kirim dalam batch adaptif (maks 25 sekolah atau maks 4.500 baris siswa per batch) agar unggahan DB_SISWA_INDIVIDU puluhan ribu baris aman & responsif baik untuk mode Gabungkan maupun Timpa
  if (incoming.length > 0) {
    const batches: PortalSchoolRecord[][] = [];
    let currentBatch: PortalSchoolRecord[] = [];
    let currentStudents = 0;

    for (const rec of incoming) {
      const recStudents = Array.isArray(rec.siswa) ? rec.siswa.length : 0;
      if (
        currentBatch.length > 0 &&
        (currentBatch.length >= 25 || currentStudents + recStudents > 4500)
      ) {
        batches.push(currentBatch);
        currentBatch = [];
        currentStudents = 0;
      }
      currentBatch.push(rec);
      currentStudents += recStudents;
    }
    if (currentBatch.length > 0) {
      batches.push(currentBatch);
    }

    if (batches.length > 1) {
      const allKeepNpsns =
        mode === 'replace'
          ? Array.from(
              new Set(
                incoming
                  .map((r) => String(r?.npsn || '').replace(/\D/g, ''))
                  .filter((n) => /^[0-9]{8}$/.test(n))
              )
            )
          : undefined;

      let totalAdded = 0;
      let totalUpdated = 0;
      let finalTotal = 0;
      let processed = 0;
      for (let i = 0; i < batches.length; i++) {
        const slice = batches[i];
        const res = await apiFetch<{ ok: boolean; total: number; added: number; updated: number }>(
          '/schools/import',
          {
            method: 'POST',
            requireFirebaseAuth: true,
            body: {
              incoming: slice,
              mode,
              importedSections,
              ...(mode === 'replace'
                ? i === 0
                  ? { replaceKeepNpsns: allKeepNpsns }
                  : { skipPrune: true }
                : {}),
            },
          }
        );
        totalAdded += res.added;
        totalUpdated += res.updated;
        finalTotal = res.total;
        processed += slice.length;
        if (onProgress) onProgress(Math.min(incoming.length, processed), incoming.length);
      }
      return { total: finalTotal, added: totalAdded, updated: totalUpdated };
    }
  }

  const res = await apiFetch<{ ok: boolean; total: number; added: number; updated: number }>(
    '/schools/import',
    {
      method: 'POST',
      requireFirebaseAuth: true,
      body: { incoming, mode, importedSections },
    }
  );
  if (onProgress) onProgress(incoming.length, incoming.length);

  return {
    total: res.total,
    added: res.added,
    updated: res.updated,
  };
}

export async function ensureOperatorAuthBound(
  npsnRaw: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanNpsn = npsnRaw.replace(/\D/g, '');
  if (!/^[0-9]{8}$/.test(cleanNpsn)) {
    return { ok: false, error: 'NPSN wajib terdiri dari 8 digit angka.' };
  }
  return { ok: true };
}

export async function savePortalSchoolRecord(
  payload: Omit<PortalSchoolRecord, 'rekapSiswa' | 'updatedAt' | 'createdAt'>,
  options: {
    operatorPasswordInput?: string;
    isAdmin?: boolean;
    enablePassword?: boolean;
    newPasswordToSet?: string;
    preserveExistingStudents?: boolean;
  } = {}
): Promise<{ ok: boolean; record?: PortalSchoolRecord; error?: string; status?: number }> {
  const cleanNpsn = payload.npsn.replace(/\D/g, '');
  if (!/^[0-9]{8}$/.test(cleanNpsn)) {
    return { ok: false, error: 'NPSN wajib terdiri dari 8 digit angka.' };
  }
  if (!payload.identitas.namaSekolah.trim()) {
    return { ok: false, error: 'Nama Sekolah wajib diisi.' };
  }

  try {
    const res = await apiFetch<{ ok: boolean; record?: PortalSchoolRecord; error?: string }>(
      `/schools/${cleanNpsn}`,
      {
        method: 'PUT',
        requireFirebaseAuth: Boolean(options.isAdmin),
        body: {
          identitas: payload.identitas,
          siswa: payload.siswa,
          gedung: payload.gedung,
          peralatan: payload.peralatan,
          usulan: payload.usulan,
          ekskul: payload.ekskul,
          options,
        },
      }
    );
    return { ok: true, record: res.record };
  } catch (err) {
    const status = err instanceof PortalApiError ? err.status : undefined;
    return { ok: false, error: formatWriteError(err), status };
  }
}

export async function saveSingleStudentToPortal(
  npsn: string,
  student: SiswaIndividuRow,
  fallbackIdentitas: PortalSchoolRecord['identitas'],
  options: { operatorPasswordInput?: string; isAdmin?: boolean } = {}
): Promise<{ ok: boolean; record?: PortalSchoolRecord; error?: string }> {
  const cleanNpsn = npsn.replace(/\D/g, '');
  if (!/^[0-9]{8}$/.test(cleanNpsn)) {
    return { ok: false, error: 'Masukkan NPSN 8 digit terlebih dahulu.' };
  }
  const cleanNisn = student.nisn.trim();
  if (!cleanNisn) {
    return { ok: false, error: 'NISN wajib diisi.' };
  }
  if (!student.namaSiswa.trim()) {
    return { ok: false, error: 'Nama Siswa wajib diisi.' };
  }

  const fetched = await getPortalSchoolByNpsn(cleanNpsn);
  const existing = fetched.record;

  const currentList = existing ? [...existing.siswa] : [];
  const idx = currentList.findIndex(
    (s) => s.nisn.trim().toLowerCase() === cleanNisn.toLowerCase()
  );
  const normalizedStudent: SiswaIndividuRow = {
    ...student,
    id: idx >= 0 ? currentList[idx].id : student.id || generateRowId('sis'),
    nisn: cleanNisn,
    namaSiswa: student.namaSiswa.trim(),
  };
  if (idx >= 0) {
    currentList[idx] = normalizedStudent;
  } else {
    currentList.push(normalizedStudent);
  }

  return savePortalSchoolRecord(
    {
      npsn: cleanNpsn,
      identitas: existing ? existing.identitas : fallbackIdentitas,
      siswa: currentList,
      gedung: existing ? existing.gedung : createDefaultGedungRows(),
      peralatan: existing ? existing.peralatan : [],
      usulan: existing ? existing.usulan : [],
      ekskul: existing ? existing.ekskul : [],
    },
    options
  );
}

export async function deleteStudentByNisnFromPortal(
  npsn: string,
  nisn: string,
  options: { operatorPasswordInput?: string; isAdmin?: boolean } = {}
): Promise<{ ok: boolean; record?: PortalSchoolRecord; error?: string }> {
  const cleanNpsn = npsn.replace(/\D/g, '');
  const cleanNisn = nisn.trim();
  if (!cleanNpsn || !cleanNisn) {
    return { ok: false, error: 'NPSN dan NISN wajib diisi untuk menghapus siswa.' };
  }

  const fetched = await getPortalSchoolByNpsn(cleanNpsn);
  const existing = fetched.record;
  if (!existing) {
    return { ok: false, error: 'Data sekolah dengan NPSN tersebut belum tersimpan di database.' };
  }

  const nextSiswa = existing.siswa.filter(
    (s) => s.nisn.trim().toLowerCase() !== cleanNisn.toLowerCase()
  );
  if (nextSiswa.length === existing.siswa.length) {
    return { ok: false, error: `NISN ${cleanNisn} tidak ditemukan pada sekolah ini.` };
  }

  return savePortalSchoolRecord(
    {
      npsn: cleanNpsn,
      identitas: existing.identitas,
      siswa: nextSiswa,
      gedung: existing.gedung,
      peralatan: existing.peralatan,
      usulan: existing.usulan,
      ekskul: existing.ekskul,
    },
    options
  );
}

export async function bulkImportStudentsToPortal(
  npsn: string,
  incomingStudents: SiswaIndividuRow[],
  mode: 'append' | 'replace',
  fallbackIdentitas: PortalSchoolRecord['identitas'],
  options: {
    operatorPasswordInput?: string;
    isAdmin?: boolean;
    currentGedung?: GedungRuangRow[];
    currentPeralatan?: PeralatanRow[];
    currentUsulan?: UsulanKebutuhanRow[];
    currentEkskul?: EkstrakurikulerRow[];
    useCurrentFormTabs?: boolean;
  } = {}
): Promise<{
  ok: boolean;
  record?: PortalSchoolRecord;
  addedCount: number;
  skippedCount: number;
  error?: string;
}> {
  const cleanNpsn = npsn.replace(/\D/g, '');
  if (!/^[0-9]{8}$/.test(cleanNpsn)) {
    return { ok: false, addedCount: 0, skippedCount: 0, error: 'NPSN 8 digit wajib diisi.' };
  }

  const fetched = await getPortalSchoolByNpsn(cleanNpsn);
  const existing = fetched.record;

  let merged: SiswaIndividuRow[] = [];
  let addedCount = 0;
  let skippedCount = 0;

  if (mode === 'replace') {
    const seen = new Set<string>();
    for (const s of incomingStudents) {
      const k = s.nisn.trim().toLowerCase();
      if (k && seen.has(k)) {
        skippedCount += 1;
        continue;
      }
      if (k) seen.add(k);
      merged.push({ ...s, id: s.id || generateRowId('sis') });
      addedCount += 1;
    }
  } else {
    merged = existing ? [...existing.siswa] : [];
    const seen = new Set(merged.map((s) => s.nisn.trim().toLowerCase()).filter(Boolean));
    for (const s of incomingStudents) {
      const k = s.nisn.trim().toLowerCase();
      if (k && seen.has(k)) {
        skippedCount += 1;
        continue;
      }
      if (k) seen.add(k);
      merged.push({ ...s, id: s.id || generateRowId('sis') });
      addedCount += 1;
    }
  }

  const useFormTabs = Boolean(options.useCurrentFormTabs);
  const res = await savePortalSchoolRecord(
    {
      npsn: cleanNpsn,
      identitas: useFormTabs ? fallbackIdentitas : existing ? existing.identitas : fallbackIdentitas,
      siswa: merged,
      gedung:
        useFormTabs && options.currentGedung
          ? options.currentGedung
          : existing
            ? existing.gedung
            : createDefaultGedungRows(),
      peralatan:
        useFormTabs && options.currentPeralatan
          ? options.currentPeralatan
          : existing
            ? existing.peralatan
            : [],
      usulan:
        useFormTabs && options.currentUsulan
          ? options.currentUsulan
          : existing
            ? existing.usulan
            : [],
      ekskul:
        useFormTabs && options.currentEkskul
          ? options.currentEkskul
          : existing
            ? existing.ekskul
            : [],
    },
    options
  );

  return {
    ok: res.ok,
    record: res.record,
    addedCount: res.ok ? addedCount : 0,
    skippedCount,
    error: res.error,
  };
}

export async function changeOperatorPassword(
  npsn: string,
  oldPassword: string,
  newPassword: string
): Promise<{ ok: boolean; message: string }> {
  return changeOperatorAccountPassword(npsn, oldPassword, newPassword);
}

export async function resetOperatorPasswordByAdmin(
  npsn: string,
  newPassword?: string
): Promise<{ ok: boolean; message: string }> {
  const res = await resetOperatorAccountPasswordByAdmin(npsn, newPassword);
  return { ok: res.ok, message: res.message };
}

// =============================================================================
// SISTEM LOGIN OPERATOR (USERNAME: NPSN, PASSWORD DEFAULT: NPSN)
// Sesi & token disimpan hanya di memori JS (tidak pernah di localStorage)
// =============================================================================

export interface OperatorSession {
  npsn: string;
  namaSekolah: string;
  jenjang: Jenjang;
  kabupatenKota: string;
  statusSekolah: StatusSekolah;
  isRegisteredInDatabase?: boolean;
  loggedInAt: string;
}

export interface OperatorAuthStatusRecord {
  npsn: string;
  isCustomPassword: boolean;
  resetByAdmin: boolean;
  updatedByRole: 'operator' | 'admin';
  updatedAt: string;
}

const SESSION_STORAGE_KEY_OPERATOR_SESSION = 'portal_sultra_operator_session_ss_v1';

function readSessionFromSessionStorage(): OperatorSession | null {
  try {
    // Hanya pulihkan sesi jika token bertanda tangan juga masih aktif & valid
    if (!getOperatorAuthToken()) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY_OPERATOR_SESSION);
      return null;
    }
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY_OPERATOR_SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OperatorSession>;
    if (!parsed.npsn || !/^[0-9]{8}$/.test(parsed.npsn)) return null;
    return {
      npsn: parsed.npsn,
      namaSekolah: String(parsed.namaSekolah || `Sekolah ${parsed.npsn}`),
      jenjang: normalizeJenjang(parsed.jenjang),
      kabupatenKota: String(parsed.kabupatenKota || 'Kota Kendari'),
      statusSekolah: normalizeStatusSekolah(parsed.statusSekolah),
      isRegisteredInDatabase: parsed.isRegisteredInDatabase,
      loggedInAt: String(parsed.loggedInAt || new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

let inMemoryOperatorSession: OperatorSession | null = readSessionFromSessionStorage();

// Bersihkan sisa kunci sesi lama dari localStorage bila ada
try {
  localStorage.removeItem(LEGACY_STORAGE_KEY_OPERATOR_SESSION);
} catch {
  // Abaikan
}

export function getSavedOperatorSession(): OperatorSession | null {
  if (!getOperatorAuthToken()) {
    inMemoryOperatorSession = null;
    return null;
  }
  if (inMemoryOperatorSession) return inMemoryOperatorSession;
  inMemoryOperatorSession = readSessionFromSessionStorage();
  return inMemoryOperatorSession;
}

export function saveOperatorSession(session: OperatorSession): void {
  inMemoryOperatorSession = session;
  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY_OPERATOR_SESSION, JSON.stringify(session));
  } catch {
    // Abaikan
  }
}

export function clearOperatorSession(): void {
  inMemoryOperatorSession = null;
  clearOperatorAuthToken();
  try {
    sessionStorage.removeItem(SESSION_STORAGE_KEY_OPERATOR_SESSION);
    localStorage.removeItem(LEGACY_STORAGE_KEY_OPERATOR_SESSION);
  } catch {
    // Abaikan
  }
}

export async function verifyOperatorLogin(
  npsnRaw: string,
  passwordRaw: string,
  _masterSchools: NormalizedMasterSchool[]
): Promise<{
  ok: boolean;
  session?: OperatorSession;
  isDefaultPassword?: boolean;
  notRegistered?: boolean;
  error?: string;
}> {
  const cleanNpsn = npsnRaw.replace(/\D/g, '');
  const cleanPass = passwordRaw.trim();

  if (!/^[0-9]{8}$/.test(cleanNpsn)) {
    return { ok: false, error: 'Username NPSN harus terdiri dari 8 digit angka.' };
  }
  if (!cleanPass) {
    return { ok: false, error: 'Password wajib diisi (password awal sama dengan 8 digit NPSN).' };
  }

  try {
    const res = await apiFetch<{
      ok: boolean;
      token: string;
      isDefaultPassword: boolean;
      session: OperatorSession;
    }>('/operator/login', {
      method: 'POST',
      body: { npsn: cleanNpsn, password: cleanPass },
    });

    setOperatorAuthToken(res.token);
    saveOperatorSession(res.session);
    return {
      ok: true,
      session: res.session,
      isDefaultPassword: Boolean(res.isDefaultPassword),
    };
  } catch (err) {
    const msg = formatWriteError(err);
    const notRegistered = msg.includes('belum terdaftar di Database Satuan Pendidikan');
    return { ok: false, notRegistered, error: msg };
  }
}

export async function changeOperatorAccountPassword(
  npsnRaw: string,
  oldPassword: string,
  newPassword: string
): Promise<{ ok: boolean; message: string }> {
  const cleanNpsn = npsnRaw.replace(/\D/g, '');
  if (!/^[0-9]{8}$/.test(cleanNpsn)) {
    return { ok: false, message: 'NPSN tidak valid.' };
  }
  if (newPassword.trim().length < 4) {
    return { ok: false, message: 'PIN / Password baru minimal 4 karakter.' };
  }

  try {
    const res = await apiFetch<{ ok: boolean; token?: string; message: string }>(
      `/operator-auth/${cleanNpsn}/change-password`,
      {
        method: 'POST',
        body: { oldPassword: oldPassword.trim(), newPassword: newPassword.trim() },
      }
    );
    if (res.token && inMemoryOperatorSession?.npsn === cleanNpsn) {
      setOperatorAuthToken(res.token);
    }
    return { ok: true, message: res.message };
  } catch (err) {
    return { ok: false, message: formatWriteError(err) };
  }
}

export async function listOperatorAuthStatuses(): Promise<Map<string, OperatorAuthStatusRecord>> {
  const map = new Map<string, OperatorAuthStatusRecord>();
  const uid = getVerifiedUidOrNull();
  if (!uid) return map;

  const res = await apiFetch<{ ok: boolean; statuses: OperatorAuthStatusRecord[] }>(
    '/operator-auth/statuses',
    { requireFirebaseAuth: true }
  );
  for (const st of res.statuses || []) {
    map.set(st.npsn, st);
  }
  return map;
}

export async function resetOperatorAccountPasswordByAdmin(
  npsnRaw: string,
  customNewPassword?: string
): Promise<{ ok: boolean; mode?: 'default' | 'custom'; passwordInfo?: string; message: string }> {
  const uid = getVerifiedUidOrNull();
  if (!uid) {
    return {
      ok: false,
      message: 'Silakan hubungkan akun Google Admin terlebih dahulu untuk mereset sandi operator.',
    };
  }

  const cleanNpsn = npsnRaw.replace(/\D/g, '');
  if (!/^[0-9]{8}$/.test(cleanNpsn)) {
    return { ok: false, message: 'NPSN wajib terdiri dari 8 digit angka.' };
  }

  try {
    const res = await apiFetch<{
      ok: boolean;
      mode?: 'default' | 'custom';
      passwordInfo?: string;
      message: string;
    }>(`/operator-auth/${cleanNpsn}/reset`, {
      method: 'POST',
      requireFirebaseAuth: true,
      body: { customNewPassword: (customNewPassword || '').trim() },
    });
    return res;
  } catch (err) {
    return { ok: false, message: formatWriteError(err) };
  }
}

export async function deletePortalSchool(npsn: string): Promise<{ ok: boolean }> {
  const cleanNpsn = npsn.replace(/\D/g, '');
  if (!/^[0-9]{8}$/.test(cleanNpsn)) return { ok: false };

  const uid = getVerifiedUidOrNull();
  if (!uid) {
    throw new Error(
      'Silakan masuk dengan akun Google Admin terlebih dahulu untuk menghapus data sekolah.'
    );
  }

  await apiFetch(`/schools/${cleanNpsn}`, {
    method: 'DELETE',
    requireFirebaseAuth: true,
  });
  return { ok: true };
}

export async function syncAllStudentRecaps(): Promise<{ syncedSchools: number; totalSiswa: number }> {
  const uid = getVerifiedUidOrNull();
  if (!uid) {
    throw new Error(
      'Silakan masuk dengan akun Google Admin terlebih dahulu untuk menyinkronkan rekap siswa.'
    );
  }

  const res = await apiFetch<{ ok: boolean; syncedSchools: number; totalSiswa: number }>(
    '/schools/sync-recaps',
    {
      method: 'POST',
      requireFirebaseAuth: true,
    }
  );
  return { syncedSchools: res.syncedSchools, totalSiswa: res.totalSiswa };
}

// =============================================================================
// LOCAL-TO-CLOUD MIGRATION (UNTUK DATA SEBELUMNYA DI BROWSER PENGGUNA)
// =============================================================================

export interface LocalMigrationSummary {
  hasLocalData: boolean;
  schoolCount: number;
  studentCount: number;
  hasCustomMaster: boolean;
  masterCount: number;
}

export function getLocalMigrationSummary(): LocalMigrationSummary {
  let schoolCount = 0;
  let studentCount = 0;
  let hasCustomMaster = false;
  let masterCount = 0;

  try {
    const rawSchools = localStorage.getItem(LEGACY_STORAGE_KEY_SCHOOLS);
    if (rawSchools) {
      const parsed = JSON.parse(rawSchools) as Record<string, PortalSchoolRecord>;
      if (parsed && typeof parsed === 'object') {
        const vals = Object.values(parsed);
        schoolCount = vals.length;
        studentCount = vals.reduce(
          (acc, s) => acc + (s.siswa?.length || s.rekapSiswa?.totalSiswa || 0),
          0
        );
      }
    }
  } catch {
    // Abaikan data rusak
  }

  try {
    const rawMaster = localStorage.getItem(LEGACY_STORAGE_KEY_MASTER_PATOKAN);
    if (rawMaster) {
      const parsed = JSON.parse(rawMaster) as NormalizedMasterSchool[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        hasCustomMaster = true;
        masterCount = parsed.length;
      }
    }
  } catch {
    // Abaikan data rusak
  }

  return {
    hasLocalData: schoolCount > 0 || hasCustomMaster,
    schoolCount,
    studentCount,
    hasCustomMaster,
    masterCount,
  };
}

export async function migrateLocalDataToCloud(
  onProgress?: (label: string) => void
): Promise<{ schoolsMigrated: number; masterMigrated: number }> {
  const uid = getVerifiedUidOrNull();
  if (!uid) {
    throw new Error('Silakan masuk dengan akun Google Admin terlebih dahulu untuk memigrasi data lokal ke database cloud.');
  }

  let masterMigrated = 0;
  let schoolsMigrated = 0;

  try {
    const rawMaster = localStorage.getItem(LEGACY_STORAGE_KEY_MASTER_PATOKAN);
    if (rawMaster) {
      const parsedMaster = JSON.parse(rawMaster) as NormalizedMasterSchool[];
      if (Array.isArray(parsedMaster) && parsedMaster.length > 0) {
        if (onProgress) onProgress(`Mengunggah ${parsedMaster.length} satuan pendidikan ke database cloud...`);
        const mRes = await saveCustomMasterSchools(parsedMaster, 'replace');
        masterMigrated = mRes.total;
      }
    }
  } catch (err) {
    throw new Error(`Gagal memigrasi Database Satuan Pendidikan: ${formatWriteError(err)}`);
  }

  try {
    const rawSchools = localStorage.getItem(LEGACY_STORAGE_KEY_SCHOOLS);
    if (rawSchools) {
      const parsedSchools = JSON.parse(rawSchools) as Record<string, PortalSchoolRecord>;
      const list = Object.values(parsedSchools || {});
      if (list.length > 0) {
        if (onProgress) onProgress(`Mengunggah ${list.length} sekolah ke database cloud...`);
        const sRes = await importPortalSchoolRecords(list, 'merge', (done, total) => {
          if (onProgress) onProgress(`Mengunggah data sekolah ke database cloud (${done}/${total})...`);
        });
        schoolsMigrated = sRes.added + sRes.updated;
      }
    }
  } catch (err) {
    throw new Error(`Gagal memigrasi data sekolah: ${formatWriteError(err)}`);
  }

  // Bersihkan cache lama di localStorage setelah migrasi cloud sukses
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY_SCHOOLS);
    localStorage.removeItem(LEGACY_STORAGE_KEY_MASTER_PATOKAN);
  } catch {
    // Abaikan
  }

  return { schoolsMigrated, masterMigrated };
}

// =============================================================================
// EXCEL TEMPLATE GENERATOR & FLEXIBLE STUDENT EXCEL/CSV IMPORTER
// =============================================================================

export function downloadStudentExcelTemplate(jenjang: Jenjang): void {
  const kelasOpts = getKelasOptionsByJenjang(jenjang);
  const headers = [
    'NISN',
    'Nama Siswa',
    'Tanggal Lahir',
    'JK',
    'Kelas',
    'Status Keluarga',
    'Status Bantuan',
  ];
  const sampleRows: (string | number)[][] = [
    [
      '0091234561',
      'La Ode Muhammad Fajar',
      '2009-04-14',
      'L',
      kelasOpts[0],
      'Kurang Mampu',
      'PIP',
    ],
    [
      '0091234562',
      'Wa Ode Siti Rahmawati',
      '2009-08-22',
      'P',
      kelasOpts[1] || kelasOpts[0],
      'Kurang Mampu',
      'KIP',
    ],
    [
      '0091234563',
      'Ahmad Rizky Pratama',
      '2008-11-05',
      'L',
      kelasOpts[2] || kelasOpts[0],
      'Mampu',
      'Tidak',
    ],
  ];

  exportRowsToExcel(
    `Template_Import_Siswa_${jenjang}_Sultra.xlsx`,
    'Template_Siswa',
    headers,
    sampleRows
  );
}

function normCol(v: unknown): string {
  return String(v ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function cellStr(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, '0');
    const d = String(v.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof v === 'number' && Number.isFinite(v)) {
    return Number.isInteger(v) ? String(Math.trunc(v)) : String(v);
  }
  return String(v).replace(/^'/, '').trim();
}

function parseExcelDate(v: unknown): string {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, '0');
    const d = String(v.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof v === 'number' && Number.isFinite(v) && v > 1000 && v < 80000) {
    const p = XLSX.SSF.parse_date_code(v);
    if (p && p.y >= 1950 && p.y <= 2035) {
      return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
    }
  }
  const raw = cellStr(v);
  if (!raw) return '';
  const typo5Year = raw.match(/^\d((?:19|20)\d{2})[-/](\d{1,2})[-/](\d{1,2})/);
  if (typo5Year) {
    return `${typo5Year[1]}-${typo5Year[2].padStart(2, '0')}-${typo5Year[3].padStart(2, '0')}`;
  }
  const iso = raw.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  const dmy = raw.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  return raw;
}

function normalizeKelasForJenjang(raw: string, jenjang: Jenjang): string {
  const u = raw.trim().toUpperCase();
  if (jenjang === 'SLB') {
    if (u.includes('SMALB') || u.includes('SMA') || /\b(XII|XI|X|10|11|12)\b/.test(u)) return 'SMALB';
    if (u.includes('SMPLB') || u.includes('SMP') || /\b(IX|VIII|VII|7|8|9)\b/.test(u)) return 'SMPLB';
    return 'SDLB';
  }
  if (/\bXII\b/.test(u) || u.startsWith('XII') || /\b12\b/.test(u)) return 'XII';
  if (/\bXI\b/.test(u) || u.startsWith('XI') || /\b11\b/.test(u)) return 'XI';
  return 'X';
}

export type StudentNisnNormalizationStatus =
  | 'ok'
  | 'stripped_quote'
  | 'padded_leading_zero'
  | 'swapped'
  | 'name_in_nisn'
  | 'short_or_long'
  | 'non_numeric';

/**
 * Membersihkan & menormalkan pasangan NISN dan Nama Siswa dari Excel / Google Sheets:
 * - Menghapus tanda kutip awal ('), spasi, dan akhiran .0
 * - Mengembalikan angka 0 di depan pada NISN 8–9 digit yang terpotong Excel (mis. 98201778 -> 0098201778)
 * - Menukar otomatis jika kolom NISN dan Nama Siswa tertukar
 * - Memindahkan nama ke kolom Nama jika operator mengetik nama di kolom NISN
 * - Menjaga baris tetap terbaca aman meski NISN kurang dari 10 digit atau non-angka
 */
export function normalizeImportedStudentIdentity(
  rawNisnInput: string,
  rawNamaInput: string,
  rowNum: number
): {
  nisn: string;
  namaSiswa: string;
  status: StudentNisnNormalizationStatus;
  hasValidNumericNisn: boolean;
} {
  const originalNisn = String(rawNisnInput ?? '').trim();
  const originalNama = String(rawNamaInput ?? '').trim();
  const hadQuote = /^['"`]/.test(originalNisn);

  let cleanNisn = originalNisn
    .replace(/^['"`]+/, '')
    .replace(/['"`]+$/, '')
    .replace(/\.0+$/, '')
    .trim();
  let cleanNama = originalNama
    .replace(/^['"`]+/, '')
    .replace(/['"`]+$/, '')
    .trim();

  const looksLikePureDigits = (v: string) => /^\d{5,12}$/.test(v.replace(/[\s-]/g, ''));
  const looksLikeName = (v: string) => /[a-zA-Z]{2,}/.test(v) && !/\d{8,10}/.test(v);

  let swapped = false;
  let movedNameFromNisn = false;

  // Kasus 1: Kolom NISN berisi nama dan kolom Nama berisi angka NISN -> tukar otomatis
  if (looksLikeName(cleanNisn) && looksLikePureDigits(cleanNama)) {
    const tmp = cleanNisn;
    cleanNisn = cleanNama.replace(/[\s-]/g, '');
    cleanNama = tmp;
    swapped = true;
  } else if (looksLikeName(cleanNisn) && !cleanNama) {
    // Kasus 2: Operator mengetik nama di kolom NISN dan mengosongkan kolom Nama
    cleanNama = cleanNisn;
    cleanNisn = '';
    movedNameFromNisn = true;
  }

  // Cek apakah di dalam teks NISN ada rangkaian 8–10 digit (mis. "NISN: 0098201778")
  const compactNisn = cleanNisn.replace(/[\s.-]/g, '');
  let finalNisn = '';
  let status: StudentNisnNormalizationStatus = 'ok';
  let hasValidNumericNisn = false;

  if (/^\d+$/.test(compactNisn)) {
    if (compactNisn.length === 10) {
      finalNisn = compactNisn;
      hasValidNumericNisn = true;
      status = swapped ? 'swapped' : hadQuote ? 'stripped_quote' : 'ok';
    } else if (compactNisn.length === 8 || compactNisn.length === 9) {
      // Excel/Sheets sering memotong angka 0 di depan NISN 10 digit (mis. 0098201778 -> 98201778)
      finalNisn = compactNisn.padStart(10, '0');
      hasValidNumericNisn = true;
      status = swapped ? 'swapped' : 'padded_leading_zero';
    } else {
      // Misal 5 digit NIS lokal (35044) — jangan ditambah 00000 sembarangan, simpan apa adanya
      finalNisn = compactNisn;
      status = swapped ? 'swapped' : 'short_or_long';
    }
  } else {
    const embeddedDigits = cleanNisn.match(/\b(\d{8,10})\b/);
    if (embeddedDigits) {
      const d = embeddedDigits[1];
      finalNisn = d.length === 10 ? d : d.padStart(10, '0');
      hasValidNumericNisn = true;
      status = d.length === 10 ? 'stripped_quote' : 'padded_leading_zero';
    } else {
      finalNisn = `BELUM-${rowNum}`;
      status = movedNameFromNisn ? 'name_in_nisn' : 'non_numeric';
    }
  }

  const finalNama = cleanNama || (hasValidNumericNisn ? `Siswa ${finalNisn}` : '');
  return {
    nisn: finalNisn,
    namaSiswa: finalNama,
    status,
    hasValidNumericNisn,
  };
}

export async function parseStudentImportFile(
  file: File,
  jenjang: Jenjang
): Promise<{ rows: SiswaIndividuRow[]; skippedInvalid: number }> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  const sheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes('siswa')) || wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  if (!ws) throw new Error('Sheet tidak ditemukan pada file.');

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    defval: '',
    blankrows: false,
  });
  if (matrix.length < 2) {
    throw new Error('File kosong atau hanya berisi header tanpa baris data siswa.');
  }

  let headerIdx = 0;
  let bestScore = -1;
  for (let i = 0; i < Math.min(matrix.length, 10); i++) {
    const h = (matrix[i] || []).map(normCol);
    let score = 0;
    if (h.some((c) => c.includes('nisn'))) score += 5;
    if (h.some((c) => c.includes('nama'))) score += 4;
    if (h.some((c) => c.includes('kelas') || c.includes('jk') || c.includes('kelamin'))) score += 2;
    if (score > bestScore) {
      bestScore = score;
      headerIdx = i;
    }
  }

  const headers = (matrix[headerIdx] || []).map(normCol);
  const findCol = (exact: string[], inc: string[]) => {
    for (const e of exact) {
      const i = headers.indexOf(e);
      if (i !== -1) return i;
    }
    for (const p of inc) {
      const i = headers.findIndex((h) => h.includes(p));
      if (i !== -1) return i;
    }
    return -1;
  };

  const colNisn = findCol(['nisn'], ['nisn']);
  const colNama = findCol(['nama_siswa', 'nama', 'nama_lengkap'], ['nama_siswa', 'nama']);
  const colTgl = findCol(['tanggal_lahir', 'tgl_lahir'], ['lahir']);
  const colJk = findCol(['jk', 'jenis_kelamin', 'kelamin'], ['kelamin', 'gender']);
  const colKelas = findCol(['kelas', 'tingkat', 'rombel'], ['kelas', 'tingkat']);
  const colKeluarga = findCol(
    ['status_keluarga', 'status_ekonomi', 'ekonomi'],
    ['keluarga', 'ekonomi']
  );
  const colBantuan = findCol(
    ['status_bantuan', 'status_bantuan_pip_kip_tidak', 'bantuan'],
    ['bantuan', 'kip', 'pip']
  );

  if (colNama === -1 && colNisn === -1) {
    throw new Error(
      'Kolom "NISN" atau "Nama Siswa" tidak ditemukan. Gunakan template Excel siswa agar kolom sesuai.'
    );
  }

  const rows: SiswaIndividuRow[] = [];
  let skippedInvalid = 0;

  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const rawNisn =
      colNisn >= 0
        ? cellStr(row[colNisn])
            .replace(/^['"`]+/, '')
            .replace(/['"`]+$/, '')
            .replace(/\.0+$/, '')
            .trim()
        : '';
    const rawNama = colNama >= 0 ? cellStr(row[colNama]).trim() : '';
    if (!rawNama && !rawNisn) continue;

    // Pertahankan NISN mentah apa adanya (tanpa padding 0 otomatis / tanpa placeholder)
    // agar NISN kurang dari 10 digit, lebih dari 10 digit, kosong, atau non-angka
    // langsung ditandai merah di tabel operator dan wajib diperbaiki sebelum disimpan.
    const namaSiswa = rawNama || (rawNisn ? `Siswa ${rawNisn}` : '');
    if (!namaSiswa) {
      skippedInvalid += 1;
      continue;
    }

    const rawJk = colJk >= 0 ? cellStr(row[colJk]).toLowerCase() : '';
    const jenisKelamin: JenisKelamin =
      rawJk.startsWith('p') || rawJk.includes('perempuan') || rawJk.includes('wanita') ? 'P' : 'L';

    const rawKel = colKeluarga >= 0 ? cellStr(row[colKeluarga]).toLowerCase() : '';
    const statusKeluarga: StatusKeluarga =
      rawKel.includes('kurang') || rawKel.includes('tidak mampu') || rawKel.includes('miskin')
        ? 'Kurang Mampu'
        : 'Mampu';

    const rawBant = colBantuan >= 0 ? cellStr(row[colBantuan]).toLowerCase() : '';
    let statusBantuan: StatusBantuanSiswa = 'Tidak';
    if (!rawBant.includes('tidak') && !rawBant.includes('belum')) {
      if (rawBant.includes('kip')) statusBantuan = 'KIP';
      else if (rawBant.includes('pip')) statusBantuan = 'PIP';
    }

    const rawKelas = colKelas >= 0 ? cellStr(row[colKelas]) : '';
    rows.push({
      id: generateRowId('sis'),
      nisn: rawNisn,
      namaSiswa,
      tanggalLahir: colTgl >= 0 ? parseExcelDate(row[colTgl]) : '',
      jenisKelamin,
      kelas: normalizeKelasForJenjang(rawKelas, jenjang),
      statusKeluarga,
      statusBantuan,
    });
  }

  return { rows, skippedInvalid };
}

// =============================================================================
// EXPORT HELPERS (XLSX & CSV)
// =============================================================================

export function exportRowsToExcel(
  fileName: string,
  sheetName: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const xlsxStyled =
    (XLSXStyle as unknown as { default?: typeof XLSXStyle }).default ?? XLSXStyle;
  const aoa: (string | number)[][] = [headers, ...rows];
  const ws = xlsxStyled.utils.aoa_to_sheet(aoa);

  const thinBorder = {
    top: { style: 'thin', color: { rgb: 'CBD5E1' } },
    bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
    left: { style: 'thin', color: { rgb: 'CBD5E1' } },
    right: { style: 'thin', color: { rgb: 'CBD5E1' } },
  };

  const headerBorder = {
    top: { style: 'thin', color: { rgb: '163A59' } },
    bottom: { style: 'medium', color: { rgb: '0D6EFD' } },
    left: { style: 'thin', color: { rgb: '2C6291' } },
    right: { style: 'thin', color: { rgb: '2C6291' } },
  };

  const isTextCodeHeader = (h: string): boolean => {
    const l = h.toLowerCase();
    return (
      l.includes('npsn') ||
      l.includes('nisn') ||
      l.includes('wa') ||
      l.includes('hp') ||
      l.includes('telp') ||
      l.includes('password') ||
      l.includes('pin') ||
      l.includes('kode') ||
      l.includes('tanggal') ||
      l.includes('tgl')
    );
  };

  const isCenteredHeader = (h: string): boolean => {
    const l = h.toLowerCase();
    return (
      l === 'no' ||
      l === 'jk' ||
      l.includes('npsn') ||
      l.includes('nisn') ||
      l.includes('satuan') ||
      l.includes('jenjang') ||
      l === 'kelas' ||
      l === 'status' ||
      l.includes('tanggal') ||
      l.includes('prioritas') ||
      l.includes('kondisi')
    );
  };

  // Hitung lebar kolom otomatis dari seluruh baris inputan + ruang tombol sortir pada header
  const colWidths = headers.map((h, colIdx) => {
    let maxLen = h.length + 5; // ruang tambahan agar teks header tidak tertutup panah sortir Excel
    for (let r = 0; r < rows.length; r++) {
      const raw = rows[r]?.[colIdx];
      if (raw === null || raw === undefined) continue;
      let displayLen = 0;
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        displayLen = raw.toLocaleString('id-ID').length + 2;
      } else {
        const str = String(raw);
        const longestLine = str
          .split(/\r?\n/)
          .reduce((acc, line) => Math.max(acc, line.length), 0);
        displayLen = longestLine + 3;
      }
      if (displayLen > maxLen) maxLen = displayLen;
    }
    return { wch: Math.min(62, Math.max(11, maxLen)) };
  });
  ws['!cols'] = colWidths;

  // Tinggi baris yang lega (header lebih tinggi, baris data rapi)
  ws['!rows'] = [
    { hpt: 28 },
    ...rows.map(() => ({ hpt: 21 })),
  ];

  // Pasang tombol sortir & filter otomatis (AutoFilter) pada seluruh kolom header
  if (headers.length > 0) {
    ws['!autofilter'] = {
      ref: xlsxStyled.utils.encode_range({
        s: { r: 0, c: 0 },
        e: { r: Math.max(0, rows.length), c: headers.length - 1 },
      }),
    };
  }

  // Styling header kolom
  for (let c = 0; c < headers.length; c++) {
    const addr = xlsxStyled.utils.encode_cell({ r: 0, c });
    const cell = ws[addr];
    if (!cell) continue;
    cell.s = {
      font: {
        name: 'Calibri',
        sz: 11,
        bold: true,
        color: { rgb: 'FFFFFF' },
      },
      fill: {
        patternType: 'solid',
        fgColor: { rgb: '1F4E78' },
      },
      alignment: {
        vertical: 'center',
        horizontal: isCenteredHeader(headers[c]) ? 'center' : 'left',
        wrapText: true,
      },
      border: headerBorder,
    };
  }

  // Styling seluruh sel data (zebra striping, format angka, format teks NPSN/NISN, hyperlink Drive)
  for (let r = 0; r < rows.length; r++) {
    const isEvenRow = r % 2 === 1;
    const rowFill = {
      patternType: 'solid' as const,
      fgColor: { rgb: isEvenRow ? 'F8FAFC' : 'FFFFFF' },
    };

    for (let c = 0; c < headers.length; c++) {
      const addr = xlsxStyled.utils.encode_cell({ r: r + 1, c });
      if (!ws[addr]) {
        ws[addr] = { t: 's', v: '' };
      }
      const cell = ws[addr];
      const rawVal = rows[r]?.[c];
      const textCodeCol = isTextCodeHeader(headers[c]);
      const centeredCol = isCenteredHeader(headers[c]);

      if (textCodeCol && rawVal !== null && rawVal !== undefined) {
        cell.t = 's';
        cell.v = String(rawVal);
      }

      const strVal = typeof cell.v === 'string' ? cell.v.trim() : '';
      const isHttpUrl = /^https?:\/\/\S+$/i.test(strVal);

      if (isHttpUrl) {
        cell.l = { Target: strVal, Tooltip: 'Klik untuk membuka tautan' };
        cell.s = {
          font: {
            name: 'Calibri',
            sz: 10,
            color: { rgb: '0D6EFD' },
            underline: true,
          },
          fill: rowFill,
          alignment: {
            vertical: 'center',
            horizontal: 'left',
            wrapText: false,
          },
          border: thinBorder,
        };
      } else if (typeof rawVal === 'number' && !textCodeCol) {
        cell.t = 'n';
        cell.s = {
          font: {
            name: 'Calibri',
            sz: 10,
            color: { rgb: '0F172A' },
          },
          fill: rowFill,
          alignment: {
            vertical: 'center',
            horizontal: 'right',
          },
          border: thinBorder,
          numFmt: '#,##0',
        };
      } else {
        cell.s = {
          font: {
            name: 'Calibri',
            sz: 10,
            color: { rgb: '0F172A' },
          },
          fill: rowFill,
          alignment: {
            vertical: 'center',
            horizontal: centeredCol ? 'center' : 'left',
            wrapText: true,
          },
          border: thinBorder,
          ...(textCodeCol ? { numFmt: '@' } : {}),
        };
      }
    }
  }

  const wb = xlsxStyled.utils.book_new();
  const safeSheetName = sheetName.replace(/[\\/?*[\]:]/g, '_').slice(0, 31) || 'Data';
  xlsxStyled.utils.book_append_sheet(wb, ws, safeSheetName);
  xlsxStyled.writeFile(wb, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
}

export function exportRowsToCsv(
  fileName: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csvContent = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join(
    '\r\n'
  );
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// =============================================================================
// DATABASE SATUAN PENDIDIKAN (POSTGRESQL + IN-MEMORY CACHE)
// =============================================================================

let cachedCloudMasterSchools: NormalizedMasterSchool[] | null = null;
let cachedIsCustomMaster = false;

export async function loadMasterSchoolsFromCloud(): Promise<{
  schools: NormalizedMasterSchool[];
  isCustom: boolean;
}> {
  try {
    const res = await apiFetch<{
      ok: boolean;
      schools: NormalizedMasterSchool[];
      isCustom: boolean;
    }>('/master-schools');

    if (res.isCustom && Array.isArray(res.schools) && res.schools.length > 0) {
      cachedCloudMasterSchools = res.schools;
      cachedIsCustomMaster = true;
      return { schools: res.schools, isCustom: true };
    }

    cachedCloudMasterSchools = null;
    cachedIsCustomMaster = false;
    return { schools: MASTER_SEKOLAH_NORMALIZED, isCustom: false };
  } catch {
    return {
      schools: cachedCloudMasterSchools || MASTER_SEKOLAH_NORMALIZED,
      isCustom: cachedIsCustomMaster,
    };
  }
}

export function isCustomMasterPatokanActive(): boolean {
  return cachedIsCustomMaster;
}

export function getActiveMasterSchools(): NormalizedMasterSchool[] {
  return cachedCloudMasterSchools && cachedCloudMasterSchools.length > 0
    ? cachedCloudMasterSchools
    : MASTER_SEKOLAH_NORMALIZED;
}

export function getActiveMasterSchoolByNpsn(npsn: string): NormalizedMasterSchool | null {
  const clean = npsn.replace(/\D/g, '');
  if (!clean) return null;
  const list = getActiveMasterSchools();
  return list.find((m) => m.npsn === clean) || null;
}

export async function saveCustomMasterSchools(
  incoming: NormalizedMasterSchool[],
  mode: 'replace' | 'merge'
): Promise<{ total: number; added: number; updated: number }> {
  const uid = getVerifiedUidOrNull();
  if (!uid) {
    throw new Error(
      'Silakan masuk dengan akun Google Admin terlebih dahulu untuk memperbarui Database Satuan Pendidikan.'
    );
  }

  const normalizedIncoming = incoming
    .map((row) => {
      const cleanNpsn = row.npsn.replace(/\D/g, '');
      if (!cleanNpsn) return null;
      return {
        npsn: cleanNpsn,
        namaSekolah: clampStr(row.namaSekolah, 200, `Sekolah ${cleanNpsn}`),
        jenjang: normalizeJenjang(row.jenjang),
        statusSekolah: normalizeStatusSekolah(row.statusSekolah),
        kabupatenKota: normalizeKabupatenResmi(row.kabupatenKota),
      };
    })
    .filter((r): r is NormalizedMasterSchool => r !== null);

  const res = await apiFetch<{
    ok: boolean;
    total: number;
    added: number;
    updated: number;
    schools: NormalizedMasterSchool[];
  }>('/master-schools', {
    method: 'POST',
    requireFirebaseAuth: true,
    body: { schools: normalizedIncoming, mode },
  });

  cachedCloudMasterSchools = res.schools;
  cachedIsCustomMaster = true;
  return { total: res.total, added: res.added, updated: res.updated };
}

export async function resetMasterSchoolsToDefault(): Promise<NormalizedMasterSchool[]> {
  const uid = getVerifiedUidOrNull();
  if (!uid) {
    throw new Error(
      'Silakan masuk dengan akun Google Admin terlebih dahulu untuk mereset Database Satuan Pendidikan.'
    );
  }

  await apiFetch('/master-schools', {
    method: 'DELETE',
    requireFirebaseAuth: true,
  });

  cachedCloudMasterSchools = null;
  cachedIsCustomMaster = false;
  return MASTER_SEKOLAH_NORMALIZED;
}

export function downloadMasterPatokanTemplate(): void {
  const headers = ['NPSN', 'Nama Sekolah', 'Satuan Pendidikan', 'Status', 'Kabupaten / Kota'];
  const sampleRows: (string | number)[][] = [
    ['40402614', 'SMAN 1 KENDARI', 'SMA', 'Negeri', 'Kota Kendari'],
    ['40402626', 'SMKN 1 KENDARI', 'SMK', 'Negeri', 'Kota Kendari'],
    ['40402642', 'SLBN 1 KENDARI', 'SLB', 'Negeri', 'Kota Kendari'],
  ];
  exportRowsToExcel('Template_Database_Satuan_Pendidikan_Sultra.xlsx', 'Satuan_Pendidikan', headers, sampleRows);
}

export function exportMasterPatokanExcel(rows: NormalizedMasterSchool[]): void {
  const headers = ['No', 'NPSN', 'Nama Sekolah', 'Satuan Pendidikan', 'Status', 'Kabupaten / Kota'];
  const data = rows.map((r, idx) => [
    idx + 1,
    r.npsn,
    r.namaSekolah,
    r.jenjang,
    r.statusSekolah,
    r.kabupatenKota,
  ]);
  exportRowsToExcel('Database_Satuan_Pendidikan_Sultra.xlsx', 'Satuan_Pendidikan', headers, data);
}

function inferJenjangFromText(rawJenjang: string, namaSekolah: string, sheetName: string): Jenjang | null {
  const sources = [rawJenjang, namaSekolah, sheetName].map((s) => (s || '').toUpperCase().trim());
  for (const s of sources) {
    if (!s) continue;
    if (/\b(SLB|SLBN|SLBS|SDLB|SMPLB|SMALB|SKH)\b/.test(s) || s.includes('SLB')) return 'SLB';
    if (/\b(SMK|SMKN|SMKS)\b/.test(s) || s.startsWith('SMK')) return 'SMK';
    if (/\b(SMA|SMAN|SMAS)\b/.test(s) || s.startsWith('SMA')) return 'SMA';
  }
  return null;
}

function inferStatusSekolah(rawStatus: string, namaSekolah: string): StatusSekolah {
  const st = (rawStatus || '').toUpperCase().trim();
  if (st.includes('SWASTA') || st === 'S') return 'Swasta';
  if (st.includes('NEGERI') || st === 'N') return 'Negeri';
  const nm = (namaSekolah || '').toUpperCase();
  if (/\b(SMAN|SMKN|SLBN|NEGERI)\b/.test(nm)) return 'Negeri';
  if (/\b(SMAS|SMKS|SLBS|SWASTA|YAYASAN|MUHAMMADIYAH|ISLAM|KRISTEN|KATOLIK)\b/.test(nm)) return 'Swasta';
  return 'Negeri';
}

export interface MasterPatokanParseResult {
  rows: NormalizedMasterSchool[];
  skipped: number;
  duplicatesRemoved: number;
  sheetNamesProcessed: string[];
  warnings: string[];
}

export async function parseMasterPatokanFile(file: File): Promise<MasterPatokanParseResult> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });

  const byNpsn = new Map<string, NormalizedMasterSchool>();
  let skipped = 0;
  let duplicatesRemoved = 0;
  const sheetNamesProcessed: string[] = [];
  const warnings: string[] = [];

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    if (!matrix || matrix.length === 0) continue;

    let headerIdx = -1;
    let colNpsn = -1;
    let colNama = -1;
    let colJenjang = -1;
    let colStatus = -1;
    let colKab = -1;

    const scanLimit = Math.min(20, matrix.length);
    for (let r = 0; r < scanLimit; r++) {
      const row = (matrix[r] || []).map((c) =>
        String(c ?? '')
          .toLowerCase()
          .replace(/[\r\n]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      );
      const foundNpsn = row.findIndex(
        (h) => h === 'npsn' || h.includes('npsn') || h === 'kode npsn'
      );
      if (foundNpsn >= 0) {
        headerIdx = r;
        colNpsn = foundNpsn;
        colNama = row.findIndex(
          (h, i) =>
            i !== foundNpsn &&
            (h.includes('nama sekolah') ||
              h.includes('satuan pendidikan') ||
              h === 'sekolah' ||
              h === 'nama')
        );
        colJenjang = row.findIndex(
          (h, i) =>
            i !== foundNpsn &&
            i !== colNama &&
            (h.includes('jenjang') ||
              h.includes('satuan pendidikan') ||
              h.includes('bentuk') ||
              h === 'bp' ||
              h === 'satuan' ||
              h === 'tingkat')
        );
        colStatus = row.findIndex((h) => h === 'status' || h.includes('status sekolah') || h.includes('negeri'));
        colKab = row.findIndex(
          (h) =>
            h.includes('kabupaten') ||
            h.includes('kab/kota') ||
            h.includes('kab.') ||
            h.includes('kota') ||
            h.includes('wilayah') ||
            h.includes('daerah')
        );
        break;
      }
    }

    if (headerIdx < 0 || colNpsn < 0) {
      continue;
    }

    sheetNamesProcessed.push(sheetName);
    let currentKabFallback = '';

    for (let r = headerIdx + 1; r < matrix.length; r++) {
      const row = matrix[r] || [];
      const rawNpsnCell = String(row[colNpsn] ?? '').trim();
      const cleanNpsn = rawNpsnCell.replace(/\.0+$/, '').replace(/\D/g, '');
      const rawNama = colNama >= 0 ? String(row[colNama] ?? '').trim() : '';
      const rawKab = colKab >= 0 ? String(row[colKab] ?? '').trim() : '';

      if (rawKab && !/^(total|jumlah|rekap)/i.test(rawKab)) {
        currentKabFallback = rawKab;
      }

      if (!cleanNpsn && !rawNama) continue;
      if (/^(total|jumlah|rekap)/i.test(rawNama) || /^(total|jumlah|rekap)/i.test(rawNpsnCell)) {
        continue;
      }
      if (cleanNpsn.length < 7 || cleanNpsn.length > 9) {
        skipped += 1;
        continue;
      }

      const rawJenjang = colJenjang >= 0 ? String(row[colJenjang] ?? '').trim() : '';
      const rawStatus = colStatus >= 0 ? String(row[colStatus] ?? '').trim() : '';
      const jenjang = inferJenjangFromText(rawJenjang, rawNama, sheetName) || 'SMA';
      const statusSekolah = inferStatusSekolah(rawStatus, rawNama);
      const kabSource = rawKab || currentKabFallback || 'Kota Kendari';
      const kabupatenKota = normalizeKabupatenResmi(kabSource);

      const existing = byNpsn.get(cleanNpsn);
      if (existing) {
        duplicatesRemoved += 1;
        if (!existing.namaSekolah && rawNama) {
          existing.namaSekolah = rawNama;
        }
        continue;
      }

      byNpsn.set(cleanNpsn, {
        npsn: cleanNpsn,
        namaSekolah: rawNama || `Sekolah ${cleanNpsn}`,
        jenjang,
        statusSekolah,
        kabupatenKota,
      });
    }
  }

  if (sheetNamesProcessed.length === 0) {
    warnings.push(
      'Tidak ditemukan kolom bertajuk "NPSN" pada sheet mana pun. Pastikan baris header memiliki kolom NPSN.'
    );
  }

  const rows = Array.from(byNpsn.values()).sort(
    (a, b) =>
      a.kabupatenKota.localeCompare(b.kabupatenKota, 'id') ||
      a.jenjang.localeCompare(b.jenjang, 'id') ||
      a.namaSekolah.localeCompare(b.namaSekolah, 'id')
  );

  return {
    rows,
    skipped,
    duplicatesRemoved,
    sheetNamesProcessed,
    warnings,
  };
}

// =============================================================================
// PORTAL MAINTENANCE MODE (POSTGRESQL SETTING)
// =============================================================================

export interface MaintenanceConfig {
  enabled: boolean;
  title: string;
  message: string;
  estimatedUntil: string;
  updatedAt: string;
}

export const DEFAULT_MAINTENANCE_CONFIG: MaintenanceConfig = {
  enabled: false,
  title: 'Sistem Sedang Dalam Pemeliharaan',
  message:
    'Penginputan dan pembaruan data oleh operator sekolah sedang ditutup sementara oleh Admin Dinas Pendidikan Provinsi Sulawesi Tenggara. Silakan coba kembali setelah pemeliharaan selesai.',
  estimatedUntil: '',
  updatedAt: '',
};

export function subscribeMaintenanceConfig(
  onChange: (config: MaintenanceConfig) => void
): () => void {
  let active = true;

  const fetchConfig = async () => {
    try {
      const res = await apiFetch<{ ok: boolean; config: MaintenanceConfig }>(
        '/settings/maintenance'
      );
      if (active && res.config) {
        onChange(res.config);
      }
    } catch {
      if (active) {
        onChange({ ...DEFAULT_MAINTENANCE_CONFIG });
      }
    }
  };

  void fetchConfig();
  const intervalId = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void fetchConfig();
    }
  }, 60_000);

  return () => {
    active = false;
    window.clearInterval(intervalId);
  };
}

export async function saveMaintenanceConfig(input: {
  enabled: boolean;
  title: string;
  message: string;
  estimatedUntil: string;
}): Promise<{ ok: boolean; error?: string; config?: MaintenanceConfig }> {
  if (!isCurrentUserAdmin()) {
    return {
      ok: false,
      error:
        'Silakan masuk dengan Sandi Admin Penuh atau akun Google Admin terlebih dahulu untuk mengubah status Mode Maintenance.',
    };
  }

  const title = (input.title || DEFAULT_MAINTENANCE_CONFIG.title).trim().slice(0, 120);
  const message = (input.message || DEFAULT_MAINTENANCE_CONFIG.message).trim().slice(0, 600);
  const estimatedUntil = (input.estimatedUntil || '').trim().slice(0, 120);

  if (!title) {
    return { ok: false, error: 'Judul pemberitahuan maintenance tidak boleh kosong.' };
  }
  if (!message) {
    return { ok: false, error: 'Pesan pemberitahuan maintenance tidak boleh kosong.' };
  }

  try {
    const res = await apiFetch<{ ok: boolean; config: MaintenanceConfig }>(
      '/settings/maintenance',
      {
        method: 'PUT',
        requireFirebaseAuth: true,
        body: {
          enabled: Boolean(input.enabled),
          title,
          message,
          estimatedUntil,
        },
      }
    );
    return { ok: true, config: res.config };
  } catch (err) {
    return { ok: false, error: formatWriteError(err) };
  }
}

// =============================================================================
// MODE PENARIKAN DATA (TUTUP PENGISIAN OPERATOR SAAT REKAP / CUT-OFF DINAS)
// =============================================================================

export interface DataPullModeConfig {
  enabled: boolean;
  title: string;
  message: string;
  estimatedUntil: string;
  updatedAt: string;
}

export const DEFAULT_DATA_PULL_MODE_CONFIG: DataPullModeConfig = {
  enabled: false,
  title: 'Mode Penarikan Data Sedang Berlangsung',
  message:
    'Pengisian dan pembaruan data oleh operator sekolah sedang ditutup sementara karena Dinas Pendidikan dan Kebudayaan Provinsi Sulawesi Tenggara sedang melakukan penarikan dan rekapitulasi data. Seluruh data yang sudah tersimpan tetap aman.',
  estimatedUntil: '',
  updatedAt: '',
};

export function subscribeDataPullModeConfig(
  onChange: (config: DataPullModeConfig) => void
): () => void {
  let active = true;

  const fetchConfig = async () => {
    try {
      const res = await apiFetch<{ ok: boolean; config: DataPullModeConfig }>(
        '/settings/data-pull-mode'
      );
      if (active && res.config) {
        onChange(res.config);
      }
    } catch {
      if (active) {
        onChange({ ...DEFAULT_DATA_PULL_MODE_CONFIG });
      }
    }
  };

  void fetchConfig();
  const intervalId = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void fetchConfig();
    }
  }, 60_000);

  return () => {
    active = false;
    window.clearInterval(intervalId);
  };
}

export async function saveDataPullModeConfig(input: {
  enabled: boolean;
  title: string;
  message: string;
  estimatedUntil: string;
}): Promise<{ ok: boolean; error?: string; config?: DataPullModeConfig }> {
  if (!isCurrentUserAdmin()) {
    return {
      ok: false,
      error:
        'Silakan masuk dengan Sandi Admin Penuh atau akun Google Admin terlebih dahulu untuk mengubah status Mode Penarikan Data.',
    };
  }

  const title = (input.title || DEFAULT_DATA_PULL_MODE_CONFIG.title).trim().slice(0, 120);
  const message = (input.message || DEFAULT_DATA_PULL_MODE_CONFIG.message).trim().slice(0, 600);
  const estimatedUntil = (input.estimatedUntil || '').trim().slice(0, 120);

  if (!title) {
    return { ok: false, error: 'Judul pemberitahuan Mode Penarikan Data tidak boleh kosong.' };
  }
  if (!message) {
    return { ok: false, error: 'Pesan pemberitahuan Mode Penarikan Data tidak boleh kosong.' };
  }

  try {
    const res = await apiFetch<{ ok: boolean; config: DataPullModeConfig }>(
      '/settings/data-pull-mode',
      {
        method: 'PUT',
        requireFirebaseAuth: true,
        body: {
          enabled: Boolean(input.enabled),
          title,
          message,
          estimatedUntil,
        },
      }
    );
    return { ok: true, config: res.config };
  } catch (err) {
    return { ok: false, error: formatWriteError(err) };
  }
}

// =============================================================================
// PENGUMUMAN RUNNING TEXT OPERATOR (DIKELOLA ADMIN DINAS — MULTI BARIS)
// =============================================================================

export interface AnnouncementItem {
  id: string;
  enabled: boolean;
  label: string;
  message: string;
}

export interface AnnouncementConfig {
  enabled: boolean;
  label: string;
  message: string;
  items: AnnouncementItem[];
  updatedAt: string;
}

const DEFAULT_ANNOUNCEMENT_MESSAGE =
  'Yth. Bapak/Ibu Operator Satuan Pendidikan, mohon maaf atas ketidaknyamanannya. Sehubungan dengan proses migrasi server demi peningkatan stabilitas sistem, terdapat beberapa tab data yang mungkin mengalami ketidaksinkronan. Mohon kesediaannya untuk memeriksa kembali seluruh hasil inputan di setiap tab (Identitas, Data Siswa, Gedung & Ruang, Peralatan, Usulan Kebutuhan, dan Ekstrakurikuler), melengkapi apabila ada data yang belum sesuai, lalu klik Simpan Data. Terima kasih atas perhatian dan kerja samanya.';

export const DEFAULT_ANNOUNCEMENT_CONFIG: AnnouncementConfig = {
  enabled: true,
  label: 'Pengumuman',
  message: DEFAULT_ANNOUNCEMENT_MESSAGE,
  items: [
    {
      id: 'ann_default_1',
      enabled: true,
      label: 'Pengumuman',
      message: DEFAULT_ANNOUNCEMENT_MESSAGE,
    },
  ],
  updatedAt: '',
};

export function normalizeAnnouncementConfig(
  raw?: Partial<AnnouncementConfig> | null
): AnnouncementConfig {
  if (!raw) {
    return {
      ...DEFAULT_ANNOUNCEMENT_CONFIG,
      items: DEFAULT_ANNOUNCEMENT_CONFIG.items.map((it) => ({ ...it })),
    };
  }
  const enabled =
    typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_ANNOUNCEMENT_CONFIG.enabled;
  const fallbackLabel = (raw.label || DEFAULT_ANNOUNCEMENT_CONFIG.label).trim().slice(0, 30);
  const fallbackMessage = (raw.message || '').trim().slice(0, 1000);
  const items: AnnouncementItem[] =
    Array.isArray(raw.items) && raw.items.length > 0
      ? raw.items.slice(0, 15).map((it, idx) => ({
          id: (it?.id || `ann_${idx + 1}`).toString().slice(0, 48),
          enabled: typeof it?.enabled === 'boolean' ? it.enabled : true,
          label: (it?.label || 'Pengumuman').toString().trim().slice(0, 30) || 'Pengumuman',
          message: (it?.message || '').toString().trim().slice(0, 1000),
        }))
      : fallbackMessage
        ? [
            {
              id: 'ann_default_1',
              enabled,
              label: fallbackLabel || 'Pengumuman',
              message: fallbackMessage,
            },
          ]
        : [];
  const firstActive = items.find((it) => it.enabled && it.message) || items[0];
  return {
    enabled,
    label: firstActive?.label || fallbackLabel || 'Pengumuman',
    message: firstActive?.message || fallbackMessage,
    items,
    updatedAt: String(raw.updatedAt || ''),
  };
}

export function getActiveAnnouncementItems(config: AnnouncementConfig): AnnouncementItem[] {
  if (!config?.enabled) return [];
  const normalized = normalizeAnnouncementConfig(config);
  return normalized.items.filter((it) => it.enabled && it.message.trim().length > 0);
}

export function subscribeAnnouncementConfig(
  onChange: (config: AnnouncementConfig) => void
): () => void {
  let active = true;

  const fetchConfig = async () => {
    try {
      const res = await apiFetch<{ ok: boolean; config: AnnouncementConfig }>(
        '/settings/announcement'
      );
      if (active && res.config) {
        onChange(normalizeAnnouncementConfig(res.config));
      }
    } catch {
      if (active) {
        onChange(normalizeAnnouncementConfig(DEFAULT_ANNOUNCEMENT_CONFIG));
      }
    }
  };

  void fetchConfig();
  const intervalId = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void fetchConfig();
    }
  }, 60_000);

  return () => {
    active = false;
    window.clearInterval(intervalId);
  };
}

export async function saveAnnouncementConfig(input: {
  enabled: boolean;
  items: AnnouncementItem[];
}): Promise<{ ok: boolean; error?: string; config?: AnnouncementConfig }> {
  if (!isCurrentUserAdmin()) {
    return {
      ok: false,
      error:
        'Silakan masuk dengan Sandi Admin Penuh atau akun Google Admin terlebih dahulu untuk mengubah pengumuman running text.',
    };
  }

  const cleanedItems: AnnouncementItem[] = (input.items || [])
    .slice(0, 15)
    .map((it, idx) => ({
      id: (it.id || `ann_${Date.now()}_${idx}`).trim().slice(0, 48),
      enabled: Boolean(it.enabled),
      label: (it.label || 'Pengumuman').trim().slice(0, 30) || 'Pengumuman',
      message: (it.message || '').trim().slice(0, 1000),
    }))
    .filter((it) => it.message.length > 0);

  if (input.enabled && cleanedItems.length === 0) {
    return {
      ok: false,
      error: 'Tambahkan minimal 1 baris teks pengumuman yang terisi sebelum mengaktifkan.',
    };
  }

  const firstActive = cleanedItems.find((it) => it.enabled) || cleanedItems[0];

  try {
    const res = await apiFetch<{ ok: boolean; config: AnnouncementConfig }>(
      '/settings/announcement',
      {
        method: 'PUT',
        requireFirebaseAuth: true,
        body: {
          enabled: Boolean(input.enabled),
          label: firstActive?.label || DEFAULT_ANNOUNCEMENT_CONFIG.label,
          message: firstActive?.message || '',
          items: cleanedItems,
        },
      }
    );
    return { ok: true, config: normalizeAnnouncementConfig(res.config) };
  } catch (err) {
    return { ok: false, error: formatWriteError(err) };
  }
}

// =============================================================================
// OPERATOR ONLINE / INPUTTING PRESENCE (POSTGRESQL MONITOR FOR ADMIN DINAS)
// =============================================================================

export type OperatorPresenceActivity = 'online' | 'inputting' | 'offline';

export interface OperatorPresenceRecord {
  npsn: string;
  namaSekolah: string;
  jenjang: Jenjang;
  kabupatenKota: string;
  activity: OperatorPresenceActivity;
  currentSection: string;
  sessionId: string;
  lastActiveMs: number;
}

export const OPERATOR_ONLINE_WINDOW_MS = 120_000;

let lastPresenceWriteKey = '';
let lastPresenceWriteMs = 0;

function getTabPresenceSessionId(): string {
  const key = 'portal_sultra_presence_sid_v1';
  try {
    const existing = sessionStorage.getItem(key);
    if (existing && /^[a-zA-Z0-9_-]{4,64}$/.test(existing)) {
      return existing;
    }
    const generated = `sid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(key, generated);
    return generated;
  } catch {
    return `sid_${Date.now().toString(36)}`;
  }
}

export async function reportOperatorPresence(params: {
  npsn: string;
  namaSekolah: string;
  jenjang: Jenjang;
  kabupatenKota: string;
  activity: OperatorPresenceActivity;
  currentSection: string;
}): Promise<void> {
  const cleanNpsn = (params.npsn || '').replace(/\D/g, '');
  if (!/^[0-9]{8}$/.test(cleanNpsn)) return;

  const nowMs = Date.now();
  const safeSection = (params.currentSection || '').trim().slice(0, 60);
  const dedupKey = `${cleanNpsn}|${params.activity}|${safeSection}`;
  if (
    params.activity !== 'offline' &&
    dedupKey === lastPresenceWriteKey &&
    nowMs - lastPresenceWriteMs < 20_000
  ) {
    return;
  }
  lastPresenceWriteKey = dedupKey;
  lastPresenceWriteMs = nowMs;

  try {
    await apiFetch('/presence', {
      method: 'POST',
      keepalive: params.activity === 'offline',
      body: {
        npsn: cleanNpsn,
        namaSekolah: (params.namaSekolah || '').trim().slice(0, 200),
        jenjang: params.jenjang,
        kabupatenKota: (params.kabupatenKota || '').trim().slice(0, 80),
        activity: params.activity,
        currentSection: safeSection,
        sessionId: getTabPresenceSessionId().slice(0, 64),
      },
    });
  } catch {
    // Kehadiran bersifat informasi non-kritis
  }
}

export async function fetchActiveOperatorPresence(): Promise<OperatorPresenceRecord[]> {
  const res = await apiFetch<{ ok: boolean; items: OperatorPresenceRecord[] }>('/presence/active');
  return Array.isArray(res.items) ? res.items : [];
}

let lastAdminPresenceWriteMs = 0;

export async function reportAdminPresence(online: boolean): Promise<void> {
  if (!isCurrentUserAdmin()) return;
  const nowMs = Date.now();
  if (online && nowMs - lastAdminPresenceWriteMs < 18_000) return;
  lastAdminPresenceWriteMs = online ? nowMs : 0;
  try {
    await apiFetch('/presence/admin', {
      method: 'POST',
      requireFirebaseAuth: true,
      keepalive: !online,
      body: { online },
    });
  } catch {
    // Kehadiran Admin bersifat informasi non-kritis
  }
}

export async function fetchAdminOnlineStatus(): Promise<{
  adminOnline: boolean;
  lastActiveMs: number | null;
}> {
  try {
    const res = await apiFetch<{
      ok: boolean;
      adminOnline: boolean;
      lastActiveMs: number | null;
    }>('/presence/admin-status');
    return {
      adminOnline: Boolean(res.adminOnline),
      lastActiveMs: typeof res.lastActiveMs === 'number' ? res.lastActiveMs : null,
    };
  } catch {
    return { adminOnline: false, lastActiveMs: null };
  }
}

export type DatabaseExportSheetKey =
  | 'ringkasan'
  | 'sekolah'
  | 'siswa'
  | 'gedung'
  | 'peralatan'
  | 'usulan'
  | 'ekskul'
  | 'master';

export interface DatabaseExportOptions {
  jenjang?: 'Semua' | Jenjang;
  kabupatenKota?: string;
  sheets?: DatabaseExportSheetKey[];
}

export async function downloadFullDatabaseExcel(
  options: DatabaseExportOptions = {}
): Promise<{ filename: string; sizeBytes: number }> {
  const activeAdminToken = getAdminAuthToken();
  const user = auth.currentUser;
  const hasGoogleAdmin = Boolean(user && isVerifiedAdminGoogleUser(user));

  if (!hasGoogleAdmin && !activeAdminToken) {
    throw new Error(
      user?.email
        ? `Akun Google aktif (${user.email}) bukan akun Admin Dinas. Silakan masuk menggunakan Sandi Admin / Sandi Presentasi atau akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}).`
        : 'Silakan masuk menggunakan Sandi Admin, Sandi Presentasi, atau akun Google Admin terlebih dahulu untuk mengekspor seluruh database ke Excel.'
    );
  }

  const headers: Record<string, string> = {};
  if (activeAdminToken) {
    headers['X-Admin-Token'] = activeAdminToken;
  }
  if (hasGoogleAdmin && user) {
    const idToken = await user.getIdToken();
    if (idToken) {
      headers['Authorization'] = `Bearer ${idToken}`;
    }
  }
  if (!headers['Authorization'] && activeAdminToken) {
    headers['Authorization'] = `Bearer ${activeAdminToken}`;
  }

  const params = new URLSearchParams();
  if (options.jenjang && options.jenjang !== 'Semua') {
    params.set('jenjang', options.jenjang);
  }
  if (options.kabupatenKota && options.kabupatenKota !== 'Semua') {
    params.set('kab', options.kabupatenKota);
  }
  if (options.sheets && options.sheets.length > 0) {
    params.set('sheets', options.sheets.join(','));
  }

  const qs = params.toString();
  const response = await fetch(`/api/export/database.xlsx${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    headers,
    cache: 'no-store',
  });

  if (!response.ok) {
    let errMsg = `Gagal mengekspor database ke Excel (HTTP ${response.status}).`;
    try {
      const data = (await response.json()) as { error?: string };
      if (data?.error) errMsg = data.error;
    } catch {
      // Abaikan jika bukan JSON
    }
    throw new Error(errMsg);
  }

  const blob = await response.blob();
  const contentDisp = response.headers.get('content-disposition') || '';
  const match = contentDisp.match(/filename="?([^"]+)"?/i);
  const filename =
    (match && match[1]) ||
    `Database_Pendidikan_Sultra_${new Date().toISOString().slice(0, 10)}.xlsx`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return { filename, sizeBytes: blob.size };
}





