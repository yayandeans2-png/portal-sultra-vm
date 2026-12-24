import { Router, type Request, type Response } from 'express';
import type pg from 'pg';
import * as XLSXStyle from 'xlsx-js-style';
import {
  ADMIN_EMAIL,
  createAdminToken,
  createOperatorToken,
  hashPasswordScrypt,
  resolveRequestAuth,
  verifyPasswordHash,
  verifyPlaintextTimingSafe,
  type AdminSessionRole,
} from './auth.ts';
import {
  DbNotConfiguredError,
  ensureDatabaseSchema,
  isDatabaseConfigured,
  isTransientConnectionError,
  withTransaction,
} from './db.ts';
import {
  computeRekapSiswa,
  createDefaultGedungRows,
  type EkstrakurikulerRow,
  type GedungRuangRow,
  type IdentitasSekolahData,
  type Jenjang,
  MASTER_SEKOLAH_NORMALIZED,
  normalizeKabupatenResmi,
  type NormalizedMasterSchool,
  type PeralatanRow,
  type PortalSchoolRecord,
  type RekapSiswaSummary,
  type SiswaIndividuRow,
  type StatusSekolah,
  type UsulanKebutuhanRow,
} from '../types/portal.ts';

export const portalApiRouter = Router();

const OPERATOR_ONLINE_WINDOW_MS = 120_000;

const DEFAULT_MAINTENANCE = {
  enabled: false,
  title: 'Sistem Sedang Dalam Pemeliharaan',
  message:
    'Penginputan dan pembaruan data oleh operator sekolah sedang ditutup sementara oleh Admin Dinas Pendidikan Provinsi Sulawesi Tenggara. Silakan coba kembali setelah pemeliharaan selesai.',
  estimatedUntil: '',
  updatedAt: '',
};

const DEFAULT_DATA_PULL_MODE = {
  enabled: false,
  title: 'Mode Penarikan Data Sedang Berlangsung',
  message:
    'Pengisian dan pembaruan data oleh operator sekolah sedang ditutup sementara karena Dinas Pendidikan dan Kebudayaan Provinsi Sulawesi Tenggara sedang melakukan penarikan dan rekapitulasi data. Seluruh data yang sudah tersimpan tetap aman.',
  estimatedUntil: '',
  updatedAt: '',
};

const DEFAULT_ANNOUNCEMENT_MESSAGE =
  'Yth. Bapak/Ibu Operator Satuan Pendidikan, mohon maaf atas ketidaknyamanannya. Sehubungan dengan proses migrasi server demi peningkatan stabilitas sistem, terdapat beberapa tab data yang mungkin mengalami ketidaksinkronan. Mohon kesediaannya untuk memeriksa kembali seluruh hasil inputan di setiap tab (Identitas, Data Siswa, Gedung & Ruang, Peralatan, Usulan Kebutuhan, dan Ekstrakurikuler), melengkapi apabila ada data yang belum sesuai, lalu klik Simpan Data. Terima kasih atas perhatian dan kerja samanya.';

interface AnnouncementRowPayload {
  id: string;
  enabled: boolean;
  label: string;
  message: string;
}

const DEFAULT_ANNOUNCEMENT = {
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
  ] as AnnouncementRowPayload[],
  updatedAt: '',
};

function sanitizeAnnouncementItems(
  rawItems: unknown,
  fallbackEnabled: boolean,
  fallbackLabel: string,
  fallbackMessage: string
): AnnouncementRowPayload[] {
  if (Array.isArray(rawItems)) {
    const cleaned = rawItems
      .slice(0, 15)
      .map((item, idx) => {
        const obj = (item || {}) as Partial<AnnouncementRowPayload>;
        return {
          id: clampStr(obj.id, 48, `ann_${idx + 1}`),
          enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
          label: clampStr(obj.label, 30, 'Pengumuman'),
          message: clampStr(obj.message, 1000, ''),
        };
      })
      .filter((it) => it.message.length > 0 || rawItems.length === 1);
    if (cleaned.length > 0) return cleaned;
  }
  return [
    {
      id: 'ann_default_1',
      enabled: fallbackEnabled,
      label: clampStr(fallbackLabel, 30, 'Pengumuman'),
      message: clampStr(fallbackMessage, 1000, DEFAULT_ANNOUNCEMENT_MESSAGE),
    },
  ];
}

// =============================================================================
// INPUT SANITIZERS
// =============================================================================

function cleanNpsn8(raw: unknown): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  return /^[0-9]{8}$/.test(digits) ? digits : '';
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : String(val ?? '').trim();
  const base = s || fallback;
  return base.length > maxLen ? base.slice(0, maxLen) : base;
}

function clampInt(val: unknown, minVal: number, maxVal: number): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return minVal;
  return Math.min(maxVal, Math.max(minVal, n));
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

function sanitizeKoordinat(raw: unknown): string {
  const val = clampStr(raw, 120);
  if (!val || val === '-' || /^\d{1,6}$/.test(val)) return '';
  return val;
}

function sanitizeIdentitas(ident: Partial<IdentitasSekolahData> | undefined, npsn: string) {
  const rawName = clampStr(ident?.namaSekolah, 200);
  const namaSekolah = rawName.length >= 2 ? rawName : `Sekolah ${npsn}`;
  const rawKab = normalizeKabupatenResmi(ident?.kabupatenKota || 'Kota Kendari');
  const kabupatenKota = clampStr(rawKab.length >= 3 ? rawKab : 'Kota Kendari', 80, 'Kota Kendari');

  return {
    jenjang: normalizeJenjang(ident?.jenjang),
    npsn,
    namaSekolah,
    statusSekolah: normalizeStatusSekolah(ident?.statusSekolah),
    statusKepemilikan: clampStr(ident?.statusKepemilikan, 120),
    kabupatenKota,
    namaKepalaSekolah: clampStr(ident?.namaKepalaSekolah, 160),
    skPendirian: clampStr(ident?.skPendirian, 120),
    tglSkPendirian: clampStr(ident?.tglSkPendirian, 40),
    skIzinOperasional: clampStr(ident?.skIzinOperasional, 120),
    tglSkIzinOperasional: clampStr(ident?.tglSkIzinOperasional, 40),
    sumberListrik: clampStr(ident?.sumberListrik, 80, 'PLN'),
    dayaListrikWatt: clampInt(ident?.dayaListrikWatt, 0, 5_000_000),
    layananInternet: ident?.layananInternet === 'Tidak Ada' ? 'Tidak Ada' : 'Ada',
    jenisKoneksi: clampStr(ident?.jenisKoneksi, 80),
    internetProvider: clampStr(ident?.internetProvider, 100),
    bandwidthInternet: clampStr(ident?.bandwidthInternet, 60),
    partisipasiBosp: ident?.partisipasiBosp === 'Tidak' ? 'Tidak' : 'Bersedia Menerima',
    alamatLengkap: clampStr(ident?.alamatLengkap, 400),
    koordinat: sanitizeKoordinat(ident?.koordinat),
  };
}

function sanitizeRekap(raw: Partial<RekapSiswaSummary> | undefined): RekapSiswaSummary {
  const pip = clampInt(raw?.kurangMampuPip, 0, 50_000);
  const kip = clampInt(raw?.kurangMampuKip, 0, 50_000);
  const belum = clampInt(raw?.kurangMampuBelum, 0, 50_000);
  const totalKurangMampu = clampInt(
    raw?.totalKurangMampu && raw.totalKurangMampu > 0 ? raw.totalKurangMampu : pip + kip + belum,
    0,
    50_000
  );
  const siswaL = clampInt((raw as { siswaL?: number; lakiLaki?: number })?.siswaL ?? (raw as { lakiLaki?: number })?.lakiLaki, 0, 50_000);
  const siswaP = clampInt((raw as { siswaP?: number; perempuan?: number })?.siswaP ?? (raw as { perempuan?: number })?.perempuan, 0, 50_000);
  const totalSiswa = clampInt(Math.max(Number(raw?.totalSiswa) || 0, totalKurangMampu), 0, 50_000);
  const siswaMampu = Math.max(0, totalSiswa - totalKurangMampu);
  const rawMampuPip = clampInt(raw?.mampuPip, 0, siswaMampu);
  const rawMampuKip = clampInt(raw?.mampuKip, 0, Math.max(0, siswaMampu - rawMampuPip));
  const hasExplicitSplit = raw?.mampuPip !== undefined || raw?.mampuKip !== undefined;
  const mampuBantuan = hasExplicitSplit
    ? Math.min(siswaMampu, rawMampuPip + rawMampuKip)
    : clampInt(raw?.mampuBantuan, 0, siswaMampu);
  const mampuPip = hasExplicitSplit ? rawMampuPip : 0;
  const mampuKip = hasExplicitSplit ? rawMampuKip : 0;
  const mampuTidak = Math.max(0, siswaMampu - mampuBantuan);
  return {
    totalSiswa,
    siswaL,
    siswaP,
    siswaMampu,
    mampuPip,
    mampuKip,
    mampuBantuan,
    mampuTidak,
    kurangMampuPip: pip,
    kurangMampuKip: kip,
    kurangMampuBelum: belum,
    totalKurangMampu,
  };
}

function sanitizeGedung(rows: unknown): GedungRuangRow[] {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length === 0) return createDefaultGedungRows();
  return list.slice(0, 150).map((g, idx) => {
    const item = (g || {}) as Partial<GedungRuangRow>;
    return {
      id: clampStr(item.id, 60, `gdg_${idx}`),
      jenisRuang: clampStr(item.jenisRuang, 120, 'Ruang Lainnya'),
      baik: clampInt(item.baik, 0, 10_000),
      rusakRingan: clampInt(item.rusakRingan, 0, 10_000),
      rusakSedang: clampInt(item.rusakSedang, 0, 10_000),
      rusakBerat: clampInt(item.rusakBerat, 0, 10_000),
      keterangan: clampStr(item.keterangan, 400),
      linkFotoGdrive: clampStr(item.linkFotoGdrive, 400),
    };
  });
}

function sanitizePeralatan(rows: unknown): PeralatanRow[] {
  const list = Array.isArray(rows) ? rows : [];
  return list
    .slice(0, 1000)
    .map((p, idx) => {
      const item = (p || {}) as Partial<PeralatanRow>;
      return {
        id: clampStr(item.id, 60, `alt_${idx}`),
        sumberTabel: clampStr(item.sumberTabel, 80, 'Peralatan Umum'),
        ruangInduk: clampStr(item.ruangInduk, 120),
        kelompokKeahlian: clampStr(item.kelompokKeahlian, 120),
        namaPeralatan: clampStr(item.namaPeralatan, 160),
        baik: clampInt(item.baik, 0, 100_000),
        rusakSedang: clampInt(item.rusakSedang, 0, 100_000),
        rusakBerat: clampInt(item.rusakBerat, 0, 100_000),
        keterangan: clampStr(item.keterangan, 400),
      };
    })
    .filter((p) => p.namaPeralatan !== '' || p.ruangInduk !== '');
}

function sanitizeUsulan(rows: unknown): UsulanKebutuhanRow[] {
  const list = Array.isArray(rows) ? rows : [];
  return list
    .slice(0, 1000)
    .map((u, idx) => {
      const item = (u || {}) as Partial<UsulanKebutuhanRow>;
      return {
        id: clampStr(item.id, 60, `usl_${idx}`),
        kelompok: clampStr(item.kelompok, 80, 'Peralatan'),
        ruangPenggunaan: clampStr(item.ruangPenggunaan, 120),
        namaBarang: clampStr(item.namaBarang, 180),
        spesifikasi: clampStr(item.spesifikasi, 300),
        butuh: clampInt(item.butuh, 0, 100_000),
        tersedia: clampInt(item.tersedia, 0, 100_000),
        prioritas: (
          item.prioritas === 'Tinggi' || item.prioritas === 'Rendah' ? item.prioritas : 'Sedang'
        ) as UsulanKebutuhanRow['prioritas'],
        alasan: clampStr(item.alasan, 400),
      };
    })
    .filter((u) => u.namaBarang !== '' || u.ruangPenggunaan !== '');
}

function sanitizeEkskul(rows: unknown): EkstrakurikulerRow[] {
  const list = Array.isArray(rows) ? rows : [];
  return list
    .slice(0, 300)
    .map((e, idx) => {
      const item = (e || {}) as Partial<EkstrakurikulerRow>;
      return {
        id: clampStr(item.id, 60, `eks_${idx}`),
        namaEkskul: clampStr(item.namaEkskul, 140),
        sarprasTersedia: clampStr(item.sarprasTersedia, 200),
        jumlahAda: clampInt(item.jumlahAda, 0, 100_000),
        kondisi: (item.kondisi || '') as EkstrakurikulerRow['kondisi'],
        kebutuhanBelumTerpenuhi: clampStr(item.kebutuhanBelumTerpenuhi, 200),
        jumlahButuh: clampInt(item.jumlahButuh, 0, 100_000),
        tindakLanjut: (item.tindakLanjut || '') as EkstrakurikulerRow['tindakLanjut'],
      };
    })
    .filter((e) => e.namaEkskul !== '');
}

function sanitizeStudents(rows: unknown): SiswaIndividuRow[] {
  const list = Array.isArray(rows) ? rows : [];
  const usedIds = new Set<string>();
  return list.slice(0, 20_000).map((s, idx) => {
    const item = (s || {}) as Partial<SiswaIndividuRow>;
    const cleanedNisn = String(item.nisn ?? '')
      .trim()
      .replace(/^['"`]+/, '')
      .replace(/\.0+$/, '')
      .trim();
    let rowId = clampStr(item.id, 70, `sis_${idx}`);
    if (usedIds.has(rowId)) {
      rowId = `${rowId.slice(0, 58)}_${idx}`;
    }
    usedIds.add(rowId);
    return {
      id: rowId,
      nisn: clampStr(cleanedNisn, 30, `NISN-${idx + 1}`),
      namaSiswa: clampStr(item.namaSiswa, 140, 'Siswa'),
      tanggalLahir: clampStr(item.tanggalLahir, 30),
      jenisKelamin: item.jenisKelamin === 'P' ? 'P' : 'L',
      kelas: clampStr(item.kelas, 40, 'X'),
      statusKeluarga: item.statusKeluarga === 'Kurang Mampu' ? 'Kurang Mampu' : 'Mampu',
      statusBantuan:
        item.statusBantuan === 'PIP' || item.statusBantuan === 'KIP' ? item.statusBantuan : 'Tidak',
    };
  });
}

function mapDbRowToPortalRecord(
  row: Record<string, unknown>,
  options: { includePrivate: boolean; siswa?: SiswaIndividuRow[] }
): PortalSchoolRecord {
  const npsn = String(row.npsn || '');
  const identRaw = (row.identitas || {}) as Partial<IdentitasSekolahData>;
  const identitas: IdentitasSekolahData = {
    jenjang: normalizeJenjang(identRaw.jenjang),
    npsn,
    namaSekolah: clampStr(identRaw.namaSekolah, 200, `Sekolah ${npsn}`),
    statusSekolah: normalizeStatusSekolah(identRaw.statusSekolah),
    statusKepemilikan: clampStr(identRaw.statusKepemilikan, 120),
    kabupatenKota: normalizeKabupatenResmi(String(identRaw.kabupatenKota || 'Kota Kendari')),
    namaKepalaSekolah: clampStr(identRaw.namaKepalaSekolah, 160),
    skPendirian: clampStr(identRaw.skPendirian, 120),
    tglSkPendirian: clampStr(identRaw.tglSkPendirian, 40),
    skIzinOperasional: clampStr(identRaw.skIzinOperasional, 120),
    tglSkIzinOperasional: clampStr(identRaw.tglSkIzinOperasional, 40),
    sumberListrik: clampStr(identRaw.sumberListrik, 80, 'PLN'),
    dayaListrikWatt: clampInt(identRaw.dayaListrikWatt, 0, 5_000_000),
    layananInternet: identRaw.layananInternet === 'Tidak Ada' ? 'Tidak Ada' : 'Ada',
    jenisKoneksi: clampStr(identRaw.jenisKoneksi, 80),
    internetProvider: clampStr(identRaw.internetProvider, 100),
    bandwidthInternet: clampStr(identRaw.bandwidthInternet, 60),
    partisipasiBosp: identRaw.partisipasiBosp === 'Tidak' ? 'Tidak' : 'Bersedia Menerima',
    alamatLengkap: clampStr(identRaw.alamatLengkap, 400),
    koordinat: sanitizeKoordinat(identRaw.koordinat),
    namaOperator: options.includePrivate ? clampStr(row.nama_operator, 140) : '',
    noWaOperator: options.includePrivate ? clampStr(row.wa_operator, 40) : '',
  };

  const studentCount = Number(row.student_count || 0);
  const createdAt =
    row.created_at instanceof Date
      ? row.created_at.toISOString()
      : String(row.created_at || new Date().toISOString());
  const updatedAt =
    row.updated_at instanceof Date
      ? row.updated_at.toISOString()
      : String(row.updated_at || new Date().toISOString());

  return {
    npsn,
    ownerId: typeof row.owner_id === 'string' ? row.owner_id : undefined,
    identitas,
    siswa: options.siswa || [],
    rekapSiswa: sanitizeRekap(row.rekap_siswa as Partial<RekapSiswaSummary>),
    gedung: Array.isArray(row.gedung) ? (row.gedung as GedungRuangRow[]) : createDefaultGedungRows(),
    peralatan: Array.isArray(row.peralatan) ? (row.peralatan as PeralatanRow[]) : [],
    usulan: Array.isArray(row.usulan) ? (row.usulan as UsulanKebutuhanRow[]) : [],
    ekskul: Array.isArray(row.ekskul) ? (row.ekskul as EkstrakurikulerRow[]) : [],
    passwordEnabled: Boolean(row.password_enabled),
    studentChunkCount: studentCount > 0 ? Math.max(1, Math.ceil(studentCount / 200)) : 0,
    createdAt,
    updatedAt,
  };
}

async function replaceSchoolStudentsTx(
  client: pg.PoolClient,
  npsn: string,
  students: SiswaIndividuRow[]
): Promise<void> {
  await client.query('DELETE FROM portal_students WHERE npsn = $1', [npsn]);
  if (students.length === 0) return;

  // Bulk insert via unnest in chunks of 2000 rows (1 parameterized query per chunk)
  const batchSize = 2000;
  for (let start = 0; start < students.length; start += batchSize) {
    const slice = students.slice(start, start + batchSize);
    const ids: string[] = [];
    const indices: number[] = [];
    const nisns: string[] = [];
    const names: string[] = [];
    const dobs: string[] = [];
    const genders: string[] = [];
    const classes: string[] = [];
    const families: string[] = [];
    const aids: string[] = [];

    slice.forEach((s, offset) => {
      ids.push(s.id);
      indices.push(start + offset);
      nisns.push(s.nisn);
      names.push(s.namaSiswa);
      dobs.push(s.tanggalLahir);
      genders.push(s.jenisKelamin);
      classes.push(s.kelas);
      families.push(s.statusKeluarga);
      aids.push(s.statusBantuan);
    });

    await client.query(
      `INSERT INTO portal_students (
        npsn, id, row_index, nisn, nama_siswa, tanggal_lahir,
        jenis_kelamin, kelas, status_keluarga, status_bantuan
      )
      SELECT $1, * FROM unnest(
        $2::varchar[], $3::int[], $4::varchar[], $5::varchar[], $6::varchar[],
        $7::varchar[], $8::varchar[], $9::varchar[], $10::varchar[]
      )`,
      [npsn, ids, indices, nisns, names, dobs, genders, classes, families, aids]
    );
  }
}

async function fetchStudentsForNpsn(pool: pg.Pool, npsn: string): Promise<SiswaIndividuRow[]> {
  const res = await pool.query(
    `SELECT id, nisn, nama_siswa, tanggal_lahir, jenis_kelamin, kelas, status_keluarga, status_bantuan
     FROM portal_students
     WHERE npsn = $1
     ORDER BY row_index ASC`,
    [npsn]
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    nisn: String(r.nisn),
    namaSiswa: String(r.nama_siswa),
    tanggalLahir: String(r.tanggal_lahir || ''),
    jenisKelamin: r.jenis_kelamin === 'P' ? 'P' : 'L',
    kelas: String(r.kelas || 'X'),
    statusKeluarga: r.status_keluarga === 'Kurang Mampu' ? 'Kurang Mampu' : 'Mampu',
    statusBantuan:
      r.status_bantuan === 'PIP' || r.status_bantuan === 'KIP' ? r.status_bantuan : 'Tidak',
  }));
}

function handleApiError(res: Response, err: unknown, fallbackMsg: string): void {
  if (err instanceof DbNotConfiguredError) {
    res.status(503).json({ ok: false, code: 'DB_NOT_CONFIGURED', error: err.message });
    return;
  }
  if (isTransientConnectionError(err)) {
    console.error('[API Pool Busy]', fallbackMsg, err instanceof Error ? err.message : err);
    res.status(503).json({
      ok: false,
      code: 'DB_BUSY',
      error: 'Server database sedang padat sesaat. Silakan coba ulang beberapa detik lagi.',
    });
    return;
  }
  console.error('[API Error]', fallbackMsg, err);
  res.status(500).json({ ok: false, error: fallbackMsg });
}

// =============================================================================
// IN-MEMORY SINGLEFLIGHT TTL CACHE (MENGHEMAT KONEKSI DB SAAT TRAFFIC TINGGI)
// =============================================================================

interface TtlCache<T> {
  get: (fetcher: () => Promise<T>, options?: { fallbackOnTransientError?: T }) => Promise<T>;
  set: (value: T) => void;
  updateIfWarm: (updater: (current: T) => T) => void;
  invalidate: () => void;
}

function createTtlCache<T>(ttlMs: number): TtlCache<T> {
  let hasValue = false;
  let value: T | undefined;
  let expiresAt = 0;
  let inFlight: Promise<T> | null = null;

  return {
    async get(fetcher, options) {
      const now = Date.now();
      if (hasValue && now < expiresAt) {
        return value as T;
      }
      if (inFlight) {
        return inFlight;
      }
      inFlight = fetcher()
        .then((fresh) => {
          value = fresh;
          hasValue = true;
          expiresAt = Date.now() + ttlMs;
          return fresh;
        })
        .catch((err) => {
          if (isTransientConnectionError(err)) {
            if (hasValue) {
              // Gunakan data terakhir yang masih valid sesaat agar klien tidak gagal saat DB padat
              expiresAt = Date.now() + Math.min(ttlMs, 3_000);
              return value as T;
            }
            if (options && 'fallbackOnTransientError' in options) {
              return options.fallbackOnTransientError as T;
            }
          }
          throw err;
        })
        .finally(() => {
          inFlight = null;
        });
      return inFlight;
    },
    set(nextVal) {
      value = nextVal;
      hasValue = true;
      expiresAt = Date.now() + ttlMs;
    },
    updateIfWarm(updater) {
      if (hasValue && Date.now() < expiresAt) {
        value = updater(value as T);
      }
    },
    invalidate() {
      expiresAt = 0;
    },
  };
}

