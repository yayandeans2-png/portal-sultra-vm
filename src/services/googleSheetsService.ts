import {
  Akreditasi,
  AksesInternet,
  Building,
  Equipment,
  Extracurricular,
  JenisUsulan,
  Jenjang,
  KABUPATEN_SULTRA,
  Kurikulum,
  NPSN_REGEX,
  PrioritasUsulan,
  Proposal,
  School,
  StatusSekolah,
  StatusTanah,
  StatusUsulan,
  Student,
  SumberAir,
  SumberListrik,
} from '../types/education';
import { MASTER_SEKOLAH_SULTRA } from '../data/masterSekolahSultra';
import type {
  FullProvinceDatabase,
  ProposalInput,
  SchoolFormInput,
} from './firestoreService';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3/files';

export interface DriveSpreadsheetFile {
  id: string;
  name: string;
  modifiedTime: string;
  webViewLink: string;
}

export interface SheetTabInfo {
  sheetId: number;
  title: string;
  rowCount: number;
  columnCount: number;
}

export interface SpreadsheetMeta {
  spreadsheetId: string;
  title: string;
  sheets: SheetTabInfo[];
}

export interface ParsedSheetTable {
  sheetTitle: string;
  headers: string[];
  rows: string[][];
  headerRowIndex: number;
}

export interface SchoolColumnMapping {
  npsn: number;
  namaSekolah: number;
  jenjang: number;
  statusSekolah: number;
  kabupatenKota: number;
  kecamatan: number;
  alamat: number;
  namaKepalaSekolah: number;
  teleponSekolah: number;
  akreditasi: number;
  sumberListrik: number;
  aksesInternet: number;
}

export interface ProposalColumnMapping {
  npsn: number;
  namaSekolah: number;
  jenisUsulan: number;
  namaUsulan: number;
  jenisPengadaan: number;
  jumlah: number;
  satuan: number;
  prioritas: number;
  estimasiAnggaran: number;
  alasanKebutuhan: number;
  statusUsulan: number;
}

export interface ParsedSchoolImportRow {
  rowNumber: number;
  input: SchoolFormInput;
  valid: boolean;
  reason?: string;
}

export interface ParsedProposalImportRow {
  rowNumber: number;
  schoolNpsn: string;
  schoolNameHint: string;
  matchedSchool: School | null;
  input: ProposalInput;
  valid: boolean;
  reason?: string;
}

export class SheetsAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SheetsAuthError';
  }
}

export function extractSpreadsheetId(urlOrId: string): string | null {
  const trimmed = urlOrId.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    return match[1];
  }
  if (/^[a-zA-Z0-9-_]{20,120}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

function quoteSheetTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

async function sheetsFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new SheetsAuthError(
      'Sesi akses Google Sheets berakhir. Silakan klik "Hubungkan Google Sheets" kembali.'
    );
  }
  if (res.status === 403) {
    const body = await res.json().catch(() => ({}));
    const msg =
      body?.error?.message ||
      'Akun Google ini belum memiliki izin membuka spreadsheet tersebut. Pastikan file Google Sheets sudah dibagikan ke akun Google Anda.';
    throw new Error(msg);
  }
  if (res.status === 404) {
    throw new Error(
      'Spreadsheet tidak ditemukan. Periksa kembali tautan atau ID Google Sheets yang dimasukkan.'
    );
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.error?.message || `Gagal berkomunikasi dengan Google Sheets (${res.status}).`);
  }
  return (await res.json()) as T;
}

export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<SpreadsheetMeta> {
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}?fields=spreadsheetId,properties.title,sheets(properties(sheetId,title,gridProperties))`;
  const data = await sheetsFetch<{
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

  const sheets: SheetTabInfo[] = (data.sheets || []).map((s) => ({
    sheetId: s.properties?.sheetId ?? 0,
    title: s.properties?.title || 'Sheet',
    rowCount: s.properties?.gridProperties?.rowCount ?? 0,
    columnCount: s.properties?.gridProperties?.columnCount ?? 0,
  }));

  return {
    spreadsheetId: data.spreadsheetId || spreadsheetId,
    title: data.properties?.title || 'Google Spreadsheet',
    sheets,
  };
}

export async function listDriveSpreadsheets(
  accessToken: string,
  searchQuery = ''
): Promise<DriveSpreadsheetFile[]> {
  const escaped = searchQuery.trim().replace(/'/g, "\\'");
  const queryParts = [
    "mimeType='application/vnd.google-apps.spreadsheet'",
    'trashed=false',
  ];
  if (escaped) {
    queryParts.push(`name contains '${escaped}'`);
  }
  const params = new URLSearchParams({
    q: queryParts.join(' and '),
    fields: 'files(id,name,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '25',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });
  const data = await sheetsFetch<{ files?: DriveSpreadsheetFile[] }>(
    `${DRIVE_API_BASE}?${params.toString()}`,
    accessToken
  );
  return (data.files || []).map((f) => ({
    id: f.id,
    name: f.name || 'Tanpa Judul',
    modifiedTime: f.modifiedTime || '',
    webViewLink: f.webViewLink || `https://docs.google.com/spreadsheets/d/${f.id}/edit`,
  }));
}

