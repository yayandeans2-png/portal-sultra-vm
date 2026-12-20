import * as XLSX from 'xlsx';
import {
  computeRekapSiswa,
  computeSchoolStats,
  createDefaultGedungRows,
  createDefaultIdentitas,
  EkstrakurikulerRow,
  GedungRuangRow,
  generateRowId,
  getKelasOptionsByJenjang,
  JenisKelamin,
  Jenjang,
  KABUPATEN_KOTA_SULTRA_RESMI,
  KondisiEkskul,
  LayananInternet,
  normalizeKabupatenResmi,
  NormalizedMasterSchool,
  PartisipasiBosp,
  PeralatanRow,
  PortalSchoolRecord,
  PrioritasKebutuhan,
  SiswaIndividuRow,
  StatusBantuanSiswa,
  StatusKeluarga,
  StatusSekolah,
  TindakLanjutEkskul,
  UsulanKebutuhanRow,
} from '../types/portal';
import {
  getActiveMasterSchoolByNpsn,
  getActiveMasterSchools,
  ImportedPortalSections,
  normalizeImportedStudentIdentity,
} from './portalDataService';
import {
  extractKoordinatFromAlamat,
  sanitizeKoordinatValue,
} from '../utils/koordinatUtils';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export interface PortalSheetTabInfo {
  sheetId: number;
  title: string;
  rowCount: number;
  columnCount: number;
}

export interface PortalSpreadsheetMeta {
  spreadsheetId: string;
  title: string;
  sheets: PortalSheetTabInfo[];
}

export interface PortalSheetTabMapping {
  identitas: string;
  rekapSiswa: string;
  siswa: string;
  gedung: string;
  peralatan: string;
  usulan: string;
  ekskul: string;
}

export interface PortalInvalidNpsnRow {
  tab: string;
  rowNum: number;
  rawNpsn: string;
  digits: string;
  digitCount: number;
  namaSekolah: string;
  reason: string;
}

export interface PortalDuplicateIdentitasSchool {
  npsn: string;
  namaSekolah: string;
  count: number;
  rowNumbers: number[];
}

export interface PortalNotInMasterSchool {
  npsn: string;
  namaSekolah: string;
  jenjang: Jenjang;
  suggestedNpsn?: string;
  suggestedName?: string;
  matchHint?: string;
}

export interface PortalSubTabOnlySchool {
  npsn: string;
  namaSekolah: string;
  sources: string[];
}

export interface PortalNpsnAudit {
  identitasTotalRows: number;
  identitasUniqueValid: number;
  identitasDuplicateRows: number;
  identitasInvalidNpsnRows: number;
  duplicateIdentitas: PortalDuplicateIdentitasSchool[];
  invalidNpsnRows: PortalInvalidNpsnRow[];
  notInMasterSchools: PortalNotInMasterSchool[];
  subTabOnlySchools: PortalSubTabOnlySchool[];
}

export interface PortalSheetsPullPreview {
  records: PortalSchoolRecord[];
  summary: {
    schools: number;
    siswa: number;
    siswaIndividuRows: number;
    gedung: number;
    peralatan: number;
    usulan: number;
    ekskul: number;
    skippedRows: number;
  };
  diagnostics: string[];
  importedSections: ImportedPortalSections;
  npsnAudit: PortalNpsnAudit;
  detectedMapping?: PortalSheetTabMapping;
}

export class PortalSheetsAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PortalSheetsAuthError';
  }
}

export function extractGoogleSpreadsheetId(urlOrId: string): string | null {
  const trimmed = (urlOrId || '').trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  if (/^[a-zA-Z0-9-_]{20,120}$/.test(trimmed)) return trimmed;
  return null;
}

function quoteTab(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

async function sheetsApiFetch<T>(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new PortalSheetsAuthError(
      'Sesi akses Google Sheets berakhir. Silakan klik "Sign in with Google" kembali.'
    );
  }
  if (res.status === 403) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      body?.error?.message ||
        'Akun Google Anda belum memiliki izin akses pada spreadsheet tersebut. Pastikan file dibagikan ke akun Google Anda.'
    );
  }
  if (res.status === 404) {
    throw new Error(
      'Google Sheets tidak ditemukan. Periksa kembali tautan (URL) atau ID Spreadsheet yang Anda masukkan.'
    );
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      body?.error?.message || `Gagal terhubung ke Google Sheets (kode ${res.status}).`
    );
  }
  return (await res.json()) as T;
}