const schoolsListCache = createTtlCache<PortalSchoolRecord[]>(300_000);
const masterSchoolsCache = createTtlCache<{
  schools: NormalizedMasterSchool[];
  isCustom: boolean;
}>(900_000);
const maintenanceCache = createTtlCache<{
  enabled: boolean;
  title: string;
  message: string;
  estimatedUntil: string;
  updatedAt: string;
}>(180_000);
const dataPullModeCache = createTtlCache<{
  enabled: boolean;
  title: string;
  message: string;
  estimatedUntil: string;
  updatedAt: string;
}>(180_000);
const announcementCache = createTtlCache<{
  enabled: boolean;
  label: string;
  message: string;
  items: AnnouncementRowPayload[];
  updatedAt: string;
}>(180_000);
const adminPresenceCache = createTtlCache<{
  online: boolean;
  lastActiveMs: number | null;
}>(15_000);
const activePresenceCache = createTtlCache<
  Array<{
    npsn: string;
    namaSekolah: string;
    jenjang: Jenjang;
    kabupatenKota: string;
    activity: 'online' | 'inputting';
    currentSection: string;
    sessionId: string;
    lastActiveMs: number;
  }>
>(10_000);

// =============================================================================
// HEALTH
// =============================================================================

portalApiRouter.get('/health', (_req: Request, res: Response) => {
  res.json({ ok: true, dbConfigured: isDatabaseConfigured() });
});

// =============================================================================
// ADMIN & PRESENTATION PASSWORD AUTH (TANPA AKUN GOOGLE)
// =============================================================================

const ADMIN_CREDENTIALS_SETTING_KEY = 'admin_credentials_v1';
const ADMIN_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const ADMIN_LOGIN_MAX_ATTEMPTS = 10;

interface StoredAdminCredentials {
  adminHash?: string;
  presentationHash?: string;
  updatedAt?: string;
  updatedBy?: string;
}

const adminLoginAttempts = new Map<string, { count: number; resetAt: number }>();

function getClientRateKey(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  const raw = Array.isArray(xff) ? xff[0] : typeof xff === 'string' ? xff.split(',')[0] : req.ip;
  return (raw || 'unknown').trim().slice(0, 64);
}

function checkAdminLoginRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = adminLoginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= ADMIN_LOGIN_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordAdminLoginFailure(key: string): void {
  const now = Date.now();
  const entry = adminLoginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    adminLoginAttempts.set(key, { count: 1, resetAt: now + ADMIN_LOGIN_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearAdminLoginFailures(key: string): void {
  adminLoginAttempts.delete(key);
}

async function loadStoredAdminCredentials(
  queryable: Pick<pg.Pool, 'query'>
): Promise<StoredAdminCredentials> {
  const res = await queryable.query(
    'SELECT value FROM portal_settings WHERE key = $1',
    [ADMIN_CREDENTIALS_SETTING_KEY]
  );
  if (res.rows.length === 0 || !res.rows[0]?.value || typeof res.rows[0].value !== 'object') {
    return {};
  }
  const val = res.rows[0].value as Record<string, unknown>;
  return {
    adminHash: typeof val.adminHash === 'string' && val.adminHash.trim() ? val.adminHash.trim() : undefined,
    presentationHash:
      typeof val.presentationHash === 'string' && val.presentationHash.trim()
        ? val.presentationHash.trim()
        : undefined,
    updatedAt: typeof val.updatedAt === 'string' ? val.updatedAt : undefined,
    updatedBy: typeof val.updatedBy === 'string' ? val.updatedBy : undefined,
  };
}

function getEnvAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

function getEnvPresentationPassword(): string {
  return (process.env.PRESENTATION_PASSWORD || '').trim();
}

portalApiRouter.get('/admin/auth/status', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    const envAdmin = getEnvAdminPassword();
    const envPres = getEnvPresentationPassword();
    let stored: StoredAdminCredentials = {};
    if (isDatabaseConfigured()) {
      const pool = await ensureDatabaseSchema();
      stored = await loadStoredAdminCredentials(pool);
    }
    const adminPasswordConfigured = Boolean(envAdmin || stored.adminHash);
    const presentationPasswordConfigured = Boolean(envPres || stored.presentationHash);

    res.json({
      ok: true,
      adminPasswordConfigured,
      presentationPasswordConfigured,
      requiresInitialSetup: !adminPasswordConfigured,
      envManagedAdmin: Boolean(envAdmin),
      envManagedPresentation: Boolean(envPres),
      updatedAt: stored.updatedAt || null,
      session: authCtx.adminRole
        ? {
            role: authCtx.adminRole,
            label: authCtx.actorName,
            source: authCtx.firebaseUser?.isAdmin ? 'google' : 'password',
          }
        : null,
    });
  } catch (err) {
    handleApiError(res, err, 'Gagal memuat status autentikasi Admin.');
  }
});

// Pengaturan awal satu kali (first-run bootstrap) jika ADMIN_PASSWORD belum disetel di .env maupun DB
portalApiRouter.post('/admin/auth/setup', async (req: Request, res: Response) => {
  try {
    if (getEnvAdminPassword()) {
      res.status(409).json({
        ok: false,
        error: 'Sandi Admin sudah dikelola melalui environment server. Silakan langsung login.',
      });
      return;
    }

    const adminPassword =
      typeof req.body?.adminPassword === 'string' ? req.body.adminPassword.trim() : '';
    const presentationPassword =
      typeof req.body?.presentationPassword === 'string'
        ? req.body.presentationPassword.trim()
        : '';

    if (adminPassword.length < 6) {
      res.status(400).json({
        ok: false,
        error: 'Sandi Admin Penuh minimal 6 karakter.',
      });
      return;
    }
    if (presentationPassword && presentationPassword.length < 6) {
      res.status(400).json({
        ok: false,
        error: 'Sandi Presentasi (Baca Saja) minimal 6 karakter.',
      });
      return;
    }
    if (presentationPassword && adminPassword === presentationPassword) {
      res.status(400).json({
        ok: false,
        error: 'Sandi Presentasi harus berbeda dengan Sandi Admin Penuh.',
      });
      return;
    }

    const adminHash = hashPasswordScrypt(adminPassword);
    const presentationHash = presentationPassword ? hashPasswordScrypt(presentationPassword) : undefined;
    const nowIso = new Date().toISOString();

    const claimed = await withTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(84291042)');
      const existing = await loadStoredAdminCredentials(client);
      if (existing.adminHash) {
        return false;
      }
      const nextPayload: StoredAdminCredentials = {
        adminHash,
        ...(presentationHash ? { presentationHash } : {}),
        updatedAt: nowIso,
        updatedBy: 'initial_setup',
      };
      await client.query(
        `INSERT INTO portal_settings (key, value, updated_by, updated_at)
         VALUES ($1, $2::jsonb, $3, NOW())
         ON CONFLICT (key) DO UPDATE SET
           value = EXCLUDED.value,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()`,
        [ADMIN_CREDENTIALS_SETTING_KEY, JSON.stringify(nextPayload), 'initial_setup']
      );
      return true;
    });

    if (!claimed) {
      res.status(409).json({
        ok: false,
        error: 'Sandi Admin sudah diatur sebelumnya. Silakan masuk menggunakan sandi yang berlaku.',
      });
      return;
    }

    const token = createAdminToken('admin', 'Admin Dinas');
    res.json({
      ok: true,
      role: 'admin' as AdminSessionRole,
      label: 'Admin Dinas',
      token,
      message: presentationHash
        ? 'Sandi Admin Penuh & Sandi Presentasi berhasil diatur.'
        : 'Sandi Admin Penuh berhasil diatur.',
    });
  } catch (err) {
    handleApiError(res, err, 'Gagal menyimpan pengaturan awal Sandi Admin.');
  }
});