export async function createNewSpreadsheetInDrive(
  title: string,
  accessToken: string
): Promise<SpreadsheetMeta> {
  const cleanTitle = title.trim() || 'Pendataan Pendidikan Sulawesi Tenggara - Database';
  const data = await sheetsFetch<{
    spreadsheetId: string;
    properties?: { title?: string };
    sheets?: {
      properties?: {
        sheetId?: number;
        title?: string;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }[];
  }>(SHEETS_API_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: cleanTitle },
      sheets: [
        { properties: { title: '00_Rekap_KabKota' } },
        { properties: { title: '01_Identitas_Sekolah' } },
        { properties: { title: '02_Data_Siswa' } },
        { properties: { title: '03_Gedung_Ruang' } },
        { properties: { title: '04_Data_Peralatan' } },
        { properties: { title: '05_Usulan_Kebutuhan' } },
        { properties: { title: '06_Ekstrakurikuler' } },
      ],
    }),
  });

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || cleanTitle,
    sheets: (data.sheets || []).map((s) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title || 'Sheet',
      rowCount: s.properties?.gridProperties?.rowCount ?? 0,
      columnCount: s.properties?.gridProperties?.columnCount ?? 0,
    })),
  };
}

export async function readSheetTable(
  spreadsheetId: string,
  sheetTitle: string,
  accessToken: string
): Promise<ParsedSheetTable> {
  const range = `${quoteSheetTitle(sheetTitle)}!A1:AZ2000`;
  const url = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(range)}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`;

  const data = await sheetsFetch<{ values?: string[][] }>(url, accessToken);
  const rawRows = (data.values || []).map((r) => r.map((cell) => String(cell ?? '').trim()));

  // Detect the header row: first row within top 10 rows that has at least 2 non-empty cells
  // and preferably contains typical header words (npsn, nama, sekolah, kabupaten, kebutuhan, usulan)
  let headerRowIndex = 0;
  const maxScan = Math.min(rawRows.length, 10);
  const headerKeywordRegex =
    /npsn|sekolah|satuan|jenjang|kabupaten|kota|kebutuhan|usulan|nama|jenis|jumlah|prioritas/i;

  for (let i = 0; i < maxScan; i++) {
    const nonEmpty = rawRows[i].filter(Boolean);
    if (nonEmpty.length >= 2 && nonEmpty.some((cell) => headerKeywordRegex.test(cell))) {
      headerRowIndex = i;
      break;
    }
  }
  if (headerRowIndex === 0 && rawRows.length > 0) {
    for (let i = 0; i < maxScan; i++) {
      if (rawRows[i].filter(Boolean).length >= 2) {
        headerRowIndex = i;
        break;
      }
    }
  }

  const rawHeaders = rawRows[headerRowIndex] || [];
  const colCount = Math.max(
    rawHeaders.length,
    ...rawRows.slice(headerRowIndex + 1, headerRowIndex + 30).map((r) => r.length),
    0
  );

  const headers = Array.from({ length: colCount }, (_, idx) => {
    const label = rawHeaders[idx]?.trim();
    return label || `Kolom ${idx + 1}`;
  });

  const rows = rawRows
    .slice(headerRowIndex + 1)
    .filter((row) => row.some((cell) => cell.trim() !== ''));

  return {
    sheetTitle,
    headers,
    rows,
    headerRowIndex,
  };
}

export async function writeMatrixToSheet(
  spreadsheetId: string,
  targetSheetTitle: string,
  matrix: (string | number)[][],
  accessToken: string
): Promise<{ updatedRows: number; createdTab: boolean }> {
  const meta = await fetchSpreadsheetMetadata(spreadsheetId, accessToken);
  const exists = meta.sheets.some(
    (s) => s.title.toLowerCase() === targetSheetTitle.trim().toLowerCase()
  );
  let resolvedTitle = targetSheetTitle.trim();
  let createdTab = false;

  if (exists) {
    resolvedTitle =
      meta.sheets.find((s) => s.title.toLowerCase() === targetSheetTitle.trim().toLowerCase())
        ?.title || resolvedTitle;
  } else {
    await sheetsFetch(`${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            addSheet: {
              properties: {
                title: resolvedTitle,
              },
            },
          },
        ],
      }),
    });
    createdTab = true;
  }

  const clearRange = `${quoteSheetTitle(resolvedTitle)}!A:Z`;
  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      clearRange
    )}:clear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({}),
    }
  );

  const writeRange = `${quoteSheetTitle(resolvedTitle)}!A1`;
  const result = await sheetsFetch<{ updatedRows?: number }>(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
      writeRange
    )}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        majorDimension: 'ROWS',
        values: matrix,
      }),
    }
  );

  return {
    updatedRows: result.updatedRows ?? matrix.length,
    createdTab,
  };
}

// =============================================================================
// SMART COLUMN AUTO-MAPPING & NORMALIZATION (INDONESIAN SCHOOL & NEEDS SHEETS)
// =============================================================================