export async function fetchPortalSpreadsheetMeta(
  spreadsheetId: string,
  accessToken: string
): Promise<PortalSpreadsheetMeta> {
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}?fields=spreadsheetId,properties.title,sheets(properties(sheetId,title,gridProperties))`;

  const data = await sheetsApiFetch<{
    spreadsheetId: string;
    properties?: { title?: string };
    sheets?: {
      properties?: {
        sheetId?: number;
        title?: string;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }[];
  }>(url, accessToken);

  return {
    spreadsheetId: data.spreadsheetId || spreadsheetId,
    title: data.properties?.title || 'Google Spreadsheet',
    sheets: (data.sheets || []).map((s) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title || 'Sheet',
      rowCount: s.properties?.gridProperties?.rowCount ?? 0,
      columnCount: s.properties?.gridProperties?.columnCount ?? 0,
    })),
  };
}

export function autoDetectPortalSheetMapping(sheets: PortalSheetTabInfo[]): PortalSheetTabMapping {
  const titles = sheets.map((s) => s.title);
  const findTab = (patterns: RegExp[], exclude: string[] = []): string => {
    for (const pat of patterns) {
      const hit = titles.find((t) => !exclude.includes(t) && pat.test(t.toLowerCase()));
      if (hit) return hit;
    }
    return '';
  };

  const detectedRekapSiswa = findTab([
    /rekap.?siswa/,
    /siswa.?rekap/,
    /ringkasan.?siswa/,
    /siswa.?ringkasan/,
    /summary.?siswa/,
  ]);
  const siswa = findTab(
    [/siswa.?individu/, /daftar.?siswa/, /data.?siswa/, /peserta.?didik/, /siswa/, /murid/],
    detectedRekapSiswa ? [detectedRekapSiswa] : []
  );
  // Jika tab DB_SISWA_INDIVIDU tersedia, lewati DB_SISWA_REKAP secara default agar rekap selalu 100% hasil hitungan dari siswa individu
  const rekapSiswa = siswa ? '' : detectedRekapSiswa;
  const usulan = findTab([/usulan/, /kebutuhan/, /pengadaan/, /kekurangan/]);
  const ekskul = findTab([/ekskul/, /ekstrakurikuler/]);
  const used = [detectedRekapSiswa, siswa, usulan, ekskul].filter(Boolean);
  const gedung = findTab([/gedung/, /ruang/, /prasarana/, /sarpras/], used);
  const peralatan = findTab([/peralatan/, /alat/, /rps/, /sarana/], [...used, gedung].filter(Boolean));
  const identitas = findTab(
    [/identitas/, /profil/, /data.?sekolah/, /sekolah/, /^sma|^smk|^slb/],
    [...used, gedung, peralatan].filter(Boolean)
  );

  return {
    identitas,
    rekapSiswa,
    siswa,
    gedung,
    peralatan,
    usulan,
    ekskul,
  };
}

// =============================================================================
// COLUMN NORMALIZATION HELPERS
// =============================================================================

function normHeader(raw: unknown): string {
  return String(raw ?? '')
    .toLowerCase()
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^a-z0-9/.\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cellText(row: string[], idx: number): string {
  if (idx < 0 || idx >= row.length) return '';
  return String(row[idx] ?? '').trim();
}

function cellNum(row: string[], idx: number): number {
  const txt = cellText(row, idx);
  if (!txt) return 0;
  const cleaned = txt.replace(/[^\d.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

function findHeaderRowIndex(rows: string[][], requiredPattern: RegExp): number {
  const limit = Math.min(15, rows.length);
  for (let r = 0; r < limit; r++) {
    const normalized = (rows[r] || []).map(normHeader);
    if (normalized.some((h) => requiredPattern.test(h))) {
      return r;
    }
  }
  return 0;
}

function findCol(headers: string[], patterns: RegExp[], exclude: number[] = []): number {
  for (const pat of patterns) {
    const idx = headers.findIndex((h, i) => !exclude.includes(i) && pat.test(h));
    if (idx >= 0) return idx;
  }
  return -1;
}

function parseJenjang(raw: string, namaSekolah = ''): Jenjang {
  const s = `${raw} ${namaSekolah}`.toUpperCase();
  if (/\b(SLB|SLBN|SLBS|SDLB|SMPLB|SMALB|SKH)\b/.test(s) || s.includes('SLB')) return 'SLB';
  if (/\b(SMK|SMKN|SMKS)\b/.test(s) || s.includes('SMK')) return 'SMK';
  return 'SMA';
}

function parseStatusSekolah(raw: string, namaSekolah = ''): StatusSekolah {
  const st = (raw || '').toUpperCase().trim();
  if (st.includes('SWASTA') || st === 'S') return 'Swasta';
  if (st.includes('NEGERI') || st === 'N') return 'Negeri';
  const nm = (namaSekolah || '').toUpperCase();
  if (/\b(SMAN|SMKN|SLBN|NEGERI)\b/.test(nm)) return 'Negeri';
  if (/\b(SMAS|SMKS|SLBS|SWASTA|YAYASAN|MUHAMMADIYAH|ISLAM|KRISTEN|KATOLIK)\b/.test(nm)) {
    return 'Swasta';
  }
  return 'Negeri';
}

function normalizeKelasForJenjang(raw: string, jenjang: Jenjang): string {
  const opts = getKelasOptionsByJenjang(jenjang);
  const up = (raw || '').toUpperCase().trim();
  if (!up) return opts[0];
  if (jenjang === 'SLB') {
    if (up.includes('SMALB') || up.includes('SMA') || /\b(XII|XI|X|10|11|12)\b/.test(up)) return 'SMALB';
    if (up.includes('SMPLB') || up.includes('SMP') || /\b(IX|VIII|VII|7|8|9)\b/.test(up)) return 'SMPLB';
    return 'SDLB';
  }
  if (/\bXII\b/.test(up) || up.startsWith('XII') || /\b12\b/.test(up)) return 'XII';
  if (/\bXI\b/.test(up) || up.startsWith('XI') || /\b11\b/.test(up)) return 'XI';
  return 'X';
}

function normalizeStudentBirthDate(raw: string): { value: string; fixedTypo: boolean; abnormalYear: boolean } {
  const s = (raw || '').trim();
  if (!s) return { value: '', fixedTypo: false, abnormalYear: false };
  // Perbaiki typo tahun 5 digit seperti "72011-09-22" -> "2011-09-22"
  const typo5 = s.match(/^\d((?:19|20)\d{2})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (typo5) {
    return {
      value: `${typo5[1]}-${typo5[2].padStart(2, '0')}-${typo5[3].padStart(2, '0')}`,
      fixedTypo: true,
      abnormalYear: false,
    };
  }
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (iso) {
    const year = Number(iso[1]);
    return {
      value: `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`,
      fixedTypo: false,
      abnormalYear: year < 1980 || year > 2020,
    };
  }
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    const year = Number(dmy[3]);
    return {
      value: `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`,
      fixedTypo: false,
      abnormalYear: year < 1980 || year > 2020,
    };
  }
  return { value: s, fixedTypo: false, abnormalYear: true };
}

function normalizePrioritas(raw: string): PrioritasKebutuhan {
  const l = (raw || '').toLowerCase();
  if (l.includes('tinggi') || l.includes('utama') || l.includes('mendesak')) return 'Tinggi';
  if (l.includes('rendah')) return 'Rendah';
  return 'Sedang';
}

function normalizeKondisiEkskul(raw: string): KondisiEkskul {
  const l = (raw || '').trim().toLowerCase();
  if (!l || l === '-' || l === '—') return '';
  if (l.includes('berat')) return 'Rusak Berat';
  if (l.includes('sedang')) return 'Rusak Sedang';
  if (l.includes('ringan')) return 'Rusak Ringan';
  if (l.includes('rusak')) return 'Rusak Sedang';
  if (l.includes('tidak ada') || l.includes('kosong') || l.includes('belum')) return 'Tidak Ada';
  if (l.includes('baik')) return 'Baik';
  return '';
}

function normalizeTindakLanjut(raw: string): TindakLanjutEkskul {
  const l = (raw || '').toLowerCase();
  if (!l) return '';
  if (l.includes('baru') || l.includes('pengadaan')) return 'Pengadaan Baru';
  if (l.includes('tambah')) return 'Penambahan';
  if (l.includes('perbaik') || l.includes('rehab')) return 'Perbaikan';
  if (l.includes('ganti')) return 'Penggantian';
  return '';
}

function cleanNpsnValue(raw: string): string {
  const digits = (raw || '').replace(/\.0+$/, '').replace(/\D/g, '');
  if (digits.length === 8) return digits;
  return '';
}

function describeInvalidNpsn(raw: string): { digits: string; digitCount: number; reason: string } {
  const trimmed = (raw || '').trim();
  const digits = trimmed.replace(/\.0+$/, '').replace(/\D/g, '');
  if (!trimmed) {
    return { digits: '', digitCount: 0, reason: 'Kolom NPSN kosong' };
  }
  if (digits.length === 0) {
    return { digits: '', digitCount: 0, reason: 'NPSN bukan angka' };
  }
  if (digits.length < 8) {
    return {
      digits,
      digitCount: digits.length,
      reason: `NPSN kurang dari 8 digit (${digits.length} digit)`,
    };
  }
  return {
    digits,
    digitCount: digits.length,
    reason: `NPSN lebih dari 8 digit (${digits.length} digit)`,
  };
}

function normalizeSchoolNameTokens(name: string): string[] {
  const stopWords = new Set([
    'sma',
    'sman',
    'smas',
    'smk',
    'smkn',
    'smks',
    'slb',
    'slbn',
    'slbs',
    'negeri',
    'swasta',
    'sekolah',
    'menengah',
    'atas',
    'kejuruan',
    'luar',
    'biasa',
  ]);
  return (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 0 && !stopWords.has(t));
}

function findMasterTypoSuggestion(
  npsn: string,
  namaSekolah: string,
  masterList: NormalizedMasterSchool[]
): { suggestedNpsn: string; suggestedName: string; matchHint: string } | null {
  const targetTokens = new Set(normalizeSchoolNameTokens(namaSekolah));

  const nameOverlapScore = (candidateName: string): number => {
    if (targetTokens.size === 0) return 0;
    const candTokens = normalizeSchoolNameTokens(candidateName);
    if (candTokens.length === 0) return 0;
    let shared = 0;
    for (const t of candTokens) {
      if (targetTokens.has(t)) shared += 1;
    }
    return shared / Math.max(targetTokens.size, candTokens.length);
  };

  // 1. Cek kemiripan 1 digit berbeda pada NPSN 8 digit (mis. 89996231 -> 69996231)
  let bestHamming: { school: NormalizedMasterSchool; score: number } | null = null;
  for (const m of masterList) {
    if (m.npsn.length !== 8 || npsn.length !== 8) continue;
    let diff = 0;
    for (let i = 0; i < 8; i++) {
      if (m.npsn[i] !== npsn[i]) {
        diff += 1;
        if (diff > 1) break;
      }
    }
    if (diff === 1) {
      const score = nameOverlapScore(m.namaSekolah);
      if (!bestHamming || score > bestHamming.score) {
        bestHamming = { school: m, score };
      }
    }
  }
  if (bestHamming && (bestHamming.score >= 0.34 || masterList.filter((m) => {
    let diff = 0;
    for (let i = 0; i < 8; i++) if (m.npsn[i] !== npsn[i]) diff += 1;
    return diff === 1;
  }).length === 1)) {
    return {
      suggestedNpsn: bestHamming.school.npsn,
      suggestedName: bestHamming.school.namaSekolah,
      matchHint: 'Beda 1 digit dari Master',
    };
  }

  // 2. Fallback: kemiripan nama sekolah sangat tinggi di daftar Master
  if (targetTokens.size >= 2) {
    let bestName: { school: NormalizedMasterSchool; score: number } | null = null;
    for (const m of masterList) {
      const score = nameOverlapScore(m.namaSekolah);
      if (score >= 0.65 && (!bestName || score > bestName.score)) {
        bestName = { school: m, score };
      }
    }
    if (bestName) {
      return {
        suggestedNpsn: bestName.school.npsn,
        suggestedName: bestName.school.namaSekolah,
        matchHint: 'Nama cocok dengan Master',
      };
    }
  }

  return null;
}

// =============================================================================
// PULL DATA FROM GOOGLE SHEETS -> PORTAL
// =============================================================================

export async function pullPortalDataFromSpreadsheet(
  spreadsheetId: string,
  mapping: PortalSheetTabMapping,
  accessToken: string
): Promise<PortalSheetsPullPreview> {
  const selectedEntries = (Object.entries(mapping) as [keyof PortalSheetTabMapping, string][]).filter(
    ([, tab]) => Boolean(tab && tab.trim())
  );
  if (selectedEntries.length === 0) {
    throw new Error('Pilih minimal satu tab sheet untuk ditarik datanya.');
  }

  // Ambil tiap tab terpilih secara terpisah agar tab besar seperti DB_SISWA_INDIVIDU (puluhan ribu baris) tidak terkena batas ukuran respons single batchGet
  const uniqueTabs = Array.from(new Set(selectedEntries.map(([, t]) => t)));
  const tabValues = new Map<string, string[][]>();

  const fetchedTabs = await Promise.all(
    uniqueTabs.map(async (tab) => {
      const range = encodeURIComponent(`${quoteTab(tab)}!A:AZ`);
      const url = `${SHEETS_API_BASE}/${encodeURIComponent(
        spreadsheetId
      )}/values/${range}?valueRenderOption=FORMATTED_VALUE`;
      const resp = await sheetsApiFetch<{ values?: string[][] }>(url, accessToken);
      return { tab, values: resp.values || [] };
    })
  );

  for (const item of fetchedTabs) {
    tabValues.set(item.tab, item.values);
  }

  return parsePortalTabMatrices(tabValues, mapping);
}

/**
 * Menganalisis & memetakan file lokal (.csv, .xlsx, .xls) — baik multi-tab seperti
 * "Database Pendataan SULTRA Master.xlsx" maupun CSV 1 tab seperti "DB_SISWA_INDIVIDU.csv" —
 * menggunakan aturan pemetaan kolom & pembersihan identik dengan sinkronisasi Google Sheets.
 */
export async function parsePortalWorkbookOrCsvFile(file: File): Promise<PortalSheetsPullPreview> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', raw: false, cellDates: false });
  if (!wb.SheetNames || wb.SheetNames.length === 0) {
    throw new Error('File tidak memiliki sheet atau data yang dapat dibaca.');
  }

  const tabValues = new Map<string, string[][]>();
  const sheetInfos: PortalSheetTabInfo[] = [];

  wb.SheetNames.forEach((sheetName, idx) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;
    const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: false,
      raw: false,
    });
    const strMatrix = rawMatrix.map((row) =>
      (Array.isArray(row) ? row : []).map((cell) => String(cell ?? '').trim())
    );
    tabValues.set(sheetName, strMatrix);
    sheetInfos.push({
      sheetId: idx,
      title: sheetName,
      rowCount: strMatrix.length,
      columnCount: strMatrix[0]?.length || 0,
    });
  });

  // Deteksi mapping tab berdasarkan nama sheet terlebih dahulu
  const mapping = autoDetectPortalSheetMapping(sheetInfos);

  // Untuk file CSV 1 sheet (nama sheet biasanya "Sheet1"), deteksi peran dari nama file atau header kolom
  if (
    wb.SheetNames.length === 1 &&
    !Object.values(mapping).some(Boolean)
  ) {
    const onlySheet = wb.SheetNames[0];
    const rows = tabValues.get(onlySheet) || [];
    const headerCandidates = rows
      .slice(0, 5)
      .flatMap((r) => r.map(normHeader))
      .filter(Boolean);
    const hasHeader = (pat: RegExp) => headerCandidates.some((h) => pat.test(h));
    const lowerFile = file.name.toLowerCase();

    if (
      /siswa.?rekap|rekap.?siswa/.test(lowerFile) ||
      (hasHeader(/total siswa|jml siswa/) && !hasHeader(/nisn|nama siswa/))
    ) {
      mapping.rekapSiswa = onlySheet;
    } else if (
      /siswa.?individu|data.?siswa|siswa/.test(lowerFile) ||
      hasHeader(/^nisn$|nisn|nama siswa/)
    ) {
      mapping.siswa = onlySheet;
    } else if (/ekskul|ekstrakurikuler/.test(lowerFile) || hasHeader(/nama ekskul|ekstrakurikuler|tindak lanjut/)) {
      mapping.ekskul = onlySheet;
    } else if (/usulan|kebutuhan/.test(lowerFile) || hasHeader(/nama barang|nama usulan|prioritas/)) {
      mapping.usulan = onlySheet;
    } else if (/peralatan|alat/.test(lowerFile) || hasHeader(/nama peralatan|nama alat|ruang induk/)) {
      mapping.peralatan = onlySheet;
    } else if (/gedung|ruang/.test(lowerFile) || hasHeader(/jenis ruang|nama gedung|rusak ringan/)) {
      mapping.gedung = onlySheet;
    } else if (/identitas|profil|sekolah/.test(lowerFile) || hasHeader(/npsn/)) {
      mapping.identitas = onlySheet;
    }
  }

  const preview = parsePortalTabMatrices(tabValues, mapping);
  return {
    ...preview,
    detectedMapping: mapping,
  };
}

function parsePortalTabMatrices(
  tabValues: Map<string, string[][]>,
  mapping: PortalSheetTabMapping
): PortalSheetsPullPreview {

  const now = new Date().toISOString();
  const recordMap = new Map<string, PortalSchoolRecord>();
  const diagnostics: string[] = [];
  let skippedRows = 0;

  // Pelacakan Audit NPSN & Selisih Jumlah Sekolah
  let identitasTotalRows = 0;
  let identitasInvalidNpsnRows = 0;
  const identitasNpsnSet = new Set<string>();
  const identitasRowTracker = new Map<string, { rowNumbers: number[]; namaSekolah: string }>();
  const identitasTsByNpsn = new Map<string, { latestMs: number; earliestMs: number }>();
  const invalidNpsnRows: PortalInvalidNpsnRow[] = [];
  const subTabInvalidCounts = new Map<string, { entry: PortalInvalidNpsnRow; count: number }>();
  const subTabSourcesByNpsn = new Map<string, Set<string>>();

  const recordSubTabInvalidNpsn = (
    tabLabel: string,
    rowNum: number,
    rawNpsn: string,
    namaSekolah: string
  ) => {
    const trimmed = (rawNpsn || '').trim();
    if (!trimmed) return;
    const desc = describeInvalidNpsn(trimmed);
    const key = `${tabLabel}|${trimmed}|${namaSekolah.toLowerCase()}`;
    const existing = subTabInvalidCounts.get(key);
    if (existing) {
      existing.count += 1;
      existing.entry.reason = `${desc.reason} (${existing.count} baris)`;
    } else if (subTabInvalidCounts.size < 200) {
      const entry: PortalInvalidNpsnRow = {
        tab: tabLabel,
        rowNum,
        rawNpsn: trimmed,
        digits: desc.digits,
        digitCount: desc.digitCount,
        namaSekolah: namaSekolah || '(Tanpa nama sekolah)',
        reason: desc.reason,
      };
      subTabInvalidCounts.set(key, { entry, count: 1 });
    }
  };

  const trackSubTabSource = (npsn: string, sourceTab: string) => {
    if (identitasNpsnSet.has(npsn)) return;
    let set = subTabSourcesByNpsn.get(npsn);
    if (!set) {
      set = new Set<string>();
      subTabSourcesByNpsn.set(npsn, set);
    }
    set.add(sourceTab);
  };

  const findNpsnBySchoolName = (namaSekolahRaw: string): string => {
    const target = namaSekolahRaw.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!target) return '';
    for (const [npsn, rec] of recordMap.entries()) {
      if (rec.identitas.namaSekolah.toLowerCase().replace(/\s+/g, ' ').trim() === target) {
        return npsn;
      }
    }
    return '';
  };

  const ensureSchool = (npsn: string, fallbackNama = '', fallbackJenjang?: Jenjang, fallbackKab = ''): PortalSchoolRecord => {
    const existing = recordMap.get(npsn);
    if (existing) return existing;
    const master = getActiveMasterSchoolByNpsn(npsn);
    const jenjang = fallbackJenjang || master?.jenjang || parseJenjang('', fallbackNama);
    const namaSekolah = fallbackNama || master?.namaSekolah || `Sekolah ${npsn}`;
    const kab = fallbackKab
      ? normalizeKabupatenResmi(fallbackKab)
      : master?.kabupatenKota || 'Kota Kendari';
    const status = master?.statusSekolah || parseStatusSekolah('', namaSekolah);

    const created: PortalSchoolRecord = {
      npsn,
      identitas: createDefaultIdentitas(jenjang, npsn, namaSekolah, kab, status),
      siswa: [],
      rekapSiswa: computeRekapSiswa([]),
      gedung: [],
      peralatan: [],
      usulan: [],
      ekskul: [],
      createdAt: now,
      updatedAt: now,
    };
    recordMap.set(npsn, created);
    return created;
  };

  const parseRekapSiswaRow = (
    headers: string[],
    row: string[]
  ): {
    totalSiswa: number;
    siswaL: number;
    siswaP: number;
    siswaMampu: number;
    kurangMampuPip: number;
    kurangMampuKip: number;
    kurangMampuBelum: number;
    totalKurangMampu: number;
  } | null => {
    const colTotal = findCol(headers, [/total siswa/, /jml siswa/, /jumlah siswa/, /total peserta/, /^siswa$/]);
    const colL = findCol(headers, [/^l$/, /siswa l/, /laki/, /pria/, /jml l/]);
    const colP = findCol(headers, [/^p$/, /siswa p/, /perempuan/, /wanita/, /jml p/]);
    const colMampu = findCol(headers, [/siswa mampu/, /^mampu$/]);
    const colPip = findCol(headers, [/km.*pip/, /kurang.*pip/, /^pip$/, /penerima pip/]);
    const colKip = findCol(headers, [/km.*kip/, /kurang.*kip/, /^kip$/, /penerima kip/]);
    const colBelum = findCol(headers, [/belum.*pip/, /belum.*kip/, /km belum/, /belum bantuan/, /^belum$/]);
    const colTotalKm = findCol(headers, [/total km/, /total kurang mampu/, /jml kurang mampu/, /^km$/]);

    if (colTotal < 0 && colL < 0 && colP < 0 && colPip < 0 && colKip < 0 && colBelum < 0 && colTotalKm < 0) {
      return null;
    }

    const siswaL = cellNum(row, colL);
    const siswaP = cellNum(row, colP);
    const kurangMampuPip = cellNum(row, colPip);
    const kurangMampuKip = cellNum(row, colKip);
    const kurangMampuBelum = cellNum(row, colBelum);
    const totalKmRaw = cellNum(row, colTotalKm);
    const totalKurangMampu = Math.max(totalKmRaw, kurangMampuPip + kurangMampuKip + kurangMampuBelum);
    const totalSiswa = Math.max(cellNum(row, colTotal), siswaL + siswaP, totalKurangMampu);
    if (totalSiswa <= 0) return null;

    const siswaMampu = colMampu >= 0 ? cellNum(row, colMampu) : Math.max(0, totalSiswa - totalKurangMampu);
    return {
      totalSiswa,
      siswaL: siswaL || totalSiswa - siswaP,
      siswaP,
      siswaMampu,
      kurangMampuPip,
      kurangMampuKip,
      kurangMampuBelum:
        kurangMampuBelum || Math.max(0, totalKurangMampu - kurangMampuPip - kurangMampuKip),
      totalKurangMampu,
    };
  };

  // 1. IDENTITAS SEKOLAH
  if (mapping.identitas) {
    const rows = tabValues.get(mapping.identitas) || [];
    if (rows.length > 1) {
      const hIdx = findHeaderRowIndex(rows, /npsn/);
      const headers = (rows[hIdx] || []).map(normHeader);
      const colNpsn = findCol(headers, [/^npsn$/, /npsn/]);
      const colJenjang = findCol(headers, [/jenjang/, /satuan pendidikan/, /bentuk/, /^bp$/], [colNpsn]);
      const colNama = findCol(headers, [/nama sekolah/, /nama satuan/, /^sekolah$/, /^nama$/], [colNpsn, colJenjang]);
      const colStatus = findCol(headers, [/status sekolah/, /^status$/]);
      const colKepemilikan = findCol(headers, [/kepemilikan/]);
      const colKab = findCol(headers, [/kabupaten/, /kab\/kota/, /kab\./, /kota/, /wilayah/]);
      const colKepsek = findCol(headers, [/kepala sekolah/, /kepsek/]);
      const colTglPend = findCol(headers, [/tgl.*pendirian/, /tanggal.*pendirian/]);
      const colSkPend = findCol(headers, [/sk pendirian/], [colTglPend]);
      const colTglIzin = findCol(headers, [/tgl.*izin/, /tanggal.*izin/]);
      const colSkIzin = findCol(headers, [/sk.*izin/, /izin operasional/], [colTglIzin]);
      const colListrik = findCol(headers, [/sumber listrik/, /listrik/]);
      const colDaya = findCol(headers, [/daya listrik/, /\bwatt\b/, /^daya$/], [colListrik]);
      const colInternet = findCol(headers, [/layanan internet/, /akses internet/, /^internet$/]);
      const colKoneksi = findCol(headers, [/jenis koneksi/, /koneksi/]);
      const colProvider = findCol(headers, [/provider/, /\bisp\b/]);
      const colBandwidth = findCol(headers, [/bandwidth/, /kecepatan/]);
      const colBosp = findCol(headers, [/\bbosp\b/, /\bbos\b/]);
      const colAlamat = findCol(headers, [/alamat/]);
      const nonCoordCols = headers
        .map((h, i) => (/peralatan|\balat\b|\bjml\b|jumlah|total|\bitem\b/.test(h) ? i : -1))
        .filter((i) => i >= 0);
      const colKoordinat = findCol(
        headers,
        [/koordinat/, /lintang/, /\blatitude\b/, /\blat\b/],
        [colNpsn, colNama, colKab, colAlamat, ...nonCoordCols]
      );
      const colBujur = findCol(
        headers,
        [/bujur/, /\blongitude\b/, /\blng\b/, /\blon\b/],
        [colNpsn, colNama, colKab, colAlamat, colKoordinat, ...nonCoordCols]
      );
      const colOperator = findCol(headers, [/nama operator/, /^operator$/]);
      const colWa = findCol(
        headers,
        [
          /\bno\.?\s*wa\b/,
          /\bwa\s*operator\b/,
          /whatsapp/,
          /\bwa\b/,
          /\bno\.?\s*hp\b/,
          /\bhp\b/,
          /telepon/,
          /\btelp\b/,
          /kontak/,
        ],
        [colDaya, colListrik, colOperator, colNpsn, colNama, colKab, colAlamat, colStatus]
      );
      const colCreatedAt = findCol(headers, [/waktu input pertama/, /waktu input/, /tgl input/, /timestamp.*input/, /created/]);
      const colUpdatedAt = findCol(headers, [/terakhir diperbarui/, /update terakhir/, /waktu.*perbarui/, /timestamp/, /updated/]);

      if (colNpsn >= 0) {
        for (let r = hIdx + 1; r < rows.length; r++) {
          const row = rows[r] || [];
          const hasAnyContent = row.some((c) => String(c || '').trim());
          if (!hasAnyContent) continue;

          const rawNama = cellText(row, colNama);
          const rawNpsnCell = cellText(row, colNpsn);
          if (/^(total|jumlah|rekap)/i.test(rawNama) || /^(total|jumlah|rekap)/i.test(rawNpsnCell)) {
            continue;
          }

          identitasTotalRows += 1;
          const npsn = cleanNpsnValue(rawNpsnCell);
          if (!npsn) {
            skippedRows += 1;
            identitasInvalidNpsnRows += 1;
            const desc = describeInvalidNpsn(rawNpsnCell);
            invalidNpsnRows.push({
              tab: mapping.identitas,
              rowNum: r + 1,
              rawNpsn: rawNpsnCell || '(kosong)',
              digits: desc.digits,
              digitCount: desc.digitCount,
              namaSekolah: rawNama || '(Tanpa nama sekolah)',
              reason: desc.reason,
            });
            continue;
          }

          const rawJenjang = cellText(row, colJenjang);
          const rawKab = cellText(row, colKab);
          const master = getActiveMasterSchoolByNpsn(npsn);
          const jenjang = rawJenjang
            ? parseJenjang(rawJenjang, rawNama)
            : master?.jenjang || parseJenjang('', rawNama);

          const isDuplicateIdentitas = identitasNpsnSet.has(npsn);
          identitasNpsnSet.add(npsn);

          const tracker = identitasRowTracker.get(npsn);
          if (tracker) {
            tracker.rowNumbers.push(r + 1);
            if (rawNama && tracker.namaSekolah.startsWith('Sekolah ')) {
              tracker.namaSekolah = rawNama;
            }
          } else {
            identitasRowTracker.set(npsn, {
              rowNumbers: [r + 1],
              namaSekolah: rawNama || master?.namaSekolah || `Sekolah ${npsn}`,
            });
          }

          const rec = ensureSchool(npsn, rawNama, jenjang, rawKab);
          const status = parseStatusSekolah(cellText(row, colStatus), rawNama || rec.identitas.namaSekolah);
          const rawInet = cellText(row, colInternet).toLowerCase();
          const layananInternet: LayananInternet =
            rawInet.includes('tidak') || rawInet === 'belum' || rawInet === 'no' ? 'Tidak Ada' : 'Ada';
          const rawBosp = cellText(row, colBosp).toLowerCase();
          const partisipasiBosp: PartisipasiBosp =
            rawBosp.includes('tidak') && !rawBosp.includes('bersedia') ? 'Tidak' : 'Bersedia Menerima';

          const parsedCreated = parseSheetTimestampToIso(cellText(row, colCreatedAt));
          const parsedUpdated = parseSheetTimestampToIso(cellText(row, colUpdatedAt));
          const effectiveTsIso = parsedUpdated || parsedCreated;
          const rowTsMs = effectiveTsIso ? Date.parse(effectiveTsIso) : r;
          const prevTs = identitasTsByNpsn.get(npsn);
          const isNewerRow = !isDuplicateIdentitas || !prevTs || rowTsMs >= prevTs.latestMs;

          const pickStr = (incoming: string, existing: string) =>
            isNewerRow ? incoming || existing : existing || incoming;
          const pickNum = (incoming: number, existing: number) =>
            isNewerRow ? incoming || existing : existing || incoming;

          const rawAlamatCell = cellText(row, colAlamat);
          const rawLatOrCoord = cellText(row, colKoordinat).trim();
          const rawBujur = colBujur >= 0 ? cellText(row, colBujur).trim() : '';
          const combinedKoordRaw =
            rawLatOrCoord && rawBujur && !rawLatOrCoord.includes(',')
              ? `${rawLatOrCoord}, ${rawBujur}`
              : rawLatOrCoord;
          const cleanKoordCell = sanitizeKoordinatValue(combinedKoordRaw);
          const extractedFromAddr = rawAlamatCell ? extractKoordinatFromAlamat(rawAlamatCell) : null;
          const finalAlamatCell = extractedFromAddr ? extractedFromAddr.alamatLengkap : rawAlamatCell;
          const finalKoordCell = cleanKoordCell || extractedFromAddr?.koordinat || '';

          rec.identitas = {
            ...rec.identitas,
            jenjang: isNewerRow ? jenjang : rec.identitas.jenjang,
            npsn,
            namaSekolah: pickStr(rawNama, rec.identitas.namaSekolah),
            statusSekolah: isNewerRow ? status : rec.identitas.statusSekolah,
            statusKepemilikan: pickStr(cellText(row, colKepemilikan), rec.identitas.statusKepemilikan),
            kabupatenKota: isNewerRow
              ? rawKab
                ? normalizeKabupatenResmi(rawKab)
                : rec.identitas.kabupatenKota
              : rec.identitas.kabupatenKota || (rawKab ? normalizeKabupatenResmi(rawKab) : ''),
            namaKepalaSekolah: pickStr(cellText(row, colKepsek), rec.identitas.namaKepalaSekolah),
            skPendirian: pickStr(cellText(row, colSkPend), rec.identitas.skPendirian),
            tglSkPendirian: pickStr(cellText(row, colTglPend), rec.identitas.tglSkPendirian),
            skIzinOperasional: pickStr(cellText(row, colSkIzin), rec.identitas.skIzinOperasional),
            tglSkIzinOperasional: pickStr(cellText(row, colTglIzin), rec.identitas.tglSkIzinOperasional),
            sumberListrik: pickStr(cellText(row, colListrik), rec.identitas.sumberListrik),
            dayaListrikWatt: pickNum(cellNum(row, colDaya), rec.identitas.dayaListrikWatt),
            layananInternet: isNewerRow ? layananInternet : rec.identitas.layananInternet,
            jenisKoneksi: pickStr(cellText(row, colKoneksi), rec.identitas.jenisKoneksi),
            internetProvider: pickStr(cellText(row, colProvider), rec.identitas.internetProvider),
            bandwidthInternet: pickStr(cellText(row, colBandwidth), rec.identitas.bandwidthInternet),
            partisipasiBosp: isNewerRow ? partisipasiBosp : rec.identitas.partisipasiBosp,
            alamatLengkap: pickStr(finalAlamatCell, rec.identitas.alamatLengkap),
            koordinat: pickStr(finalKoordCell, rec.identitas.koordinat),
            namaOperator: pickStr(cellText(row, colOperator), rec.identitas.namaOperator),
            noWaOperator: pickStr(
              (() => {
                const rawWa = cellText(row, colWa).trim();
                return /^8[0-9]{8,12}$/.test(rawWa) ? `0${rawWa}` : rawWa;
              })(),
              rec.identitas.noWaOperator
            ),
          };

          if (isNewerRow) {
            if (parsedUpdated) rec.updatedAt = parsedUpdated;
            else if (parsedCreated) rec.updatedAt = parsedCreated;
          }
          if (!prevTs) {
            if (parsedCreated) rec.createdAt = parsedCreated;
            else if (parsedUpdated) rec.createdAt = parsedUpdated;
            identitasTsByNpsn.set(npsn, { latestMs: rowTsMs, earliestMs: rowTsMs });
          } else {
            if (rowTsMs < prevTs.earliestMs && (parsedCreated || parsedUpdated)) {
              rec.createdAt = parsedCreated || parsedUpdated || rec.createdAt;
            }
            identitasTsByNpsn.set(npsn, {
              latestMs: Math.max(prevTs.latestMs, rowTsMs),
              earliestMs: Math.min(prevTs.earliestMs, rowTsMs),
            });
          }

          // Jika tab Identitas juga memuat kolom rekap jumlah siswa, baca sebagai fallback
          const inlineRekap = parseRekapSiswaRow(headers, row);
          if (inlineRekap && (isNewerRow || rec.rekapSiswa.totalSiswa === 0)) {
            rec.rekapSiswa = inlineRekap;
          }
        }
      }
    }
  }

  // 1B. REKAP SISWA TERPISAH (jika tersedia di Google Sheets)
  if (mapping.rekapSiswa) {
    const rows = tabValues.get(mapping.rekapSiswa) || [];
    if (rows.length > 1) {
      const hIdx = findHeaderRowIndex(rows, /npsn|sekolah|siswa/);
      const headers = (rows[hIdx] || []).map(normHeader);
      const colNpsn = findCol(headers, [/^npsn$/, /npsn/]);
      const colSek = findCol(headers, [/nama sekolah/, /satuan pendidikan/, /sekolah/], [colNpsn]);
      let rekapMatched = 0;

      for (let r = hIdx + 1; r < rows.length; r++) {
        const row = rows[r] || [];
        const rawNpsnCell = colNpsn >= 0 ? cellText(row, colNpsn) : '';
        const rawSek = cellText(row, colSek);
        const npsn =
          (colNpsn >= 0 ? cleanNpsnValue(rawNpsnCell) : '') ||
          findNpsnBySchoolName(rawSek);
        if (!npsn) {
          if (rawNpsnCell) recordSubTabInvalidNpsn(mapping.rekapSiswa, r + 1, rawNpsnCell, rawSek);
          continue;
        }
        const parsedRekap = parseRekapSiswaRow(headers, row);
        if (!parsedRekap) continue;
        const rec = ensureSchool(npsn, rawSek);
        trackSubTabSource(npsn, mapping.rekapSiswa);
        rec.rekapSiswa = parsedRekap;
        rekapMatched += 1;
      }
      diagnostics.push(
        `Tab Rekap Siswa "${mapping.rekapSiswa}": ${rekapMatched} sekolah terisi rekap jumlah siswanya.`
      );
    }
  }

  // 2. DATA SISWA (INDIVIDU ATAU OTOMATIS DETEKSI REKAP)
  if (mapping.siswa) {
    const rows = tabValues.get(mapping.siswa) || [];
    if (rows.length > 1) {
      const hIdx = findHeaderRowIndex(rows, /npsn|nisn|nama siswa|peserta didik|total siswa/);
      const headers = (rows[hIdx] || []).map(normHeader);
      const colTimestamp = findCol(headers, [/timestamp/, /waktu input/, /tgl input/, /updated/]);
      const colNpsn = findCol(headers, [/^npsn$/, /npsn/]);
      const colJenjang = findCol(headers, [/^jenjang$/, /jenjang/, /bentuk/, /^bp$/], [colNpsn]);
      const colNisn = findCol(headers, [/^nisn$/, /nisn/]);
      const colSek = findCol(
        headers,
        [/asal sekolah/, /nama sekolah/, /nama satuan/, /^sekolah$/],
        [colNpsn, colNisn, colJenjang]
      );
      const colNama = findCol(
        headers,
        [
          /nama siswa/,
          /nama peserta/,
          /nama lengkap/,
          /nama murid/,
          /nama pd/,
          /peserta didik/,
          /^nama$/,
        ],
        [colNpsn, colNisn, colSek, colJenjang]
      );
      const colTgl = findCol(headers, [/tanggal lahir/, /tgl lahir/, /lahir/]);
      const colJk = findCol(headers, [/^jk$/, /jenis kelamin/, /kelamin/, /gender/, /l\/p/]);
      const colKelas = findCol(headers, [/kelas/, /tingkat/, /rombel/]);
      const colKeluarga = findCol(headers, [/status keluarga/, /keluarga/, /ekonomi/]);
      const colBantuan = findCol(headers, [/status bantuan/, /bantuan/, /pip/, /kip/]);

      let siswaIndividuCount = 0;
      let siswaRekapFallbackCount = 0;
      let nisnPaddedCount = 0;
      let nisnSwappedOrNameCount = 0;
      let nisnExtractedSlashCount = 0;
      let nisnShortOrInvalidCount = 0;
      let siswaDuplicateMergedCount = 0;
      let birthDateTypoFixedCount = 0;
      let abnormalBirthDateCount = 0;

      if (colNama >= 0 || colNisn >= 0) {
        // Mode Siswa Individu + dedup per sekolah (menyimpan baris dengan timestamp terbaru jika diinput berulang)
        const dedupIndexBySchool = new Map<string, Map<string, { idx: number; tsMs: number }>>();
        const getSchoolDedupMap = (schoolNpsn: string) => {
          let m = dedupIndexBySchool.get(schoolNpsn);
          if (!m) {
            m = new Map<string, { idx: number; tsMs: number }>();
            dedupIndexBySchool.set(schoolNpsn, m);
          }
          return m;
        };

        for (let r = hIdx + 1; r < rows.length; r++) {
          const row = rows[r] || [];
          const rawNpsnCell = colNpsn >= 0 ? cellText(row, colNpsn) : '';
          const rawNpsn = colNpsn >= 0 ? cleanNpsnValue(rawNpsnCell) : '';
          const rawSek = cellText(row, colSek);
          const npsn = rawNpsn || findNpsnBySchoolName(rawSek);
          const rawNisnCell = colNisn >= 0 ? cellText(row, colNisn) : '';
          const rawNamaCell = colNama >= 0 ? cellText(row, colNama) : '';

          if (!npsn) {
            if (rawNpsnCell && (rawNamaCell || rawNisnCell)) {
              recordSubTabInvalidNpsn(mapping.siswa, r + 1, rawNpsnCell, rawSek);
            }
            continue;
          }
          if (!rawNamaCell && !rawNisnCell) continue;
          if (/^(total|jumlah|rekap)/i.test(rawNamaCell)) continue;

          const hadSlashNisn = /\d{8,10}\s*\/\s*\d+/.test(rawNisnCell);
          const normalized = normalizeImportedStudentIdentity(rawNisnCell, rawNamaCell, r);
          if (!normalized.namaSiswa) continue;
          if (/^(total|jumlah|rekap)/i.test(normalized.namaSiswa)) continue;

          if (hadSlashNisn) {
            nisnExtractedSlashCount += 1;
          } else if (normalized.status === 'padded_leading_zero') {
            nisnPaddedCount += 1;
          } else if (normalized.status === 'swapped' || normalized.status === 'name_in_nisn') {
            nisnSwappedOrNameCount += 1;
          } else if (normalized.status === 'short_or_long' || normalized.status === 'non_numeric') {
            nisnShortOrInvalidCount += 1;
          }

          const rawJenjang = colJenjang >= 0 ? cellText(row, colJenjang) : '';
          const master = getActiveMasterSchoolByNpsn(npsn);
          // Prioritaskan jenjang resmi dari Master/Asal_Sekolah (mencegah SMKN yang salah pilih SMA saat upload pertama)
          const inferredFromSchoolName = rawSek ? parseJenjang('', rawSek) : undefined;
          const resolvedJenjang: Jenjang | undefined =
            master?.jenjang ||
            (rawSek && /\b(SMK|SMKN|SMKS|SLB|SLBN|SLBS)\b/i.test(rawSek)
              ? inferredFromSchoolName
              : rawJenjang
                ? parseJenjang(rawJenjang, rawSek)
                : inferredFromSchoolName);

          const rec = ensureSchool(npsn, rawSek, resolvedJenjang);
          trackSubTabSource(npsn, mapping.siswa);
          if (rawSek && rec.identitas.namaSekolah === `Sekolah ${npsn}`) {
            rec.identitas.namaSekolah = rawSek;
          }

          const rawJk = cellText(row, colJk).toLowerCase();
          const jenisKelamin: JenisKelamin =
            rawJk.startsWith('p') || rawJk.includes('perempuan') || rawJk.includes('wanita') ? 'P' : 'L';
          const rawKel = cellText(row, colKeluarga).toLowerCase();
          const statusKeluarga: StatusKeluarga =
            rawKel.includes('kurang') || rawKel.includes('tidak mampu') || rawKel.includes('miskin')
              ? 'Kurang Mampu'
              : 'Mampu';
          const rawBant = cellText(row, colBantuan).toLowerCase();
          let statusBantuan: StatusBantuanSiswa = 'Tidak';
          if (!rawBant.includes('tidak') && !rawBant.includes('belum')) {
            if (rawBant.includes('kip')) statusBantuan = 'KIP';
            else if (rawBant.includes('pip')) statusBantuan = 'PIP';
          }

          const birthDateRes = normalizeStudentBirthDate(cellText(row, colTgl));
          if (birthDateRes.fixedTypo) birthDateTypoFixedCount += 1;
          if (birthDateRes.abnormalYear) abnormalBirthDateCount += 1;

          const siswaRow: SiswaIndividuRow = {
            id: generateRowId('sis'),
            nisn: normalized.nisn,
            namaSiswa: normalized.namaSiswa,
            tanggalLahir: birthDateRes.value,
            jenisKelamin,
            kelas: normalizeKelasForJenjang(cellText(row, colKelas), rec.identitas.jenjang),
            statusKeluarga,
            statusBantuan,
          };

          const rawTs = colTimestamp >= 0 ? cellText(row, colTimestamp) : '';
          const parsedTsIso = rawTs ? parseSheetTimestampToIso(rawTs) : null;
          const tsMs = parsedTsIso ? Date.parse(parsedTsIso) : r;

          // Kunci dedup: NISN 10 digit jika valid, atau Nama + Tanggal Lahir jika NISN belum valid/pendek
          const dedupKey = normalized.hasValidNumericNisn
            ? `nisn:${normalized.nisn}`
            : `nama:${normalized.namaSiswa.toLowerCase().replace(/\s+/g, ' ')}|${birthDateRes.value}`;
          const schoolDedup = getSchoolDedupMap(npsn);
          const existingEntry = schoolDedup.get(dedupKey);
          if (existingEntry !== undefined) {
            if (tsMs >= existingEntry.tsMs) {
              rec.siswa[existingEntry.idx] = siswaRow;
              schoolDedup.set(dedupKey, { idx: existingEntry.idx, tsMs });
            }
            siswaDuplicateMergedCount += 1;
          } else {
            schoolDedup.set(dedupKey, { idx: rec.siswa.length, tsMs });
            rec.siswa.push(siswaRow);
            siswaIndividuCount += 1;
          }
        }

        const nisnNotes: string[] = [];
        if (nisnPaddedCount > 0) {
          nisnNotes.push(`${nisnPaddedCount} NISN 8–9 digit otomatis dilengkapi angka 0 di depan`);
        }
        if (nisnExtractedSlashCount > 0) {
          nisnNotes.push(`${nisnExtractedSlashCount} NISN format "NISN / NIS" diekstrak ke NISN 10 digit`);
        }
        if (nisnSwappedOrNameCount > 0) {
          nisnNotes.push(`${nisnSwappedOrNameCount} baris kolom NISN/Nama tertukar diperbaiki otomatis`);
        }
        if (nisnShortOrInvalidCount > 0) {
          nisnNotes.push(
            `${nisnShortOrInvalidCount} baris dengan NISN < 10 digit / > 10 digit tetap terbaca aman (ditandai kuning di tabel operator untuk dilengkapi)`
          );
        }
        if (birthDateTypoFixedCount > 0) {
          nisnNotes.push(`${birthDateTypoFixedCount} typo tahun lahir 5 digit diperbaiki otomatis`);
        }
        if (abnormalBirthDateCount > 0) {
          nisnNotes.push(`${abnormalBirthDateCount} tanggal lahir tidak wajar (<1980 atau >2020) perlu dicek operator`);
        }
        if (siswaDuplicateMergedCount > 0) {
          nisnNotes.push(`${siswaDuplicateMergedCount} baris siswa duplikat digabung ke data timestamp terbaru`);
        }
        if (nisnNotes.length > 0) {
          diagnostics.push(`Pembersihan Data Siswa otomatis: ${nisnNotes.join('; ')}.`);
        }
      } else {
        // Fallback otomatis: tab yang dipilih ternyata berisi Rekap Jumlah Siswa per sekolah (bukan daftar nama individu)
        for (let r = hIdx + 1; r < rows.length; r++) {
          const row = rows[r] || [];
          const rawNpsnCell = colNpsn >= 0 ? cellText(row, colNpsn) : '';
          const rawSek = cellText(row, colSek);
          const npsn =
            (colNpsn >= 0 ? cleanNpsnValue(rawNpsnCell) : '') ||
            findNpsnBySchoolName(rawSek);
          if (!npsn) {
            if (rawNpsnCell) recordSubTabInvalidNpsn(mapping.siswa, r + 1, rawNpsnCell, rawSek);
            continue;
          }
          const parsedRekap = parseRekapSiswaRow(headers, row);
          if (!parsedRekap) continue;
          const rec = ensureSchool(npsn, rawSek);
          trackSubTabSource(npsn, mapping.siswa);
          rec.rekapSiswa = parsedRekap;
          siswaRekapFallbackCount += 1;
        }
      }

      if (siswaIndividuCount === 0 && siswaRekapFallbackCount === 0) {
        const sampleHeaders = (rows[hIdx] || [])
          .map((h) => String(h || '').trim())
          .filter(Boolean)
          .slice(0, 10)
          .join(', ');
        diagnostics.push(
          `Tab Siswa "${mapping.siswa}" terbaca 0 baris (${rows.length - 1} baris dicek). Header yang ditemukan: [${sampleHeaders || 'kosong'}]. Pastikan ada kolom NPSN dan Nama Siswa / NISN (atau Total Siswa).`
        );
      } else if (siswaRekapFallbackCount > 0) {
        diagnostics.push(
          `Tab "${mapping.siswa}" dibaca sebagai Rekap Jumlah Siswa (${siswaRekapFallbackCount} sekolah).`
        );
      }
    } else {
      diagnostics.push(`Tab Siswa "${mapping.siswa}" kosong atau hanya memiliki 1 baris header.`);
    }
  }

  // 3. GEDUNG & RUANG
  if (mapping.gedung) {
    const rows = tabValues.get(mapping.gedung) || [];
    if (rows.length > 1) {
      const hIdx = findHeaderRowIndex(rows, /npsn|ruang|gedung/);
      const headers = (rows[hIdx] || []).map(normHeader);
      const colNpsn = findCol(headers, [/^npsn$/, /npsn/]);
      const colSek = findCol(headers, [/nama sekolah/, /satuan pendidikan/, /^sekolah$/], [colNpsn]);
      const colFoto = findCol(headers, [/link.*foto/, /foto.*gdrive/, /gdrive/, /drive/, /foto/, /link/], [colNpsn, colSek]);
      const colKet = findCol(headers, [/keterangan/, /catatan/], [colNpsn, colSek, colFoto]);
      const colJenis = findCol(
        headers,
        [/jenis gedung/, /jenis ruang/, /nama ruang/, /nama gedung/, /jenis prasarana/, /prasarana/, /ruang/],
        [colNpsn, colSek, colFoto, colKet]
      );
      const gedungTextCols = [colNpsn, colSek, colJenis, colKet, colFoto];
      const colBaik = findCol(
        headers,
        [/^baik$/, /jumlah baik/, /jml baik/, /kondisi baik/, /baik/],
        gedungTextCols
      );
      const colRR = findCol(
        headers,
        [/jumlah rusak ringan/, /jml rusak ringan/, /rusak ringan/, /r\.?\s*ringan/, /^rr$/],
        [...gedungTextCols, colBaik]
      );
      const colRS = findCol(
        headers,
        [/jumlah rusak sedang/, /jml rusak sedang/, /rusak sedang/, /r\.?\s*sedang/, /^rs$/],
        [...gedungTextCols, colBaik, colRR]
      );
      const colRB = findCol(
        headers,
        [/jumlah rusak berat/, /jml rusak berat/, /rusak berat/, /r\.?\s*berat/, /^rb$/],
        [...gedungTextCols, colBaik, colRR, colRS]
      );

      let count = 0;
      for (let r = hIdx + 1; r < rows.length; r++) {
        const row = rows[r] || [];
        const rawNpsnCell = colNpsn >= 0 ? cellText(row, colNpsn) : '';
        const rawSek = cellText(row, colSek);
        const npsn =
          (colNpsn >= 0 ? cleanNpsnValue(rawNpsnCell) : '') ||
          findNpsnBySchoolName(rawSek);
        const jenisRuang = cellText(row, colJenis);
        if (!npsn) {
          if (rawNpsnCell && jenisRuang) {
            recordSubTabInvalidNpsn(mapping.gedung, r + 1, rawNpsnCell, rawSek);
          }
          continue;
        }
        if (!jenisRuang) continue;

        const rec = ensureSchool(npsn, rawSek);
        trackSubTabSource(npsn, mapping.gedung);
        const gdg: GedungRuangRow = {
          id: generateRowId('gdg'),
          jenisRuang,
          baik: cellNum(row, colBaik),
          rusakRingan: cellNum(row, colRR),
          rusakSedang: cellNum(row, colRS),
          rusakBerat: cellNum(row, colRB),
          keterangan: cellText(row, colKet),
          linkFotoGdrive: cellText(row, colFoto),
        };
        rec.gedung.push(gdg);
        count += 1;
      }
      if (count === 0) {
        const sampleHeaders = (rows[hIdx] || []).map((h) => String(h || '').trim()).filter(Boolean).slice(0, 10).join(', ');
        diagnostics.push(
          `Tab Gedung "${mapping.gedung}" terbaca 0 baris. Header terdeteksi: [${sampleHeaders || 'kosong'}].`
        );
      }
    }
  }

  // 4. PERALATAN
  if (mapping.peralatan) {
    const rows = tabValues.get(mapping.peralatan) || [];
    if (rows.length > 1) {
      const hIdx = findHeaderRowIndex(rows, /npsn|peralatan|alat/);
      const headers = (rows[hIdx] || []).map(normHeader);
      const colNpsn = findCol(headers, [/^npsn$/, /npsn/]);
      const colSek = findCol(headers, [/nama sekolah/, /satuan pendidikan/, /^sekolah$/], [colNpsn]);
      const colSumber = findCol(headers, [/sumber tabel/, /sumber/], [colNpsn, colSek]);
      const colRuang = findCol(headers, [/ruang induk/, /rps/, /lokasi ruang/, /ruang/], [colNpsn, colSek, colSumber]);
      const colKel = findCol(headers, [/kelompok/, /keahlian/, /jurusan/, /kategori/], [colNpsn, colSek, colSumber, colRuang]);
      const colKet = findCol(headers, [/keterangan/, /catatan/], [colNpsn, colSek, colSumber, colRuang, colKel]);
      const colNama = findCol(
        headers,
        [/nama peralatan/, /nama alat/, /nama barang/, /jenis alat/, /peralatan/, /alat/, /barang/, /uraian/, /item/],
        [colNpsn, colSek, colSumber, colRuang, colKel, colKet]
      );
      const alatTextCols = [colNpsn, colSek, colSumber, colRuang, colKel, colKet, colNama];
      const colBaik = findCol(
        headers,
        [/^baik$/, /jumlah baik/, /jml baik/, /kondisi baik/, /baik/],
        alatTextCols
      );
      const colRS = findCol(
        headers,
        [/jumlah rusak sedang/, /jml rusak sedang/, /rusak sedang/, /r\.?\s*sedang/, /^rs$/],
        [...alatTextCols, colBaik]
      );
      const colRR = findCol(
        headers,
        [/jumlah rusak ringan/, /jml rusak ringan/, /rusak ringan/, /r\.?\s*ringan/, /^rr$/],
        [...alatTextCols, colBaik, colRS]
      );
      const colRB = findCol(
        headers,
        [/jumlah rusak berat/, /jml rusak berat/, /rusak berat/, /r\.?\s*berat/, /^rb$/],
        [...alatTextCols, colBaik, colRS, colRR]
      );

      let count = 0;
      for (let r = hIdx + 1; r < rows.length; r++) {
        const row = rows[r] || [];
        const rawNpsnCell = colNpsn >= 0 ? cellText(row, colNpsn) : '';
        const rawSek = cellText(row, colSek);
        const npsn =
          (colNpsn >= 0 ? cleanNpsnValue(rawNpsnCell) : '') ||
          findNpsnBySchoolName(rawSek);
        const namaPeralatan = cellText(row, colNama);
        if (!npsn) {
          if (rawNpsnCell && namaPeralatan) {
            recordSubTabInvalidNpsn(mapping.peralatan, r + 1, rawNpsnCell, rawSek);
          }
          continue;
        }
        if (!namaPeralatan) continue;

        const rec = ensureSchool(npsn, rawSek);
        trackSubTabSource(npsn, mapping.peralatan);
        const rusakSedangVal =
          (colRS >= 0 ? cellNum(row, colRS) : 0) + (colRR >= 0 ? cellNum(row, colRR) : 0);
        const alat: PeralatanRow = {
          id: generateRowId('alt'),
          sumberTabel: cellText(row, colSumber) || 'Peralatan Umum',
          ruangInduk: cellText(row, colRuang),
          kelompokKeahlian: cellText(row, colKel),
          namaPeralatan,
          baik: cellNum(row, colBaik),
          rusakSedang: rusakSedangVal,
          rusakBerat: cellNum(row, colRB),
          keterangan: cellText(row, colKet),
        };
        rec.peralatan.push(alat);
        count += 1;
      }
      if (count === 0) {
        const sampleHeaders = (rows[hIdx] || []).map((h) => String(h || '').trim()).filter(Boolean).slice(0, 10).join(', ');
        diagnostics.push(
          `Tab Peralatan "${mapping.peralatan}" terbaca 0 baris. Header terdeteksi: [${sampleHeaders || 'kosong'}].`
        );
      }
    }
  }

  // 5. USULAN KEBUTUHAN
  if (mapping.usulan) {
    const rows = tabValues.get(mapping.usulan) || [];
    if (rows.length > 1) {
      const hIdx = findHeaderRowIndex(rows, /npsn|usulan|barang|kebutuhan|butuh/);
      const headers = (rows[hIdx] || []).map(normHeader);
      const colNpsn = findCol(headers, [/^npsn$/, /npsn/]);
      const colSek = findCol(headers, [/nama sekolah/, /satuan pendidikan/, /^sekolah$/], [colNpsn]);
      const colKel = findCol(headers, [/kelompok/, /jenis usulan/, /kategori/, /^jenis$/], [colNpsn, colSek]);
      const colRuang = findCol(headers, [/ruang penggunaan/, /ruang induk/, /lokasi/, /ruang/], [colNpsn, colSek, colKel]);
      const colBarang = findCol(
        headers,
        [
          /nama barang/,
          /nama usulan/,
          /nama kebutuhan/,
          /nama item/,
          /nama alat/,
          /jenis barang/,
          /uraian/,
          /deskripsi/,
          /item/,
          /barang/,
          /sarpras/,
          /usulan/,
          /kebutuhan/,
          /^nama$/,
        ],
        [colNpsn, colSek, colKel, colRuang]
      );
      const colSpek = findCol(headers, [/spesifikasi/, /spek/, /detail/, /ukuran/], [colNpsn, colSek, colBarang]);
      const colButuh = findCol(
        headers,
        [
          /jumlah dibutuhkan/,
          /jml dibutuhkan/,
          /dibutuhkan/,
          /^butuh$/,
          /jml butuh/,
          /jumlah butuh/,
          /jml kebutuhan/,
          /jumlah kebutuhan/,
          /kebutuhan/,
          /usulan jumlah/,
          /volume/,
          /qty/,
          /jumlah/,
        ],
        [colNpsn, colSek, colKel, colRuang, colBarang, colSpek]
      );
      const colAda = findCol(
        headers,
        [
          /jumlah tersedia/,
          /jml tersedia/,
          /^tersedia$/,
          /jml ada/,
          /jumlah ada/,
          /eksisting/,
          /tersedia/,
          /^ada$/,
        ],
        [colNpsn, colSek, colKel, colRuang, colBarang, colSpek, colButuh]
      );
      const colKurang = findCol(
        headers,
        [/jumlah kekurangan/, /jml kekurangan/, /jumlah kurang/, /jml kurang/, /^kurang$/, /kekurangan/, /selisih/],
        [colNpsn, colSek, colKel, colRuang, colBarang, colSpek, colButuh, colAda]
      );
      const colPrio = findCol(
        headers,
        [/prioritas/, /urgensi/],
        [colNpsn, colSek, colKel, colRuang, colBarang, colSpek, colButuh, colAda, colKurang]
      );
      const colAlasan = findCol(
        headers,
        [/alasan/, /keterangan/, /catatan/, /justifikasi/],
        [colNpsn, colSek, colKel, colRuang, colBarang, colSpek, colButuh, colAda, colKurang, colPrio]
      );

      let count = 0;
      for (let r = hIdx + 1; r < rows.length; r++) {
        const row = rows[r] || [];
        const rawNpsnCell = colNpsn >= 0 ? cellText(row, colNpsn) : '';
        const rawSek = cellText(row, colSek);
        const npsn =
          (colNpsn >= 0 ? cleanNpsnValue(rawNpsnCell) : '') ||
          findNpsnBySchoolName(rawSek);
        if (!npsn) {
          if (rawNpsnCell) recordSubTabInvalidNpsn(mapping.usulan, r + 1, rawNpsnCell, rawSek);
          continue;
        }

        const rawBarang = cellText(row, colBarang);
        const rawKel = cellText(row, colKel);
        const rawRuang = cellText(row, colRuang);
        const rawSpek = cellText(row, colSpek);
        let butuh = cellNum(row, colButuh);
        const tersedia = cellNum(row, colAda);
        const kurangRaw = cellNum(row, colKurang);
        if (butuh === 0 && kurangRaw > 0) {
          butuh = tersedia + kurangRaw;
        }

        const namaBarang = rawBarang || (butuh > 0 ? rawKel || rawRuang || rawSpek : '');
        if (!namaBarang) continue;
        if (/^(total|jumlah|rekap)/i.test(namaBarang)) continue;

        const rec = ensureSchool(npsn, rawSek);
        trackSubTabSource(npsn, mapping.usulan);
        const usul: UsulanKebutuhanRow = {
          id: generateRowId('usl'),
          kelompok: rawKel || 'Sarana',
          ruangPenggunaan: rawRuang,
          namaBarang,
          spesifikasi: rawSpek,
          butuh,
          tersedia,
          prioritas: normalizePrioritas(cellText(row, colPrio)),
          alasan: cellText(row, colAlasan),
        };
        rec.usulan.push(usul);
        count += 1;
      }

      if (count === 0) {
        const sampleHeaders = (rows[hIdx] || []).map((h) => String(h || '').trim()).filter(Boolean).slice(0, 12).join(', ');
        diagnostics.push(
          `Tab Usulan Kebutuhan "${mapping.usulan}" terbaca 0 baris (${rows.length - 1} baris dicek). Header terdeteksi: [${sampleHeaders || 'kosong'}].`
        );
      }
    } else {
      diagnostics.push(`Tab Usulan Kebutuhan "${mapping.usulan}" kosong atau hanya berisi 1 baris header.`);
    }
  }

  // 6. EKSTRAKURIKULER
  if (mapping.ekskul) {
    const rows = tabValues.get(mapping.ekskul) || [];
    if (rows.length > 1) {
      const hIdx = findHeaderRowIndex(rows, /npsn|ekskul|ekstrakurikuler/);
      const headers = (rows[hIdx] || []).map(normHeader);
      const colNpsn = findCol(headers, [/^npsn$/, /npsn/]);
      const colSek = findCol(headers, [/nama sekolah/, /satuan pendidikan/, /^sekolah$/], [colNpsn]);
      const colNama = findCol(
        headers,
        [/nama ekskul/, /nama ekstrakurikuler/, /ekstrakurikuler/, /ekskul/, /kegiatan/, /^nama$/],
        [colNpsn, colSek]
      );
      const colSarpras = findCol(
        headers,
        [/sarpras tersedia/, /sarpras/, /fasilitas/],
        [colNpsn, colSek, colNama]
      );
      const colKondisi = findCol(
        headers,
        [/kondisi tersedia/, /kondisi sarpras/, /kondisi/],
        [colNpsn, colSek, colNama, colSarpras]
      );
      const colAda = findCol(
        headers,
        [/jumlah tersedia/, /jml tersedia/, /jumlah ada/, /jml ada/, /^tersedia$/, /^ada$/],
        [colNpsn, colSek, colNama, colSarpras, colKondisi]
      );
      const colButuhText = findCol(
        headers,
        [/kebutuhan belum/, /sarpras belum/, /kebutuhan/, /usulan/],
        [colNpsn, colSek, colNama, colSarpras, colKondisi, colAda]
      );
      const colButuhNum = findCol(
        headers,
        [/jumlah dibutuhkan/, /jml dibutuhkan/, /jumlah butuh/, /jml butuh/, /dibutuhkan/, /^butuh$/],
        [colNpsn, colSek, colNama, colSarpras, colKondisi, colAda, colButuhText]
      );
      const colTindak = findCol(
        headers,
        [/tindak lanjut/, /rekomendasi/],
        [colNpsn, colSek, colNama, colSarpras, colKondisi, colAda, colButuhText, colButuhNum]
      );

      let count = 0;
      for (let r = hIdx + 1; r < rows.length; r++) {
        const row = rows[r] || [];
        const rawNpsnCell = colNpsn >= 0 ? cellText(row, colNpsn) : '';
        const rawSek = cellText(row, colSek);
        const npsn =
          (colNpsn >= 0 ? cleanNpsnValue(rawNpsnCell) : '') ||
          findNpsnBySchoolName(rawSek);
        const namaEkskul = cellText(row, colNama);
        if (!npsn) {
          if (rawNpsnCell && namaEkskul) {
            recordSubTabInvalidNpsn(mapping.ekskul, r + 1, rawNpsnCell, rawSek);
          }
          continue;
        }
        if (!namaEkskul) continue;

        const rec = ensureSchool(npsn, rawSek);
        trackSubTabSource(npsn, mapping.ekskul);
        const eks: EkstrakurikulerRow = {
          id: generateRowId('eks'),
          namaEkskul,
          sarprasTersedia: cellText(row, colSarpras),
          jumlahAda: cellNum(row, colAda),
          kondisi: normalizeKondisiEkskul(cellText(row, colKondisi)),
          kebutuhanBelumTerpenuhi: cellText(row, colButuhText),
          jumlahButuh: cellNum(row, colButuhNum),
          tindakLanjut: normalizeTindakLanjut(cellText(row, colTindak)),
        };
        rec.ekskul.push(eks);
        count += 1;
      }

      if (count === 0) {
        const sampleHeaders = (rows[hIdx] || []).map((h) => String(h || '').trim()).filter(Boolean).slice(0, 10).join(', ');
        diagnostics.push(
          `Tab Ekstrakurikuler "${mapping.ekskul}" terbaca 0 baris. Header terdeteksi: [${sampleHeaders || 'kosong'}].`
        );
      }
    }
  }

  // Finalisasi & hitung rekap siswa per sekolah (pertahankan rekapSiswa jika berasal dari tab Rekap Siswa)
  const records = Array.from(recordMap.values()).map((rec) => ({
    ...rec,
    rekapSiswa: rec.siswa.length > 0 ? computeRekapSiswa(rec.siswa) : rec.rekapSiswa,
    gedung: rec.gedung.length > 0 ? rec.gedung : createDefaultGedungRows(),
  }));

  // Susun laporan Audit NPSN & Selisih Jumlah Sekolah
  const duplicateIdentitas: PortalDuplicateIdentitasSchool[] = [];
  let identitasDuplicateRows = 0;
  for (const [npsn, info] of identitasRowTracker.entries()) {
    if (info.rowNumbers.length > 1) {
      identitasDuplicateRows += info.rowNumbers.length - 1;
      duplicateIdentitas.push({
        npsn,
        namaSekolah: recordMap.get(npsn)?.identitas.namaSekolah || info.namaSekolah,
        count: info.rowNumbers.length,
        rowNumbers: info.rowNumbers,
      });
    }
  }
  duplicateIdentitas.sort((a, b) => b.count - a.count || a.npsn.localeCompare(b.npsn));

  const allInvalidNpsnRows: PortalInvalidNpsnRow[] = [
    ...invalidNpsnRows,
    ...Array.from(subTabInvalidCounts.values()).map((x) => x.entry),
  ];

  const activeMasterList = getActiveMasterSchools();
  const activeMasterSet = new Set(activeMasterList.map((m) => m.npsn));
  const notInMasterSchools: PortalNotInMasterSchool[] = [];
  for (const rec of records) {
    if (!activeMasterSet.has(rec.npsn)) {
      const suggestion = findMasterTypoSuggestion(
        rec.npsn,
        rec.identitas.namaSekolah,
        activeMasterList
      );
      notInMasterSchools.push({
        npsn: rec.npsn,
        namaSekolah: rec.identitas.namaSekolah,
        jenjang: rec.identitas.jenjang,
        suggestedNpsn: suggestion?.suggestedNpsn,
        suggestedName: suggestion?.suggestedName,
        matchHint: suggestion?.matchHint,
      });
    }
  }
  notInMasterSchools.sort((a, b) => a.npsn.localeCompare(b.npsn));

  const subTabOnlySchools: PortalSubTabOnlySchool[] = [];
  for (const [npsn, sources] of subTabSourcesByNpsn.entries()) {
    if (identitasNpsnSet.has(npsn)) continue;
    const rec = recordMap.get(npsn);
    if (!rec) continue;
    subTabOnlySchools.push({
      npsn,
      namaSekolah: rec.identitas.namaSekolah,
      sources: Array.from(sources),
    });
  }
  subTabOnlySchools.sort((a, b) => a.npsn.localeCompare(b.npsn));

  const npsnAudit: PortalNpsnAudit = {
    identitasTotalRows,
    identitasUniqueValid: identitasNpsnSet.size,
    identitasDuplicateRows,
    identitasInvalidNpsnRows,
    duplicateIdentitas,
    invalidNpsnRows: allInvalidNpsnRows,
    notInMasterSchools,
    subTabOnlySchools,
  };

  if (identitasDuplicateRows > 0) {
    diagnostics.push(
      `Audit DB_IDENTITAS: ditemukan ${identitasDuplicateRows} baris duplikat pada ${duplicateIdentitas.length} NPSN (otomatis digabung memakai Timestamp_Input terbaru).`
    );
  }
  if (allInvalidNpsnRows.length > 0) {
    diagnostics.push(
      `Audit NPSN Tidak Valid: ${allInvalidNpsnRows.length} entri memiliki NPSN kurang/lebih dari 8 digit atau kosong sehingga dilewati (lihat rincian Audit NPSN di bawah).`
    );
  }
  if (notInMasterSchools.length > 0) {
    diagnostics.push(
      `Audit Master 595: ${notInMasterSchools.length} NPSN 8 digit tidak ditemukan di daftar resmi 595 sekolah (kemungkinan salah ketik 1 digit NPSN; lihat saran perbaikan di bawah).`
    );
  }

  const summary = {
    schools: records.length,
    siswa: records.reduce((a, r) => a + r.rekapSiswa.totalSiswa, 0),
    siswaIndividuRows: records.reduce((a, r) => a + r.siswa.length, 0),
    gedung: records.reduce(
      (a, r) =>
        a + r.gedung.filter((g) => g.baik + g.rusakRingan + g.rusakSedang + g.rusakBerat > 0).length,
      0
    ),
    peralatan: records.reduce((a, r) => a + r.peralatan.length, 0),
    usulan: records.reduce((a, r) => a + r.usulan.length, 0),
    ekskul: records.reduce((a, r) => a + r.ekskul.length, 0),
    skippedRows,
  };

  const importedSections: ImportedPortalSections = {
    identitas: Boolean(mapping.identitas),
    rekapSiswa: Boolean(mapping.rekapSiswa || (mapping.siswa && summary.siswaIndividuRows === 0 && summary.siswa > 0)),
    siswa: Boolean(mapping.siswa && summary.siswaIndividuRows > 0),
    gedung: Boolean(mapping.gedung),
    peralatan: Boolean(mapping.peralatan),
    usulan: Boolean(mapping.usulan),
    ekskul: Boolean(mapping.ekskul),
  };

  return { records, summary, diagnostics, importedSections, npsnAudit };
}

// =============================================================================
// PULL MASTER SATUAN PENDIDIKAN FROM A GOOGLE SHEETS TAB
// =============================================================================

export async function pullMasterSchoolsFromSheetTab(
  spreadsheetId: string,
  sheetTitle: string,
  accessToken: string
): Promise<{ rows: NormalizedMasterSchool[]; skipped: number }> {
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(`${quoteTab(sheetTitle)}!A:Z`)}?valueRenderOption=FORMATTED_VALUE`;

  const resp = await sheetsApiFetch<{ values?: string[][] }>(url, accessToken);
  const matrix = resp.values || [];
  if (matrix.length < 2) {
    throw new Error(`Tab "${sheetTitle}" kosong atau belum memiliki baris data.`);
  }

  const hIdx = findHeaderRowIndex(matrix, /npsn/);
  const headers = (matrix[hIdx] || []).map(normHeader);
  const colNpsn = findCol(headers, [/^npsn$/, /npsn/]);
  if (colNpsn < 0) {
    throw new Error(`Kolom "NPSN" tidak ditemukan pada tab "${sheetTitle}".`);
  }

  const colNama = findCol(headers, [/nama sekolah/, /satuan pendidikan/, /^sekolah$/, /^nama$/], [colNpsn]);
  const colJenjang = findCol(headers, [/jenjang/, /satuan pendidikan/, /bentuk/, /^bp$/, /tingkat/], [colNpsn, colNama]);
  const colStatus = findCol(headers, [/status sekolah/, /^status$/, /negeri/]);
  const colKab = findCol(headers, [/kabupaten/, /kab\/kota/, /kab\./, /kota/, /wilayah/]);

  const byNpsn = new Map<string, NormalizedMasterSchool>();
  let skipped = 0;
  let kabFallback = '';

  for (let r = hIdx + 1; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const rawKab = cellText(row, colKab);
    if (rawKab && !/^(total|jumlah|rekap)/i.test(rawKab)) {
      kabFallback = rawKab;
    }
    const npsn = cleanNpsnValue(cellText(row, colNpsn));
    if (!npsn) {
      if (row.some((c) => String(c || '').trim())) skipped += 1;
      continue;
    }
    if (byNpsn.has(npsn)) continue;

    const nama = cellText(row, colNama) || `Sekolah ${npsn}`;
    const jenjang = parseJenjang(cellText(row, colJenjang) || sheetTitle, nama);
    const statusSekolah = parseStatusSekolah(cellText(row, colStatus), nama);
    const kabupatenKota = normalizeKabupatenResmi(rawKab || kabFallback || 'Kota Kendari');

    byNpsn.set(npsn, {
      npsn,
      namaSekolah: nama,
      jenjang,
      statusSekolah,
      kabupatenKota,
    });
  }

  return {
    rows: Array.from(byNpsn.values()),
    skipped,
  };
}