portalApiRouter.post('/admin/auth/login', async (req: Request, res: Response) => {
  try {
    const rateKey = getClientRateKey(req);
    const limit = checkAdminLoginRateLimit(rateKey);
    if (!limit.allowed) {
      res.status(429).json({
        ok: false,
        error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${Math.ceil(limit.retryAfterSec / 60)} menit.`,
      });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    const requestedMode =
      req.body?.mode === 'admin' || req.body?.mode === 'viewer'
        ? (req.body.mode as AdminSessionRole)
        : null;

    if (!password) {
      res.status(400).json({ ok: false, error: 'Masukkan sandi terlebih dahulu.' });
      return;
    }

    const envAdmin = getEnvAdminPassword();
    const envPres = getEnvPresentationPassword();
    const pool = await ensureDatabaseSchema();
    const stored = await loadStoredAdminCredentials(pool);

    const hasAdminCred = Boolean(envAdmin || stored.adminHash);
    const hasPresCred = Boolean(envPres || stored.presentationHash);

    if (!hasAdminCred && !hasPresCred) {
      res.status(400).json({
        ok: false,
        code: 'SETUP_REQUIRED',
        error: 'Sandi Admin belum diatur. Silakan buat Sandi Admin terlebih dahulu.',
      });
      return;
    }

    const matchesAdmin = envAdmin
      ? verifyPlaintextTimingSafe(password, envAdmin)
      : stored.adminHash
        ? verifyPasswordHash(password, stored.adminHash)
        : false;

    const matchesPresentation = envPres
      ? verifyPlaintextTimingSafe(password, envPres)
      : stored.presentationHash
        ? verifyPasswordHash(password, stored.presentationHash)
        : false;

    let resolvedRole: AdminSessionRole | null = null;
    if (requestedMode === 'admin') {
      if (matchesAdmin) resolvedRole = 'admin';
    } else if (requestedMode === 'viewer') {
      if (matchesPresentation) resolvedRole = 'viewer';
    } else {
      if (matchesAdmin) resolvedRole = 'admin';
      else if (matchesPresentation) resolvedRole = 'viewer';
    }

    if (!resolvedRole) {
      recordAdminLoginFailure(rateKey);
      res.status(401).json({
        ok: false,
        error:
          requestedMode === 'viewer'
            ? hasPresCred
              ? 'Sandi Presentasi tidak sesuai.'
              : 'Sandi Presentasi (Baca Saja) belum diatur oleh Admin.'
            : 'Sandi tidak sesuai. Periksa kembali sandi yang Anda masukkan.',
      });
      return;
    }

    clearAdminLoginFailures(rateKey);
    const label = resolvedRole === 'admin' ? 'Admin Dinas' : 'Mode Presentasi';
    const token = createAdminToken(resolvedRole, label);

    res.json({
      ok: true,
      role: resolvedRole,
      label,
      token,
      message:
        resolvedRole === 'admin'
          ? 'Berhasil masuk sebagai Admin Dinas (Akses Penuh).'
          : 'Berhasil masuk Mode Presentasi / Pimpinan (Baca Saja).',
    });
  } catch (err) {
    handleApiError(res, err, 'Gagal memverifikasi sandi Admin.');
  }
});

// Ubah / Atur Sandi Admin Penuh & Sandi Presentasi (Khusus Admin Penuh)
portalApiRouter.post('/admin/auth/credentials', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin) {
      res.status(403).json({
        ok: false,
        error: 'Hanya Admin Penuh yang dapat mengubah Sandi Admin atau Sandi Presentasi.',
      });
      return;
    }

    const nextAdminPass =
      typeof req.body?.adminPassword === 'string' ? req.body.adminPassword.trim() : '';
    const nextPresPass =
      typeof req.body?.presentationPassword === 'string'
        ? req.body.presentationPassword.trim()
        : '';
    const clearPresentation = Boolean(req.body?.clearPresentation);

    if (!nextAdminPass && !nextPresPass && !clearPresentation) {
      res.status(400).json({
        ok: false,
        error: 'Isi minimal satu sandi baru (Sandi Admin Penuh atau Sandi Presentasi).',
      });
      return;
    }

    if (nextAdminPass && getEnvAdminPassword()) {
      res.status(400).json({
        ok: false,
        error: 'Sandi Admin sedang dikunci oleh environment server (ADMIN_PASSWORD). Ubah dari konfigurasi .env server.',
      });
      return;
    }
    if ((nextPresPass || clearPresentation) && getEnvPresentationPassword()) {
      res.status(400).json({
        ok: false,
        error: 'Sandi Presentasi sedang dikunci oleh environment server (PRESENTATION_PASSWORD). Ubah dari konfigurasi .env server.',
      });
      return;
    }

    if (nextAdminPass && nextAdminPass.length < 6) {
      res.status(400).json({ ok: false, error: 'Sandi Admin Penuh minimal 6 karakter.' });
      return;
    }
    if (nextPresPass && nextPresPass.length < 6) {
      res.status(400).json({ ok: false, error: 'Sandi Presentasi minimal 6 karakter.' });
      return;
    }
    if (nextAdminPass && nextPresPass && nextAdminPass === nextPresPass) {
      res.status(400).json({
        ok: false,
        error: 'Sandi Presentasi harus berbeda dengan Sandi Admin Penuh.',
      });
      return;
    }

    const pool = await ensureDatabaseSchema();
    const existing = await loadStoredAdminCredentials(pool);

    // Pastikan sandi presentasi baru tidak sama dengan sandi admin yang aktif, dan sebaliknya
    if (nextPresPass) {
      const envAdmin = getEnvAdminPassword();
      const sameAsAdmin = envAdmin
        ? verifyPlaintextTimingSafe(nextPresPass, envAdmin)
        : !nextAdminPass && existing.adminHash
          ? verifyPasswordHash(nextPresPass, existing.adminHash)
          : false;
      if (sameAsAdmin) {
        res.status(400).json({
          ok: false,
          error: 'Sandi Presentasi tidak boleh sama dengan Sandi Admin Penuh.',
        });
        return;
      }
    }
    if (nextAdminPass && !nextPresPass && !clearPresentation) {
      const envPres = getEnvPresentationPassword();
      const sameAsPres = envPres
        ? verifyPlaintextTimingSafe(nextAdminPass, envPres)
        : existing.presentationHash
          ? verifyPasswordHash(nextAdminPass, existing.presentationHash)
          : false;
      if (sameAsPres) {
        res.status(400).json({
          ok: false,
          error: 'Sandi Admin Penuh tidak boleh sama dengan Sandi Presentasi yang sedang aktif.',
        });
        return;
      }
    }

    const nextPayload: StoredAdminCredentials = {
      adminHash: nextAdminPass ? hashPasswordScrypt(nextAdminPass) : existing.adminHash,
      presentationHash: clearPresentation
        ? undefined
        : nextPresPass
          ? hashPasswordScrypt(nextPresPass)
          : existing.presentationHash,
      updatedAt: new Date().toISOString(),
      updatedBy: authCtx.actorId,
    };

    await pool.query(
      `INSERT INTO portal_settings (key, value, updated_by, updated_at)
       VALUES ($1, $2::jsonb, $3, NOW())
       ON CONFLICT (key) DO UPDATE SET
         value = EXCLUDED.value,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [ADMIN_CREDENTIALS_SETTING_KEY, JSON.stringify(nextPayload), authCtx.actorId]
    );

    res.json({
      ok: true,
      adminPasswordConfigured: Boolean(getEnvAdminPassword() || nextPayload.adminHash),
      presentationPasswordConfigured: Boolean(
        getEnvPresentationPassword() || nextPayload.presentationHash
      ),
      message: 'Pengaturan sandi akses Admin & Presentasi berhasil diperbarui.',
    });
  } catch (err) {
    handleApiError(res, err, 'Gagal memperbarui sandi akses Admin.');
  }
});

// =============================================================================
// SCHOOLS (LIST, GET, SAVE, BULK IMPORT, SYNC RECAP, DELETE)
// =============================================================================

portalApiRouter.get('/schools', async (_req: Request, res: Response) => {
  try {
    if (!isDatabaseConfigured()) {
      res.json({ ok: true, schools: [], dbConfigured: false });
      return;
    }
    const schools = await schoolsListCache.get(async () => {
      const pool = await ensureDatabaseSchema();
      const [result, mampuAggRes] = await Promise.all([
        pool.query(
          `SELECT npsn, owner_id, identitas, rekap_siswa, gedung, peralatan, usulan, ekskul,
                  password_enabled, student_count, created_at, updated_at
           FROM portal_schools
           ORDER BY (identitas->>'kabupatenKota') ASC, (identitas->>'namaSekolah') ASC`
        ),
        pool.query(
          `SELECT
             npsn,
             COUNT(*) FILTER (WHERE status_keluarga <> 'Kurang Mampu' AND status_bantuan = 'PIP')::int AS mampu_pip,
             COUNT(*) FILTER (WHERE status_keluarga <> 'Kurang Mampu' AND status_bantuan = 'KIP')::int AS mampu_kip,
             COUNT(*) FILTER (WHERE status_keluarga <> 'Kurang Mampu' AND status_bantuan IN ('PIP', 'KIP'))::int AS mampu_bantuan,
             COUNT(*) FILTER (WHERE status_keluarga <> 'Kurang Mampu' AND status_bantuan NOT IN ('PIP', 'KIP'))::int AS mampu_tidak
           FROM portal_students
           GROUP BY npsn`
        ),
      ]);
      const mampuByNpsn = new Map<
        string,
        { mampuPip: number; mampuKip: number; mampuBantuan: number; mampuTidak: number }
      >();
      for (const r of mampuAggRes.rows) {
        mampuByNpsn.set(String(r.npsn), {
          mampuPip: Number(r.mampu_pip || 0),
          mampuKip: Number(r.mampu_kip || 0),
          mampuBantuan: Number(r.mampu_bantuan || 0),
          mampuTidak: Number(r.mampu_tidak || 0),
        });
      }
      return result.rows.map((row) => {
        const mapped = mapDbRowToPortalRecord(row, { includePrivate: false, siswa: [] });
        const agg = mampuByNpsn.get(mapped.npsn);
        if (agg) {
          const mampuPip = Math.min(mapped.rekapSiswa.siswaMampu, agg.mampuPip);
          const mampuKip = Math.min(
            Math.max(0, mapped.rekapSiswa.siswaMampu - mampuPip),
            agg.mampuKip
          );
          const mampuBantuan = mampuPip + mampuKip;
          const mampuTidak = Math.max(0, mapped.rekapSiswa.siswaMampu - mampuBantuan);
          mapped.rekapSiswa = {
            ...mapped.rekapSiswa,
            mampuPip,
            mampuKip,
            mampuBantuan,
            mampuTidak,
          };
        }
        return mapped;
      });
    });
    res.json({ ok: true, schools });
  } catch (err) {
    handleApiError(res, err, 'Gagal memuat daftar sekolah dari database PostgreSQL.');
  }
});

portalApiRouter.get('/schools/:npsn', async (req: Request, res: Response) => {
  const npsn = cleanNpsn8(req.params.npsn);
  if (!npsn) {
    res.status(400).json({ ok: false, error: 'NPSN harus 8 digit angka.' });
    return;
  }
  try {
    const authCtx = await resolveRequestAuth(req);
    const canViewPrivate = authCtx.isAdminViewer || authCtx.operator?.npsn === npsn;
    const pool = await ensureDatabaseSchema();
    const result = await pool.query('SELECT * FROM portal_schools WHERE npsn = $1', [npsn]);
    if (result.rows.length === 0) {
      res.json({ ok: true, record: null });
      return;
    }
    const siswa = canViewPrivate ? await fetchStudentsForNpsn(pool, npsn) : [];
    const record = mapDbRowToPortalRecord(result.rows[0], {
      includePrivate: canViewPrivate,
      siswa,
    });
    if (!canViewPrivate) {
      const mRes = await pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE status_keluarga <> 'Kurang Mampu' AND status_bantuan = 'PIP')::int AS mampu_pip,
           COUNT(*) FILTER (WHERE status_keluarga <> 'Kurang Mampu' AND status_bantuan = 'KIP')::int AS mampu_kip
         FROM portal_students
         WHERE npsn = $1`,
        [npsn]
      );
      const mRow = mRes.rows[0];
      if (mRow) {
        const mampuPip = Math.min(record.rekapSiswa.siswaMampu, Number(mRow.mampu_pip || 0));
        const mampuKip = Math.min(
          Math.max(0, record.rekapSiswa.siswaMampu - mampuPip),
          Number(mRow.mampu_kip || 0)
        );
        const mampuBantuan = mampuPip + mampuKip;
        record.rekapSiswa = {
          ...record.rekapSiswa,
          mampuPip,
          mampuKip,
          mampuBantuan,
          mampuTidak: Math.max(0, record.rekapSiswa.siswaMampu - mampuBantuan),
        };
      }
    }
    res.json({ ok: true, record });
  } catch (err) {
    handleApiError(res, err, 'Gagal memuat detail sekolah.');
  }
});

portalApiRouter.get('/schools/:npsn/students', async (req: Request, res: Response) => {
  const npsn = cleanNpsn8(req.params.npsn);
  if (!npsn) {
    res.status(400).json({ ok: false, error: 'NPSN harus 8 digit angka.' });
    return;
  }
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdminViewer && authCtx.operator?.npsn !== npsn) {
      res.status(403).json({ ok: false, error: 'Akses daftar siswa hanya untuk Admin, Mode Presentasi, atau Operator sekolah bersangkutan.' });
      return;
    }
    const pool = await ensureDatabaseSchema();
    const students = await fetchStudentsForNpsn(pool, npsn);
    res.json({ ok: true, students });
  } catch (err) {
    handleApiError(res, err, 'Gagal memuat daftar siswa.');
  }
});

// Query server-side cepat (1 request SQL terindeks + paginasi) untuk Tab Siswa Kurang Mampu & Bantuan (Admin / Presentasi)
portalApiRouter.get('/students/km-bantuan', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdminViewer) {
      res.status(403).json({
        ok: false,
        error: 'Akses daftar siswa kurang mampu & bantuan khusus Admin Dinas atau Mode Presentasi.',
      });
      return;
    }

    const pool = await ensureDatabaseSchema();

    const rawJenjang = typeof req.query.jenjang === 'string' ? req.query.jenjang.trim().toUpperCase() : 'SEMUA';
    const jenjang = rawJenjang === 'SMA' || rawJenjang === 'SMK' || rawJenjang === 'SLB' ? rawJenjang : '';
    const kab = typeof req.query.kab === 'string' && req.query.kab !== 'Semua' ? req.query.kab.trim() : '';
    const bantuan = typeof req.query.bantuan === 'string' ? req.query.bantuan.trim() : 'Semua';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const sortKey = typeof req.query.sortKey === 'string' ? req.query.sortKey.trim() : 'namaSekolah';
    const sortDir = req.query.sortDir === 'desc' ? 'DESC' : 'ASC';
    const exportAll = req.query.exportAll === '1';

    const rawPage = Number.parseInt(String(req.query.page || '1'), 10);
    const rawPageSize = Number.parseInt(String(req.query.pageSize || '100'), 10);
    const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
    const pageSize = Number.isFinite(rawPageSize)
      ? Math.min(Math.max(rawPageSize, 10), 200)
      : 100;

    // Filter dasar (jenjang, kab, pencarian) dipakai untuk KPI 6 kartu + daftar baris (seluruh siswa termasuk Mampu Tidak KIP/PIP)
    const baseConditions: string[] = [];
    const baseParams: unknown[] = [];

    if (jenjang) {
      baseParams.push(jenjang);
      baseConditions.push(`(sc.identitas->>'jenjang') = $${baseParams.length}`);
    }
    if (kab) {
      baseParams.push(kab);
      baseConditions.push(`(sc.identitas->>'kabupatenKota') = $${baseParams.length}`);
    }
    if (q) {
      baseParams.push(`%${q}%`);
      const pIdx = baseParams.length;
      baseConditions.push(
        `(st.nisn ILIKE $${pIdx} OR st.nama_siswa ILIKE $${pIdx} OR sc.npsn ILIKE $${pIdx} OR (sc.identitas->>'namaSekolah') ILIKE $${pIdx} OR (sc.identitas->>'kabupatenKota') ILIKE $${pIdx})`
      );
    }

    const baseWhereSql = baseConditions.length > 0 ? baseConditions.join(' AND ') : 'TRUE';

    // Filter kategori bantuan khusus daftar baris
    const rowConditions = [...baseConditions];
    if (bantuan === 'PIP') {
      rowConditions.push(`st.status_keluarga = 'Kurang Mampu' AND st.status_bantuan = 'PIP'`);
    } else if (bantuan === 'KIP') {
      rowConditions.push(`st.status_keluarga = 'Kurang Mampu' AND st.status_bantuan = 'KIP'`);
    } else if (bantuan === 'Tidak') {
      rowConditions.push(`st.status_keluarga = 'Kurang Mampu' AND st.status_bantuan NOT IN ('PIP', 'KIP')`);
    } else if (bantuan === 'MampuBantuan') {
      rowConditions.push(`st.status_keluarga = 'Mampu' AND st.status_bantuan IN ('PIP', 'KIP')`);
    } else if (bantuan === 'MampuTidak') {
      rowConditions.push(`st.status_keluarga = 'Mampu' AND st.status_bantuan NOT IN ('PIP', 'KIP')`);
    }
    const rowWhereSql = rowConditions.length > 0 ? rowConditions.join(' AND ') : 'TRUE';

    // Whitelist kolom ORDER BY (aman dari SQL injection)
    const orderExprMap: Record<string, string> = {
      nisn: `st.nisn`,
      namaSiswa: `st.nama_siswa`,
      jkKelas: `(st.jenis_kelamin || ' ' || st.kelas)`,
      namaSekolah: `(sc.identitas->>'namaSekolah')`,
      kab: `(sc.identitas->>'kabupatenKota')`,
      statusKeluarga: `st.status_keluarga`,
      statusBantuan: `st.status_bantuan`,
      mampuBantuan: `(CASE WHEN st.status_keluarga = 'Mampu' AND st.status_bantuan = 'KIP' THEN 2 WHEN st.status_keluarga = 'Mampu' AND st.status_bantuan = 'PIP' THEN 1 ELSE 0 END)`,
    };
    const orderExpr = orderExprMap[sortKey] || orderExprMap.namaSekolah;
    const orderBySql = `${orderExpr} ${sortDir}, st.npsn ASC, st.row_index ASC`;

    if (exportAll) {
      const exportRes = await pool.query(
        `SELECT
           st.npsn,
           COALESCE(sc.identitas->>'namaSekolah', '') AS nama_sekolah,
           COALESCE(sc.identitas->>'jenjang', 'SMA') AS jenjang,
           COALESCE(sc.identitas->>'kabupatenKota', '') AS kabupaten_kota,
           st.nisn,
           st.nama_siswa,
           st.tanggal_lahir,
           st.jenis_kelamin,
           st.kelas,
           st.status_keluarga,
           st.status_bantuan
         FROM portal_students st
         JOIN portal_schools sc ON sc.npsn = st.npsn
         WHERE ${rowWhereSql}
         ORDER BY ${orderBySql}`,
        baseParams
      );
      const rows = exportRes.rows.map((r) => [
        String(r.npsn || ''),
        String(r.nama_sekolah || ''),
        String(r.jenjang || 'SMA'),
        String(r.kabupaten_kota || ''),
        String(r.nisn || ''),
        String(r.nama_siswa || ''),
        String(r.tanggal_lahir || ''),
        r.jenis_kelamin === 'P' ? 'P' : 'L',
        String(r.kelas || 'X'),
        r.status_keluarga === 'Kurang Mampu' ? 'Kurang Mampu' : 'Mampu',
        r.status_bantuan === 'PIP' || r.status_bantuan === 'KIP' ? r.status_bantuan : 'Tidak',
      ]);
      res.json({ ok: true, rows });
      return;
    }

    const offset = (page - 1) * pageSize;
    const pageParams = [...baseParams, pageSize, offset];
    const limitIdx = baseParams.length + 1;
    const offsetIdx = baseParams.length + 2;

    const [countsRes, rowsRes] = await Promise.all([
      pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE st.status_keluarga = 'Kurang Mampu' AND st.status_bantuan = 'PIP')::int AS pip,
           COUNT(*) FILTER (WHERE st.status_keluarga = 'Kurang Mampu' AND st.status_bantuan = 'KIP')::int AS kip,
           COUNT(*) FILTER (WHERE st.status_keluarga = 'Kurang Mampu' AND st.status_bantuan NOT IN ('PIP', 'KIP'))::int AS belum,
           COUNT(*) FILTER (WHERE st.status_keluarga = 'Mampu' AND st.status_bantuan IN ('PIP', 'KIP'))::int AS mampu_bantuan,
           COUNT(*) FILTER (WHERE st.status_keluarga = 'Mampu' AND st.status_bantuan NOT IN ('PIP', 'KIP'))::int AS mampu_tidak
         FROM portal_students st
         JOIN portal_schools sc ON sc.npsn = st.npsn
         WHERE ${baseWhereSql}`,
        baseParams
      ),
      pool.query(
        `SELECT
           st.npsn,
           st.id,
           COALESCE(sc.identitas->>'namaSekolah', '') AS nama_sekolah,
           COALESCE(sc.identitas->>'jenjang', 'SMA') AS jenjang,
           COALESCE(sc.identitas->>'kabupatenKota', '') AS kabupaten_kota,
           st.nisn,
           st.nama_siswa,
           st.tanggal_lahir,
           st.jenis_kelamin,
           st.kelas,
           st.status_keluarga,
           st.status_bantuan
         FROM portal_students st
         JOIN portal_schools sc ON sc.npsn = st.npsn
         WHERE ${rowWhereSql}
         ORDER BY ${orderBySql}
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        pageParams
      ),
    ]);

    const cRow = countsRes.rows[0] || {};
    const pip = Number(cRow.pip || 0);
    const kip = Number(cRow.kip || 0);
    const belum = Number(cRow.belum || 0);
    const mampuBantuan = Number(cRow.mampu_bantuan || 0);
    const mampuTidak = Number(cRow.mampu_tidak || 0);
    const totalAll = pip + kip + belum + mampuBantuan + mampuTidak;

    const filteredTotal =
      bantuan === 'PIP'
        ? pip
        : bantuan === 'KIP'
          ? kip
          : bantuan === 'Tidak'
            ? belum
            : bantuan === 'MampuBantuan'
              ? mampuBantuan
              : bantuan === 'MampuTidak'
                ? mampuTidak
                : totalAll;

    const items = rowsRes.rows.map((r) => {
      const statusKeluarga = r.status_keluarga === 'Kurang Mampu' ? 'Kurang Mampu' : 'Mampu';
      const statusBantuan =
        r.status_bantuan === 'PIP' || r.status_bantuan === 'KIP' ? r.status_bantuan : 'Tidak';
      return {
        rowId: `${String(r.npsn)}::${String(r.id)}`,
        npsn: String(r.npsn || ''),
        namaSekolah: String(r.nama_sekolah || ''),
        jenjang: normalizeJenjang(r.jenjang),
        kabupatenKota: String(r.kabupaten_kota || ''),
        nisn: String(r.nisn || ''),
        namaSiswa: String(r.nama_siswa || ''),
        tanggalLahir: String(r.tanggal_lahir || ''),
        jenisKelamin: r.jenis_kelamin === 'P' ? 'P' : 'L',
        kelas: String(r.kelas || 'X'),
        statusKeluarga,
        statusBantuan,
        isMampuPenerimaBantuan:
          statusKeluarga === 'Mampu' && (statusBantuan === 'PIP' || statusBantuan === 'KIP'),
      };
    });

    res.json({
      ok: true,
      counts: {
        total: totalAll,
        pip,
        kip,
        belum,
        mampuBantuan,
        mampuTidak,
      },
      filteredTotal,
      page,
      pageSize,
      items,
    });
  } catch (err) {
    handleApiError(res, err, 'Gagal memuat daftar siswa kurang mampu & bantuan.');
  }
});

portalApiRouter.get('/schools/:npsn/private-operator', async (req: Request, res: Response) => {
  const npsn = cleanNpsn8(req.params.npsn);
  if (!npsn) {
    res.status(400).json({ ok: false, error: 'NPSN harus 8 digit angka.' });
    return;
  }
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdminViewer && authCtx.operator?.npsn !== npsn) {
      res.status(403).json({ ok: false, error: 'Akses kontak operator hanya untuk Admin, Mode Presentasi, atau pemilik NPSN.' });
      return;
    }
    const pool = await ensureDatabaseSchema();
    const result = await pool.query(
      `SELECT s.nama_operator, s.wa_operator, s.password_enabled, s.identitas->>'dayaListrikWatt' AS daya_watt, p.last_active_at
       FROM portal_schools s
       LEFT JOIN portal_presence p ON p.npsn = s.npsn
       WHERE s.npsn = $1`,
      [npsn]
    );
    if (result.rows.length === 0) {
      res.json({ ok: true, operator: null });
      return;
    }
    const r = result.rows[0];
    const rawWa = String(r.wa_operator || '').trim();
    const rawWatt = String(r.daya_watt ?? '').trim();
    const cleanWa =
      /^[0-9]{1,6}$/.test(rawWa) && !rawWa.startsWith('08') && (rawWa === rawWatt || rawWa === '0')
        ? ''
        : rawWa;
    const lastLoginAt =
      r.last_active_at instanceof Date
        ? r.last_active_at.toISOString()
        : r.last_active_at
          ? new Date(String(r.last_active_at)).toISOString()
          : null;
    res.json({
      ok: true,
      operator: {
        namaOperator: String(r.nama_operator || ''),
        waOperator: cleanWa,
        passwordEnabled: Boolean(r.password_enabled),
        operatorPasswordHash: '',
        lastLoginAt,
      },
    });
  } catch (err) {
    handleApiError(res, err, 'Gagal memuat profil operator.');
  }
});

portalApiRouter.get('/admin/private-operators', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdminViewer) {
      res.status(403).json({ ok: false, error: 'Akses kontak operator hanya untuk Admin Dinas.' });
      return;
    }
    const pool = await ensureDatabaseSchema();
    const result = await pool.query(
      `SELECT npsn, nama_operator, wa_operator, identitas->>'dayaListrikWatt' AS daya_watt
       FROM portal_schools`
    );
    const operators: Record<string, { namaOperator: string; waOperator: string }> = {};
    for (const r of result.rows) {
      const npsn = String(r.npsn || '');
      if (!npsn) continue;
      const rawWa = String(r.wa_operator || '').trim();
      const rawWatt = String(r.daya_watt ?? '').trim();
      const cleanWa =
        /^[0-9]{1,6}$/.test(rawWa) && !rawWa.startsWith('08') && (rawWa === rawWatt || rawWa === '0')
          ? ''
          : rawWa;
      operators[npsn] = {
        namaOperator: String(r.nama_operator || ''),
        waOperator: cleanWa,
      };
    }
    res.json({ ok: true, operators });
  } catch (err) {
    handleApiError(res, err, 'Gagal memuat daftar kontak operator.');
  }
});

portalApiRouter.put('/schools/:npsn', async (req: Request, res: Response) => {
  const npsn = cleanNpsn8(req.params.npsn);
  if (!npsn) {
    res.status(400).json({ ok: false, error: 'NPSN wajib terdiri dari 8 digit angka.' });
    return;
  }

  try {
    const authCtx = await resolveRequestAuth(req);
    const body = (req.body || {}) as {
      identitas?: Partial<IdentitasSekolahData>;
      siswa?: SiswaIndividuRow[];
      gedung?: GedungRuangRow[];
      peralatan?: PeralatanRow[];
      usulan?: UsulanKebutuhanRow[];
      ekskul?: EkstrakurikulerRow[];
      options?: {
        operatorPasswordInput?: string;
        isAdmin?: boolean;
        enablePassword?: boolean;
        newPasswordToSet?: string;
        preserveExistingStudents?: boolean;
      };
    };

    if (body.options?.isAdmin && !authCtx.isAdmin) {
      res.status(403).json({
        ok: false,
        error: 'Silakan masuk dengan akun Google Admin terlebih dahulu untuk menyimpan sebagai Admin.',
      });
      return;
    }

    const isAllowedOperator = authCtx.operator?.npsn === npsn;
    if (!authCtx.isAdmin && !isAllowedOperator) {
      res.status(401).json({
        ok: false,
        error: 'Sesi operator berakhir atau tidak cocok dengan NPSN ini. Silakan login kembali menggunakan NPSN & PIN sekolah Anda.',
      });
      return;
    }

    if (!body.identitas?.namaSekolah || !String(body.identitas.namaSekolah).trim()) {
      res.status(400).json({ ok: false, error: 'Nama Sekolah wajib diisi.' });
      return;
    }

    const saved = await withTransaction(async (client) => {
      // Cek mode maintenance & mode penarikan data untuk operator non-admin
      if (!authCtx.isAdmin) {
        const lockRes = await client.query<{ key: string; value: { enabled?: boolean } | null }>(
          "SELECT key, value FROM portal_settings WHERE key IN ('maintenance', 'data_pull_mode')"
        );
        const lockMap = new Map<string, boolean>();
        for (const r of lockRes.rows) {
          lockMap.set(String(r.key), Boolean(r.value?.enabled));
        }
        if (lockMap.get('data_pull_mode')) {
          throw Object.assign(
            new Error(
              'Portal sedang dalam Mode Penarikan Data oleh Dinas Pendidikan. Pengisian dan pembaruan data operator ditutup sementara.'
            ),
            { statusCode: 423 }
          );
        }
        if (lockMap.get('maintenance')) {
          throw Object.assign(
            new Error('Sistem sedang dalam mode pemeliharaan. Penyimpanan data operator ditutup sementara.'),
            { statusCode: 423 }
          );
        }
      }

      const existingRes = await client.query('SELECT * FROM portal_schools WHERE npsn = $1', [npsn]);
      const existing = existingRes.rows[0] || null;

      let nextPasswordEnabled = Boolean(existing?.password_enabled);
      let nextPasswordHash = String(existing?.operator_password_hash || '');

      if (body.options?.enablePassword && body.options.newPasswordToSet?.trim()) {
        const nextPass = body.options.newPasswordToSet.trim();
        if (nextPass.length < 4) {
          throw Object.assign(new Error('PIN / Password Operator minimal 4 karakter.'), {
            statusCode: 400,
          });
        }
        nextPasswordEnabled = true;
        nextPasswordHash = hashPasswordScrypt(nextPass);
      }

      const cleanIdent = sanitizeIdentitas(body.identitas, npsn);
      const cleanSiswa = sanitizeStudents(body.siswa);
      const cleanGedung = sanitizeGedung(body.gedung);
      const cleanPeralatan = sanitizePeralatan(body.peralatan);
      const cleanUsulan = sanitizeUsulan(body.usulan);
      const cleanEkskul = sanitizeEkskul(body.ekskul);

      const prevRekap = existing ? sanitizeRekap(existing.rekap_siswa) : null;
      const prevStudentCount = existing ? Number(existing.student_count || 0) : 0;
      const prevHadNoRows = existing ? prevStudentCount === 0 : false;
      const preserveExistingStudents = Boolean(
        body.options?.preserveExistingStudents &&
          existing &&
          prevStudentCount > 0 &&
          cleanSiswa.length === 0
      );

      const finalRekap =
        cleanSiswa.length > 0
          ? computeRekapSiswa(cleanSiswa)
          : preserveExistingStudents && prevRekap
            ? prevRekap
            : prevHadNoRows && prevRekap && prevRekap.totalSiswa > 0
              ? prevRekap
              : computeRekapSiswa([]);

      const finalStudentCount = preserveExistingStudents ? prevStudentCount : cleanSiswa.length;

      const ownerId =
        existing?.owner_id ||
        (authCtx.isAdmin ? authCtx.actorId : `op_${npsn}`);

      const namaOperator = clampStr(
        body.identitas?.namaOperator ?? existing?.nama_operator,
        140
      );
      const waOperator = clampStr(
        body.identitas?.noWaOperator ?? existing?.wa_operator,
        40
      );

      const upsertRes = await client.query(
        `INSERT INTO portal_schools (
          npsn, owner_id, identitas, rekap_siswa, gedung, peralatan, usulan, ekskul,
          nama_operator, wa_operator, password_enabled, operator_password_hash,
          student_count, created_at, updated_at
        )
        VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9, $10, $11, $12, $13, NOW(), NOW())
        ON CONFLICT (npsn) DO UPDATE SET
          identitas = EXCLUDED.identitas,
          rekap_siswa = EXCLUDED.rekap_siswa,
          gedung = EXCLUDED.gedung,
          peralatan = EXCLUDED.peralatan,
          usulan = EXCLUDED.usulan,
          ekskul = EXCLUDED.ekskul,
          nama_operator = EXCLUDED.nama_operator,
          wa_operator = EXCLUDED.wa_operator,
          password_enabled = EXCLUDED.password_enabled,
          operator_password_hash = EXCLUDED.operator_password_hash,
          student_count = EXCLUDED.student_count,
          updated_at = NOW()
        RETURNING *`,
        [
          npsn,
          ownerId,
          JSON.stringify(cleanIdent),
          JSON.stringify(finalRekap),
          JSON.stringify(cleanGedung),
          JSON.stringify(cleanPeralatan),
          JSON.stringify(cleanUsulan),
          JSON.stringify(cleanEkskul),
          namaOperator,
          waOperator,
          nextPasswordEnabled,
          nextPasswordHash,
          finalStudentCount,
        ]
      );

      if (!preserveExistingStudents) {
        await replaceSchoolStudentsTx(client, npsn, cleanSiswa);
      }

      // Jika Admin membuat data sekolah baru yang NPSN-nya belum terdaftar di Database Satuan Pendidikan,
      // otomatis daftarkan ke portal_master_schools agar operator sekolah langsung dapat login & terhitung di rekap.
      if (authCtx.isAdmin) {
        const masterCountRes = await client.query<{ cnt: string }>(
          'SELECT COUNT(*)::text AS cnt FROM portal_master_schools'
        );
        const masterCount = Number(masterCountRes.rows[0]?.cnt || 0);
        const inDefaultMaster = MASTER_SEKOLAH_NORMALIZED.some((m) => m.npsn === npsn);
        const actorUid = authCtx.actorId;

        if (masterCount === 0 && !inDefaultMaster) {
          const seeded = [
            ...MASTER_SEKOLAH_NORMALIZED,
            {
              npsn,
              namaSekolah: cleanIdent.namaSekolah,
              jenjang: cleanIdent.jenjang,
              statusSekolah: cleanIdent.statusSekolah,
              kabupatenKota: cleanIdent.kabupatenKota,
            },
          ];
          await client.query(
            `INSERT INTO portal_master_schools (
              npsn, nama_sekolah, jenjang, status_sekolah, kabupaten_kota, updated_by, updated_at
            )
            SELECT * FROM unnest(
              $1::varchar[],
              $2::varchar[],
              $3::varchar[],
              $4::varchar[],
              $5::varchar[],
              $6::varchar[],
              $7::timestamptz[]
            )
            ON CONFLICT (npsn) DO NOTHING`,
            [
              seeded.map((r) => r.npsn),
              seeded.map((r) => r.namaSekolah),
              seeded.map((r) => r.jenjang),
              seeded.map((r) => r.statusSekolah),
              seeded.map((r) => r.kabupatenKota),
              seeded.map(() => actorUid),
              seeded.map(() => new Date().toISOString()),
            ]
          );
        } else if (masterCount > 0) {
          await client.query(
            `INSERT INTO portal_master_schools (
              npsn, nama_sekolah, jenjang, status_sekolah, kabupaten_kota, updated_by, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, NOW())
            ON CONFLICT (npsn) DO NOTHING`,
            [
              npsn,
              cleanIdent.namaSekolah,
              cleanIdent.jenjang,
              cleanIdent.statusSekolah,
              cleanIdent.kabupatenKota,
              actorUid,
            ]
          );
        }
      }

      let returnedSiswa = cleanSiswa;
      if (preserveExistingStudents) {
        const preservedRes = await client.query(
          `SELECT id, nisn, nama_siswa, tanggal_lahir, jenis_kelamin, kelas, status_keluarga, status_bantuan
           FROM portal_students
           WHERE npsn = $1
           ORDER BY row_index ASC`,
          [npsn]
        );
        returnedSiswa = preservedRes.rows.map((r) => ({
          id: String(r.id),
          nisn: String(r.nisn),
          namaSiswa: String(r.nama_siswa),
          tanggalLahir: String(r.tanggal_lahir || ''),
          jenisKelamin: r.jenis_kelamin === 'P' ? 'P' : 'L',
          kelas: String(r.kelas || 'X'),
          statusKeluarga: r.status_keluarga === 'Kurang Mampu' ? 'Kurang Mampu' : 'Mampu',
          statusBantuan:
            r.status_bantuan === 'PIP' || r.status_bantuan === 'KIP' ? r.status_bantuan : 'Tidak',
        }));
      }

      return mapDbRowToPortalRecord(upsertRes.rows[0], {
        includePrivate: true,
        siswa: returnedSiswa,
      });
    });

    // Perbarui 1 sekolah langsung di cache memori server agar Dashboard tetap real-time
    // tanpa harus menarik ulang seluruh ratusan sekolah dari Supabase (hemat Egress >90%)
    const publicSummary: PortalSchoolRecord = {
      ...saved,
      identitas: {
        ...saved.identitas,
        namaOperator: '',
        noWaOperator: '',
      },
      siswa: [],
    };
    schoolsListCache.updateIfWarm((prev) => {
      const idx = prev.findIndex((s) => s.npsn === publicSummary.npsn);
      const next =
        idx >= 0
          ? [...prev.slice(0, idx), publicSummary, ...prev.slice(idx + 1)]
          : [...prev, publicSummary];
      return next.sort(
        (a, b) =>
          a.identitas.kabupatenKota.localeCompare(b.identitas.kabupatenKota, 'id') ||
          a.identitas.namaSekolah.localeCompare(b.identitas.namaSekolah, 'id')
      );
    });
    if (authCtx.isAdmin) {
      masterSchoolsCache.invalidate();
    }
    res.json({ ok: true, record: saved });
  } catch (err) {
    const status = (err as { statusCode?: number })?.statusCode;
    if (status && status >= 400 && status < 500 && err instanceof Error) {
      res.status(status).json({ ok: false, error: err.message });
      return;
    }
    handleApiError(res, err, 'Gagal menyimpan data sekolah ke PostgreSQL.');
  }
});

portalApiRouter.delete('/schools/:npsn', async (req: Request, res: Response) => {
  const npsn = cleanNpsn8(req.params.npsn);
  if (!npsn) {
    res.status(400).json({ ok: false, error: 'NPSN harus 8 digit angka.' });
    return;
  }
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin) {
      res.status(403).json({
        ok: false,
        error: 'Silakan masuk dengan akun Google Admin terlebih dahulu untuk menghapus data sekolah.',
      });
      return;
    }
    const pool = await ensureDatabaseSchema();
    await pool.query('DELETE FROM portal_schools WHERE npsn = $1', [npsn]);
    schoolsListCache.updateIfWarm((prev) => prev.filter((s) => s.npsn !== npsn));
    res.json({ ok: true });
  } catch (err) {
    handleApiError(res, err, 'Gagal menghapus data sekolah.');
  }
});

portalApiRouter.post('/schools/import', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin) {
      res.status(403).json({
        ok: false,
        error: 'Silakan masuk sebagai Admin Penuh terlebih dahulu untuk mengimpor data ke database.',
      });
      return;
    }

    const body = (req.body || {}) as {
      incoming?: PortalSchoolRecord[];
      mode?: 'merge' | 'replace';
      replaceKeepNpsns?: string[];
      skipPrune?: boolean;
      importedSections?: {
        identitas?: boolean;
        rekapSiswa?: boolean;
        siswa?: boolean;
        gedung?: boolean;
        peralatan?: boolean;
        usulan?: boolean;
        ekskul?: boolean;
        operatorContactsOnly?: boolean;
      };
    };

    const incoming = Array.isArray(body.incoming) ? body.incoming : [];
    const mode = body.mode === 'replace' ? 'replace' : 'merge';
    const skipPrune = Boolean(body.skipPrune);
    const replaceKeepNpsns = Array.isArray(body.replaceKeepNpsns)
      ? Array.from(new Set(body.replaceKeepNpsns.map((n) => cleanNpsn8(n)).filter(Boolean)))
      : null;
    const sections = body.importedSections;
    const operatorContactsOnly = Boolean(sections?.operatorContactsOnly);
    const hasSectionInfo = Boolean(sections);
    const includeIdentitas = !hasSectionInfo || Boolean(sections?.identitas);
    const includeSiswa = !hasSectionInfo || Boolean(sections?.siswa);
    const includeGedung = !hasSectionInfo || Boolean(sections?.gedung);
    const includePeralatan = !hasSectionInfo || Boolean(sections?.peralatan);
    const includeUsulan = !hasSectionInfo || Boolean(sections?.usulan);
    const includeEkskul = !hasSectionInfo || Boolean(sections?.ekskul);

    const normalizedMap = new Map<string, PortalSchoolRecord>();
    for (const rec of incoming) {
      const npsn = cleanNpsn8(rec?.npsn);
      if (npsn) normalizedMap.set(npsn, rec);
    }

    const summary = await withTransaction(async (client) => {
      const existingRes = await client.query('SELECT * FROM portal_schools');
      const existingMap = new Map<string, Record<string, unknown>>();
      for (const r of existingRes.rows) {
        existingMap.set(String(r.npsn), r);
      }

      let added = 0;
      let updated = 0;

      for (const [npsn, rec] of normalizedMap.entries()) {
        const prevRow = existingMap.get(npsn) || null;
        const prevRecord = prevRow
          ? mapDbRowToPortalRecord(prevRow, { includePrivate: true, siswa: [] })
          : null;

        if (operatorContactsOnly) {
          if (!prevRow || !prevRecord) continue;
          const stripWattWaOnly = (val: string, watt: number): string => {
            const trimmed = clampStr(val, 40);
            if (
              /^[0-9]{1,6}$/.test(trimmed) &&
              !trimmed.startsWith('08') &&
              (trimmed === String(watt) || trimmed === '0')
            ) {
              return '';
            }
            return trimmed;
          };
          const incomingNama = clampStr(rec.identitas?.namaOperator || '', 140);
          const prevNama = clampStr(prevRecord.identitas.namaOperator || '', 140);
          const nextNama = incomingNama || prevNama;

          const incomingWaOnly = stripWattWaOnly(
            rec.identitas?.noWaOperator || '',
            prevRecord.identitas.dayaListrikWatt
          );
          const prevWaOnly = stripWattWaOnly(
            prevRecord.identitas.noWaOperator || '',
            prevRecord.identitas.dayaListrikWatt
          );
          const nextWa = incomingWaOnly || prevWaOnly;

          const origRawNama = String(prevRow.nama_operator || '').trim();
          const origRawWa = String(prevRow.wa_operator || '').trim();
          if (nextNama !== origRawNama || nextWa !== origRawWa) {
            await client.query(
              `UPDATE portal_schools
               SET nama_operator = $1, wa_operator = $2
               WHERE npsn = $3`,
              [nextNama, nextWa, npsn]
            );
            updated += 1;
          }
          continue;
        }

        const siswaList = Array.isArray(rec.siswa) ? sanitizeStudents(rec.siswa) : [];
        const prevStudentCount = prevRow ? Number(prevRow.student_count || 0) : 0;
        const preserveExistingStudents =
          mode === 'merge' &&
          Boolean(prevRow) &&
          siswaList.length === 0 &&
          (!includeSiswa || prevStudentCount > 0);

        const mergedIdentRaw: Partial<IdentitasSekolahData> =
          mode === 'merge' && prevRecord && !includeIdentitas
            ? {
                ...prevRecord.identitas,
                npsn,
                namaSekolah: prevRecord.identitas.namaSekolah || rec.identitas?.namaSekolah,
                kabupatenKota: normalizeKabupatenResmi(
                  prevRecord.identitas.kabupatenKota || rec.identitas?.kabupatenKota || 'Kota Kendari'
                ),
              }
            : {
                ...rec.identitas,
                npsn,
                kabupatenKota: normalizeKabupatenResmi(rec.identitas?.kabupatenKota || 'Kota Kendari'),
              };
        const cleanIdent = sanitizeIdentitas(mergedIdentRaw, npsn);

        const namaOperator = clampStr(
          rec.identitas?.namaOperator || prevRecord?.identitas.namaOperator || '',
          140
        );
        const stripWattWa = (val: string, watt: number): string => {
          const trimmed = clampStr(val, 40);
          if (
            /^[0-9]{1,6}$/.test(trimmed) &&
            !trimmed.startsWith('08') &&
            (trimmed === String(watt) || trimmed === '0')
          ) {
            return '';
          }
          return trimmed;
        };
        const incomingWa = stripWattWa(rec.identitas?.noWaOperator || '', cleanIdent.dayaListrikWatt);
        const prevWa = stripWattWa(
          prevRecord?.identitas.noWaOperator || '',
          prevRecord?.identitas.dayaListrikWatt ?? cleanIdent.dayaListrikWatt
        );
        const waOperator = incomingWa || prevWa;

        const prevRekap = prevRow ? sanitizeRekap(prevRow.rekap_siswa as Partial<RekapSiswaSummary>) : null;
        const computedRekap =
          siswaList.length > 0
            ? computeRekapSiswa(siswaList)
            : rec.rekapSiswa && rec.rekapSiswa.totalSiswa > 0
              ? sanitizeRekap(rec.rekapSiswa)
              : prevRekap && prevRekap.totalSiswa > 0
                ? prevRekap
                : computeRekapSiswa([]);

        const incomingHasGedungValues =
          Array.isArray(rec.gedung) &&
          rec.gedung.some(
            (g) => g.baik + g.rusakRingan + g.rusakSedang + g.rusakBerat > 0 || Boolean(g.keterangan)
          );
        const gedungList =
          mode === 'merge' && prevRecord && !includeGedung && !incomingHasGedungValues
            ? prevRecord.gedung
            : rec.gedung && rec.gedung.length > 0
              ? sanitizeGedung(rec.gedung)
              : prevRecord?.gedung && prevRecord.gedung.length > 0
                ? prevRecord.gedung
                : createDefaultGedungRows();

        const peralatanList =
          mode === 'merge' && prevRecord && !includePeralatan && (!rec.peralatan || rec.peralatan.length === 0)
            ? prevRecord.peralatan
            : sanitizePeralatan(rec.peralatan);

        const usulanList =
          mode === 'merge' && prevRecord && !includeUsulan && (!rec.usulan || rec.usulan.length === 0)
            ? prevRecord.usulan
            : sanitizeUsulan(rec.usulan);

        const incomingEkskul = sanitizeEkskul(rec.ekskul);
        const prevEkskulHasNumbers = Boolean(
          prevRecord?.ekskul?.some((e) => e.jumlahAda > 0 || e.jumlahButuh > 0)
        );
        const prevEkskulHasOperatorButuh = Boolean(
          prevRecord?.ekskul?.some((e) => e.jumlahButuh > 0)
        );
        const incomingEkskulHasNumbers = incomingEkskul.some(
          (e) => e.jumlahAda > 0 || e.jumlahButuh > 0
        );
        const keepPrevEkskul =
          mode === 'merge' &&
          Boolean(prevRecord && prevRecord.ekskul.length > 0) &&
          ((!includeEkskul && incomingEkskul.length === 0) ||
            incomingEkskul.length === 0 ||
            prevEkskulHasOperatorButuh ||
            (prevEkskulHasNumbers &&
              (!incomingEkskulHasNumbers || incomingEkskul.length < (prevRecord?.ekskul.length || 0))));
        const ekskulList = keepPrevEkskul ? prevRecord!.ekskul : incomingEkskul;

        const ownerId =
          typeof prevRow?.owner_id === 'string' && prevRow.owner_id
            ? prevRow.owner_id
            : authCtx.actorId;

        const studentCount = preserveExistingStudents
          ? Number(prevRow?.student_count || 0)
          : siswaList.length;

        await client.query(
          `INSERT INTO portal_schools (
            npsn, owner_id, identitas, rekap_siswa, gedung, peralatan, usulan, ekskul,
            nama_operator, wa_operator, password_enabled, operator_password_hash,
            student_count, created_at, updated_at
          )
          VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9, $10, $11, $12, $13, NOW(), NOW())
          ON CONFLICT (npsn) DO UPDATE SET
            identitas = EXCLUDED.identitas,
            rekap_siswa = EXCLUDED.rekap_siswa,
            gedung = EXCLUDED.gedung,
            peralatan = EXCLUDED.peralatan,
            usulan = EXCLUDED.usulan,
            ekskul = EXCLUDED.ekskul,
            nama_operator = EXCLUDED.nama_operator,
            wa_operator = EXCLUDED.wa_operator,
            student_count = EXCLUDED.student_count,
            updated_at = NOW()`,
          [
            npsn,
            ownerId,
            JSON.stringify(cleanIdent),
            JSON.stringify(computedRekap),
            JSON.stringify(gedungList),
            JSON.stringify(peralatanList),
            JSON.stringify(usulanList),
            JSON.stringify(ekskulList),
            namaOperator,
            waOperator,
            Boolean(prevRow?.password_enabled),
            String(prevRow?.operator_password_hash || ''),
            studentCount,
          ]
        );

        if (!preserveExistingStudents) {
          await replaceSchoolStudentsTx(client, npsn, siswaList);
        }

        if (!prevRow) added += 1;
        else updated += 1;
      }

      if (mode === 'replace' && !skipPrune) {
        const keepList =
          replaceKeepNpsns && replaceKeepNpsns.length > 0
            ? replaceKeepNpsns
            : Array.from(normalizedMap.keys());
        if (keepList.length === 0) {
          await client.query('DELETE FROM portal_schools');
        } else {
          await client.query('DELETE FROM portal_schools WHERE NOT (npsn = ANY($1::varchar[]))', [
            keepList,
          ]);
        }
      }

      const countRes = await client.query('SELECT COUNT(*)::int AS total FROM portal_schools');
      return {
        total: Number(countRes.rows[0]?.total || 0),
        added,
        updated,
      };
    });

    schoolsListCache.invalidate();
    res.json({ ok: true, ...summary });
  } catch (err) {
    handleApiError(res, err, 'Gagal mengimpor data sekolah ke PostgreSQL.');
  }
});

portalApiRouter.post('/schools/sync-recaps', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin) {
      res.status(403).json({
        ok: false,
        error: 'Silakan masuk dengan akun Google Admin terlebih dahulu untuk menyinkronkan rekap siswa.',
      });
      return;
    }

    const summary = await withTransaction(async (client) => {
      const schoolsRes = await client.query('SELECT npsn FROM portal_schools');
      const aggRes = await client.query(
        `SELECT
          npsn,
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE jenis_kelamin = 'L')::int AS l_cnt,
          COUNT(*) FILTER (WHERE jenis_kelamin = 'P')::int AS p_cnt,
          COUNT(*) FILTER (WHERE status_keluarga = 'Kurang Mampu' AND status_bantuan = 'PIP')::int AS pip_cnt,
          COUNT(*) FILTER (WHERE status_keluarga = 'Kurang Mampu' AND status_bantuan = 'KIP')::int AS kip_cnt,
          COUNT(*) FILTER (WHERE status_keluarga = 'Kurang Mampu' AND status_bantuan = 'Tidak')::int AS belum_cnt,
          COUNT(*) FILTER (WHERE status_keluarga <> 'Kurang Mampu' AND status_bantuan = 'PIP')::int AS mampu_pip_cnt,
          COUNT(*) FILTER (WHERE status_keluarga <> 'Kurang Mampu' AND status_bantuan = 'KIP')::int AS mampu_kip_cnt,
          COUNT(*) FILTER (WHERE status_keluarga <> 'Kurang Mampu' AND status_bantuan IN ('PIP', 'KIP'))::int AS mampu_bantuan_cnt,
          COUNT(*) FILTER (WHERE status_keluarga <> 'Kurang Mampu' AND status_bantuan NOT IN ('PIP', 'KIP'))::int AS mampu_tidak_cnt
         FROM portal_students
         GROUP BY npsn`
      );
      const aggByNpsn = new Map<string, Record<string, unknown>>();
      for (const a of aggRes.rows) {
        aggByNpsn.set(String(a.npsn), a);
      }

      let syncedSchools = 0;
      let totalSiswa = 0;

      for (const row of schoolsRes.rows) {
        const npsn = String(row.npsn);
        const agg = aggByNpsn.get(npsn);
        const rowTotal = Number(agg?.total || 0);

        let nextRekap: RekapSiswaSummary;
        if (rowTotal > 0 && agg) {
          const pip = Number(agg.pip_cnt || 0);
          const kip = Number(agg.kip_cnt || 0);
          const belum = Number(agg.belum_cnt || 0);
          const totalKm = pip + kip + belum;
          const siswaMampu = Math.max(0, rowTotal - totalKm);
          const mampuPip = Math.min(siswaMampu, Number(agg.mampu_pip_cnt || 0));
          const mampuKip = Math.min(Math.max(0, siswaMampu - mampuPip), Number(agg.mampu_kip_cnt || 0));
          const mampuBantuan = mampuPip + mampuKip;
          const mampuTidak = Math.max(0, siswaMampu - mampuBantuan);
          nextRekap = {
            totalSiswa: rowTotal,
            siswaL: Number(agg.l_cnt || 0),
            siswaP: Number(agg.p_cnt || 0),
            siswaMampu,
            mampuPip,
            mampuKip,
            mampuBantuan,
            mampuTidak,
            kurangMampuPip: pip,
            kurangMampuKip: kip,
            kurangMampuBelum: belum,
            totalKurangMampu: totalKm,
          };
        } else {
          nextRekap = computeRekapSiswa([]);
        }

        await client.query(
          'UPDATE portal_schools SET rekap_siswa = $1::jsonb, student_count = $2, updated_at = NOW() WHERE npsn = $3',
          [JSON.stringify(nextRekap), rowTotal, npsn]
        );
        syncedSchools += 1;
        totalSiswa += nextRekap.totalSiswa;
      }

      return { syncedSchools, totalSiswa };
    });

    schoolsListCache.invalidate();
    res.json({ ok: true, ...summary });
  } catch (err) {
    handleApiError(res, err, 'Gagal menyinkronkan rekap siswa.');
  }
});

// =============================================================================
// OPERATOR LOGIN & PASSWORD MANAGEMENT (SERVER-VERIFIED)
// =============================================================================

portalApiRouter.post('/operator/login', async (req: Request, res: Response) => {
  const npsn = cleanNpsn8(req.body?.npsn);
  const password = String(req.body?.password ?? '').trim();

  if (!npsn) {
    res.status(400).json({ ok: false, error: 'Username NPSN harus terdiri dari 8 digit angka.' });
    return;
  }
  if (!password) {
    res.status(400).json({
      ok: false,
      error: 'Password wajib diisi (password awal sama dengan 8 digit NPSN).',
    });
    return;
  }

  try {
    const pool = await ensureDatabaseSchema();

    // 1. Cari sekolah di master custom DB, fallback ke master bawaan, lalu ke portal_schools
    let isRegisteredInDatabase = false;
    let namaSekolah = '';
    let jenjang: Jenjang = 'SMA';
    let kabupatenKota = 'Kota Kendari';
    let statusSekolah: StatusSekolah = 'Negeri';

    const masterCountRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM portal_master_schools');
    const hasCustomMaster = Number(masterCountRes.rows[0]?.cnt || 0) > 0;

    if (hasCustomMaster) {
      const mRes = await pool.query('SELECT * FROM portal_master_schools WHERE npsn = $1', [npsn]);
      if (mRes.rows.length > 0) {
        const m = mRes.rows[0];
        isRegisteredInDatabase = true;
        namaSekolah = String(m.nama_sekolah || '');
        jenjang = normalizeJenjang(m.jenjang);
        kabupatenKota = normalizeKabupatenResmi(String(m.kabupaten_kota || 'Kota Kendari'));
        statusSekolah = normalizeStatusSekolah(m.status_sekolah);
      }
    } else {
      const fallbackMatch = MASTER_SEKOLAH_NORMALIZED.find((m) => m.npsn === npsn);
      if (fallbackMatch) {
        isRegisteredInDatabase = true;
        namaSekolah = fallbackMatch.namaSekolah;
        jenjang = fallbackMatch.jenjang;
        kabupatenKota = fallbackMatch.kabupatenKota;
        statusSekolah = fallbackMatch.statusSekolah;
      }
    }

    if (!isRegisteredInDatabase) {
      const sRes = await pool.query('SELECT identitas FROM portal_schools WHERE npsn = $1', [npsn]);
      if (sRes.rows.length > 0) {
        const ident = (sRes.rows[0].identitas || {}) as Partial<IdentitasSekolahData>;
        isRegisteredInDatabase = true;
        namaSekolah = clampStr(ident.namaSekolah, 200, '');
        jenjang = normalizeJenjang(ident.jenjang);
        kabupatenKota = normalizeKabupatenResmi(String(ident.kabupatenKota || 'Kota Kendari'));
        statusSekolah = normalizeStatusSekolah(ident.statusSekolah);
      }
    }

    if (!isRegisteredInDatabase) {
      res.status(404).json({
        ok: false,
        notRegistered: true,
        error:
          'NPSN belum terdaftar di Database Satuan Pendidikan. Silakan hubungi Admin Dinas melalui Chat Admin dengan menyebutkan NPSN, Nama Sekolah, Satuan Pendidikan (SMA/SMK/SLB), dan Kabupaten/Kota agar didaftarkan.',
      });
      return;
    }

    // 2. Verifikasi sandi terhadap portal_operator_auth
    const authRes = await pool.query('SELECT * FROM portal_operator_auth WHERE npsn = $1', [npsn]);
    let isDefaultPassword = true;

    if (authRes.rows.length > 0) {
      const row = authRes.rows[0];
      const storedHash = String(row.password_hash || '');
      if (storedHash) {
        if (!verifyPasswordHash(password, storedHash, npsn)) {
          res.status(401).json({
            ok: false,
            error:
              'Password tidak sesuai untuk NPSN ini. Jika Anda lupa sandi, klik "Lupa Sandi? Hubungi Admin" agar Admin dapat meresetnya.',
          });
          return;
        }
        isDefaultPassword = !Boolean(row.is_custom_password);
      } else if (password !== npsn) {
        res.status(401).json({
          ok: false,
          error: 'Password tidak sesuai. Password awal operator sama dengan 8 digit NPSN sekolah Anda.',
        });
        return;
      }
    } else if (password !== npsn) {
      res.status(401).json({
        ok: false,
        error: 'Password tidak sesuai. Password awal operator sama dengan 8 digit NPSN sekolah Anda.',
      });
      return;
    }

    // Catat waktu login terakhir di portal_presence (best-effort)
    try {
      await pool.query(
        `INSERT INTO portal_presence (
          npsn, nama_sekolah, jenjang, kabupaten_kota, activity, current_section, session_id, last_active_at, updated_at
        )
        VALUES ($1, $2, $3, $4, 'online', '', '', NOW(), NOW())
        ON CONFLICT (npsn) DO UPDATE SET
          nama_sekolah = EXCLUDED.nama_sekolah,
          jenjang = EXCLUDED.jenjang,
          kabupaten_kota = EXCLUDED.kabupaten_kota,
          activity = 'online',
          last_active_at = NOW(),
          updated_at = NOW()`,
        [npsn, namaSekolah, jenjang, kabupatenKota]
      );
    } catch {
      // Abaikan kegagalan pencatatan presence agar login tetap lancar
    }

    const token = createOperatorToken(npsn);
    res.json({
      ok: true,
      token,
      isDefaultPassword,
      session: {
        npsn,
        namaSekolah,
        jenjang,
        kabupatenKota,
        statusSekolah,
        isRegisteredInDatabase: true,
        loggedInAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    handleApiError(res, err, 'Gagal memverifikasi login operator.');
  }
});

portalApiRouter.post('/operator-auth/:npsn/change-password', async (req: Request, res: Response) => {
  const npsn = cleanNpsn8(req.params.npsn);
  const oldPassword = String(req.body?.oldPassword ?? '').trim();
  const newPassword = String(req.body?.newPassword ?? '').trim();

  if (!npsn) {
    res.status(400).json({ ok: false, message: 'NPSN tidak valid.' });
    return;
  }
  if (newPassword.length < 4) {
    res.status(400).json({ ok: false, message: 'PIN / Password baru minimal 4 karakter.' });
    return;
  }

  try {
    const pool = await ensureDatabaseSchema();
    const existingRes = await pool.query('SELECT * FROM portal_operator_auth WHERE npsn = $1', [
      npsn,
    ]);

    if (existingRes.rows.length > 0) {
      const storedHash = String(existingRes.rows[0].password_hash || '');
      if (storedHash && !verifyPasswordHash(oldPassword, storedHash, npsn)) {
        res.status(401).json({ ok: false, message: 'PIN / Password lama tidak sesuai.' });
        return;
      }
    } else if (oldPassword !== npsn) {
      res.status(401).json({
        ok: false,
        message: 'PIN / Password lama tidak sesuai (PIN awal adalah 8 digit NPSN sekolah Anda).',
      });
      return;
    }

    const nextHash = hashPasswordScrypt(newPassword);
    const isCustom = newPassword !== npsn;

    await pool.query(
      `INSERT INTO portal_operator_auth (
        npsn, owner_id, password_hash, is_custom_password, reset_by_admin, updated_by_role, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, FALSE, 'operator', NOW(), NOW())
      ON CONFLICT (npsn) DO UPDATE SET
        password_hash = EXCLUDED.password_hash,
        is_custom_password = EXCLUDED.is_custom_password,
        reset_by_admin = FALSE,
        updated_by_role = 'operator',
        updated_at = NOW()`,
      [npsn, `op_${npsn}`, nextHash, isCustom]
    );

    res.json({
      ok: true,
      token: createOperatorToken(npsn),
      message: 'PIN / Password akun operator berhasil diperbarui. Gunakan PIN baru ini pada login berikutnya.',
    });
  } catch (err) {
    handleApiError(res, err, 'Gagal memperbarui PIN / Password operator.');
  }
});

portalApiRouter.get('/operator-auth/statuses', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin) {
      res.status(403).json({ ok: false, error: 'Akses ditolak. Khusus Admin Dinas.' });
      return;
    }
    const pool = await ensureDatabaseSchema();
    const result = await pool.query(
      'SELECT npsn, is_custom_password, reset_by_admin, updated_by_role, updated_at FROM portal_operator_auth'
    );
    const statuses = result.rows.map((r) => ({
      npsn: String(r.npsn),
      isCustomPassword: Boolean(r.is_custom_password),
      resetByAdmin: Boolean(r.reset_by_admin),
      updatedByRole: r.updated_by_role === 'admin' ? 'admin' : 'operator',
      updatedAt:
        r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at || ''),
    }));
    res.json({ ok: true, statuses });
  } catch (err) {
    handleApiError(res, err, 'Gagal memuat status akun operator.');
  }
});

portalApiRouter.post('/operator-auth/:npsn/reset', async (req: Request, res: Response) => {
  const npsn = cleanNpsn8(req.params.npsn);
  if (!npsn) {
    res.status(400).json({ ok: false, message: 'NPSN wajib terdiri dari 8 digit angka.' });
    return;
  }

  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin) {
      res.status(403).json({
        ok: false,
        message: 'Silakan masuk sebagai Admin Penuh terlebih dahulu untuk mereset sandi operator.',
      });
      return;
    }

    const customNew = String(req.body?.customNewPassword ?? '').trim();
    const pool = await ensureDatabaseSchema();

    if (!customNew || customNew === npsn) {
      await pool.query('DELETE FROM portal_operator_auth WHERE npsn = $1', [npsn]);
      await pool.query(
        'UPDATE portal_schools SET password_enabled = FALSE, operator_password_hash = $1, updated_at = NOW() WHERE npsn = $2',
        ['', npsn]
      );
      res.json({
        ok: true,
        mode: 'default',
        passwordInfo: npsn,
        message: `Sandi login operator NPSN ${npsn} berhasil direset ke default (Username: ${npsn} · Password: ${npsn}).`,
      });
      return;
    }

    if (customNew.length < 4) {
      res.status(400).json({ ok: false, message: 'Password baru minimal 4 karakter.' });
      return;
    }

    const nextHash = hashPasswordScrypt(customNew);
    await pool.query(
      `INSERT INTO portal_operator_auth (
        npsn, owner_id, password_hash, is_custom_password, reset_by_admin, updated_by_role, created_at, updated_at
      )
      VALUES ($1, $2, $3, TRUE, TRUE, 'admin', NOW(), NOW())
      ON CONFLICT (npsn) DO UPDATE SET
        owner_id = EXCLUDED.owner_id,
        password_hash = EXCLUDED.password_hash,
        is_custom_password = TRUE,
        reset_by_admin = TRUE,
        updated_by_role = 'admin',
        updated_at = NOW()`,
      [npsn, authCtx.actorId, nextHash]
    );

    res.json({
      ok: true,
      mode: 'custom',
      passwordInfo: customNew,
      message: `Sandi login operator NPSN ${npsn} berhasil disetel ke "${customNew}". Operator dapat langsung login dan menggantinya kembali.`,
    });
  } catch (err) {
    handleApiError(res, err, 'Gagal mereset sandi operator.');
  }
});

// =============================================================================
// MASTER SCHOOLS (DATABASE SATUAN PENDIDIKAN)
// =============================================================================

portalApiRouter.get('/master-schools', async (_req: Request, res: Response) => {
  try {
    if (!isDatabaseConfigured()) {
      res.json({ ok: true, schools: MASTER_SEKOLAH_NORMALIZED, isCustom: false });
      return;
    }
    const data = await masterSchoolsCache.get(
      async () => {
        const pool = await ensureDatabaseSchema();
        const result = await pool.query(
          `SELECT npsn, nama_sekolah, jenjang, status_sekolah, kabupaten_kota
           FROM portal_master_schools
           ORDER BY kabupaten_kota ASC, jenjang ASC, nama_sekolah ASC`
        );
        if (result.rows.length === 0) {
          return { schools: MASTER_SEKOLAH_NORMALIZED, isCustom: false };
        }
        const schools: NormalizedMasterSchool[] = result.rows.map((r) => ({
          npsn: String(r.npsn),
          namaSekolah: String(r.nama_sekolah),
          jenjang: normalizeJenjang(r.jenjang),
          statusSekolah: normalizeStatusSekolah(r.status_sekolah),
          kabupatenKota: normalizeKabupatenResmi(String(r.kabupaten_kota)),
        }));
        return { schools, isCustom: true };
      },
      { fallbackOnTransientError: { schools: MASTER_SEKOLAH_NORMALIZED, isCustom: false } }
    );
    res.json({ ok: true, ...data });
  } catch (err) {
    handleApiError(res, err, 'Gagal memuat Database Satuan Pendidikan.');
  }
});

portalApiRouter.post('/master-schools', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin) {
      res.status(403).json({
        ok: false,
        error: 'Silakan masuk sebagai Admin Penuh terlebih dahulu untuk memperbarui Database Satuan Pendidikan.',
      });
      return;
    }

    const incoming = Array.isArray(req.body?.schools)
      ? (req.body.schools as NormalizedMasterSchool[])
      : [];
    const mode = req.body?.mode === 'merge' ? 'merge' : 'replace';

    const result = await withTransaction(async (client) => {
      const map = new Map<string, NormalizedMasterSchool>();
      if (mode === 'merge') {
        const existingRes = await client.query('SELECT * FROM portal_master_schools');
        if (existingRes.rows.length > 0) {
          for (const r of existingRes.rows) {
            map.set(String(r.npsn), {
              npsn: String(r.npsn),
              namaSekolah: String(r.nama_sekolah),
              jenjang: normalizeJenjang(r.jenjang),
              statusSekolah: normalizeStatusSekolah(r.status_sekolah),
              kabupatenKota: normalizeKabupatenResmi(String(r.kabupaten_kota)),
            });
          }
        } else {
          for (const m of MASTER_SEKOLAH_NORMALIZED) {
            map.set(m.npsn, m);
          }
        }
      }

      let added = 0;
      let updated = 0;
      for (const row of incoming) {
        const npsn = String(row?.npsn ?? '').replace(/\D/g, '').slice(0, 12);
        if (!npsn) continue;
        const normalized: NormalizedMasterSchool = {
          npsn,
          namaSekolah: clampStr(row.namaSekolah, 200, `Sekolah ${npsn}`),
          jenjang: normalizeJenjang(row.jenjang),
          statusSekolah: normalizeStatusSekolah(row.statusSekolah),
          kabupatenKota: normalizeKabupatenResmi(row.kabupatenKota),
        };
        if (map.has(npsn)) updated += 1;
        else added += 1;
        map.set(npsn, normalized);
      }

      const finalList = Array.from(map.values()).sort(
        (a, b) =>
          a.kabupatenKota.localeCompare(b.kabupatenKota, 'id') ||
          a.jenjang.localeCompare(b.jenjang, 'id') ||
          a.namaSekolah.localeCompare(b.namaSekolah, 'id')
      );

      await client.query('DELETE FROM portal_master_schools');
      if (finalList.length > 0) {
        const npsns = finalList.map((r) => r.npsn);
        const names = finalList.map((r) => r.namaSekolah);
        const jenjangs = finalList.map((r) => r.jenjang);
        const statuses = finalList.map((r) => r.statusSekolah);
        const kabs = finalList.map((r) => r.kabupatenKota);

        await client.query(
          `INSERT INTO portal_master_schools (
            npsn, nama_sekolah, jenjang, status_sekolah, kabupaten_kota, updated_by, updated_at
          )
          SELECT u.npsn, u.nama, u.jenjang, u.status, u.kab, $6, NOW()
          FROM unnest($1::varchar[], $2::varchar[], $3::varchar[], $4::varchar[], $5::varchar[])
            AS u(npsn, nama, jenjang, status, kab)`,
          [npsns, names, jenjangs, statuses, kabs, authCtx.actorId]
        );
      }

      return { total: finalList.length, added, updated, schools: finalList };
    });

    masterSchoolsCache.set({ schools: result.schools, isCustom: true });
    res.json({ ok: true, ...result });
  } catch (err) {
    handleApiError(res, err, 'Gagal menyimpan Database Satuan Pendidikan.');
  }
});

portalApiRouter.delete('/master-schools', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin) {
      res.status(403).json({
        ok: false,
        error: 'Silakan masuk dengan akun Google Admin terlebih dahulu untuk mereset Database Satuan Pendidikan.',
      });
      return;
    }
    const pool = await ensureDatabaseSchema();
    await pool.query('DELETE FROM portal_master_schools');
    masterSchoolsCache.set({ schools: MASTER_SEKOLAH_NORMALIZED, isCustom: false });
    res.json({ ok: true, schools: MASTER_SEKOLAH_NORMALIZED });
  } catch (err) {
    handleApiError(res, err, 'Gagal mereset Database Satuan Pendidikan.');
  }
});

// =============================================================================
// MAINTENANCE CONFIG
// =============================================================================

portalApiRouter.get('/settings/maintenance', async (_req: Request, res: Response) => {
  try {
    if (!isDatabaseConfigured()) {
      res.json({ ok: true, config: DEFAULT_MAINTENANCE });
      return;
    }
    const config = await maintenanceCache.get(
      async () => {
        const pool = await ensureDatabaseSchema();
        const result = await pool.query(
          "SELECT value, updated_at FROM portal_settings WHERE key = 'maintenance'"
        );
        if (result.rows.length === 0) {
          return DEFAULT_MAINTENANCE;
        }
        const v = (result.rows[0].value || {}) as Partial<typeof DEFAULT_MAINTENANCE>;
        const updatedAt =
          result.rows[0].updated_at instanceof Date
            ? result.rows[0].updated_at.toISOString()
            : String(v.updatedAt || '');
        return {
          enabled: Boolean(v.enabled),
          title: clampStr(v.title, 120, DEFAULT_MAINTENANCE.title),
          message: clampStr(v.message, 600, DEFAULT_MAINTENANCE.message),
          estimatedUntil: clampStr(v.estimatedUntil, 120),
          updatedAt,
        };
      },
      { fallbackOnTransientError: DEFAULT_MAINTENANCE }
    );
    res.json({ ok: true, config });
  } catch (err) {
    handleApiError(res, err, 'Gagal memuat pengaturan mode maintenance.');
  }
});

portalApiRouter.put('/settings/maintenance', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin) {
      res.status(403).json({
        ok: false,
        error: 'Silakan masuk sebagai Admin Penuh terlebih dahulu untuk mengubah status Mode Maintenance.',
      });
      return;
    }

    const title = clampStr(req.body?.title, 120, DEFAULT_MAINTENANCE.title);
    const message = clampStr(req.body?.message, 600, DEFAULT_MAINTENANCE.message);
    const estimatedUntil = clampStr(req.body?.estimatedUntil, 120);
    const enabled = Boolean(req.body?.enabled);

    const payload = { enabled, title, message, estimatedUntil };
    const pool = await ensureDatabaseSchema();
    await pool.query(
      `INSERT INTO portal_settings (key, value, updated_by, updated_at)
       VALUES ('maintenance', $1::jsonb, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET
         value = EXCLUDED.value,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [JSON.stringify(payload), authCtx.actorId]
    );

    const savedConfig = { ...payload, updatedAt: new Date().toISOString() };
    maintenanceCache.set(savedConfig);
    res.json({ ok: true, config: savedConfig });
  } catch (err) {
    handleApiError(res, err, 'Gagal menyimpan pengaturan Mode Maintenance.');
  }
});