function findCol(headers: string[], patterns: RegExp[], exclude?: RegExp): number {
  const normalized = headers.map((h) => h.toLowerCase().trim());
  for (const pattern of patterns) {
    const idx = normalized.findIndex(
      (h) => pattern.test(h) && (!exclude || !exclude.test(h))
    );
    if (idx !== -1) return idx;
  }
  return -1;
}

export function autoDetectSchoolMapping(headers: string[]): SchoolColumnMapping {
  return {
    npsn: findCol(headers, [/^npsn$/, /npsn/]),
    namaSekolah: findCol(
      headers,
      [/nama\s*sekolah/, /satuan\s*pendidikan/, /nama\s*satuan/, /^sekolah$/, /nama/],
      /kepala|operator|kecamatan|kabupaten|usulan|kebutuhan/
    ),
    jenjang: findCol(headers, [/jenjang/, /bentuk\s*pendidikan/, /^bentuk$/, /tingkat/]),
    statusSekolah: findCol(headers, [/status\s*sekolah/, /^status$/, /negeri\/swasta/], /pendataan|tanah|usulan/),
    kabupatenKota: findCol(headers, [/kabupaten/, /kab\s*\/?\s*kota/, /^kota$/, /wilayah/, /daerah/]),
    kecamatan: findCol(headers, [/kecamatan/, /^kec\b/]),
    alamat: findCol(headers, [/alamat/, /jalan/, /lokasi/]),
    namaKepalaSekolah: findCol(headers, [/kepala\s*sekolah/, /kepsek/, /^ks$/]),
    teleponSekolah: findCol(headers, [/telepon/, /telp/, /^hp$/, /kontak/, /no\s*hp/, /wa/]),
    akreditasi: findCol(headers, [/akreditasi/, /^akred/]),
    sumberListrik: findCol(headers, [/listrik/, /pln/]),
    aksesInternet: findCol(headers, [/internet/, /jaringan/]),
  };
}

export function autoDetectProposalMapping(headers: string[]): ProposalColumnMapping {
  return {
    npsn: findCol(headers, [/^npsn$/, /npsn/]),
    namaSekolah: findCol(headers, [/nama\s*sekolah/, /satuan\s*pendidikan/, /^sekolah$/]),
    jenisUsulan: findCol(headers, [/jenis\s*(usulan|kebutuhan|sarpras)/, /kategori/, /kelompok/]),
    namaUsulan: findCol(
      headers,
      [
        /nama\s*(usulan|kebutuhan|item|barang|kegiatan)/,
        /uraian/,
        /^kebutuhan$/,
        /^usulan$/,
        /kebutuhan\s*sekolah/,
        /item/,
        /deskripsi/,
      ],
      /alasan|catatan/
    ),
    jenisPengadaan: findCol(headers, [/pengadaan/, /sub\s*jenis/, /program/, /pekerjaan/]),
    jumlah: findCol(headers, [/jumlah/, /volume/, /^vol\b/, /^qty$/, /banyak/]),
    satuan: findCol(headers, [/satuan/, /^unit$/]),
    prioritas: findCol(headers, [/prioritas/, /urgensi/]),
    estimasiAnggaran: findCol(headers, [/anggaran/, /estimasi/, /biaya/, /pagu/, /harga/, /rupiah/, /dana/]),
    alasanKebutuhan: findCol(headers, [/alasan/, /keterangan/, /kondisi/, /catatan/, /justifikasi/]),
    statusUsulan: findCol(headers, [/status\s*(usulan|verifikasi|proses)/, /^status$/]),
  };
}

function normalizeJenjang(raw: string, namaSekolah: string): Jenjang {
  const combined = `${raw} ${namaSekolah}`.toUpperCase();
  if (/\bSMK\b|SMKN|SMKS|KEJURUAN/.test(combined)) return 'SMK';
  if (/\bSLB\b|SLBN|SLBS|LUAR BIASA|SDLB|SMPLB|SMALB/.test(combined)) return 'SLB';
  return 'SMA';
}

function normalizeStatusSekolah(raw: string, namaSekolah: string): StatusSekolah {
  const v = raw.trim().toUpperCase();
  if (v === 'S' || v.includes('SWASTA')) return 'Swasta';
  if (v === 'N' || v.includes('NEGERI')) return 'Negeri';
  const n = namaSekolah.toUpperCase();
  if (/\b(SMAS|SMKS|SLBS|SWASTA)\b/.test(n)) return 'Swasta';
  return 'Negeri';
}