// =============================================================================
// PUSH PORTAL DATA -> GOOGLE SHEETS (REQUIRES EXPLICIT USER CONFIRMATION FIRST)
// =============================================================================

export const PORTAL_EXPORT_TAB_NAMES = [
  '00_Rekap_KabKota',
  '01_Identitas_Sekolah',
  '02_Data_Siswa',
  '03_Gedung_Ruang',
  '04_Peralatan',
  '05_Usulan_Kebutuhan',
  '06_Ekstrakurikuler',
] as const;

/**
 * Memformat ISO timestamp menjadi teks tanggal & jam WITA (Asia/Makassar)
 * yang rapi dan tidak salah dibaca sebagai format tanggal US oleh Google Sheets.
 * Contoh: "14/12/2026 21:04:39 WITA"
 */
export function formatSheetTimestampWita(iso?: string): string {
  if (!iso || !iso.trim()) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Makassar',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
    return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}:${get('second')} WITA`;
  } catch {
    return iso;
  }
}

function parseSheetTimestampToIso(raw: string): string | null {
  const s = (raw || '').trim();
  if (!s || s === '-' || s === '—') return null;

  // Format WITA (DD/MM/YYYY HH:mm:ss WITA) atau format sheet lama (MM/DD/YYYY HH:mm:ss)
  const slashMatch = s.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})[\s,]+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s*(WITA))?$/i
  );
  if (slashMatch) {
    const p1 = Number(slashMatch[1]);
    const p2 = Number(slashMatch[2]);
    const yyyy = slashMatch[3];
    const hh = slashMatch[4].padStart(2, '0');
    const min = slashMatch[5].padStart(2, '0');
    const ss = (slashMatch[6] || '00').padStart(2, '0');
    const hasWita = Boolean(slashMatch[7]);

    let dd: number;
    let mm: number;
    if (hasWita || p1 > 12) {
      dd = p1;
      mm = p2;
    } else if (p2 > 12) {
      mm = p1;
      dd = p2;
    } else {
      // Google Sheets locale default (tanpa WITA) umumnya MM/DD/YYYY
      mm = p1;
      dd = p2;
    }

    const isoCandidate = `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}T${hh}:${min}:${ss}+08:00`;
    const parsed = new Date(isoCandidate);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }

  // Fallback ISO string standar
  const direct = new Date(s);
  if (!Number.isNaN(direct.getTime())) return direct.toISOString();
  return null;
}

function getLatestIsoTimestamp(isos: (string | undefined)[]): string | undefined {
  let latestMs = -1;
  let latestIso: string | undefined;
  for (const iso of isos) {
    if (!iso) continue;
    const ms = Date.parse(iso);
    if (!Number.isNaN(ms) && ms > latestMs) {
      latestMs = ms;
      latestIso = iso;
    }
  }
  return latestIso;
}

export async function pushPortalDataToSpreadsheet(
  spreadsheetId: string,
  meta: PortalSpreadsheetMeta,
  schools: PortalSchoolRecord[],
  masterSchools: NormalizedMasterSchool[],
  accessToken: string
): Promise<{ tabsWritten: number; schoolsCount: number; siswaCount: number }> {
  const sheetIdByTitle = new Map<string, number>();
  for (const s of meta.sheets) {
    sheetIdByTitle.set(s.title, s.sheetId);
  }

  const missingTabs = PORTAL_EXPORT_TAB_NAMES.filter((t) => !sheetIdByTitle.has(t));

  if (missingTabs.length > 0) {
    const addRes = (await sheetsApiFetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: { properties: { title } },
          })),
        }),
      }
    )) as {
      replies?: { addSheet?: { properties?: { sheetId?: number; title?: string } } }[];
    };

    for (const reply of addRes.replies || []) {
      const props = reply.addSheet?.properties;
      if (props?.title && typeof props.sheetId === 'number') {
        sheetIdByTitle.set(props.title, props.sheetId);
      }
    }
  }

  // Bersihkan isi tab target terlebih dahulu
  await sheetsApiFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: PORTAL_EXPORT_TAB_NAMES.map((t) => `${quoteTab(t)}!A:AZ`),
      }),
    }
  );

  // Susun matriks 7 tab
  const rekapRows: (string | number)[][] = [
    [
      'Kabupaten / Kota',
      'Satuan Pendidikan',
      'Kirim Data',
      'Total Siswa',
      'PIP',
      'KIP',
      'Kurang Mampu Belum KIP/PIP',
      'Total KM',
      'Total Ruang',
      'Ruang Baik',
      'Ruang Rusak',
      'Usulan Kurang',
      'Update Terakhir',
    ],
  ];

  const enriched = schools.map((rec) => ({ rec, stats: computeSchoolStats(rec) }));
  const totalRekap = {
    satpend: 0,
    kirim: 0,
    totalSiswa: 0,
    pip: 0,
    kip: 0,
    belum: 0,
    totalKm: 0,
    ruang: 0,
    baik: 0,
    rusak: 0,
    usulan: 0,
  };

  for (const kab of KABUPATEN_KOTA_SULTRA_RESMI) {
    const satpend = masterSchools.filter((m) => m.kabupatenKota === kab).length;
    const sent = enriched.filter((x) => x.rec.identitas.kabupatenKota === kab);
    const rowSiswa = sent.reduce((a, x) => a + x.stats.rekapSiswa.totalSiswa, 0);
    const rowPip = sent.reduce((a, x) => a + x.stats.rekapSiswa.kurangMampuPip, 0);
    const rowKip = sent.reduce((a, x) => a + x.stats.rekapSiswa.kurangMampuKip, 0);
    const rowBelum = sent.reduce((a, x) => a + x.stats.rekapSiswa.kurangMampuBelum, 0);
    const rowTotalKm = sent.reduce((a, x) => a + x.stats.rekapSiswa.totalKurangMampu, 0);
    const rowRuang = sent.reduce((a, x) => a + x.stats.totalRuang, 0);
    const rowBaik = sent.reduce((a, x) => a + x.stats.ruangBaik, 0);
    const rowRusak = sent.reduce((a, x) => a + x.stats.ruangRusakTotal, 0);
    const rowUsulan = sent.reduce((a, x) => a + x.stats.totalUsulanKurang, 0);
    const latestKabUpdate = getLatestIsoTimestamp(sent.map((x) => x.rec.updatedAt));

    totalRekap.satpend += satpend;
    totalRekap.kirim += sent.length;
    totalRekap.totalSiswa += rowSiswa;
    totalRekap.pip += rowPip;
    totalRekap.kip += rowKip;
    totalRekap.belum += rowBelum;
    totalRekap.totalKm += rowTotalKm;
    totalRekap.ruang += rowRuang;
    totalRekap.baik += rowBaik;
    totalRekap.rusak += rowRusak;
    totalRekap.usulan += rowUsulan;

    rekapRows.push([
      kab,
      satpend,
      sent.length,
      rowSiswa,
      rowPip,
      rowKip,
      rowBelum,
      rowTotalKm,
      rowRuang,
      rowBaik,
      rowRusak,
      rowUsulan,
      formatSheetTimestampWita(latestKabUpdate),
    ]);
  }

  const overallLatestUpdate = getLatestIsoTimestamp(enriched.map((x) => x.rec.updatedAt));
  rekapRows.push([
    'TOTAL',
    totalRekap.satpend,
    totalRekap.kirim,
    totalRekap.totalSiswa,
    totalRekap.pip,
    totalRekap.kip,
    totalRekap.belum,
    totalRekap.totalKm,
    totalRekap.ruang,
    totalRekap.baik,
    totalRekap.rusak,
    totalRekap.usulan,
    formatSheetTimestampWita(overallLatestUpdate),
  ]);

  const identitasRows: (string | number)[][] = [
    [
      'Satuan Pendidikan',
      'NPSN',
      'Nama Sekolah',
      'Status Sekolah',
      'Status Kepemilikan',
      'Kabupaten / Kota',
      'Nama Kepala Sekolah',
      'SK Pendirian',
      'Tgl SK Pendirian',
      'SK Izin Operasional',
      'Tgl SK Izin Operasional',
      'Sumber Listrik',
      'Daya Listrik (Watt)',
      'Layanan Internet',
      'Jenis Koneksi',
      'Internet Provider',
      'Bandwidth Internet',
      'Partisipasi BOSP',
      'Alamat Lengkap',
      'Koordinat',
      'Nama Operator',
      'No WA Operator',
      'Total Siswa',
      'Waktu Input Pertama',
      'Terakhir Diperbarui',
    ],
  ];

  const siswaRows: (string | number)[][] = [
    [
      'Satuan Pendidikan',
      'NPSN',
      'Nama Sekolah',
      'Kabupaten / Kota',
      'NISN',
      'Nama Siswa',
      'Tanggal Lahir',
      'JK',
      'Kelas',
      'Status Keluarga',
      'Status Bantuan',
      'Waktu Input / Diperbarui',
    ],
  ];

  const gedungRows: (string | number)[][] = [
    [
      'Satuan Pendidikan',
      'NPSN',
      'Nama Sekolah',
      'Kabupaten / Kota',
      'Jenis Gedung / Ruang',
      'Baik',
      'R. Ringan',
      'R. Sedang',
      'R. Berat',
      'Total',
      'Keterangan',
      'Link GDrive Foto',
      'Waktu Input / Diperbarui',
    ],
  ];

  const peralatanRows: (string | number)[][] = [
    [
      'Satuan Pendidikan',
      'NPSN',
      'Nama Sekolah',
      'Kabupaten / Kota',
      'Sumber Tabel',
      'Ruang Induk / RPS',
      'Kelompok / Keahlian',
      'Nama Peralatan',
      'Baik',
      'R. Sedang',
      'R. Berat',
      'Jumlah',
      'Keterangan',
      'Waktu Input / Diperbarui',
    ],
  ];

  const usulanRows: (string | number)[][] = [
    [
      'Satuan Pendidikan',
      'NPSN',
      'Nama Sekolah',
      'Kabupaten / Kota',
      'Kelompok',
      'Ruang Penggunaan',
      'Nama Barang',
      'Spesifikasi',
      'Butuh',
      'Tersedia',
      'Kurang',
      'Prioritas',
      'Alasan',
      'Waktu Input / Diperbarui',
    ],
  ];

  const ekskulRows: (string | number)[][] = [
    [
      'Satuan Pendidikan',
      'NPSN',
      'Nama Sekolah',
      'Kabupaten / Kota',
      'Nama Ekskul',
      'Sarpras Tersedia',
      'Jml Ada',
      'Kondisi',
      'Kebutuhan Belum Terpenuhi',
      'Jml Butuh',
      'Tindak Lanjut',
      'Waktu Input / Diperbarui',
    ],
  ];

  for (const { rec, stats } of enriched) {
    const id = rec.identitas;
    const createdStamp = formatSheetTimestampWita(rec.createdAt);
    const updatedStamp = formatSheetTimestampWita(rec.updatedAt);

    identitasRows.push([
      id.jenjang,
      rec.npsn,
      id.namaSekolah,
      id.statusSekolah,
      id.statusKepemilikan,
      id.kabupatenKota,
      id.namaKepalaSekolah,
      id.skPendirian,
      id.tglSkPendirian,
      id.skIzinOperasional,
      id.tglSkIzinOperasional,
      id.sumberListrik,
      id.dayaListrikWatt,
      id.layananInternet,
      id.jenisKoneksi,
      id.internetProvider,
      id.bandwidthInternet,
      id.partisipasiBosp,
      id.alamatLengkap,
      id.koordinat,
      id.namaOperator,
      id.noWaOperator && /^[0+]/.test(id.noWaOperator.trim())
        ? `'${id.noWaOperator.trim()}`
        : id.noWaOperator,
      stats.rekapSiswa.totalSiswa,
      createdStamp,
      updatedStamp,
    ]);

    for (const s of rec.siswa) {
      // Awalan kutip tunggal pada USER_ENTERED membuat Google Sheets menyimpan angka sebagai teks tanpa menghapus nol depan dan tanpa menampilkan tanda kutip di sel
      const safeSheetNisn = /^\d+$/.test(s.nisn) ? `'${s.nisn}` : s.nisn;
      siswaRows.push([
        id.jenjang,
        `'${rec.npsn}`,
        id.namaSekolah,
        id.kabupatenKota,
        safeSheetNisn,
        s.namaSiswa,
        s.tanggalLahir,
        s.jenisKelamin,
        s.kelas,
        s.statusKeluarga,
        s.statusBantuan,
        updatedStamp,
      ]);
    }

    for (const g of rec.gedung) {
      const total = g.baik + g.rusakRingan + g.rusakSedang + g.rusakBerat;
      if (total === 0 && !g.keterangan && !g.linkFotoGdrive) continue;
      gedungRows.push([
        id.jenjang,
        rec.npsn,
        id.namaSekolah,
        id.kabupatenKota,
        g.jenisRuang,
        g.baik,
        g.rusakRingan,
        g.rusakSedang,
        g.rusakBerat,
        total,
        g.keterangan,
        g.linkFotoGdrive,
        updatedStamp,
      ]);
    }

    for (const p of rec.peralatan) {
      peralatanRows.push([
        id.jenjang,
        rec.npsn,
        id.namaSekolah,
        id.kabupatenKota,
        p.sumberTabel,
        p.ruangInduk,
        p.kelompokKeahlian,
        p.namaPeralatan,
        p.baik,
        p.rusakSedang,
        p.rusakBerat,
        p.baik + p.rusakSedang + p.rusakBerat,
        p.keterangan,
        updatedStamp,
      ]);
    }

    for (const u of rec.usulan) {
      usulanRows.push([
        id.jenjang,
        rec.npsn,
        id.namaSekolah,
        id.kabupatenKota,
        u.kelompok,
        u.ruangPenggunaan,
        u.namaBarang,
        u.spesifikasi,
        u.butuh,
        u.tersedia,
        Math.max(0, u.butuh - u.tersedia),
        u.prioritas,
        u.alasan,
        updatedStamp,
      ]);
    }

    for (const e of rec.ekskul) {
      ekskulRows.push([
        id.jenjang,
        rec.npsn,
        id.namaSekolah,
        id.kabupatenKota,
        e.namaEkskul,
        e.sarprasTersedia,
        e.jumlahAda,
        e.kondisi,
        e.kebutuhanBelumTerpenuhi,
        e.jumlahButuh,
        e.tindakLanjut,
        updatedStamp,
      ]);
    }
  }

  await sheetsApiFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: `${quoteTab('00_Rekap_KabKota')}!A1`, values: rekapRows },
          { range: `${quoteTab('01_Identitas_Sekolah')}!A1`, values: identitasRows },
          { range: `${quoteTab('02_Data_Siswa')}!A1`, values: siswaRows },
          { range: `${quoteTab('03_Gedung_Ruang')}!A1`, values: gedungRows },
          { range: `${quoteTab('04_Peralatan')}!A1`, values: peralatanRows },
          { range: `${quoteTab('05_Usulan_Kebutuhan')}!A1`, values: usulanRows },
          { range: `${quoteTab('06_Ekstrakurikuler')}!A1`, values: ekskulRows },
        ],
      }),
    }
  );

  // Percantik tampilan 7 tab hasil ekspor:
  // Header biru navy (#1F4E78) bold putih + freeze baris 1 + tombol sortir (BasicFilter)
  // + border rapi + format angka ribuan + baris TOTAL + lebar kolom otomatis mengikuti teks.
  const tabSpecs: {
    title: (typeof PORTAL_EXPORT_TAB_NAMES)[number];
    rows: (string | number)[][];
    hasTotalRow?: boolean;
    numericColRanges?: [number, number][];
    textColRanges?: [number, number][];
  }[] = [
    {
      title: '00_Rekap_KabKota',
      rows: rekapRows,
      hasTotalRow: true,
      numericColRanges: [[1, 12]],
    },
    {
      title: '01_Identitas_Sekolah',
      rows: identitasRows,
      numericColRanges: [
        [12, 13],
        [22, 23],
      ],
      textColRanges: [
        [1, 2],
        [21, 22],
      ],
    },
    {
      title: '02_Data_Siswa',
      rows: siswaRows,
      textColRanges: [
        [1, 2],
        [4, 5],
      ],
    },
    {
      title: '03_Gedung_Ruang',
      rows: gedungRows,
      numericColRanges: [[5, 10]],
    },
    {
      title: '04_Peralatan',
      rows: peralatanRows,
      numericColRanges: [[8, 12]],
    },
    {
      title: '05_Usulan_Kebutuhan',
      rows: usulanRows,
      numericColRanges: [[8, 11]],
    },
    {
      title: '06_Ekstrakurikuler',
      rows: ekskulRows,
      numericColRanges: [
        [6, 7],
        [9, 10],
      ],
    },
  ];

  const navyBg = { red: 0.122, green: 0.306, blue: 0.471 };
  const totalBg = { red: 0.906, green: 0.937, blue: 0.969 };
  const whiteBg = { red: 1, green: 1, blue: 1 };
  const borderLight = {
    style: 'SOLID',
    width: 1,
    color: { red: 0.82, green: 0.855, blue: 0.898 },
  };
  const borderNavy = {
    style: 'SOLID_MEDIUM',
    width: 2,
    color: navyBg,
  };

  const formatRequests: Record<string, unknown>[] = [];

  for (const spec of tabSpecs) {
    const sheetId = sheetIdByTitle.get(spec.title);
    if (typeof sheetId !== 'number') continue;

    const rowCount = spec.rows.length;
    const colCount = spec.rows[0]?.length || 1;
    const filterEndRow = spec.hasTotalRow && rowCount > 2 ? rowCount - 1 : Math.max(1, rowCount);

    // 1. Bekukan baris header (baris 1)
    formatRequests.push({
      updateSheetProperties: {
        properties: {
          sheetId,
          gridProperties: { frozenRowCount: 1 },
        },
        fields: 'gridProperties.frozenRowCount',
      },
    });

    // 2. Gaya baris isi (reset rapi agar bersih dari gaya lama)
    if (rowCount > 1) {
      formatRequests.push({
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: 1,
            endRowIndex: rowCount,
            startColumnIndex: 0,
            endColumnIndex: colCount,
          },
          cell: {
            userEnteredFormat: {
              backgroundColor: whiteBg,
              verticalAlignment: 'MIDDLE',
              textFormat: {
                fontFamily: 'Arial',
                fontSize: 10,
                bold: false,
                foregroundColor: { red: 0.12, green: 0.16, blue: 0.23 },
              },
            },
          },
          fields: 'userEnteredFormat(backgroundColor,verticalAlignment,textFormat)',
        },
      });
    }

    // 3. Format angka ribuan pada kolom numerik
    if (rowCount > 1 && spec.numericColRanges) {
      for (const [startCol, endCol] of spec.numericColRanges) {
        formatRequests.push({
          repeatCell: {
            range: {
              sheetId,
              startRowIndex: 1,
              endRowIndex: rowCount,
              startColumnIndex: startCol,
              endColumnIndex: endCol,
            },
            cell: {
              userEnteredFormat: {
                horizontalAlignment: 'RIGHT',
                numberFormat: {
                  type: 'NUMBER',
                  pattern: '#,##0',
                },
              },
            },
            fields: 'userEnteredFormat(horizontalAlignment,numberFormat)',
          },
        });
      }
    }

    // 3B. Format teks polos pada kolom kode (NPSN, NISN, No WA) agar angka 0 di depan tidak terpotong
    if (rowCount > 1 && spec.textColRanges) {
      for (const [startCol, endCol] of spec.textColRanges) {
        formatRequests.push({
          repeatCell: {
            range: {
              sheetId,
              startRowIndex: 1,
              endRowIndex: rowCount,
              startColumnIndex: startCol,
              endColumnIndex: endCol,
            },
            cell: {
              userEnteredFormat: {
                numberFormat: {
                  type: 'TEXT',
                },
              },
            },
            fields: 'userEnteredFormat.numberFormat',
          },
        });
      }
    }

    // 4. Gaya Header Baris 1 (Navy #1F4E78, teks putih tebal, tinggi 34px)
    formatRequests.push({
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: colCount,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: navyBg,
            horizontalAlignment: 'CENTER',
            verticalAlignment: 'MIDDLE',
            wrapStrategy: 'CLIP',
            textFormat: {
              fontFamily: 'Arial',
              fontSize: 10,
              bold: true,
              foregroundColor: whiteBg,
            },
          },
        },
        fields:
          'userEnteredFormat(backgroundColor,horizontalAlignment,verticalAlignment,wrapStrategy,textFormat)',
      },
    });

    formatRequests.push({
      updateDimensionProperties: {
        range: {
          sheetId,
          dimension: 'ROWS',
          startIndex: 0,
          endIndex: 1,
        },
        properties: { pixelSize: 34 },
        fields: 'pixelSize',
      },
    });

    // 5. Border tipis rapi di seluruh tabel
    formatRequests.push({
      updateBorders: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: rowCount,
          startColumnIndex: 0,
          endColumnIndex: colCount,
        },
        top: borderLight,
        bottom: borderLight,
        left: borderLight,
        right: borderLight,
        innerHorizontal: borderLight,
        innerVertical: borderLight,
      },
    });

    // 6. Gaya khusus baris TOTAL di tab Rekap Kab/Kota
    if (spec.hasTotalRow && rowCount > 2) {
      formatRequests.push({
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: rowCount - 1,
            endRowIndex: rowCount,
            startColumnIndex: 0,
            endColumnIndex: colCount,
          },
          cell: {
            userEnteredFormat: {
              backgroundColor: totalBg,
              textFormat: {
                fontFamily: 'Arial',
                fontSize: 10,
                bold: true,
                foregroundColor: { red: 0.08, green: 0.16, blue: 0.28 },
              },
            },
          },
          fields: 'userEnteredFormat(backgroundColor,textFormat)',
        },
      });
      formatRequests.push({
        updateBorders: {
          range: {
            sheetId,
            startRowIndex: rowCount - 1,
            endRowIndex: rowCount,
            startColumnIndex: 0,
            endColumnIndex: colCount,
          },
          top: borderNavy,
          bottom: borderNavy,
        },
      });
    }

    // 7. Aktifkan tombol sortir & filter pada baris header (tidak mengikutkan baris TOTAL)
    formatRequests.push({
      setBasicFilter: {
        filter: {
          range: {
            sheetId,
            startRowIndex: 0,
            endRowIndex: filterEndRow,
            startColumnIndex: 0,
            endColumnIndex: colCount,
          },
        },
      },
    });

    // 8. Otomatis sesuaikan lebar seluruh kolom mengikuti isi & judul kolom
    formatRequests.push({
      autoResizeDimensions: {
        dimensions: {
          sheetId,
          dimension: 'COLUMNS',
          startIndex: 0,
          endIndex: colCount,
        },
      },
    });
  }

  if (formatRequests.length > 0) {
    await sheetsApiFetch(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ requests: formatRequests }),
      }
    );
  }

  return {
    tabsWritten: PORTAL_EXPORT_TAB_NAMES.length,
    schoolsCount: schools.length,
    siswaCount: siswaRows.length - 1,
  };
}