// =============================================================================
// DATA PULL MODE CONFIG (MODE PENARIKAN DATA — TUTUP INPUT OPERATOR)
// =============================================================================

portalApiRouter.get('/settings/data-pull-mode', async (_req: Request, res: Response) => {
  try {
    if (!isDatabaseConfigured()) {
      res.json({ ok: true, config: DEFAULT_DATA_PULL_MODE });
      return;
    }
    const config = await dataPullModeCache.get(
      async () => {
        const pool = await ensureDatabaseSchema();
        const result = await pool.query(
          "SELECT value, updated_at FROM portal_settings WHERE key = 'data_pull_mode'"
        );
        if (result.rows.length === 0) {
          return DEFAULT_DATA_PULL_MODE;
        }
        const v = (result.rows[0].value || {}) as Partial<typeof DEFAULT_DATA_PULL_MODE>;
        const updatedAt =
          result.rows[0].updated_at instanceof Date
            ? result.rows[0].updated_at.toISOString()
            : String(v.updatedAt || '');
        return {
          enabled: Boolean(v.enabled),
          title: clampStr(v.title, 120, DEFAULT_DATA_PULL_MODE.title),
          message: clampStr(v.message, 600, DEFAULT_DATA_PULL_MODE.message),
          estimatedUntil: clampStr(v.estimatedUntil, 120),
          updatedAt,
        };
      },
      { fallbackOnTransientError: DEFAULT_DATA_PULL_MODE }
    );
    res.json({ ok: true, config });
  } catch (err) {
    handleApiError(res, err, 'Gagal memuat pengaturan Mode Penarikan Data.');
  }
});