function normalizeKabupaten(raw: string): string {
  const clean = raw
    .toLowerCase()
    .replace(/^kabupaten\s+|^kab\.?\s+|^kota\s+/, '')
    .replace(/[-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean) return KABUPATEN_SULTRA[0];

  const aliases: Record<string, string> = {
    kendari: 'Kota Kendari',
    baubau: 'Kota Baubau',
    'bau bau': 'Kota Baubau',
    konawe: 'Kab. Konawe',
    'konawe selatan': 'Kab. Konawe Selatan',
    konsel: 'Kab. Konawe Selatan',
    'konawe utara': 'Kab. Konawe Utara',
    konut: 'Kab. Konawe Utara',
    'konawe kepulauan': 'Kab. Konawe Kepulauan',
    konkep: 'Kab. Konawe Kepulauan',
    kolaka: 'Kab. Kolaka',
    'kolaka utara': 'Kab. Kolaka Utara',
    kolut: 'Kab. Kolaka Utara',
    'kolaka timur': 'Kab. Kolaka Timur',
    koltim: 'Kab. Kolaka Timur',
    bombana: 'Kab. Bombana',
    muna: 'Kab. Muna',
    'muna barat': 'Kab. Muna Barat',
    mubar: 'Kab. Muna Barat',
    buton: 'Kab. Buton',
    'buton selatan': 'Kab. Buton Selatan',
    busel: 'Kab. Buton Selatan',
    'buton tengah': 'Kab. Buton Tengah',
    buteng: 'Kab. Buton Tengah',
    'buton utara': 'Kab. Buton Utara',
    butur: 'Kab. Buton Utara',
    wakatobi: 'Kab. Wakatobi',
  };

  if (aliases[clean]) return aliases[clean];

  const exactMatch = KABUPATEN_SULTRA.find((k) =>
    k.toLowerCase().includes(clean) || clean.includes(k.toLowerCase().replace(/^kab\.\s|^kota\s/, ''))
  );
  if (exactMatch) return exactMatch;

  return raw.trim().slice(0, 80);
}

function normalizeAkreditasi(raw: string): Akreditasi {
  const v = raw.trim().toUpperCase();
  if (v === 'A' || v.includes('UNGGUL')) return 'A';
  if (v === 'B' || v.includes('BAIK SEKALI')) return 'B';
  if (v === 'C') return 'C';
  return 'Belum Terakreditasi';
}

function normalizeListrik(raw: string): SumberListrik {
  const v = raw.toLowerCase();
  if (v.includes('plts') || v.includes('surya')) return 'PLTS / Tenaga Surya';
  if (v.includes('genset') || v.includes('diesel')) return 'Genset';
  if (v.includes('campur')) return 'Campuran';
  if (v.includes('belum') || v.includes('tidak')) return 'Belum Ada';
  return 'PLN';
}

function normalizeInternet(raw: string): AksesInternet {
  const v = raw.toLowerCase();
  if (v.includes('vsat') || v.includes('starlink') || v.includes('satelit')) return 'VSAT / Starlink';
  if (v.includes('4g') || v.includes('5g') || v.includes('seluler') || v.includes('telkomsel'))
    return 'Seluler 4G/5G';
  if (v.includes('belum') || v.includes('tidak')) return 'Belum Ada';
  return 'Fiber Optik';
}

function parseRupiahNumber(raw: string): number {
  const cleaned = raw.replace(/rp\.?/gi, '').replace(/[^0-9]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? Math.min(n, 100000000000) : 0;
}

function parsePositiveInt(raw: string, fallback = 1): number {
  const match = raw.match(/\d+/);
  if (!match) return fallback;
  const n = Number(match[0]);
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 100000) : fallback;
}

function cellAt(row: string[], colIndex: number): string {
  if (colIndex < 0 || colIndex >= row.length) return '';
  return (row[colIndex] ?? '').trim();
}

export function parseSchoolImportRows(
  rows: string[][],
  mapping: SchoolColumnMapping,
  defaultOperatorName: string,
  headerRowIndex: number
): ParsedSchoolImportRow[] {
  return rows.map((row, idx) => {
    const rowNumber = headerRowIndex + idx + 2;
    const rawNpsn = cellAt(row, mapping.npsn).replace(/\D/g, '');
    const namaSekolah = cellAt(row, mapping.namaSekolah);
    const jenjang = normalizeJenjang(cellAt(row, mapping.jenjang), namaSekolah);
    const statusSekolah = normalizeStatusSekolah(cellAt(row, mapping.statusSekolah), namaSekolah);
    const kabupatenKota = normalizeKabupaten(cellAt(row, mapping.kabupatenKota));
    const kecamatan = cellAt(row, mapping.kecamatan);
    const alamat = cellAt(row, mapping.alamat);
    const namaKepalaSekolah = cellAt(row, mapping.namaKepalaSekolah);
    const teleponSekolah = cellAt(row, mapping.teleponSekolah);
    const akreditasi = normalizeAkreditasi(cellAt(row, mapping.akreditasi));
    const sumberListrik = normalizeListrik(cellAt(row, mapping.sumberListrik));
    const aksesInternet = normalizeInternet(cellAt(row, mapping.aksesInternet));

    const input: SchoolFormInput = {
      npsn: rawNpsn,
      namaSekolah,
      jenjang,
      statusSekolah,
      kabupatenKota,
      kecamatan,
      alamat,
      kodePos: '',
      namaKepalaSekolah,
      nipKepalaSekolah: '',
      teleponSekolah,
      emailSekolah: '',
      namaOperator: defaultOperatorName,
      teleponOperator: '',
      akreditasi,
      kurikulum: 'Kurikulum Merdeka' as Kurikulum,
      sumberListrik,
      dayaListrikVa: sumberListrik === 'Belum Ada' ? 0 : 2200,
      aksesInternet,
      kecepatanInternetMbps: aksesInternet === 'Belum Ada' ? 0 : 20,
      penyediaInternet: '',
      sumberAir: 'PDAM' as SumberAir,
      luasTanahM2: 0,
      statusTanah: (statusSekolah === 'Negeri'
        ? 'Milik Pemda / Pemerintah'
        : 'Yayasan') as StatusTanah,
      statusPendataan: 'draft',
      catatanVerifikasi: '',
    };

    if (!NPSN_REGEX.test(rawNpsn)) {
      return {
        rowNumber,
        input,
        valid: false,
        reason: rawNpsn ? `NPSN "${rawNpsn}" harus 8-12 digit angka` : 'NPSN kosong',
      };
    }
    if (namaSekolah.length < 3) {
      return {
        rowNumber,
        input,
        valid: false,
        reason: 'Nama sekolah kosong atau kurang dari 3 karakter',
      };
    }

    return { rowNumber, input, valid: true };
  });
}

function normalizeJenisUsulan(rawJenis: string, namaUsulan: string): JenisUsulan {
  const combined = `${rawJenis} ${namaUsulan}`.toLowerCase();
  if (/alat|komputer|laptop|pc|tik|meja|kursi|mebel|proyektor|printer|mesin|praktik|buku|peralatan/.test(combined)) {
    if (!/bangun|rehab|ruang|gedung|rkb|kelas|toilet|sanitasi|pagar|atap/.test(rawJenis.toLowerCase())) {
      return 'Peralatan';
    }
  }
  if (/gedung|ruang|rkb|kelas|lab|bengkel|rehab|bangun|toilet|sanitasi|perpustakaan|pagar|aula/.test(combined)) {
    return 'Gedung / Ruang';
  }
  return 'Peralatan';
}

function normalizePrioritas(raw: string): PrioritasUsulan {
  const v = raw.toLowerCase();
  if (v.includes('mendesak') || v.includes('darurat') || v === '1' || v.includes('prioritas 1')) {
    return 'Mendesak';
  }
  if (v.includes('sedang') || v.includes('rendah') || v === '3') {
    return 'Sedang';
  }
  return 'Tinggi';
}

function normalizeStatusUsulan(raw: string, isAdmin: boolean): StatusUsulan {
  if (!isAdmin) return 'Diusulkan';
  const v = raw.toLowerCase();
  if (v.includes('setuju') || v.includes('acc') || v.includes('approved')) return 'Disetujui';
  if (v.includes('tolak')) return 'Ditolak';
  if (v.includes('proses') || v.includes('verifikasi')) return 'Diproses Dinas';
  return 'Diusulkan';
}

function normalizeSchoolKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/sma negeri/g, 'sman')
    .replace(/smk negeri/g, 'smkn')
    .replace(/slb negeri/g, 'slbn')
    .replace(/[^a-z0-9]/g, '');
}