portalApiRouter.put('/settings/data-pull-mode', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin) {
      res.status(403).json({
        ok: false,
        error:
          'Silakan masuk sebagai Admin Penuh terlebih dahulu untuk mengubah status Mode Penarikan Data.',
      });
      return;
    }

    const title = clampStr(req.body?.title, 120, DEFAULT_DATA_PULL_MODE.title);
    const message = clampStr(req.body?.message, 600, DEFAULT_DATA_PULL_MODE.message);
    const estimatedUntil = clampStr(req.body?.estimatedUntil, 120);
    const enabled = Boolean(req.body?.enabled);

    const payload = { enabled, title, message, estimatedUntil };
    const pool = await ensureDatabaseSchema();
    await pool.query(
      `INSERT INTO portal_settings (key, value, updated_by, updated_at)
       VALUES ('data_pull_mode', $1::jsonb, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET
         value = EXCLUDED.value,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [JSON.stringify(payload), authCtx.actorId]
    );

    const savedConfig = { ...payload, updatedAt: new Date().toISOString() };
    dataPullModeCache.set(savedConfig);
    res.json({ ok: true, config: savedConfig });
  } catch (err) {
    handleApiError(res, err, 'Gagal menyimpan pengaturan Mode Penarikan Data.');
  }
});

portalApiRouter.get('/settings/announcement', async (_req: Request, res: Response) => {
  try {
    if (!isDatabaseConfigured()) {
      res.json({ ok: true, config: DEFAULT_ANNOUNCEMENT });
      return;
    }
    const config = await announcementCache.get(
      async () => {
        const pool = await ensureDatabaseSchema();
        const result = await pool.query(
          "SELECT value, updated_at FROM portal_settings WHERE key = 'announcement'"
        );
        if (result.rows.length === 0) {
          return DEFAULT_ANNOUNCEMENT;
        }
        const v = (result.rows[0].value || {}) as Partial<typeof DEFAULT_ANNOUNCEMENT>;
        const updatedAt =
          result.rows[0].updated_at instanceof Date
            ? result.rows[0].updated_at.toISOString()
            : String(v.updatedAt || '');
        const enabled = typeof v.enabled === 'boolean' ? v.enabled : DEFAULT_ANNOUNCEMENT.enabled;
        const fallbackLabel = clampStr(v.label, 30, DEFAULT_ANNOUNCEMENT.label);
        const fallbackMessage = clampStr(v.message, 1000, DEFAULT_ANNOUNCEMENT.message);
        const items = sanitizeAnnouncementItems(v.items, enabled, fallbackLabel, fallbackMessage);
        const firstActive = items.find((it) => it.enabled && it.message) || items[0];
        return {
          enabled,
          label: firstActive?.label || fallbackLabel,
          message: firstActive?.message || fallbackMessage,
          items,
          updatedAt,
        };
      },
      { fallbackOnTransientError: DEFAULT_ANNOUNCEMENT }
    );
    res.json({ ok: true, config });
  } catch (err) {
    handleApiError(res, err, 'Gagal memuat pengaturan pengumuman running text.');
  }
});

portalApiRouter.put('/settings/announcement', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin) {
      res.status(403).json({
        ok: false,
        error: 'Silakan masuk sebagai Admin Penuh terlebih dahulu untuk mengubah pengumuman running text.',
      });
      return;
    }

    const enabled = Boolean(req.body?.enabled);
    const fallbackLabel = clampStr(req.body?.label, 30, DEFAULT_ANNOUNCEMENT.label);
    const fallbackMessage = clampStr(req.body?.message, 1000, '');
    const items = Array.isArray(req.body?.items)
      ? req.body.items
          .slice(0, 15)
          .map((item: unknown, idx: number) => {
            const obj = (item || {}) as Partial<AnnouncementRowPayload>;
            return {
              id: clampStr(obj.id, 48, `ann_${idx + 1}`),
              enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
              label: clampStr(obj.label, 30, 'Pengumuman'),
              message: clampStr(obj.message, 1000, ''),
            };
          })
          .filter((it: AnnouncementRowPayload) => it.message.length > 0)
      : sanitizeAnnouncementItems(undefined, enabled, fallbackLabel, fallbackMessage);

    const firstActive = items.find((it: AnnouncementRowPayload) => it.enabled && it.message) || items[0];
    const payload = {
      enabled,
      label: firstActive?.label || fallbackLabel,
      message: firstActive?.message || fallbackMessage,
      items,
    };
    const pool = await ensureDatabaseSchema();
    await pool.query(
      `INSERT INTO portal_settings (key, value, updated_by, updated_at)
       VALUES ('announcement', $1::jsonb, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET
         value = EXCLUDED.value,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [JSON.stringify(payload), authCtx.actorId]
    );

    const savedConfig = { ...payload, updatedAt: new Date().toISOString() };
    announcementCache.set(savedConfig);
    res.json({ ok: true, config: savedConfig });
  } catch (err) {
    handleApiError(res, err, 'Gagal menyimpan pengaturan pengumuman running text.');
  }
});

// =============================================================================
// OPERATOR PRESENCE
// =============================================================================

portalApiRouter.post('/presence', async (req: Request, res: Response) => {
  const npsn = cleanNpsn8(req.body?.npsn);
  if (!npsn) {
    res.status(400).json({ ok: false });
    return;
  }
  try {
    if (!isDatabaseConfigured()) {
      res.json({ ok: true });
      return;
    }
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin && authCtx.operator?.npsn !== npsn) {
      res.status(401).json({ ok: false });
      return;
    }

    const activity =
      req.body?.activity === 'inputting'
        ? 'inputting'
        : req.body?.activity === 'offline'
          ? 'offline'
          : 'online';
    const pool = await ensureDatabaseSchema();
    await pool.query(
      `INSERT INTO portal_presence (
        npsn, nama_sekolah, jenjang, kabupaten_kota, activity, current_section, session_id, last_active_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())
      ON CONFLICT (npsn) DO UPDATE SET
        nama_sekolah = EXCLUDED.nama_sekolah,
        jenjang = EXCLUDED.jenjang,
        kabupaten_kota = EXCLUDED.kabupaten_kota,
        activity = EXCLUDED.activity,
        current_section = EXCLUDED.current_section,
        session_id = EXCLUDED.session_id,
        last_active_at = NOW(),
        updated_at = NOW()`,
      [
        npsn,
        clampStr(req.body?.namaSekolah, 200),
        normalizeJenjang(req.body?.jenjang),
        clampStr(req.body?.kabupatenKota, 80),
        activity,
        clampStr(req.body?.currentSection, 60),
        clampStr(req.body?.sessionId, 64),
      ]
    );
    if (activity === 'offline') {
      activePresenceCache.invalidate();
    }
    res.json({ ok: true });
  } catch (err) {
    if (isTransientConnectionError(err)) {
      // Heartbeat presence bersifat non-kritis: jangan membanjiri log/error jika DB sedang sibuk sesaat
      res.json({ ok: true, skipped: true });
      return;
    }
    handleApiError(res, err, 'Gagal melaporkan kehadiran operator.');
  }
});