export function parseProposalImportRows(
  rows: string[][],
  mapping: ProposalColumnMapping,
  schools: School[],
  fallbackSchool: School | null,
  isAdmin: boolean,
  headerRowIndex: number
): ParsedProposalImportRow[] {
  const byNpsn = new Map<string, School>();
  const byName = new Map<string, School>();
  schools.forEach((s) => {
    byNpsn.set(s.npsn.replace(/\D/g, ''), s);
    byName.set(normalizeSchoolKey(s.namaSekolah), s);
  });

  return rows.map((row, idx) => {
    const rowNumber = headerRowIndex + idx + 2;
    const schoolNpsn = cellAt(row, mapping.npsn).replace(/\D/g, '');
    const schoolNameHint = cellAt(row, mapping.namaSekolah);
    const namaUsulan = cellAt(row, mapping.namaUsulan);
    const rawJenis = cellAt(row, mapping.jenisUsulan);
    const jenisUsulan = normalizeJenisUsulan(rawJenis, namaUsulan);
    const rawPengadaan = cellAt(row, mapping.jenisPengadaan);
    const jenisPengadaan =
      rawPengadaan.length >= 2
        ? rawPengadaan.slice(0, 80)
        : jenisUsulan === 'Gedung / Ruang'
        ? 'Pembangunan / Rehabilitasi Gedung'
        : 'Pengadaan Peralatan Sekolah';
    const jumlah = parsePositiveInt(cellAt(row, mapping.jumlah), 1);
    const rawSatuan = cellAt(row, mapping.satuan);
    const satuan = rawSatuan ? rawSatuan.slice(0, 30) : jenisUsulan === 'Gedung / Ruang' ? 'Ruang' : 'Unit';
    const prioritas = normalizePrioritas(cellAt(row, mapping.prioritas));
    const estimasiAnggaran = parseRupiahNumber(cellAt(row, mapping.estimasiAnggaran));
    const rawAlasan = cellAt(row, mapping.alasanKebutuhan);
    const alasanKebutuhan =
      rawAlasan.length >= 3
        ? rawAlasan.slice(0, 600)
        : `Usulan kebutuhan ${namaUsulan || 'sekolah'} (impor Google Sheets)`;
    const statusUsulan = normalizeStatusUsulan(cellAt(row, mapping.statusUsulan), isAdmin);

    let matchedSchool: School | null = null;
    if (schoolNpsn && byNpsn.has(schoolNpsn)) {
      matchedSchool = byNpsn.get(schoolNpsn) || null;
    } else if (schoolNameHint) {
      const key = normalizeSchoolKey(schoolNameHint);
      matchedSchool =
        byName.get(key) ||
        schools.find((s) => {
          const sKey = normalizeSchoolKey(s.namaSekolah);
          return sKey.includes(key) || key.includes(sKey);
        }) ||
        null;
    } else if (fallbackSchool) {
      matchedSchool = fallbackSchool;
    }

    const input: ProposalInput = {
      jenisUsulan,
      namaUsulan: namaUsulan.slice(0, 160),
      jenisPengadaan,
      jumlah,
      satuan,
      prioritas,
      estimasiAnggaran,
      alasanKebutuhan,
      statusUsulan,
      catatanDinas: '',
    };

    if (namaUsulan.length < 3) {
      return {
        rowNumber,
        schoolNpsn,
        schoolNameHint,
        matchedSchool,
        input,
        valid: false,
        reason: 'Nama usulan / kebutuhan kosong atau terlalu pendek',
      };
    }

    if (!matchedSchool) {
      return {
        rowNumber,
        schoolNpsn,
        schoolNameHint,
        matchedSchool: null,
        input,
        valid: false,
        reason: `Sekolah "${schoolNpsn || schoolNameHint || '-'}" belum ada di database (impor data sekolah dulu)`,
      };
    }

    return {
      rowNumber,
      schoolNpsn: matchedSchool.npsn,
      schoolNameHint: matchedSchool.namaSekolah,
      matchedSchool,
      input,
      valid: true,
    };
  });
}