portalApiRouter.get('/presence/active', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdminViewer && !authCtx.operator?.npsn) {
      res.status(403).json({
        ok: false,
        error: 'Masuk sebagai Admin Dinas, Mode Presentasi, atau Operator Sekolah untuk melihat daftar operator online.',
      });
      return;
    }
    const items = await activePresenceCache.get(
      async () => {
        const pool = await ensureDatabaseSchema();
        const cutoff = new Date(Date.now() - OPERATOR_ONLINE_WINDOW_MS);
        const result = await pool.query(
          `SELECT npsn, nama_sekolah, jenjang, kabupaten_kota, activity, current_section, session_id, last_active_at
           FROM portal_presence
           WHERE activity IN ('online', 'inputting') AND last_active_at >= $1
           ORDER BY (CASE WHEN activity = 'inputting' THEN 0 ELSE 1 END) ASC, last_active_at DESC
           LIMIT 200`,
          [cutoff]
        );
        return result.rows.map((r) => ({
          npsn: String(r.npsn),
          namaSekolah: String(r.nama_sekolah || ''),
          jenjang: normalizeJenjang(r.jenjang),
          kabupatenKota: String(r.kabupaten_kota || ''),
          activity: (r.activity === 'inputting' ? 'inputting' : 'online') as 'online' | 'inputting',
          currentSection: String(r.current_section || ''),
          sessionId: String(r.session_id || ''),
          lastActiveMs:
            r.last_active_at instanceof Date ? r.last_active_at.getTime() : Date.now(),
        }));
      },
      { fallbackOnTransientError: [] }
    );
    const safeItems = authCtx.isAdminViewer
      ? items
      : items.map((item) => ({
          ...item,
          sessionId: '',
        }));
    res.json({ ok: true, items: safeItems });
  } catch (err) {
    handleApiError(res, err, 'Gagal memuat daftar operator online.');
  }
});

// Status Admin Dinas Online agar operator mengetahui jika Admin sedang aktif / siap dibantu
portalApiRouter.post('/presence/admin', async (req: Request, res: Response) => {
  try {
    if (!isDatabaseConfigured()) {
      res.json({ ok: true });
      return;
    }
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin) {
      res.status(403).json({ ok: false });
      return;
    }
    const online = req.body?.online !== false;
    const payload = {
      online,
      lastActiveMs: Date.now(),
    };
    const pool = await ensureDatabaseSchema();
    await pool.query(
      `INSERT INTO portal_settings (key, value, updated_by, updated_at)
       VALUES ('admin_presence', $1::jsonb, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET
         value = EXCLUDED.value,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [JSON.stringify(payload), authCtx.actorId]
    );
    adminPresenceCache.set(payload);
    res.json({ ok: true, ...payload });
  } catch (err) {
    if (isTransientConnectionError(err)) {
      res.json({ ok: true, skipped: true });
      return;
    }
    handleApiError(res, err, 'Gagal memperbarui status kehadiran Admin.');
  }
});

portalApiRouter.get('/presence/admin-status', async (_req: Request, res: Response) => {
  try {
    if (!isDatabaseConfigured()) {
      res.json({ ok: true, adminOnline: false, lastActiveMs: null });
      return;
    }
    const raw = await adminPresenceCache.get(
      async () => {
        const pool = await ensureDatabaseSchema();
        const result = await pool.query(
          "SELECT value FROM portal_settings WHERE key = 'admin_presence'"
        );
        if (result.rows.length === 0) {
          return { online: false, lastActiveMs: null };
        }
        const val = (result.rows[0].value || {}) as { online?: boolean; lastActiveMs?: number };
        const lastActiveMs = Number(val.lastActiveMs || 0);
        return {
          online: Boolean(val.online),
          lastActiveMs: lastActiveMs > 0 ? lastActiveMs : null,
        };
      },
      { fallbackOnTransientError: { online: false, lastActiveMs: null } }
    );
    const adminOnline =
      Boolean(raw.online) &&
      Boolean(raw.lastActiveMs) &&
      Date.now() - (raw.lastActiveMs || 0) <= OPERATOR_ONLINE_WINDOW_MS;
    res.json({ ok: true, adminOnline, lastActiveMs: raw.lastActiveMs });
  } catch (err) {
    handleApiError(res, err, 'Gagal memeriksa status online Admin Dinas.');
  }
});

// =============================================================================
// CHAT ADMIN <-> OPERATOR / PENGUNJUNG
// =============================================================================

function mapThreadRow(r: Record<string, unknown>) {
  return {
    threadId: String(r.thread_id),
    ownerId: String(r.owner_id),
    senderName: String(r.sender_name || 'Pengguna Portal'),
    npsn: String(r.npsn || ''),
    namaSekolah: String(r.nama_sekolah || ''),
    lastMessage: String(r.last_message || ''),
    lastSenderRole: r.last_sender_role === 'admin' ? 'admin' : 'operator',
    status: r.status === 'resolved' ? 'resolved' : 'open',
    unreadByAdmin: Number(r.unread_by_admin || 0),
    unreadByOperator: Number(r.unread_by_operator || 0),
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : null,
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : null,
  };
}

function canAccessThread(
  authCtx: Awaited<ReturnType<typeof resolveRequestAuth>>,
  threadId: string
): boolean {
  if (authCtx.isAdmin) return true;
  if (authCtx.firebaseUser && authCtx.firebaseUser.uid === threadId) return true;
  if (authCtx.operator && `op_${authCtx.operator.npsn}` === threadId) return true;
  return false;
}

portalApiRouter.get('/chat/threads', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin) {
      res.status(403).json({ ok: false, error: 'Akses kotak masuk chat hanya untuk Admin Dinas.' });
      return;
    }
    const pool = await ensureDatabaseSchema();
    const result = await pool.query(
      'SELECT * FROM portal_chat_threads ORDER BY (unread_by_admin > 0) DESC, updated_at DESC LIMIT 800'
    );
    res.json({ ok: true, threads: result.rows.map(mapThreadRow) });
  } catch (err) {
    handleApiError(res, err, 'Gagal memuat daftar percakapan.');
  }
});

portalApiRouter.get('/chat/threads/:threadId', async (req: Request, res: Response) => {
  const threadId = clampStr(req.params.threadId, 128);
  if (!threadId) {
    res.status(400).json({ ok: false, error: 'ID percakapan tidak valid.' });
    return;
  }
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!canAccessThread(authCtx, threadId)) {
      res.status(403).json({ ok: false, error: 'Akses percakapan ditolak.' });
      return;
    }
    const pool = await ensureDatabaseSchema();
    const result = await pool.query('SELECT * FROM portal_chat_threads WHERE thread_id = $1', [
      threadId,
    ]);
    res.json({
      ok: true,
      thread: result.rows.length > 0 ? mapThreadRow(result.rows[0]) : null,
    });
  } catch (err) {
    handleApiError(res, err, 'Gagal memuat percakapan.');
  }
});

portalApiRouter.get('/chat/threads/:threadId/messages', async (req: Request, res: Response) => {
  const threadId = clampStr(req.params.threadId, 128);
  if (!threadId) {
    res.status(400).json({ ok: false, error: 'ID percakapan tidak valid.' });
    return;
  }
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!canAccessThread(authCtx, threadId)) {
      res.status(403).json({ ok: false, error: 'Akses pesan ditolak.' });
      return;
    }
    const pool = await ensureDatabaseSchema();
    const result = await pool.query(
      `SELECT id, thread_id, owner_id, sender_uid, sender_name, sender_role, text, created_at
       FROM portal_chat_messages
       WHERE thread_id = $1
       ORDER BY created_at DESC
       LIMIT 80`,
      [threadId]
    );
    const messages = result.rows
      .map((r) => ({
        id: String(r.id),
        threadId: String(r.thread_id),
        ownerId: String(r.owner_id),
        senderUid: String(r.sender_uid),
        senderName: String(r.sender_name || 'Pengguna'),
        senderRole: r.sender_role === 'admin' ? 'admin' : 'operator',
        text: String(r.text || ''),
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : null,
      }))
      .reverse();
    res.json({ ok: true, messages });
  } catch (err) {
    handleApiError(res, err, 'Gagal memuat pesan percakapan.');
  }
});

portalApiRouter.post('/chat/operator-message', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    const text = clampStr(req.body?.text, 1000);
    if (!text) {
      res.status(400).json({ ok: false, error: 'Isi pesan tidak boleh kosong.' });
      return;
    }

    const mode = req.body?.mode === 'npsn' ? 'npsn' : 'google';
    let threadId = '';
    let senderUid = '';
    let npsn = '';
    let namaSekolah = '';
    let senderName = '';

    if (mode === 'npsn') {
      const cleanNpsn = cleanNpsn8(req.body?.npsn);
      if (!cleanNpsn || authCtx.operator?.npsn !== cleanNpsn) {
        res.status(401).json({ ok: false, error: 'Sesi NPSN operator tidak valid atau telah berakhir.' });
        return;
      }
      threadId = `op_${cleanNpsn}`;
      senderUid = threadId;
      npsn = cleanNpsn;
      namaSekolah = clampStr(req.body?.namaSekolah, 200, `Sekolah ${cleanNpsn}`);
      senderName = clampStr(req.body?.senderName, 120, `Operator ${namaSekolah}`);
    } else {
      if (!authCtx.firebaseUser || !authCtx.firebaseUser.emailVerified) {
        res.status(401).json({
          ok: false,
          error: 'Silakan masuk dengan akun Google terlebih dahulu untuk mengirim pesan ke Admin.',
        });
        return;
      }
      threadId = authCtx.firebaseUser.uid;
      senderUid = authCtx.firebaseUser.uid;
      npsn = cleanNpsn8(req.body?.npsn);
      namaSekolah = clampStr(req.body?.namaSekolah, 200);
      senderName = clampStr(req.body?.senderName, 120, authCtx.firebaseUser.name || 'Pengguna Portal');
    }

    const preview = text.slice(0, 500);
    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO portal_chat_threads (
          thread_id, owner_id, sender_name, npsn, nama_sekolah, last_message,
          last_sender_role, status, unread_by_admin, unread_by_operator, created_at, updated_at
        )
        VALUES ($1, $1, $2, $3, $4, $5, 'operator', 'open', 1, 0, NOW(), NOW())
        ON CONFLICT (thread_id) DO UPDATE SET
          sender_name = EXCLUDED.sender_name,
          npsn = CASE WHEN EXCLUDED.npsn <> '' THEN EXCLUDED.npsn ELSE portal_chat_threads.npsn END,
          nama_sekolah = CASE WHEN EXCLUDED.nama_sekolah <> '' THEN EXCLUDED.nama_sekolah ELSE portal_chat_threads.nama_sekolah END,
          last_message = EXCLUDED.last_message,
          last_sender_role = 'operator',
          status = 'open',
          unread_by_admin = LEAST(1000, portal_chat_threads.unread_by_admin + 1),
          unread_by_operator = 0,
          updated_at = NOW()`,
        [threadId, senderName, npsn, namaSekolah, preview]
      );

      await client.query(
        `INSERT INTO portal_chat_messages (
          thread_id, owner_id, sender_uid, sender_name, sender_role, text, created_at
        )
        VALUES ($1, $1, $2, $3, 'operator', $4, NOW())`,
        [threadId, senderUid, senderName, text]
      );
    });

    res.json({ ok: true, threadId });
  } catch (err) {
    handleApiError(res, err, 'Gagal mengirim pesan ke Admin.');
  }
});

portalApiRouter.post('/chat/admin-reply', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin) {
      res.status(403).json({
        ok: false,
        error: 'Masuk sebagai Admin Penuh terlebih dahulu untuk membalas chat.',
      });
      return;
    }

    const threadId = clampStr(req.body?.threadId, 128);
    const text = clampStr(req.body?.text, 1000);
    if (!threadId || !text) {
      res.status(400).json({ ok: false, error: 'ID utas dan isi balasan wajib diisi.' });
      return;
    }

    const adminName = clampStr(authCtx.actorName, 120, 'Admin Dinas Pendidikan');
    const preview = text.slice(0, 500);

    await withTransaction(async (client) => {
      const updated = await client.query(
        `UPDATE portal_chat_threads
         SET last_message = $2,
             last_sender_role = 'admin',
             status = 'open',
             unread_by_admin = 0,
             unread_by_operator = LEAST(1000, unread_by_operator + 1),
             updated_at = NOW()
         WHERE thread_id = $1
         RETURNING thread_id`,
        [threadId, preview]
      );
      if (updated.rows.length === 0) {
        throw Object.assign(new Error('Utas percakapan tidak ditemukan.'), { statusCode: 404 });
      }
      await client.query(
        `INSERT INTO portal_chat_messages (
          thread_id, owner_id, sender_uid, sender_name, sender_role, text, created_at
        )
        VALUES ($1, $1, $2, $3, 'admin', $4, NOW())`,
        [threadId, authCtx.actorId, adminName, text]
      );
    });

    res.json({ ok: true });
  } catch (err) {
    const status = (err as { statusCode?: number })?.statusCode;
    if (status && status >= 400 && status < 500 && err instanceof Error) {
      res.status(status).json({ ok: false, error: err.message });
      return;
    }
    handleApiError(res, err, 'Gagal mengirim balasan Admin.');
  }
});

portalApiRouter.post('/chat/admin-direct', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin) {
      res.status(403).json({
        ok: false,
        error: 'Masuk sebagai Admin Penuh terlebih dahulu untuk mengirim pesan ke operator.',
      });
      return;
    }

    const npsn = cleanNpsn8(req.body?.npsn);
    const text = clampStr(req.body?.text, 1000);
    if (!npsn) {
      res.status(400).json({ ok: false, error: 'NPSN sekolah harus terdiri dari 8 digit angka.' });
      return;
    }
    if (!text) {
      res.status(400).json({ ok: false, error: 'Isi pesan tidak boleh kosong.' });
      return;
    }

    const threadId = `op_${npsn}`;
    const namaSekolah = clampStr(req.body?.namaSekolah, 200, `Sekolah ${npsn}`);
    const senderName = `Operator ${namaSekolah}`.slice(0, 120);
    const adminName = clampStr(authCtx.actorName, 120, 'Admin Dinas Pendidikan');
    const preview = text.slice(0, 500);

    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO portal_chat_threads (
          thread_id, owner_id, sender_name, npsn, nama_sekolah, last_message,
          last_sender_role, status, unread_by_admin, unread_by_operator, created_at, updated_at
        )
        VALUES ($1, $1, $2, $3, $4, $5, 'admin', 'open', 0, 1, NOW(), NOW())
        ON CONFLICT (thread_id) DO UPDATE SET
          last_message = EXCLUDED.last_message,
          last_sender_role = 'admin',
          status = 'open',
          unread_by_admin = 0,
          unread_by_operator = LEAST(1000, portal_chat_threads.unread_by_operator + 1),
          updated_at = NOW()`,
        [threadId, senderName, npsn, namaSekolah, preview]
      );

      await client.query(
        `INSERT INTO portal_chat_messages (
          thread_id, owner_id, sender_uid, sender_name, sender_role, text, created_at
        )
        VALUES ($1, $1, $2, $3, 'admin', $4, NOW())`,
        [threadId, authCtx.actorId, adminName, text]
      );
    });

    res.json({ ok: true, threadId });
  } catch (err) {
    handleApiError(res, err, 'Gagal mengirim pesan langsung ke operator.');
  }
});

portalApiRouter.post('/chat/threads/:threadId/read', async (req: Request, res: Response) => {
  const threadId = clampStr(req.params.threadId, 128);
  const by = req.body?.by === 'admin' ? 'admin' : 'operator';
  if (!threadId) {
    res.status(400).json({ ok: false });
    return;
  }
  try {
    const authCtx = await resolveRequestAuth(req);
    if (by === 'admin' && !authCtx.isAdmin) {
      res.status(403).json({ ok: false });
      return;
    }
    if (by === 'operator' && !canAccessThread(authCtx, threadId)) {
      res.status(403).json({ ok: false });
      return;
    }
    const pool = await ensureDatabaseSchema();
    if (by === 'admin') {
      await pool.query(
        'UPDATE portal_chat_threads SET unread_by_admin = 0 WHERE thread_id = $1',
        [threadId]
      );
    } else {
      await pool.query(
        'UPDATE portal_chat_threads SET unread_by_operator = 0 WHERE thread_id = $1',
        [threadId]
      );
    }
    res.json({ ok: true });
  } catch (err) {
    handleApiError(res, err, 'Gagal memperbarui status baca chat.');
  }
});

portalApiRouter.patch('/chat/threads/:threadId/status', async (req: Request, res: Response) => {
  const threadId = clampStr(req.params.threadId, 128);
  const status = req.body?.status === 'resolved' ? 'resolved' : 'open';
  if (!threadId) {
    res.status(400).json({ ok: false });
    return;
  }
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin) {
      res.status(403).json({
        ok: false,
        error: `Hubungkan akun Google Admin (${ADMIN_EMAIL}) terlebih dahulu.`,
      });
      return;
    }
    const pool = await ensureDatabaseSchema();
    await pool.query(
      'UPDATE portal_chat_threads SET status = $2, unread_by_admin = 0, updated_at = NOW() WHERE thread_id = $1',
      [threadId, status]
    );
    res.json({ ok: true });
  } catch (err) {
    handleApiError(res, err, 'Gagal mengubah status percakapan.');
  }
});

// =============================================================================
// BROADCAST PESAN ADMIN KE SEMUA OPERATOR SEKOLAH
// =============================================================================

interface BroadcastLogEntry {
  id: string;
  text: string;
  target: 'all' | 'online' | 'reported' | 'unreported';
  jenjang: string;
  kabupatenKota: string;
  sentCount: number;
  senderName: string;
  sentAt: string;
}

portalApiRouter.get('/chat/broadcast-history', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin) {
      res.status(403).json({ ok: false, error: 'Akses riwayat broadcast hanya untuk Admin Dinas.' });
      return;
    }
    const pool = await ensureDatabaseSchema();
    const result = await pool.query(
      "SELECT value FROM portal_settings WHERE key = 'chat_broadcast_history'"
    );
    const raw = result.rows.length > 0 ? result.rows[0].value : null;
    const items = Array.isArray(raw) ? (raw as BroadcastLogEntry[]) : [];
    res.json({ ok: true, items });
  } catch (err) {
    handleApiError(res, err, 'Gagal memuat riwayat broadcast.');
  }
});

portalApiRouter.post('/chat/admin-broadcast', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdmin) {
      res.status(403).json({
        ok: false,
        error: 'Masuk sebagai Admin Penuh terlebih dahulu untuk mengirim pesan broadcast.',
      });
      return;
    }

    const rawText = clampStr(req.body?.text, 940);
    if (!rawText) {
      res.status(400).json({ ok: false, error: 'Isi pesan broadcast tidak boleh kosong.' });
      return;
    }

    const rawTarget = String(req.body?.target || 'all');
    const target: 'all' | 'online' | 'reported' | 'unreported' =
      rawTarget === 'online' || rawTarget === 'reported' || rawTarget === 'unreported'
        ? rawTarget
        : 'all';
    const jenjangFilter = clampStr(req.body?.jenjang, 16, 'Semua');
    const kabFilter = clampStr(req.body?.kabupatenKota, 80, 'Semua');

    const adminName = clampStr(authCtx.actorName, 120, 'Admin Dinas Pendidikan');
    const formattedText = `[BROADCAST ADMIN]\n${rawText}`.slice(0, 1000);
    const preview = `[Broadcast] ${rawText}`.slice(0, 500);

    const outcome = await withTransaction(async (client) => {
      // 1. Muat daftar master sekolah aktif
      const masterRes = await client.query(
        'SELECT npsn, nama_sekolah, jenjang, kabupaten_kota FROM portal_master_schools'
      );
      const schoolMap = new Map<
        string,
        { npsn: string; namaSekolah: string; jenjang: string; kabupatenKota: string }
      >();

      if (masterRes.rows.length > 0) {
        for (const r of masterRes.rows) {
          const npsn = cleanNpsn8(r.npsn);
          if (!npsn) continue;
          schoolMap.set(npsn, {
            npsn,
            namaSekolah: clampStr(r.nama_sekolah, 200, `Sekolah ${npsn}`),
            jenjang: normalizeJenjang(r.jenjang),
            kabupatenKota: normalizeKabupatenResmi(String(r.kabupaten_kota || '')),
          });
        }
      } else {
        for (const m of MASTER_SEKOLAH_NORMALIZED) {
          const npsn = cleanNpsn8(m.npsn);
          if (!npsn) continue;
          schoolMap.set(npsn, {
            npsn,
            namaSekolah: clampStr(m.namaSekolah, 200, `Sekolah ${npsn}`),
            jenjang: m.jenjang,
            kabupatenKota: m.kabupatenKota,
          });
        }
      }

      // 2. Muat sekolah yang sudah mengirim laporan (tambahkan jika belum ada di master)
      const reportedRes = await client.query(
        `SELECT npsn,
                identitas->>'namaSekolah' AS nama_sekolah,
                identitas->>'jenjang' AS jenjang,
                identitas->>'kabupatenKota' AS kabupaten_kota
         FROM portal_schools`
      );
      const reportedSet = new Set<string>();
      for (const r of reportedRes.rows) {
        const npsn = cleanNpsn8(r.npsn);
        if (!npsn) continue;
        reportedSet.add(npsn);
        if (!schoolMap.has(npsn)) {
          schoolMap.set(npsn, {
            npsn,
            namaSekolah: clampStr(r.nama_sekolah, 200, `Sekolah ${npsn}`),
            jenjang: normalizeJenjang(r.jenjang),
            kabupatenKota: normalizeKabupatenResmi(String(r.kabupaten_kota || '')),
          });
        }
      }

      // 3. Jika target = online, ambil daftar NPSN yang aktif
      let onlineSet: Set<string> | null = null;
      if (target === 'online') {
        const cutoffIso = new Date(Date.now() - OPERATOR_ONLINE_WINDOW_MS).toISOString();
        const onlineRes = await client.query(
          `SELECT npsn FROM portal_presence
           WHERE activity IN ('online', 'inputting') AND last_active_at >= $1::timestamptz`,
          [cutoffIso]
        );
        onlineSet = new Set(onlineRes.rows.map((r) => cleanNpsn8(r.npsn)).filter(Boolean));
      }

      // 4. Filter penerima sesuai pilihan Admin
      const recipients = Array.from(schoolMap.values()).filter((s) => {
        if (jenjangFilter !== 'Semua' && s.jenjang !== jenjangFilter) return false;
        if (kabFilter !== 'Semua' && s.kabupatenKota !== kabFilter) return false;
        if (target === 'reported' && !reportedSet.has(s.npsn)) return false;
        if (target === 'unreported' && reportedSet.has(s.npsn)) return false;
        if (target === 'online' && onlineSet && !onlineSet.has(s.npsn)) return false;
        return true;
      });

      if (recipients.length === 0) {
        return { sentCount: 0, broadcastId: '', sentAt: new Date().toISOString() };
      }

      const threadIds = recipients.map((r) => `op_${r.npsn}`);
      const senderNames = recipients.map((r) => `Operator ${r.namaSekolah}`.slice(0, 120));
      const npsns = recipients.map((r) => r.npsn);
      const schoolNames = recipients.map((r) => r.namaSekolah);

      // 5. Upsert semua utas percakapan sekaligus via UNNEST (pertahankan unread_by_admin!)
      await client.query(
        `INSERT INTO portal_chat_threads (
          thread_id, owner_id, sender_name, npsn, nama_sekolah, last_message,
          last_sender_role, status, unread_by_admin, unread_by_operator, created_at, updated_at
        )
        SELECT u.tid, u.tid, u.sname, u.npsn, u.school_name, $5,
               'admin', 'open', 0, 1, NOW(), NOW()
        FROM unnest($1::varchar[], $2::varchar[], $3::varchar[], $4::varchar[])
          AS u(tid, sname, npsn, school_name)
        ON CONFLICT (thread_id) DO UPDATE SET
          nama_sekolah = CASE WHEN EXCLUDED.nama_sekolah <> '' THEN EXCLUDED.nama_sekolah ELSE portal_chat_threads.nama_sekolah END,
          last_message = EXCLUDED.last_message,
          last_sender_role = 'admin',
          status = 'open',
          unread_by_operator = LEAST(1000, portal_chat_threads.unread_by_operator + 1),
          updated_at = NOW()`,
        [threadIds, senderNames, npsns, schoolNames, preview]
      );

      // 6. Insert semua pesan broadcast sekaligus via UNNEST
      await client.query(
        `INSERT INTO portal_chat_messages (
          thread_id, owner_id, sender_uid, sender_name, sender_role, text, created_at
        )
        SELECT u.tid, u.tid, $2, $3, 'admin', $4, NOW()
        FROM unnest($1::varchar[]) AS u(tid)`,
        [threadIds, authCtx.actorId, adminName, formattedText]
      );

      // 7. Simpan log riwayat broadcast (maksimal 20 terakhir)
      const broadcastId = `bc_${Date.now()}`;
      const sentAt = new Date().toISOString();
      const entry: BroadcastLogEntry = {
        id: broadcastId,
        text: rawText,
        target,
        jenjang: jenjangFilter,
        kabupatenKota: kabFilter,
        sentCount: recipients.length,
        senderName: adminName,
        sentAt,
      };
      const prevRes = await client.query(
        "SELECT value FROM portal_settings WHERE key = 'chat_broadcast_history'"
      );
      const prevItems =
        prevRes.rows.length > 0 && Array.isArray(prevRes.rows[0].value)
          ? (prevRes.rows[0].value as BroadcastLogEntry[])
          : [];
      const nextHistory = [entry, ...prevItems].slice(0, 20);

      await client.query(
        `INSERT INTO portal_settings (key, value, updated_by, updated_at)
         VALUES ('chat_broadcast_history', $1::jsonb, $2, NOW())
         ON CONFLICT (key) DO UPDATE SET
           value = EXCLUDED.value,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()`,
        [JSON.stringify(nextHistory), authCtx.actorId]
      );

      return { sentCount: recipients.length, broadcastId, sentAt };
    });

    if (outcome.sentCount === 0) {
      res.status(400).json({
        ok: false,
        error: 'Tidak ada sekolah yang cocok dengan filter target broadcast yang dipilih.',
      });
      return;
    }

    res.json({ ok: true, ...outcome });
  } catch (err) {
    handleApiError(res, err, 'Gagal mengirim pesan broadcast ke operator.');
  }
});

// =============================================================================
// EXPORT SELURUH DATABASE KE EXCEL (.xlsx MULTI-SHEET) — KHUSUS ADMIN DINAS
// =============================================================================

const xlsxStyled =
  (XLSXStyle as unknown as { default?: typeof XLSXStyle }).default ?? XLSXStyle;

const EXPORT_THIN_BORDER = {
  top: { style: 'thin', color: { rgb: 'CBD5E1' } },
  bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
  left: { style: 'thin', color: { rgb: 'CBD5E1' } },
  right: { style: 'thin', color: { rgb: 'CBD5E1' } },
};

const EXPORT_HEADER_BORDER = {
  top: { style: 'thin', color: { rgb: '163A59' } },
  bottom: { style: 'medium', color: { rgb: '0D6EFD' } },
  left: { style: 'thin', color: { rgb: '2C6291' } },
  right: { style: 'thin', color: { rgb: '2C6291' } },
};

const EXPORT_HEADER_STYLE_LEFT = {
  font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: 'FFFFFF' } },
  fill: { patternType: 'solid', fgColor: { rgb: '1F4E78' } },
  alignment: { vertical: 'center', horizontal: 'left', wrapText: true },
  border: EXPORT_HEADER_BORDER,
};

const EXPORT_HEADER_STYLE_CENTER = {
  font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: 'FFFFFF' } },
  fill: { patternType: 'solid', fgColor: { rgb: '1F4E78' } },
  alignment: { vertical: 'center', horizontal: 'center', wrapText: true },
  border: EXPORT_HEADER_BORDER,
};

const EXPORT_HEADER_STYLE_RIGHT = {
  font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: 'FFFFFF' } },
  fill: { patternType: 'solid', fgColor: { rgb: '1F4E78' } },
  alignment: { vertical: 'center', horizontal: 'right', wrapText: true },
  border: EXPORT_HEADER_BORDER,
};

const EXPORT_TITLE_STYLE = {
  font: { name: 'Calibri', sz: 12, bold: true, color: { rgb: 'FFFFFF' } },
  fill: { patternType: 'solid', fgColor: { rgb: '1F4E78' } },
  alignment: { vertical: 'center', horizontal: 'left', wrapText: true },
  border: EXPORT_HEADER_BORDER,
};

const EXPORT_META_LABEL_STYLE = {
  font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '1E293B' } },
  fill: { patternType: 'solid', fgColor: { rgb: 'F1F5F9' } },
  alignment: { vertical: 'center', horizontal: 'left' },
  border: EXPORT_THIN_BORDER,
};

const EXPORT_META_VALUE_STYLE = {
  font: { name: 'Calibri', sz: 10, color: { rgb: '0F172A' } },
  fill: { patternType: 'solid', fgColor: { rgb: 'FFFFFF' } },
  alignment: { vertical: 'center', horizontal: 'left' },
  border: EXPORT_THIN_BORDER,
};

const EXPORT_HIGHLIGHT_LABEL_STYLE = {
  font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '1F4E78' } },
  fill: { patternType: 'solid', fgColor: { rgb: 'E8F1FA' } },
  alignment: { vertical: 'center', horizontal: 'left' },
  border: EXPORT_THIN_BORDER,
};

const EXPORT_HIGHLIGHT_NUM_STYLE = {
  font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '1F4E78' } },
  fill: { patternType: 'solid', fgColor: { rgb: 'E8F1FA' } },
  alignment: { vertical: 'center', horizontal: 'right' },
  border: EXPORT_THIN_BORDER,
  numFmt: '#,##0',
};

const makeDataStyle = (
  even: boolean,
  horizontal: 'left' | 'center' | 'right',
  options?: { numFmt?: string; isLink?: boolean; wrapText?: boolean }
) => ({
  font: options?.isLink
    ? { name: 'Calibri', sz: 10, color: { rgb: '0D6EFD' }, underline: true }
    : { name: 'Calibri', sz: 10, color: { rgb: '0F172A' } },
  fill: { patternType: 'solid', fgColor: { rgb: even ? 'F8FAFC' : 'FFFFFF' } },
  alignment: {
    vertical: 'center',
    horizontal,
    wrapText: options?.wrapText ?? !options?.isLink,
  },
  border: EXPORT_THIN_BORDER,
  ...(options?.numFmt ? { numFmt: options.numFmt } : {}),
});

const DATA_STYLES = {
  textOdd: makeDataStyle(false, 'left'),
  textEven: makeDataStyle(true, 'left'),
  centerOdd: makeDataStyle(false, 'center'),
  centerEven: makeDataStyle(true, 'center'),
  codeOdd: makeDataStyle(false, 'center', { numFmt: '@' }),
  codeEven: makeDataStyle(true, 'center', { numFmt: '@' }),
  codeLeftOdd: makeDataStyle(false, 'left', { numFmt: '@' }),
  codeLeftEven: makeDataStyle(true, 'left', { numFmt: '@' }),
  numOdd: makeDataStyle(false, 'right', { numFmt: '#,##0', wrapText: false }),
  numEven: makeDataStyle(true, 'right', { numFmt: '#,##0', wrapText: false }),
  linkOdd: makeDataStyle(false, 'left', { isLink: true, wrapText: false }),
  linkEven: makeDataStyle(true, 'left', { isLink: true, wrapText: false }),
};

// Batas aman styling per-sel body agar sheet besar (>15.000 baris seperti Data Siswa) tetap cepat & hemat RAM
const MAX_ROWS_FOR_FULL_BODY_STYLING = 15_000;

function isExportTextCodeHeader(header: string): boolean {
  const l = header.toLowerCase();
  return (
    l.includes('npsn') ||
    l.includes('nisn') ||
    l.includes('wa') ||
    l.includes('whatsapp') ||
    l.includes('hp') ||
    l.includes('telp') ||
    l.includes('kode') ||
    l.includes('tanggal') ||
    l.includes('tgl')
  );
}

function isExportCenteredHeader(header: string): boolean {
  const l = header.toLowerCase();
  return (
    l === 'no' ||
    l === 'jk' ||
    l.includes('npsn') ||
    l.includes('nisn') ||
    l.includes('jenjang') ||
    l === 'kelas' ||
    l === 'status' ||
    l === 'status sekolah' ||
    l.includes('tanggal') ||
    l.includes('tgl') ||
    l.includes('prioritas') ||
    l.includes('kondisi')
  );
}

function buildStyledTableSheet(
  headers: string[],
  rows: (string | number)[][],
  baseWidths: number[]
): XLSXStyle.WorkSheet {
  const ws = xlsxStyled.utils.aoa_to_sheet([headers, ...rows]);

  // Lebar kolom otomatis (minimal sesuai baseWidths & panjang header + ruang panah sortir Excel)
  const sampleLimit = Math.min(rows.length, 2000);
  ws['!cols'] = headers.map((h, colIdx) => {
    let maxLen = Math.max(baseWidths[colIdx] ?? 14, h.length + 5);
    for (let r = 0; r < sampleLimit; r++) {
      const raw = rows[r]?.[colIdx];
      if (raw === null || raw === undefined) continue;
      let len = 0;
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        len = raw.toLocaleString('id-ID').length + 2;
      } else {
        const str = String(raw);
        len = str.split(/\r?\n/).reduce((acc, line) => Math.max(acc, line.length), 0) + 2;
      }
      if (len > maxLen) maxLen = len;
    }
    return { wch: Math.min(60, Math.max(9, maxLen)) };
  });

  // Pasang tombol sortir & filter otomatis (AutoFilter) pada seluruh kolom header
  if (headers.length > 0) {
    ws['!autofilter'] = {
      ref: xlsxStyled.utils.encode_range({
        s: { r: 0, c: 0 },
        e: { r: Math.max(0, rows.length), c: headers.length - 1 },
      }),
    };
  }

  // Styling header kolom (baris 1) — Navy Dinas Pendidikan + teks putih tebal
  const textCodeCols = headers.map((h) => isExportTextCodeHeader(h));
  const centeredCols = headers.map((h) => isExportCenteredHeader(h));

  for (let c = 0; c < headers.length; c++) {
    const addr = xlsxStyled.utils.encode_cell({ r: 0, c });
    const cell = ws[addr];
    if (!cell) continue;
    cell.s = centeredCols[c] ? EXPORT_HEADER_STYLE_CENTER : EXPORT_HEADER_STYLE_LEFT;
  }

  // Terapkan tinggi baris header + styling isi sel untuk sheet berukuran wajar
  if (rows.length <= MAX_ROWS_FOR_FULL_BODY_STYLING) {
    ws['!rows'] = [{ hpt: 28 }, ...rows.map(() => ({ hpt: 21 }))];

    for (let r = 0; r < rows.length; r++) {
      const isEven = r % 2 === 1;
      for (let c = 0; c < headers.length; c++) {
        const addr = xlsxStyled.utils.encode_cell({ r: r + 1, c });
        if (!ws[addr]) {
          ws[addr] = { t: 's', v: '' };
        }
        const cell = ws[addr];
        const rawVal = rows[r]?.[c];
        const isTextCode = textCodeCols[c];
        const isCentered = centeredCols[c];

        if (isTextCode && rawVal !== null && rawVal !== undefined) {
          cell.t = 's';
          cell.v = String(rawVal);
        }

        const strVal = typeof cell.v === 'string' ? cell.v.trim() : '';
        if (strVal && /^https?:\/\/\S+$/i.test(strVal)) {
          cell.l = { Target: strVal, Tooltip: 'Klik untuk membuka tautan' };
          cell.s = isEven ? DATA_STYLES.linkEven : DATA_STYLES.linkOdd;
        } else if (typeof rawVal === 'number' && !isTextCode) {
          cell.t = 'n';
          cell.s = isEven ? DATA_STYLES.numEven : DATA_STYLES.numOdd;
        } else if (isTextCode) {
          cell.s = isCentered
            ? isEven
              ? DATA_STYLES.codeEven
              : DATA_STYLES.codeOdd
            : isEven
              ? DATA_STYLES.codeLeftEven
              : DATA_STYLES.codeLeftOdd;
        } else if (isCentered) {
          cell.s = isEven ? DATA_STYLES.centerEven : DATA_STYLES.centerOdd;
        } else {
          cell.s = isEven ? DATA_STYLES.textEven : DATA_STYLES.textOdd;
        }
      }
    }
  } else {
    // Sheet sangat besar (>15.000 baris): tetap pasang tinggi header + jaga format teks NPSN/NISN/WA
    ws['!rows'] = [{ hpt: 28 }];
    const codeColIndices: number[] = [];
    for (let c = 0; c < headers.length; c++) {
      if (textCodeCols[c]) codeColIndices.push(c);
    }
    if (codeColIndices.length > 0) {
      for (let r = 0; r < rows.length; r++) {
        for (const c of codeColIndices) {
          const addr = xlsxStyled.utils.encode_cell({ r: r + 1, c });
          const cell = ws[addr];
          if (cell && cell.v !== null && cell.v !== undefined) {
            cell.t = 's';
            cell.v = String(cell.v);
          }
        }
      }
    }
  }

  return ws;
}

function styleRingkasanSheet(
  ws: XLSXStyle.WorkSheet,
  summaryAoa: (string | number)[][]
): void {
  ws['!cols'] = [{ wch: 44 }, { wch: 28 }, { wch: 18 }, { wch: 18 }, { wch: 18 }];
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 4 } }];

  const highlightLabels = new Set([
    'Total Satuan Pendidikan (Master Patokan)',
    'Total Peserta Didik',
    'Total Keluarga Mampu',
    'Total Kurang Mampu',
  ]);

  const rowHeights: Array<{ hpt?: number }> = [];
  for (let r = 0; r < summaryAoa.length; r++) {
    const row = summaryAoa[r] || [];
    const firstVal = String(row[0] ?? '');

    if (r === 0) {
      rowHeights.push({ hpt: 32 });
      for (let c = 0; c < 5; c++) {
        const addr = xlsxStyled.utils.encode_cell({ r: 0, c });
        if (!ws[addr]) ws[addr] = { t: 's', v: '' };
        ws[addr].s = EXPORT_TITLE_STYLE;
      }
      continue;
    }

    if (r >= 1 && r <= 3) {
      rowHeights.push({ hpt: 22 });
      const addrA = xlsxStyled.utils.encode_cell({ r, c: 0 });
      const addrB = xlsxStyled.utils.encode_cell({ r, c: 1 });
      if (ws[addrA]) ws[addrA].s = EXPORT_META_LABEL_STYLE;
      if (ws[addrB]) ws[addrB].s = EXPORT_META_VALUE_STYLE;
      continue;
    }

    if (firstVal === 'RINGKASAN UMUM') {
      rowHeights.push({ hpt: 26 });
      const addrA = xlsxStyled.utils.encode_cell({ r, c: 0 });
      const addrB = xlsxStyled.utils.encode_cell({ r, c: 1 });
      if (ws[addrA]) ws[addrA].s = EXPORT_HEADER_STYLE_LEFT;
      if (ws[addrB]) ws[addrB].s = EXPORT_HEADER_STYLE_RIGHT;
      continue;
    }

    if (firstVal === 'REKAP PER SATUAN PENDIDIKAN') {
      rowHeights.push({ hpt: 26 });
      for (let c = 0; c < 5; c++) {
        const addr = xlsxStyled.utils.encode_cell({ r, c });
        if (ws[addr]) {
          ws[addr].s = c === 0 ? EXPORT_HEADER_STYLE_LEFT : EXPORT_HEADER_STYLE_RIGHT;
        }
      }
      continue;
    }

    if (row.length === 0) {
      rowHeights.push({ hpt: 12 });
      continue;
    }

    rowHeights.push({ hpt: 21 });
    const isEven = r % 2 === 1;

    if (row.length === 2) {
      const isHighlight = highlightLabels.has(firstVal);
      const addrA = xlsxStyled.utils.encode_cell({ r, c: 0 });
      const addrB = xlsxStyled.utils.encode_cell({ r, c: 1 });
      if (ws[addrA]) {
        ws[addrA].s = isHighlight
          ? EXPORT_HIGHLIGHT_LABEL_STYLE
          : isEven
            ? DATA_STYLES.textEven
            : DATA_STYLES.textOdd;
      }
      if (ws[addrB]) {
        ws[addrB].s = isHighlight
          ? EXPORT_HIGHLIGHT_NUM_STYLE
          : isEven
            ? DATA_STYLES.numEven
            : DATA_STYLES.numOdd;
      }
    } else if (row.length === 5) {
      for (let c = 0; c < 5; c++) {
        const addr = xlsxStyled.utils.encode_cell({ r, c });
        if (!ws[addr]) continue;
        ws[addr].s =
          c === 0
            ? isEven
              ? DATA_STYLES.centerEven
              : DATA_STYLES.centerOdd
            : isEven
              ? DATA_STYLES.numEven
              : DATA_STYLES.numOdd;
      }
    }
  }
  ws['!rows'] = rowHeights;
}

portalApiRouter.get('/export/database.xlsx', async (req: Request, res: Response) => {
  try {
    const authCtx = await resolveRequestAuth(req);
    if (!authCtx.isAdminViewer) {
      res.status(403).json({
        ok: false,
        error: 'Akses export seluruh database hanya untuk Admin Dinas atau Mode Presentasi.',
      });
      return;
    }

    const jenjangFilter = clampStr(req.query.jenjang, 16, 'Semua');
    const kabFilter = clampStr(req.query.kab, 80, 'Semua');
    const rawSheets = clampStr(req.query.sheets, 200);
    const defaultSheets = [
      'ringkasan',
      'sekolah',
      'siswa',
      'gedung',
      'peralatan',
      'usulan',
      'ekskul',
      'master',
    ];
    const selectedSheets = new Set(
      rawSheets
        ? rawSheets
            .split(',')
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean)
        : defaultSheets
    );
    if (selectedSheets.size === 0) {
      defaultSheets.forEach((s) => selectedSheets.add(s));
    }

    const pool = await ensureDatabaseSchema();

    // 1. Ambil master sekolah aktif
    const masterRes = await pool.query(
      'SELECT npsn, nama_sekolah, jenjang, status_sekolah, kabupaten_kota FROM portal_master_schools'
    );
    const allMaster: NormalizedMasterSchool[] =
      masterRes.rows.length > 0
        ? masterRes.rows.map((r) => ({
            npsn: String(r.npsn),
            namaSekolah: String(r.nama_sekolah),
            jenjang: normalizeJenjang(r.jenjang),
            statusSekolah: normalizeStatusSekolah(r.status_sekolah),
            kabupatenKota: normalizeKabupatenResmi(String(r.kabupaten_kota)),
          }))
        : MASTER_SEKOLAH_NORMALIZED;

    // 2. Ambil semua data sekolah yang telah dikirim
    const schoolsRes = await pool.query(
      `SELECT npsn, identitas, rekap_siswa, gedung, peralatan, usulan, ekskul,
              nama_operator, wa_operator, student_count, created_at, updated_at
       FROM portal_schools
       ORDER BY (identitas->>'kabupatenKota') ASC, (identitas->>'jenjang') ASC, (identitas->>'namaSekolah') ASC`
    );

    const filteredSchools = schoolsRes.rows.filter((row) => {
      const ident = (row.identitas || {}) as Partial<IdentitasSekolahData>;
      const j = normalizeJenjang(ident.jenjang);
      const k = normalizeKabupatenResmi(ident.kabupatenKota || '');
      if (jenjangFilter !== 'Semua' && j !== jenjangFilter) return false;
      if (kabFilter !== 'Semua' && k !== kabFilter) return false;
      return true;
    });

    const filteredMaster = allMaster.filter((m) => {
      if (jenjangFilter !== 'Semua' && m.jenjang !== jenjangFilter) return false;
      if (kabFilter !== 'Semua' && m.kabupatenKota !== kabFilter) return false;
      return true;
    });

    const schoolByNpsn = new Map<string, (typeof filteredSchools)[number]>();
    for (const row of filteredSchools) {
      schoolByNpsn.set(String(row.npsn), row);
    }

    // Hitung agregat kategori siswa dari portal_students untuk filter aktif
    const allowedNpsns = filteredSchools.map((r) => String(r.npsn));
    const studentAggByNpsn = new Map<
      string,
      {
        total: number;
        l: number;
        p: number;
        mampuTidak: number;
        mampuPip: number;
        mampuKip: number;
        mampuBantuan: number;
        kmPip: number;
        kmKip: number;
        kmBelum: number;
      }
    >();

    let studentRows: Array<Record<string, unknown>> = [];

    if (allowedNpsns.length > 0) {
      const aggRes = await pool.query(
        `SELECT npsn,
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE jenis_kelamin = 'L')::int AS l,
                COUNT(*) FILTER (WHERE jenis_kelamin = 'P')::int AS p,
                COUNT(*) FILTER (WHERE status_keluarga = 'Mampu' AND status_bantuan NOT IN ('PIP', 'KIP'))::int AS mampu_tidak,
                COUNT(*) FILTER (WHERE status_keluarga = 'Mampu' AND status_bantuan = 'PIP')::int AS mampu_pip,
                COUNT(*) FILTER (WHERE status_keluarga = 'Mampu' AND status_bantuan = 'KIP')::int AS mampu_kip,
                COUNT(*) FILTER (WHERE status_keluarga = 'Mampu' AND status_bantuan IN ('PIP', 'KIP'))::int AS mampu_bantuan,
                COUNT(*) FILTER (WHERE status_keluarga = 'Kurang Mampu' AND status_bantuan = 'PIP')::int AS km_pip,
                COUNT(*) FILTER (WHERE status_keluarga = 'Kurang Mampu' AND status_bantuan = 'KIP')::int AS km_kip,
                COUNT(*) FILTER (WHERE status_keluarga = 'Kurang Mampu' AND status_bantuan NOT IN ('PIP', 'KIP'))::int AS km_belum
         FROM portal_students
         WHERE npsn = ANY($1::varchar[])
         GROUP BY npsn`,
        [allowedNpsns]
      );
      for (const r of aggRes.rows) {
        studentAggByNpsn.set(String(r.npsn), {
          total: Number(r.total || 0),
          l: Number(r.l || 0),
          p: Number(r.p || 0),
          mampuTidak: Number(r.mampu_tidak || 0),
          mampuPip: Number(r.mampu_pip || 0),
          mampuKip: Number(r.mampu_kip || 0),
          mampuBantuan: Number(r.mampu_bantuan || 0),
          kmPip: Number(r.km_pip || 0),
          kmKip: Number(r.km_kip || 0),
          kmBelum: Number(r.km_belum || 0),
        });
      }

      if (selectedSheets.has('siswa')) {
        const stuRes = await pool.query(
          `SELECT npsn, nisn, nama_siswa, tanggal_lahir, jenis_kelamin, kelas, status_keluarga, status_bantuan
           FROM portal_students
           WHERE npsn = ANY($1::varchar[])
           ORDER BY npsn ASC, row_index ASC`,
          [allowedNpsns]
        );
        studentRows = stuRes.rows;
      }
    }

    const wb = xlsxStyled.utils.book_new();
    const exportedAtStr = new Date().toLocaleString('id-ID', {
      timeZone: 'Asia/Makassar',
      dateStyle: 'full',
      timeStyle: 'medium',
    });

    // Sheet 1: Ringkasan
    if (selectedSheets.has('ringkasan')) {
      let totSiswa = 0;
      let totL = 0;
      let totP = 0;
      let totMampuTidak = 0;
      let totMampuPip = 0;
      let totMampuKip = 0;
      let totKmPip = 0;
      let totKmKip = 0;
      let totKmBelum = 0;
      let totGedungRows = 0;
      let totPeralatanRows = 0;
      let totUsulanRows = 0;
      let totEkskulRows = 0;

      const byJenjang: Record<string, { master: number; sudah: number; siswa: number }> = {
        SMA: { master: 0, sudah: 0, siswa: 0 },
        SMK: { master: 0, sudah: 0, siswa: 0 },
        SLB: { master: 0, sudah: 0, siswa: 0 },
      };
      for (const m of filteredMaster) {
        if (byJenjang[m.jenjang]) byJenjang[m.jenjang].master += 1;
      }

      for (const row of filteredSchools) {
        const npsn = String(row.npsn);
        const ident = (row.identitas || {}) as Partial<IdentitasSekolahData>;
        const j = normalizeJenjang(ident.jenjang);
        const rekap = sanitizeRekap(row.rekap_siswa as Partial<RekapSiswaSummary>);
        const agg = studentAggByNpsn.get(npsn);
        const sTotal = agg ? agg.total : rekap.totalSiswa;
        totSiswa += sTotal;
        totL += agg ? agg.l : rekap.siswaL;
        totP += agg ? agg.p : rekap.siswaP;
        totMampuTidak += agg ? agg.mampuTidak : rekap.mampuTidak ?? rekap.siswaMampu;
        totMampuPip += agg ? agg.mampuPip : rekap.mampuPip ?? 0;
        totMampuKip += agg ? agg.mampuKip : rekap.mampuKip ?? 0;
        totKmPip += agg ? agg.kmPip : rekap.kurangMampuPip;
        totKmKip += agg ? agg.kmKip : rekap.kurangMampuKip;
        totKmBelum += agg ? agg.kmBelum : rekap.kurangMampuBelum;
        totGedungRows += Array.isArray(row.gedung) ? row.gedung.length : 0;
        totPeralatanRows += Array.isArray(row.peralatan) ? row.peralatan.length : 0;
        totUsulanRows += Array.isArray(row.usulan) ? row.usulan.length : 0;
        totEkskulRows += Array.isArray(row.ekskul) ? row.ekskul.length : 0;

        if (byJenjang[j]) {
          byJenjang[j].sudah += 1;
          byJenjang[j].siswa += sTotal;
        }
      }

      const summaryAoa: (string | number)[][] = [
        ['EXPORT DATABASE PORTAL PENDATAAN PENDIDIKAN PROVINSI SULAWESI TENGGARA'],
        ['Waktu Export (WITA)', exportedAtStr],
        ['Filter Satuan Pendidikan', jenjangFilter],
        ['Filter Kabupaten / Kota', kabFilter],
        [],
        ['RINGKASAN UMUM', 'JUMLAH'],
        ['Total Satuan Pendidikan (Master Patokan)', filteredMaster.length],
        ['Sekolah Sudah Mengirim Data', filteredSchools.length],
        ['Sekolah Belum Mengirim Data', Math.max(0, filteredMaster.length - filteredSchools.length)],
        ['Total Peserta Didik', totSiswa],
        ['Peserta Didik Laki-Laki (L)', totL],
        ['Peserta Didik Perempuan (P)', totP],
        ['Mampu · Tidak KIP/PIP', totMampuTidak],
        ['Mampu · Penerima PIP', totMampuPip],
        ['Mampu · Penerima KIP', totMampuKip],
        ['Total Keluarga Mampu', totMampuTidak + totMampuPip + totMampuKip],
        ['Kurang Mampu · PIP', totKmPip],
        ['Kurang Mampu · KIP', totKmKip],
        ['Kurang Mampu · Belum KIP/PIP', totKmBelum],
        ['Total Kurang Mampu', totKmPip + totKmKip + totKmBelum],
        ['Total Baris Data Gedung & Ruang', totGedungRows],
        ['Total Baris Data Peralatan', totPeralatanRows],
        ['Total Baris Usulan Kebutuhan', totUsulanRows],
        ['Total Baris Ekstrakurikuler', totEkskulRows],
        [],
        ['REKAP PER SATUAN PENDIDIKAN', 'Master', 'Sudah Mengirim', 'Belum Mengirim', 'Total Siswa'],
        ...(['SMA', 'SMK', 'SLB'] as const).map((j) => [
          j,
          byJenjang[j].master,
          byJenjang[j].sudah,
          Math.max(0, byJenjang[j].master - byJenjang[j].sudah),
          byJenjang[j].siswa,
        ]),
      ];

      const wsSummary = xlsxStyled.utils.aoa_to_sheet(summaryAoa);
      styleRingkasanSheet(wsSummary, summaryAoa);
      xlsxStyled.utils.book_append_sheet(wb, wsSummary, 'Ringkasan');
    }

    // Sheet 2: Identitas & Rekap Sekolah
    if (selectedSheets.has('sekolah')) {
      const headers = [
        'No',
        'NPSN',
        'Nama Sekolah',
        'Jenjang',
        'Status',
        'Status Kepemilikan',
        'Kabupaten / Kota',
        'Kepala Sekolah',
        'Nama Operator',
        'No. WhatsApp Operator',
        'SK Pendirian',
        'Tgl SK Pendirian',
        'SK Izin Operasional',
        'Tgl SK Izin Operasional',
        'Sumber Listrik',
        'Daya Listrik (Watt)',
        'Layanan Internet',
        'Jenis Koneksi',
        'Provider Internet',
        'Bandwidth',
        'Partisipasi BOSP',
        'Alamat Lengkap',
        'Koordinat',
        'Total Siswa',
        'Laki-Laki (L)',
        'Perempuan (P)',
        'Mampu · Tidak KIP/PIP',
        'Mampu · PIP',
        'Mampu · KIP',
        'Kurang Mampu · PIP',
        'Kurang Mampu · KIP',
        'Kurang Mampu · Belum KIP/PIP',
        'Total Kurang Mampu',
        'Jml Item Gedung',
        'Jml Item Peralatan',
        'Jml Usulan',
        'Jml Ekskul',
        'Terakhir Diperbarui',
      ];
      const rows = filteredSchools.map((row, idx) => {
        const npsn = String(row.npsn);
        const ident = sanitizeIdentitas(row.identitas as Partial<IdentitasSekolahData>, npsn);
        const rekap = sanitizeRekap(row.rekap_siswa as Partial<RekapSiswaSummary>);
        const agg = studentAggByNpsn.get(npsn);
        const kmPip = agg ? agg.kmPip : rekap.kurangMampuPip;
        const kmKip = agg ? agg.kmKip : rekap.kurangMampuKip;
        const kmBelum = agg ? agg.kmBelum : rekap.kurangMampuBelum;
        const updatedAt =
          row.updated_at instanceof Date ? row.updated_at.toISOString().replace('T', ' ').slice(0, 19) : '';

        return [
          idx + 1,
          npsn,
          ident.namaSekolah,
          ident.jenjang,
          ident.statusSekolah,
          ident.statusKepemilikan,
          ident.kabupatenKota,
          ident.namaKepalaSekolah,
          String(row.nama_operator || ''),
          String(row.wa_operator || ''),
          ident.skPendirian,
          ident.tglSkPendirian,
          ident.skIzinOperasional,
          ident.tglSkIzinOperasional,
          ident.sumberListrik,
          ident.dayaListrikWatt,
          ident.layananInternet,
          ident.jenisKoneksi,
          ident.internetProvider,
          ident.bandwidthInternet,
          ident.partisipasiBosp,
          ident.alamatLengkap,
          ident.koordinat,
          agg ? agg.total : rekap.totalSiswa,
          agg ? agg.l : rekap.siswaL,
          agg ? agg.p : rekap.siswaP,
          agg ? agg.mampuTidak : rekap.mampuTidak ?? rekap.siswaMampu,
          agg ? agg.mampuPip : rekap.mampuPip ?? 0,
          agg ? agg.mampuKip : rekap.mampuKip ?? 0,
          kmPip,
          kmKip,
          kmBelum,
          kmPip + kmKip + kmBelum,
          Array.isArray(row.gedung) ? row.gedung.length : 0,
          Array.isArray(row.peralatan) ? row.peralatan.length : 0,
          Array.isArray(row.usulan) ? row.usulan.length : 0,
          Array.isArray(row.ekskul) ? row.ekskul.length : 0,
          updatedAt,
        ];
      });
      const ws = buildStyledTableSheet(headers, rows, [
        6, 12, 34, 9, 10, 18, 22, 26, 22, 18, 20, 14, 20, 14, 14, 14, 14, 16, 16, 14, 18, 36, 24,
        12, 12, 12, 18, 14, 14, 16, 16, 22, 16, 14, 14, 12, 12, 20,
      ]);
      xlsxStyled.utils.book_append_sheet(wb, ws, 'Identitas & Rekap Sekolah');
    }

    // Sheet 3: Data Siswa
    if (selectedSheets.has('siswa')) {
      const headers = [
        'No',
        'NPSN',
        'Nama Sekolah',
        'Jenjang',
        'Kabupaten / Kota',
        'NISN',
        'Nama Siswa',
        'Tanggal Lahir',
        'JK',
        'Kelas',
        'Status Keluarga',
        'Status Bantuan',
        'Kategori',
      ];
      const rows = studentRows.map((s, idx) => {
        const npsn = String(s.npsn || '');
        const sch = schoolByNpsn.get(npsn);
        const ident = (sch?.identitas || {}) as Partial<IdentitasSekolahData>;
        const statusKeluarga = String(s.status_keluarga || 'Mampu');
        const statusBantuan = String(s.status_bantuan || 'Tidak');
        const kategori =
          statusKeluarga === 'Mampu'
            ? statusBantuan === 'PIP' || statusBantuan === 'KIP'
              ? `Mampu · Penerima ${statusBantuan}`
              : 'Mampu · Tidak KIP/PIP'
            : statusBantuan === 'PIP'
              ? 'Kurang Mampu · PIP'
              : statusBantuan === 'KIP'
                ? 'Kurang Mampu · KIP'
                : 'Kurang Mampu · Belum KIP/PIP';
        return [
          idx + 1,
          npsn,
          String(ident.namaSekolah || `Sekolah ${npsn}`),
          normalizeJenjang(ident.jenjang),
          normalizeKabupatenResmi(ident.kabupatenKota || ''),
          String(s.nisn || ''),
          String(s.nama_siswa || ''),
          String(s.tanggal_lahir || ''),
          String(s.jenis_kelamin || 'L'),
          String(s.kelas || ''),
          statusKeluarga,
          statusBantuan,
          kategori,
        ];
      });
      const ws = buildStyledTableSheet(
        headers,
        rows,
        [8, 12, 32, 9, 22, 14, 28, 14, 6, 10, 16, 14, 26]
      );
      xlsxStyled.utils.book_append_sheet(wb, ws, 'Data Siswa');
    }

    // Sheet 4: Gedung & Ruang
    if (selectedSheets.has('gedung')) {
      const headers = [
        'No',
        'NPSN',
        'Nama Sekolah',
        'Jenjang',
        'Kabupaten / Kota',
        'Jenis Ruang',
        'Baik',
        'Rusak Ringan',
        'Rusak Sedang',
        'Rusak Berat',
        'Total Unit',
        'Keterangan',
        'Link Foto Google Drive',
      ];
      const rows: (string | number)[][] = [];
      for (const row of filteredSchools) {
        const npsn = String(row.npsn);
        const ident = (row.identitas || {}) as Partial<IdentitasSekolahData>;
        const gedungList = Array.isArray(row.gedung) ? (row.gedung as GedungRuangRow[]) : [];
        for (const g of gedungList) {
          const baik = Number(g.baik || 0);
          const rr = Number(g.rusakRingan || 0);
          const rs = Number(g.rusakSedang || 0);
          const rb = Number(g.rusakBerat || 0);
          rows.push([
            rows.length + 1,
            npsn,
            String(ident.namaSekolah || `Sekolah ${npsn}`),
            normalizeJenjang(ident.jenjang),
            normalizeKabupatenResmi(ident.kabupatenKota || ''),
            String(g.jenisRuang || ''),
            baik,
            rr,
            rs,
            rb,
            baik + rr + rs + rb,
            String(g.keterangan || ''),
            String(g.linkFotoGdrive || ''),
          ]);
        }
      }
      const ws = buildStyledTableSheet(
        headers,
        rows,
        [7, 12, 32, 9, 22, 26, 10, 12, 12, 12, 12, 28, 34]
      );
      xlsxStyled.utils.book_append_sheet(wb, ws, 'Gedung & Ruang');
    }

    // Sheet 5: Peralatan
    if (selectedSheets.has('peralatan')) {
      const headers = [
        'No',
        'NPSN',
        'Nama Sekolah',
        'Jenjang',
        'Kabupaten / Kota',
        'Sumber Tabel',
        'Ruang Induk',
        'Kelompok Keahlian',
        'Nama Peralatan',
        'Baik',
        'Rusak Sedang',
        'Rusak Berat',
        'Total Unit',
        'Keterangan',
      ];
      const rows: (string | number)[][] = [];
      for (const row of filteredSchools) {
        const npsn = String(row.npsn);
        const ident = (row.identitas || {}) as Partial<IdentitasSekolahData>;
        const alatList = Array.isArray(row.peralatan) ? (row.peralatan as PeralatanRow[]) : [];
        for (const p of alatList) {
          const baik = Number(p.baik || 0);
          const rs = Number(p.rusakSedang || 0);
          const rb = Number(p.rusakBerat || 0);
          rows.push([
            rows.length + 1,
            npsn,
            String(ident.namaSekolah || `Sekolah ${npsn}`),
            normalizeJenjang(ident.jenjang),
            normalizeKabupatenResmi(ident.kabupatenKota || ''),
            String(p.sumberTabel || ''),
            String(p.ruangInduk || ''),
            String(p.kelompokKeahlian || ''),
            String(p.namaPeralatan || ''),
            baik,
            rs,
            rb,
            baik + rs + rb,
            String(p.keterangan || ''),
          ]);
        }
      }
      const ws = buildStyledTableSheet(
        headers,
        rows,
        [7, 12, 32, 9, 22, 18, 22, 22, 28, 10, 12, 12, 12, 28]
      );
      xlsxStyled.utils.book_append_sheet(wb, ws, 'Peralatan');
    }

    // Sheet 6: Usulan Kebutuhan
    if (selectedSheets.has('usulan')) {
      const headers = [
        'No',
        'NPSN',
        'Nama Sekolah',
        'Jenjang',
        'Kabupaten / Kota',
        'Kelompok',
        'Ruang Penggunaan',
        'Nama Barang',
        'Spesifikasi',
        'Jumlah Butuh',
        'Jumlah Tersedia',
        'Kekurangan',
        'Prioritas',
        'Alasan Kebutuhan',
      ];
      const rows: (string | number)[][] = [];
      for (const row of filteredSchools) {
        const npsn = String(row.npsn);
        const ident = (row.identitas || {}) as Partial<IdentitasSekolahData>;
        const usulanList = Array.isArray(row.usulan) ? (row.usulan as UsulanKebutuhanRow[]) : [];
        for (const u of usulanList) {
          const butuh = Number(u.butuh || 0);
          const tersedia = Number(u.tersedia || 0);
          rows.push([
            rows.length + 1,
            npsn,
            String(ident.namaSekolah || `Sekolah ${npsn}`),
            normalizeJenjang(ident.jenjang),
            normalizeKabupatenResmi(ident.kabupatenKota || ''),
            String(u.kelompok || ''),
            String(u.ruangPenggunaan || ''),
            String(u.namaBarang || ''),
            String(u.spesifikasi || ''),
            butuh,
            tersedia,
            Math.max(0, butuh - tersedia),
            String(u.prioritas || 'Sedang'),
            String(u.alasan || ''),
          ]);
        }
      }
      const ws = buildStyledTableSheet(
        headers,
        rows,
        [7, 12, 32, 9, 22, 16, 22, 28, 28, 12, 14, 12, 12, 32]
      );
      xlsxStyled.utils.book_append_sheet(wb, ws, 'Usulan Kebutuhan');
    }

    // Sheet 7: Ekstrakurikuler
    if (selectedSheets.has('ekskul')) {
      const headers = [
        'No',
        'NPSN',
        'Nama Sekolah',
        'Jenjang',
        'Kabupaten / Kota',
        'Nama Ekstrakurikuler',
        'Sarpras Tersedia',
        'Jumlah Ada',
        'Kondisi',
        'Kebutuhan Belum Terpenuhi',
        'Jumlah Butuh',
        'Tindak Lanjut',
      ];
      const rows: (string | number)[][] = [];
      for (const row of filteredSchools) {
        const npsn = String(row.npsn);
        const ident = (row.identitas || {}) as Partial<IdentitasSekolahData>;
        const ekskulList = Array.isArray(row.ekskul) ? (row.ekskul as EkstrakurikulerRow[]) : [];
        for (const e of ekskulList) {
          rows.push([
            rows.length + 1,
            npsn,
            String(ident.namaSekolah || `Sekolah ${npsn}`),
            normalizeJenjang(ident.jenjang),
            normalizeKabupatenResmi(ident.kabupatenKota || ''),
            String(e.namaEkskul || ''),
            String(e.sarprasTersedia || ''),
            Number(e.jumlahAda || 0),
            String(e.kondisi || ''),
            String(e.kebutuhanBelumTerpenuhi || ''),
            Number(e.jumlahButuh || 0),
            String(e.tindakLanjut || ''),
          ]);
        }
      }
      const ws = buildStyledTableSheet(
        headers,
        rows,
        [7, 12, 32, 9, 22, 24, 26, 12, 14, 28, 12, 26]
      );
      xlsxStyled.utils.book_append_sheet(wb, ws, 'Ekstrakurikuler');
    }

    // Sheet 8: Master & Status Pengiriman Sekolah
    if (selectedSheets.has('master')) {
      const headers = [
        'No',
        'NPSN',
        'Nama Sekolah',
        'Jenjang',
        'Status Sekolah',
        'Kabupaten / Kota',
        'Status Pengiriman',
        'Total Siswa',
        'Nama Operator',
        'No. WA Operator',
        'Terakhir Diperbarui',
      ];
      const rows = filteredMaster.map((m, idx) => {
        const rec = schoolByNpsn.get(m.npsn);
        const agg = studentAggByNpsn.get(m.npsn);
        const rekap = rec ? sanitizeRekap(rec.rekap_siswa as Partial<RekapSiswaSummary>) : null;
        const updatedAt =
          rec?.updated_at instanceof Date
            ? rec.updated_at.toISOString().replace('T', ' ').slice(0, 19)
            : '';
        return [
          idx + 1,
          m.npsn,
          m.namaSekolah,
          m.jenjang,
          m.statusSekolah,
          m.kabupatenKota,
          rec ? 'Sudah Mengirim' : 'Belum Mengirim',
          rec ? (agg ? agg.total : rekap?.totalSiswa || 0) : 0,
          rec ? String(rec.nama_operator || '') : '',
          rec ? String(rec.wa_operator || '') : '',
          updatedAt,
        ];
      });
      const ws = buildStyledTableSheet(
        headers,
        rows,
        [7, 12, 34, 9, 12, 22, 18, 12, 24, 18, 20]
      );
      xlsxStyled.utils.book_append_sheet(wb, ws, 'Master & Status Sekolah');
    }

    const buffer = xlsxStyled.write(wb, {
      type: 'buffer',
      bookType: 'xlsx',
      compression: true,
    }) as Buffer;
    const dateStamp = new Date().toISOString().slice(0, 10);
    const suffixParts = [
      jenjangFilter !== 'Semua' ? jenjangFilter : 'SemuaJenjang',
      kabFilter !== 'Semua' ? kabFilter.replace(/[^a-zA-Z0-9]+/g, '_') : 'Sultra',
    ];
    const filename = `Database_Pendidikan_${suffixParts.join('_')}_${dateStamp}.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  } catch (err) {
    handleApiError(res, err, 'Gagal mengekspor database ke file Excel.');
  }
});