// =============================================================================
// EXPORT MATRICES (SYNC DATABASE TO GOOGLE SHEETS)
// =============================================================================

export function buildSchoolsSheetMatrix(schools: School[]): (string | number)[][] {
  const headers = [
    'No',
    'NPSN',
    'Nama Sekolah',
    'Jenjang',
    'Status',
    'Kabupaten / Kota',
    'Kecamatan',
    'Alamat',
    'Kepala Sekolah',
    'NIP Kepala Sekolah',
    'Telepon Sekolah',
    'Email Sekolah',
    'Nama Operator',
    'HP Operator',
    'Sumber Listrik',
    'Daya Listrik (VA)',
    'Akses Internet',
    'Kecepatan Internet (Mbps)',
    'Penyedia Internet',
    'Sumber Air',
    'Luas Tanah (m2)',
    'Status Kepemilikan Tanah',
  ];
  const body = schools.map((s, idx) => [
    idx + 1,
    s.npsn,
    s.namaSekolah,
    s.jenjang,
    s.statusSekolah,
    s.kabupatenKota,
    s.kecamatan,
    s.alamat,
    s.namaKepalaSekolah,
    s.nipKepalaSekolah,
    s.teleponSekolah,
    s.emailSekolah,
    s.namaOperator,
    s.teleponOperator,
    s.sumberListrik,
    s.dayaListrikVa,
    s.aksesInternet,
    s.kecepatanInternetMbps,
    s.penyediaInternet,
    s.sumberAir,
    s.luasTanahM2,
    s.statusTanah,
  ]);
  return [headers, ...body];
}

export function buildProposalsSheetMatrix(
  items: { school: School; proposal: Proposal }[]
): (string | number)[][] {
  const headers = [
    'No',
    'NPSN',
    'Nama Sekolah',
    'Jenjang',
    'Kabupaten / Kota',
    'Jenis Kebutuhan',
    'Nama Kebutuhan / Usulan',
    'Jenis Pengadaan',
    'Jumlah',
    'Satuan',
    'Prioritas',
    'Estimasi Anggaran (Rp)',
    'Alasan Kebutuhan',
  ];
  const body = items.map(({ school, proposal }, idx) => [
    idx + 1,
    school.npsn,
    school.namaSekolah,
    school.jenjang,
    school.kabupatenKota,
    proposal.jenisUsulan,
    proposal.namaUsulan,
    proposal.jenisPengadaan,
    proposal.jumlah,
    proposal.satuan,
    proposal.prioritas,
    proposal.estimasiAnggaran,
    proposal.alasanKebutuhan,
  ]);
  return [headers, ...body];
}

export function buildKabKotaSummarySheetMatrix(
  dbSnapshot: FullProvinceDatabase
): (string | number)[][] {
  const masterCountByKab = new Map<string, number>();
  for (const m of MASTER_SEKOLAH_SULTRA) {
    masterCountByKab.set(m.kabupatenKota, (masterCountByKab.get(m.kabupatenKota) || 0) + 1);
  }

  const headers = [
    'No',
    'Kabupaten / Kota',
    'Sekolah Melapor',
    'Target Acuan Sultra',
    'Jumlah Siswa',
    'Siswa Laki-Laki',
    'Siswa Perempuan',
    'Siswa Kurang Mampu',
    'Kurang Mampu (KIP)',
    'Kurang Mampu (PIP)',
    'Kurang Mampu Belum KIP/PIP',
    'Gedung Baik',
    'Gedung Rusak Ringan',
    'Gedung Rusak Berat',
    'Alat Baik',
    'Alat Rusak Ringan',
    'Alat Rusak Berat',
    'Jumlah Usulan',
    'Estimasi Anggaran Usulan (Rp)',
  ];

  const rows: (string | number)[][] = KABUPATEN_SULTRA.map((kab, idx) => {
    const inKab = dbSnapshot.metrics.filter(
      (m) => m.school.kabupatenKota === kab && m.hasOperatorInput
    );
    const sum = <K extends keyof (typeof inKab)[number]>(key: K) =>
      inKab.reduce((acc, item) => acc + (Number(item[key]) || 0), 0);

    return [
      idx + 1,
      kab,
      inKab.length,
      masterCountByKab.get(kab) || 0,
      sum('totalSiswa'),
      sum('siswaL'),
      sum('siswaP'),
      sum('siswaKurangMampu'),
      sum('kurangMampuKip'),
      sum('kurangMampuPip'),
      sum('kurangMampuBelum'),
      sum('gedungBaik'),
      sum('gedungRusakRingan'),
      sum('gedungRusakBerat'),
      sum('alatBaik'),
      sum('alatRusakRingan'),
      sum('alatRusakBerat'),
      sum('totalUsulan'),
      sum('totalEstimasiAnggaran'),
    ];
  });

  const totalReported = dbSnapshot.metrics.filter((m) => m.hasOperatorInput).length;
  const totalRow: (string | number)[] = [
    '',
    'TOTAL PROVINSI SULAWESI TENGGARA',
    totalReported,
    MASTER_SEKOLAH_SULTRA.length,
    ...Array.from({ length: 15 }, (_, colOffset) =>
      rows.reduce((acc, r) => acc + (Number(r[colOffset + 4]) || 0), 0)
    ),
  ];

  return [headers, ...rows, totalRow];
}

export function buildStudentsSheetMatrix(
  items: { school: School; item: Student }[]
): (string | number)[][] {
  const headers = [
    'No',
    'NPSN',
    'Nama Sekolah',
    'Jenjang',
    'Kabupaten / Kota',
    'NISN',
    'Nama Lengkap Siswa',
    'L/P',
    'Tanggal Lahir',
    'Kelas',
    'Status Ekonomi',
    'Status Bantuan KIP/PIP',
  ];
  const body = items.map(({ school, item }, idx) => [
    idx + 1,
    school.npsn,
    school.namaSekolah,
    school.jenjang,
    school.kabupatenKota,
    item.nisn,
    item.nama,
    item.jenisKelamin,
    item.tanggalLahir,
    item.kelas,
    item.statusEkonomi,
    item.statusBantuan,
  ]);
  return [headers, ...body];
}

export function buildBuildingsSheetMatrix(
  items: { school: School; item: Building }[]
): (string | number)[][] {
  const headers = [
    'No',
    'NPSN',
    'Nama Sekolah',
    'Jenjang',
    'Kabupaten / Kota',
    'Nama Gedung / Blok',
    'Jenis Ruang',
    'Jumlah Unit / Ruang',
    'Kondisi',
    'Keterangan',
  ];
  const body = items.map(({ school, item }, idx) => [
    idx + 1,
    school.npsn,
    school.namaSekolah,
    school.jenjang,
    school.kabupatenKota,
    item.namaGedung,
    item.jenisRuang,
    item.jumlahUnit,
    item.kondisi,
    item.keterangan,
  ]);
  return [headers, ...body];
}

export function buildEquipmentSheetMatrix(
  items: { school: School; item: Equipment }[]
): (string | number)[][] {
  const headers = [
    'No',
    'NPSN',
    'Nama Sekolah',
    'Jenjang',
    'Kabupaten / Kota',
    'Lokasi Gedung / Ruang',
    'Nama Peralatan',
    'Kategori Alat',
    'Jumlah Baik',
    'Jumlah Rusak Ringan',
    'Jumlah Rusak Berat',
    'Total Unit',
    'Kondisi Dominan',
    'Tahun Perolehan',
    'Sumber Dana',
    'Keterangan',
  ];
  const body = items.map(({ school, item }, idx) => [
    idx + 1,
    school.npsn,
    school.namaSekolah,
    school.jenjang,
    school.kabupatenKota,
    item.namaGedung,
    item.namaAlat,
    item.kategoriAlat,
    item.jumlahBaik,
    item.jumlahRusakRingan,
    item.jumlahRusakBerat,
    item.jumlahBaik + item.jumlahRusakRingan + item.jumlahRusakBerat,
    item.kondisiDominan,
    item.tahunPerolehan,
    item.sumberDana,
    item.keterangan,
  ]);
  return [headers, ...body];
}

export function buildExtracurricularsSheetMatrix(
  items: { school: School; item: Extracurricular }[]
): (string | number)[][] {
  const headers = [
    'No',
    'NPSN',
    'Nama Sekolah',
    'Jenjang',
    'Kabupaten / Kota',
    'Nama Ekstrakurikuler',
    'Kategori',
    'Pembina',
    'Peserta L',
    'Peserta P',
    'Total Peserta',
    'Jadwal Latihan',
    'Status',
    'Prestasi Terakhir',
    'Sarpras Tersedia',
    'Jml Ada',
    'Kondisi',
    'Kebutuhan Belum Terpenuhi',
    'Jml Butuh',
    'Tindak Lanjut',
  ];
  const body = items.map(({ school, item }, idx) => [
    idx + 1,
    school.npsn,
    school.namaSekolah,
    school.jenjang,
    school.kabupatenKota,
    item.namaEkskul,
    item.kategori,
    item.pembina,
    item.jumlahPesertaL,
    item.jumlahPesertaP,
    item.jumlahPesertaL + item.jumlahPesertaP,
    item.jadwalLatihan,
    item.statusAktif,
    item.prestasiTerakhir,
    item.sarprasTersedia || '',
    item.jumlahAda ?? 0,
    item.kondisiSarpras || '',
    item.kebutuhanBelumTerpenuhi || '',
    item.jumlahButuh ?? 0,
    item.tindakLanjut || '',
  ]);
  return [headers, ...body];
}

export interface DatabaseSheetPayload {
  title: string;
  label: string;
  rowCount: number;
  matrix: (string | number)[][];
}

export function buildFullDatabaseSheetPayloads(
  dbSnapshot: FullProvinceDatabase
): DatabaseSheetPayload[] {
  const kabMatrix = buildKabKotaSummarySheetMatrix(dbSnapshot);
  const schoolMatrix = buildSchoolsSheetMatrix(dbSnapshot.schools);
  const studentMatrix = buildStudentsSheetMatrix(dbSnapshot.students);
  const buildingMatrix = buildBuildingsSheetMatrix(dbSnapshot.buildings);
  const equipmentMatrix = buildEquipmentSheetMatrix(dbSnapshot.equipment);
  const proposalMatrix = buildProposalsSheetMatrix(
    dbSnapshot.proposals.map(({ school, item }) => ({ school, proposal: item }))
  );
  const ekskulMatrix = buildExtracurricularsSheetMatrix(dbSnapshot.extracurriculars);

  return [
    {
      title: '00_Rekap_KabKota',
      label: 'Rekapitulasi 17 Kab/Kota (Siswa, KIP/PIP & Sarpras)',
      rowCount: KABUPATEN_SULTRA.length,
      matrix: kabMatrix,
    },
    {
      title: '01_Identitas_Sekolah',
      label: '01. Identitas Sekolah',
      rowCount: dbSnapshot.schools.length,
      matrix: schoolMatrix,
    },
    {
      title: '02_Data_Siswa',
      label: '02. Data Siswa & Bantuan KIP/PIP',
      rowCount: dbSnapshot.students.length,
      matrix: studentMatrix,
    },
    {
      title: '03_Gedung_Ruang',
      label: '03. Data Gedung & Ruang',
      rowCount: dbSnapshot.buildings.length,
      matrix: buildingMatrix,
    },
    {
      title: '04_Data_Peralatan',
      label: '04. Data Peralatan',
      rowCount: dbSnapshot.equipment.length,
      matrix: equipmentMatrix,
    },
    {
      title: '05_Usulan_Kebutuhan',
      label: '05. Usulan Kebutuhan Sarpras',
      rowCount: dbSnapshot.proposals.length,
      matrix: proposalMatrix,
    },
    {
      title: '06_Ekstrakurikuler',
      label: '06. Kegiatan Ekstrakurikuler',
      rowCount: dbSnapshot.extracurriculars.length,
      matrix: ekskulMatrix,
    },
  ];
}

export async function syncFullDatabaseToSpreadsheet(
  spreadsheetId: string,
  payloads: DatabaseSheetPayload[],
  accessToken: string
): Promise<{ createdTabs: string[]; updatedTabs: number; totalDataRows: number }> {
  const meta = await fetchSpreadsheetMetadata(spreadsheetId, accessToken);
  const existingByLower = new Map<string, string>();
  for (const s of meta.sheets) {
    existingByLower.set(s.title.toLowerCase(), s.title);
  }

  const missingTitles: string[] = [];
  const resolvedPayloads = payloads.map((p) => {
    const existing = existingByLower.get(p.title.toLowerCase());
    if (existing) {
      return { ...p, resolvedTitle: existing };
    }
    missingTitles.push(p.title);
    return { ...p, resolvedTitle: p.title };
  });

  if (missingTitles.length > 0) {
    await sheetsFetch(`${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        requests: missingTitles.map((title) => ({
          addSheet: {
            properties: { title },
          },
        })),
      }),
    });
  }

  // Clear all target sheet ranges in one batch call
  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: resolvedPayloads.map((p) => `${quoteSheetTitle(p.resolvedTitle)}!A:Z`),
      }),
    }
  );

  // Write all 7 database sheets in one atomic batchUpdate call
  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: resolvedPayloads.map((p) => ({
          range: `${quoteSheetTitle(p.resolvedTitle)}!A1`,
          majorDimension: 'ROWS',
          values: p.matrix,
        })),
      }),
    }
  );

  const totalDataRows = resolvedPayloads.reduce((sum, p) => sum + p.rowCount, 0);
  return {
    createdTabs: missingTitles,
    updatedTabs: resolvedPayloads.length,
    totalDataRows,
  };
}

