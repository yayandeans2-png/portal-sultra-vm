import * as XLSX from 'xlsx';
import { MASTER_SEKOLAH_SULTRA, MasterSchoolRef } from '../data/masterSekolahSultra';
import type { RekapMasterSultraBundle } from '../data/rekapMasterSultraData';
import type {
  BuildingInput,
  EquipmentInput,
  ExtracurricularInput,
  ProposalInput,
  SchoolFormInput,
  StudentInput,
} from '../services/firestoreService';
import {
  Akreditasi,
  AksesInternet,
  clampNumber,
  clampString,
  JenisKelamin,
  JenisUsulan,
  Jenjang,
  KABUPATEN_SULTRA,
  KondisiSarpras,
  KondisiSarprasEkskul,
  Kurikulum,
  NPSN_REGEX,
  PrioritasUsulan,
  StatusBantuan,
  StatusEkonomi,
  StatusEkskul,
  StatusSekolah,
  StatusUsulan,
  SumberAir,
  SumberListrik,
  TindakLanjutEkskul,
} from '../types/education';

export type DetectedSheetRole =
  | 'identitas'
  | 'siswa'
  | 'gedung'
  | 'peralatan'
  | 'usulan'
  | 'ekskul'
  | 'ignored';

export interface DetectedSheetInfo {
  sheetName: string;
  role: DetectedSheetRole;
  rowCount: number;
}

export interface AnalyzedSchoolPreview {
  npsn: string;
  namaSekolah: string;
  jenjang: Jenjang;
  kabupatenKota: string;
  matchedMaster: boolean;
  nameSource: 'excel' | 'master-filled' | 'master-normalized';
  originalExcelName?: string;
  studentsCount: number;
  buildingUnits: number;
  equipmentCount: number;
  proposalsCount: number;
  ekskulCount: number;
}

export interface AnalyzedExcelResult {
  fileName: string;
  bundle: RekapMasterSultraBundle;
  detectedSheets: DetectedSheetInfo[];
  schoolPreviews: AnalyzedSchoolPreview[];
}

// =============================================================================
// NORMALIZATION & HELPER UTILITIES
// =============================================================================

const MASTER_BY_NPSN = new Map<string, MasterSchoolRef>();
MASTER_SEKOLAH_SULTRA.forEach((ref) => {
  MASTER_BY_NPSN.set(ref.npsn.replace(/\D/g, ''), ref);
});

function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    // Avoid ".0" or scientific notation for integer IDs like NPSN/NISN
    return Number.isInteger(value) ? String(Math.trunc(value)) : String(value);
  }
  return String(value).replace(/^'/, '').trim();
}

function normalizeNpsn(value: unknown): string {
  const raw = cellToString(value);
  if (!raw) return '';
  // Handle Excel numeric strings like "40403297.0"
  const withoutDecimal = raw.replace(/\.0+$/, '');
  const digits = withoutDecimal.replace(/\D/g, '');
  if (NPSN_REGEX.test(digits)) return digits;
  return '';
}

function parseFlexibleNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const raw = cellToString(value);
  if (!raw) return fallback;
  // Strip currency symbols, units (VA, Mbps, m2, Rp), spaces
  const cleaned = raw.replace(/rp\.?/gi, '').replace(/[^0-9,.-]/g, '').trim();
  if (!cleaned) return fallback;
  // Indonesian thousands separator: "150.000.000" or "4.400"
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    const normalized = cleaned.replace(/\./g, '').replace(',', '.');
    const n = Number(normalized);
    return Number.isFinite(n) ? n : fallback;
  }
  // Single dot with 3 digits after it like "4.400" (thousands in Indonesian sheets)
  if (/^\d+\.\d{3}$/.test(cleaned)) {
    const n = Number(cleaned.replace('.', ''));
    return Number.isFinite(n) ? n : fallback;
  }
  const n = Number(cleaned.replace(/,/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

function parseDateValue(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 1000 && value < 80000) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed && parsed.y >= 1950 && parsed.y <= 2035) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const raw = cellToString(value);
  if (!raw) return '2009-01-01';
  // ISO YYYY-MM-DD
  const iso = raw.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = raw.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return clampString(raw, 20).length >= 4 ? clampString(raw, 20) : '2009-01-01';
}

function normalizeJenjang(raw: string, master?: MasterSchoolRef): Jenjang {
  const u = raw.toUpperCase();
  if (u.includes('SMK')) return 'SMK';
  if (u.includes('SLB')) return 'SLB';
  if (u.includes('SMA')) return 'SMA';
  return master?.jenjang ?? 'SMA';
}

function normalizeStatusSekolah(raw: string, master?: MasterSchoolRef): StatusSekolah {
  const l = raw.toLowerCase();
  if (l.includes('swasta')) return 'Swasta';
  if (l.includes('negeri')) return 'Negeri';
  return master?.statusSekolah ?? 'Negeri';
}

function normalizeKabupaten(raw: string, master?: MasterSchoolRef): string {
  const cleaned = raw.trim();
  if (cleaned) {
    const low = cleaned.toLowerCase().replace(/^kabupaten\s+/i, 'kab. ');
    const exact = KABUPATEN_SULTRA.find((k) => k.toLowerCase() === low);
    if (exact) return exact;
    const partial = KABUPATEN_SULTRA.find((k) => {
      const bare = k.toLowerCase().replace(/^(kab\.\s+|kota\s+)/, '');
      return low.includes(bare);
    });
    if (partial) return partial;
    if (cleaned.length >= 3) return clampString(cleaned, 80);
  }
  return master?.kabupatenKota ?? 'Kota Kendari';
}

function normalizeAkreditasi(raw: string): Akreditasi {
  const u = raw.trim().toUpperCase();
  if (u === 'A' || u.startsWith('AKREDITASI A')) return 'A';
  if (u === 'B' || u.startsWith('AKREDITASI B')) return 'B';
  if (u === 'C' || u.startsWith('AKREDITASI C')) return 'C';
  if (u.includes('BELUM') || u.includes('TIDAK')) return 'Belum Terakreditasi';
  return 'B';
}

function normalizeKurikulum(raw: string): Kurikulum {
  const l = raw.toLowerCase();
  if (l.includes('kombinasi')) return 'Kombinasi';
  if (l.includes('2013') || l.includes('k-13') || l.includes('k13')) return 'K-13';
  return 'Kurikulum Merdeka';
}

function normalizeSumberListrik(raw: string): SumberListrik {
  const l = raw.toLowerCase();
  if (!l || l === '-' || l.includes('belum') || l.includes('tidak ada')) return 'Belum Ada';
  if (l.includes('campur') || (l.includes('pln') && (l.includes('genset') || l.includes('surya')))) {
    return 'Campuran';
  }
  if (l.includes('plts') || l.includes('surya') || l.includes('solar')) return 'PLTS / Tenaga Surya';
  if (l.includes('genset') || l.includes('diesel')) return 'Genset';
  return 'PLN';
}

function normalizeAksesInternet(raw: string, provider = ''): AksesInternet {
  const combined = `${raw} ${provider}`.toLowerCase();
  if (
    !combined.trim() ||
    raw.trim() === '-' ||
    combined.includes('belum ada') ||
    combined.includes('tidak ada')
  ) {
    return 'Belum Ada';
  }
  if (combined.includes('starlink') || combined.includes('vsat') || combined.includes('satelit')) {
    return 'VSAT / Starlink';
  }
  if (
    combined.includes('4g') ||
    combined.includes('5g') ||
    combined.includes('seluler') ||
    combined.includes('telkomsel') ||
    combined.includes('xl') ||
    combined.includes('indosat') ||
    combined.includes('orbit')
  ) {
    return 'Seluler 4G/5G';
  }
  return 'Fiber Optik';
}

function normalizeSumberAir(raw: string): SumberAir {
  const l = raw.toLowerCase();
  if (l.includes('bor')) return 'Sumur Bor';
  if (l.includes('gali')) return 'Sumur Gali';
  if (l.includes('mata air') || l.includes('gunung') || l.includes('sungai')) return 'Mata Air';
  if (l.includes('belum') || l.includes('tidak')) return 'Belum Ada';
  return 'PDAM';
}

function normalizeJenisKelamin(raw: string): JenisKelamin {
  const l = raw.trim().toLowerCase();
  if (l.startsWith('p') || l.includes('perempuan') || l.includes('wanita')) return 'P';
  return 'L';
}

function normalizeStatusEkonomi(raw: string): StatusEkonomi {
  const l = raw.trim().toLowerCase();
  if (
    l.includes('kurang') ||
    l.includes('tidak mampu') ||
    l.includes('miskin') ||
    l.includes('prasejahtera')
  ) {
    return 'Tidak Mampu';
  }
  return 'Mampu';
}

function normalizeStatusBantuan(raw: string): StatusBantuan {
  const l = raw.trim().toLowerCase();
  if (l.includes('tidak') || l.includes('belum') || l === '-' || !l) {
    return 'Tidak Menerima KIP/PIP';
  }
  if (l.includes('kip')) return 'Penerima KIP';
  if (l.includes('pip')) return 'Penerima PIP';
  return 'Tidak Menerima KIP/PIP';
}

function normalizeKondisiSarpras(raw: string): KondisiSarpras {
  const l = raw.trim().toLowerCase();
  if (l.includes('berat')) return 'Rusak Berat';
  if (l.includes('ringan') || l.includes('sedang')) return 'Rusak Ringan';
  return 'Baik';
}

function normalizeJenisRuang(rawJenis: string, rawNama: string): string {
  const combined = `${rawJenis} ${rawNama}`.toLowerCase();
  // Prioritaskan toilet/sanitasi sebelum ruang guru agar "Toilet Guru" tidak masuk "Ruang Guru"
  if (
    combined.includes('toilet') ||
    combined.includes('wc') ||
    combined.includes('kamar mandi') ||
    combined.includes('sanitasi') ||
    combined.includes('jamban')
  ) {
    return 'Toilet / Sanitasi Siswa & Guru';
  }
  if (combined.includes('kelas') || combined.includes('rkb') || combined.includes('teori')) {
    return 'Ruang Kelas';
  }
  if (
    combined.includes('komputer') ||
    combined.includes('tik') ||
    combined.includes('multimedia')
  ) {
    return 'Laboratorium Komputer / TIK';
  }
  if (combined.includes('bahasa')) return 'Laboratorium Bahasa';
  if (
    combined.includes('ipa') ||
    combined.includes('fisika') ||
    combined.includes('kimia') ||
    combined.includes('biologi') ||
    combined.includes('laboratorium') ||
    combined.includes('lab ')
  ) {
    return 'Laboratorium IPA / Fisika / Kimia / Biologi';
  }
  if (combined.includes('bengkel') || combined.includes('praktik') || combined.includes('rps')) {
    return 'Bengkel / Ruang Praktik Siswa (SMK)';
  }
  if (combined.includes('terapi') || combined.includes('slb') || combined.includes('khusus')) {
    return 'Ruang Terapi / Layanan Khusus (SLB)';
  }
  if (combined.includes('perpustakaan') || combined.includes('perpus')) return 'Perpustakaan';
  if (combined.includes('kepala sekolah') || combined.includes('kepsek')) {
    return 'Ruang Kepala Sekolah';
  }
  if (combined.includes('guru') || combined.includes('tata usaha') || combined.includes('tu')) {
    return 'Ruang Guru & Tata Usaha';
  }
  if (combined.includes('uks') || combined.includes('bk') || combined.includes('konseling')) {
    return 'Ruang UKS & BK';
  }
  if (
    combined.includes('ibadah') ||
    combined.includes('musholla') ||
    combined.includes('mushola') ||
    combined.includes('masjid')
  ) {
    return 'Ruang Ibadah / Musholla';
  }
  if (combined.includes('aula') || combined.includes('serbaguna') || combined.includes('rapat')) {
    return 'Aula / Ruang Serbaguna';
  }
  const clean = clampString(rawJenis || rawNama, 80);
  return clean.length >= 2 ? clean : 'Asrama / Rumah Dinas / Lainnya';
}

function normalizeKategoriAlat(rawKat: string, rawNama: string): string {
  const combined = `${rawKat} ${rawNama}`.toLowerCase();
  if (
    combined.includes('komputer') ||
    combined.includes('laptop') ||
    combined.includes('pc') ||
    combined.includes('tik') ||
    combined.includes('server') ||
    combined.includes('printer') ||
    combined.includes('chromebook')
  ) {
    return 'TIK & Komputer';
  }
  if (
    combined.includes('meja') ||
    combined.includes('kursi') ||
    combined.includes('lemari') ||
    combined.includes('mebel') ||
    combined.includes('papan tulis')
  ) {
    return 'Mebelair (Meja, Kursi, Lemari)';
  }
  if (
    combined.includes('praktik') ||
    combined.includes('bengkel') ||
    combined.includes('lab') ||
    combined.includes('kejuruan')
  ) {
    return 'Alat Praktik Lab / Bengkel Kejuruan';
  }
  if (combined.includes('slb') || combined.includes('braille') || combined.includes('terapi')) {
    return 'Alat Bantu Pembelajaran SLB';
  }
  if (combined.includes('buku') || combined.includes('media')) return 'Media Pembelajaran & Buku';
  if (
    combined.includes('proyektor') ||
    combined.includes('lcd') ||
    combined.includes('ac') ||
    combined.includes('elektronik') ||
    combined.includes('tv') ||
    combined.includes('sound')
  ) {
    return 'Elektronik, AC & Proyektor';
  }
  if (combined.includes('olahraga') || combined.includes('seni') || combined.includes('musik')) {
    return 'Sarana Olahraga & Seni';
  }
  const clean = clampString(rawKat, 80);
  return clean.length >= 2 ? clean : 'Peralatan Lainnya';
}

function normalizeJenisUsulan(raw: string, namaUsulan: string): JenisUsulan {
  const combined = `${raw} ${namaUsulan}`.toLowerCase();
  if (
    combined.includes('alat') ||
    combined.includes('komputer') ||
    combined.includes('laptop') ||
    combined.includes('mebel') ||
    combined.includes('meja') ||
    combined.includes('kursi') ||
    combined.includes('buku') ||
    combined.includes('proyektor')
  ) {
    if (!raw.toLowerCase().includes('gedung') && !raw.toLowerCase().includes('ruang')) {
      return 'Peralatan';
    }
  }
  if (raw.toLowerCase().includes('peralatan') || raw.toLowerCase().includes('alat')) {
    return 'Peralatan';
  }
  return 'Gedung / Ruang';
}

function normalizePrioritas(raw: string): PrioritasUsulan {
  const l = raw.toLowerCase();
  if (l.includes('mendesak') || l.includes('darurat') || l.includes('sangat')) return 'Mendesak';
  if (l.includes('tinggi') || l.includes('prioritas 1')) return 'Tinggi';
  return 'Sedang';
}

function normalizeStatusUsulan(raw: string): StatusUsulan {
  const l = raw.toLowerCase();
  if (l.includes('setuju') || l.includes('disetujui')) return 'Disetujui';
  if (l.includes('tolak') || l.includes('ditolak')) return 'Ditolak';
  if (l.includes('proses') || l.includes('verifikasi')) return 'Diproses Dinas';
  return 'Diusulkan';
}

function normalizeStatusEkskul(raw: string): StatusEkskul {
  const l = raw.toLowerCase();
  if (l.includes('tidak aktif') || l.includes('nonaktif') || l.includes('vacum') || l.includes('vakum')) {
    return 'Tidak Aktif';
  }
  return 'Aktif';
}

function normalizeKondisiEkskul(raw: string): KondisiSarprasEkskul {
  const l = raw.trim().toLowerCase();
  if (!l || l === '-') return '';
  if (l.includes('tidak ada') || l.includes('belum ada') || l.includes('kosong')) return 'Tidak Ada';
  if (l.includes('berat')) return 'Rusak Berat';
  if (l.includes('ringan') || l.includes('sedang')) return 'Rusak Ringan';
  if (l.includes('baik') || l.includes('layak')) return 'Baik';
  return '';
}

function normalizeTindakLanjut(raw: string): TindakLanjutEkskul {
  const l = raw.trim().toLowerCase();
  if (!l || l === '-') return '';
  if (l.includes('pengadaan') || l.includes('baru') || l.includes('beli')) return 'Pengadaan Baru';
  if (l.includes('perbaikan') || l.includes('rehab') || l.includes('servis')) return 'Perbaikan';
  if (l.includes('penambahan') || l.includes('tambah')) return 'Penambahan';
  if (l.includes('penggantian') || l.includes('ganti')) return 'Penggantian';
  return '';
}

// =============================================================================
// HEADER & SHEET DETECTION
// =============================================================================

function findHeaderRow(matrix: unknown[][]): { headerRowIdx: number; headers: string[] } {
  const limit = Math.min(matrix.length, 15);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < limit; i++) {
    const row = matrix[i] || [];
    const norm = row.map(normalizeHeader);
    let score = 0;
    for (const h of norm) {
      if (!h) continue;
      if (h === 'npsn' || h.includes('npsn')) score += 6;
      if (
        h.includes('nama_sekolah') ||
        h.includes('nisn') ||
        h.includes('nama_siswa') ||
        h.includes('jenis_ruang') ||
        h.includes('nama_gedung') ||
        h.includes('nama_alat') ||
        h.includes('nama_usulan') ||
        h.includes('nama_ekskul') ||
        h.includes('kegiatan_ekskul') ||
        h.includes('tindak_lanjut')
      ) {
        score += 4;
      }
      if (h.length >= 2 && h.length <= 40) score += 0.2;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  const headers = (matrix[bestIdx] || []).map(normalizeHeader);
  return { headerRowIdx: bestIdx, headers };
}

function detectSheetRole(sheetName: string, headers: string[]): DetectedSheetRole {
  const name = normalizeHeader(sheetName);
  const hSet = new Set(headers.filter(Boolean));
  const hasHeader = (...patterns: string[]) =>
    headers.some((h) => patterns.some((p) => h === p || h.includes(p)));

  // Abaikan sheet rekap turunan (bukan data mentah input)
  if (
    name.includes('siswa_rekap') ||
    name.includes('rekap_kab') ||
    name.includes('rekap_prov') ||
    name.includes('ringkasan') ||
    name.includes('dashboard')
  ) {
    return 'ignored';
  }

  // Deteksi berdasarkan nama tab terlebih dahulu
  if (name.includes('identitas') || name.includes('profil_sekolah') || name.includes('data_sekolah')) {
    return 'identitas';
  }
  if (name.includes('siswa_individu') || name.includes('data_siswa') || name.includes('individu_siswa') || name === 'siswa') {
    return 'siswa';
  }
  if (name.includes('gedung') || name.includes('ruang')) {
    return 'gedung';
  }
  if (name.includes('peralatan') || name.includes('inventaris') || name.includes('alat')) {
    return 'peralatan';
  }
  if (name.includes('usulan') || name.includes('proposal') || name.includes('kebutuhan')) {
    return 'usulan';
  }
  if (name.includes('ekskul') || name.includes('ekstrakurikuler')) {
    return 'ekskul';
  }

  // Fallback deteksi berdasarkan kolom header (berguna untuk file CSV/Excel 1 sheet)
  if (hasHeader('nisn') || (hasHeader('nama_siswa') && hasHeader('kelas'))) return 'siswa';
  if (hasHeader('nama_ekskul', 'kegiatan_ekskul', 'sarpras_tersedia', 'tindak_lanjut')) return 'ekskul';
  if (hasHeader('nama_usulan', 'jenis_usulan', 'estimasi_anggaran', 'alasan_kebutuhan')) return 'usulan';
  if (hasHeader('nama_alat', 'nama_peralatan', 'kategori_alat', 'tahun_perolehan')) return 'peralatan';
  if (hasHeader('jenis_ruang', 'nama_gedung', 'kode_gedung', 'luas_m2', 'tahun_bangun')) return 'gedung';
  if (
    hSet.has('npsn') &&
    hasHeader('nama_sekolah', 'kepala_sekolah', 'nama_kepsek', 'alamat', 'sumber_listrik', 'daya_listrik')
  ) {
    return 'identitas';
  }

  return 'ignored';
}

function pickCol(headers: string[], exactNames: string[], includesPatterns: string[] = []): number {
  for (const name of exactNames) {
    const idx = headers.indexOf(name);
    if (idx !== -1) return idx;
  }
  for (const pattern of includesPatterns) {
    const idx = headers.findIndex((h) => h.includes(pattern));
    if (idx !== -1) return idx;
  }
  return -1;
}

function getVal(row: unknown[], colIdx: number): unknown {
  if (colIdx < 0 || colIdx >= row.length) return '';
  return row[colIdx];
}

function buildDefaultSchoolFromNpsn(npsn: string, hintJenjang = '', hintKab = ''): SchoolFormInput {
  const master = MASTER_BY_NPSN.get(npsn);
  const statusSekolah = master?.statusSekolah ?? 'Negeri';
  return {
    npsn,
    namaSekolah: clampString(master?.namaSekolah || `Sekolah NPSN ${npsn}`, 160),
    jenjang: normalizeJenjang(hintJenjang, master),
    statusSekolah,
    kabupatenKota: normalizeKabupaten(hintKab, master),
    kecamatan: '',
    alamat: '',
    kodePos: '',
    namaKepalaSekolah: '',
    nipKepalaSekolah: '',
    teleponSekolah: '',
    emailSekolah: '',
    namaOperator: '',
    teleponOperator: '',
    akreditasi: 'B',
    kurikulum: 'Kurikulum Merdeka',
    sumberListrik: 'PLN',
    dayaListrikVa: 0,
    aksesInternet: 'Belum Ada',
    kecepatanInternetMbps: 0,
    penyediaInternet: '',
    sumberAir: 'PDAM',
    luasTanahM2: 0,
    statusTanah: statusSekolah === 'Negeri' ? 'Milik Pemda / Pemerintah' : 'Yayasan',
    statusPendataan: 'submitted',
    catatanVerifikasi: master
      ? 'Identitas dilengkapi otomatis berdasarkan NPSN dari Tabel Acuan Sultra.'
      : 'Sekolah terdeteksi dari sub-tab berdasarkan NPSN.',
  };
}

// =============================================================================
// MAIN EXCEL / CSV ANALYZER (NPSN AS PRIMARY KEY)
// =============================================================================

export async function analyzeExcelRekapFile(file: File): Promise<AnalyzedExcelResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });

  const detectedSheets: DetectedSheetInfo[] = [];
  const anomalies: string[] = [];

  const schoolsByNpsn = new Map<string, SchoolFormInput>();
  const nameSourceByNpsn = new Map<
    string,
    { source: 'excel' | 'master-filled' | 'master-normalized'; originalExcelName?: string }
  >();
  const studentsByNpsn: Record<string, StudentInput[]> = {};
  const buildingsByNpsn: Record<string, BuildingInput[]> = {};
  const equipmentByNpsn: Record<string, EquipmentInput[]> = {};
  const proposalsByNpsn: Record<string, ProposalInput[]> = {};
  const ekskulByNpsn: Record<string, ExtracurricularInput[]> = {};

  const ensureSchool = (npsn: string, hintJenjang = '', hintKab = '') => {
    if (!schoolsByNpsn.has(npsn)) {
      schoolsByNpsn.set(npsn, buildDefaultSchoolFromNpsn(npsn, hintJenjang, hintKab));
      const hasMaster = MASTER_BY_NPSN.has(npsn);
      nameSourceByNpsn.set(npsn, { source: hasMaster ? 'master-filled' : 'excel' });
    }
  };

  let invalidNpsnRows = 0;
  let blankNamesFilledByNpsn = 0;
  let subTabOnlySchoolsCount = 0;
  let dupStudentsSkipped = 0;
  let dupBuildingsSkipped = 0;
  let toiletFixedCount = 0;

  // Simpan sheet yang sudah diklasifikasi agar DB_IDENTITAS diproses paling awal
  const classifiedSheets: {
    sheetName: string;
    role: DetectedSheetRole;
    headers: string[];
    dataRows: unknown[][];
  }[] = [];

  for (const sheetName of workbook.SheetNames) {
    const ws = workbook.Sheets[sheetName];
    if (!ws) continue;
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: false,
    });
    if (matrix.length === 0) {
      detectedSheets.push({ sheetName, role: 'ignored', rowCount: 0 });
      continue;
    }

    const { headerRowIdx, headers } = findHeaderRow(matrix);
    const dataRows = matrix.slice(headerRowIdx + 1).filter((row) =>
      row.some((cell) => cellToString(cell) !== '')
    );
    const role = detectSheetRole(sheetName, headers);
    detectedSheets.push({ sheetName, role, rowCount: dataRows.length });

    if (role !== 'ignored' && dataRows.length > 0) {
      classifiedSheets.push({ sheetName, role, headers, dataRows });
    }
  }

  // Urutkan agar identitas selalu diproses dulu sebelum subkoleksi
  const roleOrder: Record<DetectedSheetRole, number> = {
    identitas: 0,
    siswa: 1,
    gedung: 2,
    peralatan: 3,
    usulan: 4,
    ekskul: 5,
    ignored: 9,
  };
  classifiedSheets.sort((a, b) => roleOrder[a.role] - roleOrder[b.role]);

  // ---------------------------------------------------------------------------
  // PARSE EACH CLASSIFIED SHEET
  // ---------------------------------------------------------------------------
  for (const sheet of classifiedSheets) {
    const { headers, dataRows, role } = sheet;
    const colNpsn = pickCol(headers, ['npsn', 'npsn_sekolah'], ['npsn']);
    if (colNpsn === -1) {
      anomalies.push(`Tab "${sheet.sheetName}" tidak memiliki kolom NPSN sehingga dilewati.`);
      continue;
    }

    if (role === 'identitas') {
      const colNama = pickCol(headers, ['nama_sekolah', 'sekolah'], ['nama_sekolah', 'satuan_pendidikan']);
      const colJenjang = pickCol(headers, ['jenjang', 'bentuk_pendidikan'], ['jenjang', 'bentuk']);
      const colStatus = pickCol(headers, ['status_sekolah', 'status'], ['status_sekolah']);
      const colKab = pickCol(headers, ['kabupaten_kota', 'kab_kota', 'kabupaten'], ['kabupaten', 'kab_kota', 'kota']);
      const colKec = pickCol(headers, ['kecamatan'], ['kecamatan']);
      const colAlamat = pickCol(headers, ['alamat', 'alamat_sekolah', 'alamat_jalan'], ['alamat']);
      const colKodePos = pickCol(headers, ['kode_pos', 'kodepos'], ['kode_pos']);
      const colKepsek = pickCol(headers, ['nama_kepala_sekolah', 'nama_kepsek', 'kepala_sekolah'], ['kepsek', 'kepala_sekolah']);
      const colNip = pickCol(headers, ['nip_kepala_sekolah', 'nip_kepsek', 'nip'], ['nip']);
      const colTelp = pickCol(headers, ['telepon_sekolah', 'telp_sekolah', 'telepon'], ['telp_sekolah', 'telepon_sekolah']);
      const colEmail = pickCol(headers, ['email_sekolah', 'email'], ['email']);
      const colOp = pickCol(headers, ['nama_operator', 'operator'], ['nama_operator', 'operator']);
      const colTelpOp = pickCol(
        headers,
        ['telepon_operator', 'no_hp_operator', 'hp_operator', 'no_wa_operator', 'no_hp'],
        ['hp_operator', 'wa_operator', 'telepon_operator', 'no_hp', 'kontak']
      );
      const colAkred = pickCol(headers, ['akreditasi'], ['akreditasi']);
      const colKurik = pickCol(headers, ['kurikulum'], ['kurikulum']);
      const colListrik = pickCol(headers, ['sumber_listrik', 'listrik'], ['sumber_listrik', 'listrik']);
      const colDaya = pickCol(headers, ['daya_listrik_va', 'daya_listrik', 'daya'], ['daya_listrik', 'daya']);
      const colInternet = pickCol(headers, ['akses_internet', 'jenis_internet', 'internet'], ['akses_internet', 'jenis_internet']);
      const colSpeed = pickCol(headers, ['kecepatan_internet_mbps', 'kecepatan_internet', 'kecepatan_mbps'], ['kecepatan', 'mbps']);
      const colProvider = pickCol(headers, ['penyedia_internet', 'provider_internet', 'provider'], ['penyedia', 'provider']);
      const colAir = pickCol(headers, ['sumber_air', 'air'], ['sumber_air']);
      const colLuas = pickCol(headers, ['luas_tanah_m2', 'luas_tanah'], ['luas_tanah']);
      const colTanah = pickCol(headers, ['status_tanah', 'kepemilikan_tanah'], ['status_tanah']);
      const colSkPend = pickCol(headers, ['sk_pendirian', 'no_sk_pendirian'], ['sk_pendirian']);
      const colTglSk = pickCol(headers, ['tgl_sk_pendirian', 'tanggal_sk_pendirian'], ['tgl_sk']);
      const colSkOps = pickCol(headers, ['sk_izin_operasional', 'sk_operasional'], ['izin_operasional']);
      const colBosp = pickCol(headers, ['status_bosp', 'bosp'], ['bosp']);
      const colCatatan = pickCol(headers, ['catatan_verifikasi', 'catatan', 'keterangan'], ['catatan']);

      for (const row of dataRows) {
        const npsn = normalizeNpsn(getVal(row, colNpsn));
        if (!npsn) {
          invalidNpsnRows += 1;
          continue;
        }

        const master = MASTER_BY_NPSN.get(npsn);
        const rawNama = cellToString(getVal(row, colNama));
        let finalNama = rawNama;
        let nameSrc: 'excel' | 'master-filled' | 'master-normalized' = 'excel';

        if (!rawNama || rawNama.length < 3 || rawNama === '-') {
          finalNama = master?.namaSekolah || `Sekolah NPSN ${npsn}`;
          nameSrc = 'master-filled';
          blankNamesFilledByNpsn += 1;
        } else if (master && master.namaSekolah.toLowerCase() !== rawNama.toLowerCase()) {
          // Simpan nama dari tabel acuan jika nama Excel berbeda, atau tetap tampilkan nama resmi Sultra berbasis NPSN
          finalNama = master.namaSekolah;
          nameSrc = 'master-normalized';
        }

        const jenjang = normalizeJenjang(cellToString(getVal(row, colJenjang)), master);
        const statusSekolah = normalizeStatusSekolah(cellToString(getVal(row, colStatus)), master);
        const kabupatenKota = normalizeKabupaten(cellToString(getVal(row, colKab)), master);
        const penyediaInternet = clampString(cellToString(getVal(row, colProvider)), 80);

        const noteParts: string[] = [];
        const skPend = cellToString(getVal(row, colSkPend));
        const tglSk = cellToString(getVal(row, colTglSk));
        const skOps = cellToString(getVal(row, colSkOps));
        const bosp = cellToString(getVal(row, colBosp));
        const cat = cellToString(getVal(row, colCatatan));
        if (skPend && skPend !== '-') noteParts.push(`SK Pendirian: ${skPend}${tglSk ? ` (${tglSk})` : ''}`);
        if (skOps && skOps !== '-') noteParts.push(`SK Izin Ops: ${skOps}`);
        if (bosp && bosp !== '-') noteParts.push(`BOSP: ${bosp}`);
        if (cat && cat !== '-') noteParts.push(cat);

        const existing = schoolsByNpsn.get(npsn);
        const nextSchool: SchoolFormInput = {
          npsn,
          namaSekolah: clampString(finalNama, 160),
          jenjang,
          statusSekolah,
          kabupatenKota,
          kecamatan: clampString(cellToString(getVal(row, colKec)) || existing?.kecamatan || '', 80),
          alamat: clampString(cellToString(getVal(row, colAlamat)) || existing?.alamat || '', 300),
          kodePos: clampString(cellToString(getVal(row, colKodePos)) || existing?.kodePos || '', 10),
          namaKepalaSekolah: clampString(
            cellToString(getVal(row, colKepsek)) || existing?.namaKepalaSekolah || '',
            120
          ),
          nipKepalaSekolah: clampString(
            cellToString(getVal(row, colNip)) || existing?.nipKepalaSekolah || '',
            30
          ),
          teleponSekolah: clampString(
            cellToString(getVal(row, colTelp)) || existing?.teleponSekolah || '',
            30
          ),
          emailSekolah: clampString(
            cellToString(getVal(row, colEmail)) || existing?.emailSekolah || '',
            150
          ),
          namaOperator: clampString(
            cellToString(getVal(row, colOp)) || existing?.namaOperator || '',
            120
          ),
          teleponOperator: clampString(
            cellToString(getVal(row, colTelpOp)) || existing?.teleponOperator || '',
            30
          ),
          akreditasi: normalizeAkreditasi(cellToString(getVal(row, colAkred))),
          kurikulum: normalizeKurikulum(cellToString(getVal(row, colKurik))),
          sumberListrik: normalizeSumberListrik(cellToString(getVal(row, colListrik))),
          dayaListrikVa: clampNumber(
            parseFlexibleNumber(getVal(row, colDaya), existing?.dayaListrikVa ?? 0),
            0,
            1000000
          ),
          aksesInternet: normalizeAksesInternet(
            cellToString(getVal(row, colInternet)),
            penyediaInternet
          ),
          kecepatanInternetMbps: clampNumber(
            parseFlexibleNumber(getVal(row, colSpeed), existing?.kecepatanInternetMbps ?? 0),
            0,
            10000
          ),
          penyediaInternet: penyediaInternet || existing?.penyediaInternet || '',
          sumberAir: normalizeSumberAir(cellToString(getVal(row, colAir))),
          luasTanahM2: clampNumber(
            parseFlexibleNumber(getVal(row, colLuas), existing?.luasTanahM2 ?? 0),
            0,
            5000000
          ),
          statusTanah: clampString(
            cellToString(getVal(row, colTanah)) ||
              (statusSekolah === 'Negeri' ? 'Milik Pemda / Pemerintah' : 'Yayasan'),
            100
          ),
          statusPendataan: 'submitted',
          catatanVerifikasi: clampString(
            noteParts.join(' | ') || existing?.catatanVerifikasi || '',
            500
          ),
        };

        schoolsByNpsn.set(npsn, nextSchool);
        nameSourceByNpsn.set(npsn, {
          source: nameSrc,
          originalExcelName: rawNama || undefined,
        });
      }
    } else if (role === 'siswa') {
      const colJenjang = pickCol(headers, ['jenjang'], ['jenjang']);
      const colNisn = pickCol(headers, ['nisn'], ['nisn']);
      const colNama = pickCol(headers, ['nama_siswa', 'nama', 'nama_lengkap'], ['nama_siswa', 'nama']);
      const colTgl = pickCol(headers, ['tanggal_lahir', 'tgl_lahir'], ['lahir']);
      const colJk = pickCol(headers, ['jenis_kelamin', 'jk', 'kelamin'], ['kelamin', 'gender']);
      const colKelas = pickCol(headers, ['kelas', 'rombel', 'tingkat'], ['kelas', 'rombel']);
      const colEkonomi = pickCol(
        headers,
        ['status_keluarga', 'status_ekonomi', 'ekonomi'],
        ['keluarga', 'ekonomi']
      );
      const colBantuan = pickCol(
        headers,
        ['status_bantuan_pip_kip_tidak', 'status_bantuan', 'bantuan', 'pip_kip'],
        ['bantuan', 'kip', 'pip']
      );

      const seenPerSchool = new Map<string, Set<string>>();
      let rowIdx = 0;

      for (const row of dataRows) {
        rowIdx += 1;
        const npsn = normalizeNpsn(getVal(row, colNpsn));
        if (!npsn) {
          invalidNpsnRows += 1;
          continue;
        }
        if (!schoolsByNpsn.has(npsn)) {
          ensureSchool(npsn, cellToString(getVal(row, colJenjang)));
          subTabOnlySchoolsCount += 1;
        }

        let rawNisn = cellToString(getVal(row, colNisn));
        let rawNama = cellToString(getVal(row, colNama));

        // Tangani NISN yang tergabung dengan nama seperti "0098072663 ANIH"
        if (rawNisn && !rawNama && /^\d{8,12}\s+.+/.test(rawNisn)) {
          const parts = rawNisn.match(/^(\d{8,12})\s+(.+)$/);
          if (parts) {
            rawNisn = parts[1];
            rawNama = parts[2].trim();
          }
        }

        const cleanNisn =
          clampString(rawNisn.replace(/\.0+$/, '').replace(/[^0-9A-Za-z-]/g, ''), 20) ||
          `NONISN-${rowIdx}`;
        const cleanNama = clampString(rawNama, 140);
        if (cleanNama.length < 2) continue;

        const tanggalLahir = parseDateValue(getVal(row, colTgl));
        const kelas = clampString(cellToString(getVal(row, colKelas)) || 'X', 60) || 'X';

        const seen = seenPerSchool.get(npsn) || new Set<string>();
        const keyNisn = `N:${cleanNisn.toLowerCase()}`;
        const keyName = `S:${cleanNama.toLowerCase().replace(/\s+/g, '')}|${tanggalLahir}`;
        if ((cleanNisn && !cleanNisn.startsWith('NONISN-') && seen.has(keyNisn)) || seen.has(keyName)) {
          dupStudentsSkipped += 1;
          continue;
        }
        seen.add(keyNisn);
        seen.add(keyName);
        seenPerSchool.set(npsn, seen);

        if (!studentsByNpsn[npsn]) studentsByNpsn[npsn] = [];
        studentsByNpsn[npsn].push({
          nisn: cleanNisn,
          nama: cleanNama,
          jenisKelamin: normalizeJenisKelamin(cellToString(getVal(row, colJk))),
          tanggalLahir,
          kelas,
          statusEkonomi: normalizeStatusEkonomi(cellToString(getVal(row, colEkonomi))),
          statusBantuan: normalizeStatusBantuan(cellToString(getVal(row, colBantuan))),
        });
      }
    } else if (role === 'gedung') {
      const colKode = pickCol(headers, ['kode_gedung', 'kode'], ['kode']);
      const colNama = pickCol(
        headers,
        ['nama_gedung', 'nama_ruang', 'jenis_ruang', 'ruang'],
        ['nama_gedung', 'nama_ruang', 'jenis_ruang']
      );
      const colJenis = pickCol(headers, ['jenis_ruang', 'kategori_ruang', 'jenis'], ['jenis_ruang', 'kategori']);
      const colJumlah = pickCol(headers, ['jumlah_unit', 'jumlah', 'total_unit', 'qty'], ['jumlah_unit']);
      const colBaik = pickCol(headers, ['jumlah_baik', 'kondisi_baik', 'baik'], ['baik']);
      const colRingan = pickCol(
        headers,
        ['jumlah_rusak_ringan', 'rusak_ringan', 'rr'],
        ['rusak_ringan']
      );
      const colBerat = pickCol(
        headers,
        ['jumlah_rusak_berat', 'rusak_berat', 'rb'],
        ['rusak_berat']
      );
      const colKondisi = pickCol(headers, ['kondisi', 'kondisi_bangunan'], ['kondisi']);
      const colLuas = pickCol(headers, ['luas_m2', 'luas'], ['luas']);
      const colTahun = pickCol(headers, ['tahun_bangun', 'tahun'], ['tahun']);
      const colKet = pickCol(headers, ['keterangan', 'catatan'], ['keterangan', 'catatan']);

      const seenPerSchool = new Map<string, Set<string>>();

      for (const row of dataRows) {
        const npsn = normalizeNpsn(getVal(row, colNpsn));
        if (!npsn) {
          invalidNpsnRows += 1;
          continue;
        }
        if (!schoolsByNpsn.has(npsn)) {
          ensureSchool(npsn);
          subTabOnlySchoolsCount += 1;
        }

        const rawNama = cellToString(getVal(row, colNama)) || cellToString(getVal(row, colJenis));
        const rawJenis = cellToString(getVal(row, colJenis)) || rawNama;
        if (rawNama.length < 2) continue;

        const jenisRuang = normalizeJenisRuang(rawJenis, rawNama);
        if (
          rawNama.toLowerCase().includes('toilet') &&
          rawJenis.toLowerCase().includes('guru') &&
          jenisRuang === 'Toilet / Sanitasi Siswa & Guru'
        ) {
          toiletFixedCount += 1;
        }

        const kodeGedung = clampString(cellToString(getVal(row, colKode)), 40);
        const luasM2 = clampNumber(parseFlexibleNumber(getVal(row, colLuas), 0), 0, 100000);
        const rawYear = parseFlexibleNumber(getVal(row, colTahun), 2015);
        const tahunBangun = clampNumber(rawYear >= 1945 ? rawYear : 2015, 1945, 2035);
        const keterangan = clampString(cellToString(getVal(row, colKet)), 400);

        const pushBuilding = (kondisi: KondisiSarpras, unitCount: number) => {
          if (unitCount <= 0) return;
          const seen = seenPerSchool.get(npsn) || new Set<string>();
          const dedupKey = `${rawNama.toLowerCase().replace(/\s+/g, '')}|${jenisRuang.toLowerCase()}|${kondisi.toLowerCase()}`;
          if (seen.has(dedupKey)) {
            dupBuildingsSkipped += 1;
            return;
          }
          seen.add(dedupKey);
          seenPerSchool.set(npsn, seen);

          if (!buildingsByNpsn[npsn]) buildingsByNpsn[npsn] = [];
          buildingsByNpsn[npsn].push({
            kodeGedung,
            namaGedung: clampString(rawNama, 120),
            jenisRuang,
            jumlahUnit: clampNumber(unitCount, 1, 500),
            luasM2,
            tahunBangun,
            kondisi,
            keterangan,
          });
        };

        // Format lebar (kolom Baik, Rusak Ringan, Rusak Berat terpisah)
        const hasSplitCols = colBaik !== -1 || colRingan !== -1 || colBerat !== -1;
        if (hasSplitCols && colKondisi === -1) {
          const nBaik = Math.max(0, Math.round(parseFlexibleNumber(getVal(row, colBaik), 0)));
          const nRingan = Math.max(0, Math.round(parseFlexibleNumber(getVal(row, colRingan), 0)));
          const nBerat = Math.max(0, Math.round(parseFlexibleNumber(getVal(row, colBerat), 0)));
          if (nBaik > 0) pushBuilding('Baik', nBaik);
          if (nRingan > 0) pushBuilding('Rusak Ringan', nRingan);
          if (nBerat > 0) pushBuilding('Rusak Berat', nBerat);
        } else {
          const kondisi = normalizeKondisiSarpras(cellToString(getVal(row, colKondisi)));
          const unit = Math.max(1, Math.round(parseFlexibleNumber(getVal(row, colJumlah), 1)));
          pushBuilding(kondisi, unit);
        }
      }
    } else if (role === 'peralatan') {
      const colLokasi = pickCol(
        headers,
        ['nama_gedung', 'lokasi_gedung', 'lokasi_ruang', 'ruang', 'lokasi'],
        ['lokasi', 'gedung', 'ruang']
      );
      const colNama = pickCol(
        headers,
        ['nama_alat', 'nama_peralatan', 'peralatan', 'item'],
        ['nama_alat', 'nama_peralatan', 'peralatan']
      );
      const colKat = pickCol(headers, ['kategori_alat', 'kategori', 'jenis_alat'], ['kategori', 'jenis_alat']);
      const colBaik = pickCol(headers, ['jumlah_baik', 'baik'], ['baik']);
      const colRingan = pickCol(headers, ['jumlah_rusak_ringan', 'rusak_ringan'], ['rusak_ringan']);
      const colBerat = pickCol(headers, ['jumlah_rusak_berat', 'rusak_berat'], ['rusak_berat']);
      const colJumlah = pickCol(headers, ['jumlah', 'total', 'qty'], ['jumlah']);
      const colKondisi = pickCol(headers, ['kondisi', 'kondisi_dominan'], ['kondisi']);
      const colTahun = pickCol(headers, ['tahun_perolehan', 'tahun'], ['tahun']);
      const colDana = pickCol(headers, ['sumber_dana', 'dana'], ['sumber_dana', 'dana']);
      const colKet = pickCol(headers, ['keterangan', 'catatan'], ['keterangan', 'catatan']);

      for (const row of dataRows) {
        const npsn = normalizeNpsn(getVal(row, colNpsn));
        if (!npsn) {
          invalidNpsnRows += 1;
          continue;
        }
        if (!schoolsByNpsn.has(npsn)) {
          ensureSchool(npsn);
          subTabOnlySchoolsCount += 1;
        }

        const namaAlat = clampString(cellToString(getVal(row, colNama)), 140);
        if (namaAlat.length < 2) continue;

        const namaGedung = clampString(
          cellToString(getVal(row, colLokasi)) || 'Umum / Seluruh Sekolah',
          120
        );
        const kategoriAlat = normalizeKategoriAlat(cellToString(getVal(row, colKat)), namaAlat);

        let baik = clampNumber(parseFlexibleNumber(getVal(row, colBaik), 0), 0, 100000);
        let ringan = clampNumber(parseFlexibleNumber(getVal(row, colRingan), 0), 0, 100000);
        let berat = clampNumber(parseFlexibleNumber(getVal(row, colBerat), 0), 0, 100000);

        if (baik === 0 && ringan === 0 && berat === 0) {
          const total = clampNumber(parseFlexibleNumber(getVal(row, colJumlah), 1), 1, 100000);
          const kond = normalizeKondisiSarpras(cellToString(getVal(row, colKondisi)));
          if (kond === 'Rusak Berat') berat = total;
          else if (kond === 'Rusak Ringan') ringan = total;
          else baik = total;
        }

        const rawYear = parseFlexibleNumber(getVal(row, colTahun), 2023);
        const tahunPerolehan = clampNumber(rawYear >= 1970 ? rawYear : 2023, 1970, 2035);

        if (!equipmentByNpsn[npsn]) equipmentByNpsn[npsn] = [];
        equipmentByNpsn[npsn].push({
          buildingId: '',
          namaGedung,
          namaAlat,
          kategoriAlat,
          jumlahBaik: baik,
          jumlahRusakRingan: ringan,
          jumlahRusakBerat: berat,
          tahunPerolehan,
          sumberDana: clampString(cellToString(getVal(row, colDana)) || 'BOS Reguler / Kinerja', 60),
          keterangan: clampString(cellToString(getVal(row, colKet)), 400),
        });
      }
    } else if (role === 'usulan') {
      const colJenis = pickCol(headers, ['jenis_usulan', 'kategori_usulan', 'jenis'], ['jenis_usulan', 'kategori']);
      const colNama = pickCol(
        headers,
        ['nama_usulan', 'uraian_kebutuhan', 'usulan', 'kebutuhan', 'uraian'],
        ['nama_usulan', 'uraian', 'usulan', 'kebutuhan']
      );
      const colPengadaan = pickCol(
        headers,
        ['jenis_pengadaan', 'pengadaan', 'tindakan'],
        ['pengadaan']
      );
      const colJumlah = pickCol(headers, ['jumlah', 'volume', 'qty'], ['jumlah', 'volume']);
      const colSatuan = pickCol(headers, ['satuan'], ['satuan']);
      const colPrioritas = pickCol(headers, ['prioritas', 'urgensi'], ['prioritas', 'urgensi']);
      const colAnggaran = pickCol(
        headers,
        ['estimasi_anggaran', 'anggaran', 'perkiraan_biaya', 'biaya'],
        ['anggaran', 'biaya', 'estimasi']
      );
      const colAlasan = pickCol(
        headers,
        ['alasan_kebutuhan', 'alasan', 'keterangan', 'justifikasi'],
        ['alasan', 'justifikasi', 'keterangan']
      );
      const colStatus = pickCol(headers, ['status_usulan', 'status'], ['status']);
      const colCatatan = pickCol(headers, ['catatan_dinas', 'catatan'], ['catatan_dinas']);

      for (const row of dataRows) {
        const npsn = normalizeNpsn(getVal(row, colNpsn));
        if (!npsn) {
          invalidNpsnRows += 1;
          continue;
        }
        if (!schoolsByNpsn.has(npsn)) {
          ensureSchool(npsn);
          subTabOnlySchoolsCount += 1;
        }

        const rawNama = clampString(cellToString(getVal(row, colNama)), 160);
        if (rawNama.length < 3) continue;

        const jenisUsulan = normalizeJenisUsulan(cellToString(getVal(row, colJenis)), rawNama);
        const defaultPengadaan =
          jenisUsulan === 'Peralatan'
            ? 'Pengadaan Peralatan TIK / Komputer'
            : 'Pembangunan Ruang Kelas Baru (RKB)';
        const rawPengadaan = clampString(cellToString(getVal(row, colPengadaan)), 80);
        const rawAlasan = clampString(cellToString(getVal(row, colAlasan)), 600);

        if (!proposalsByNpsn[npsn]) proposalsByNpsn[npsn] = [];
        proposalsByNpsn[npsn].push({
          jenisUsulan,
          namaUsulan: rawNama,
          jenisPengadaan: rawPengadaan.length >= 2 ? rawPengadaan : defaultPengadaan,
          jumlah: clampNumber(parseFlexibleNumber(getVal(row, colJumlah), 1), 1, 100000),
          satuan: clampString(
            cellToString(getVal(row, colSatuan)) || (jenisUsulan === 'Peralatan' ? 'Unit' : 'Ruang'),
            30
          ),
          prioritas: normalizePrioritas(cellToString(getVal(row, colPrioritas))),
          estimasiAnggaran: clampNumber(
            parseFlexibleNumber(getVal(row, colAnggaran), 0),
            0,
            100000000000
          ),
          alasanKebutuhan:
            rawAlasan.length >= 3 ? rawAlasan : 'Kebutuhan peningkatan sarana dan prasarana sekolah.',
          statusUsulan: normalizeStatusUsulan(cellToString(getVal(row, colStatus))),
          catatanDinas: clampString(cellToString(getVal(row, colCatatan)), 400),
        });
      }
    } else if (role === 'ekskul') {
      const colNama = pickCol(
        headers,
        ['nama_ekskul', 'kegiatan_ekskul', 'ekstrakurikuler', 'nama_kegiatan'],
        ['ekskul', 'ekstrakurikuler', 'kegiatan']
      );
      const colKat = pickCol(headers, ['kategori', 'bidang'], ['kategori', 'bidang']);
      const colPembina = pickCol(headers, ['pembina', 'nama_pembina'], ['pembina']);
      const colL = pickCol(headers, ['jumlah_peserta_l', 'peserta_l', 'laki_laki', 'jml_l'], ['peserta_l', 'laki']);
      const colP = pickCol(headers, ['jumlah_peserta_p', 'peserta_p', 'perempuan', 'jml_p'], ['peserta_p', 'perempuan']);
      const colTotalPeserta = pickCol(headers, ['jumlah_peserta', 'total_peserta', 'peserta'], ['peserta']);
      const colJadwal = pickCol(headers, ['jadwal_latihan', 'jadwal'], ['jadwal']);
      const colStatus = pickCol(headers, ['status_aktif', 'status'], ['status']);
      const colPrestasi = pickCol(headers, ['prestasi_terakhir', 'prestasi'], ['prestasi']);
      const colSarpras = pickCol(headers, ['sarpras_tersedia', 'sarpras'], ['sarpras_tersedia', 'sarpras']);
      const colJmlAda = pickCol(headers, ['jumlah_ada', 'jml_ada'], ['jml_ada', 'jumlah_ada']);
      const colKondisi = pickCol(headers, ['kondisi_sarpras', 'kondisi'], ['kondisi']);
      const colKebutuhan = pickCol(
        headers,
        ['kebutuhan_belum_terpenuhi', 'kebutuhan'],
        ['belum_terpenuhi', 'kebutuhan']
      );
      const colJmlButuh = pickCol(headers, ['jumlah_butuh', 'jml_butuh'], ['jml_butuh', 'jumlah_butuh']);
      const colTl = pickCol(headers, ['tindak_lanjut', 'tl'], ['tindak_lanjut']);

      for (const row of dataRows) {
        const npsn = normalizeNpsn(getVal(row, colNpsn));
        if (!npsn) {
          invalidNpsnRows += 1;
          continue;
        }
        if (!schoolsByNpsn.has(npsn)) {
          ensureSchool(npsn);
          subTabOnlySchoolsCount += 1;
        }

        const namaEkskul = clampString(cellToString(getVal(row, colNama)), 120);
        if (namaEkskul.length < 2) continue;

        let pesertaL = clampNumber(parseFlexibleNumber(getVal(row, colL), 0), 0, 5000);
        let pesertaP = clampNumber(parseFlexibleNumber(getVal(row, colP), 0), 0, 5000);
        if (pesertaL === 0 && pesertaP === 0 && colTotalPeserta !== -1) {
          const tot = clampNumber(parseFlexibleNumber(getVal(row, colTotalPeserta), 0), 0, 10000);
          pesertaL = Math.ceil(tot / 2);
          pesertaP = Math.floor(tot / 2);
        }

        const rawKat = clampString(cellToString(getVal(row, colKat)), 80);

        if (!ekskulByNpsn[npsn]) ekskulByNpsn[npsn] = [];
        ekskulByNpsn[npsn].push({
          namaEkskul,
          kategori: rawKat.length >= 2 ? rawKat : 'Kepramukaan & Kepemimpinan',
          pembina: clampString(cellToString(getVal(row, colPembina)), 120),
          jumlahPesertaL: pesertaL,
          jumlahPesertaP: pesertaP,
          jadwalLatihan: clampString(cellToString(getVal(row, colJadwal)), 120),
          statusAktif: normalizeStatusEkskul(cellToString(getVal(row, colStatus))),
          prestasiTerakhir: clampString(cellToString(getVal(row, colPrestasi)), 300),
          sarprasTersedia: clampString(cellToString(getVal(row, colSarpras)), 200),
          jumlahAda: clampNumber(parseFlexibleNumber(getVal(row, colJmlAda), 0), 0, 100000),
          kondisiSarpras: normalizeKondisiEkskul(cellToString(getVal(row, colKondisi))),
          kebutuhanBelumTerpenuhi: clampString(cellToString(getVal(row, colKebutuhan)), 200),
          jumlahButuh: clampNumber(parseFlexibleNumber(getVal(row, colJmlButuh), 0), 0, 100000),
          tindakLanjut: normalizeTindakLanjut(cellToString(getVal(row, colTl))),
        });
      }
    }
  }

  // Susun ringkasan & preview per sekolah berdasarkan NPSN
  const schools = Array.from(schoolsByNpsn.values()).sort((a, b) =>
    a.kabupatenKota.localeCompare(b.kabupatenKota, 'id') ||
    a.namaSekolah.localeCompare(b.namaSekolah, 'id')
  );

  let totalStudents = 0;
  let totalBuildingRecords = 0;
  let totalBuildingUnits = 0;
  let totalEquipment = 0;
  let totalProposals = 0;
  let totalEkskul = 0;
  let matchedMasterCount = 0;

  const schoolPreviews: AnalyzedSchoolPreview[] = schools.map((s) => {
    const sts = studentsByNpsn[s.npsn] || [];
    const blds = buildingsByNpsn[s.npsn] || [];
    const eqs = equipmentByNpsn[s.npsn] || [];
    const props = proposalsByNpsn[s.npsn] || [];
    const eks = ekskulByNpsn[s.npsn] || [];
    const bUnits = blds.reduce((acc, b) => acc + b.jumlahUnit, 0);
    const matchedMaster = MASTER_BY_NPSN.has(s.npsn);
    if (matchedMaster) matchedMasterCount += 1;

    totalStudents += sts.length;
    totalBuildingRecords += blds.length;
    totalBuildingUnits += bUnits;
    totalEquipment += eqs.length;
    totalProposals += props.length;
    totalEkskul += eks.length;

    const srcInfo = nameSourceByNpsn.get(s.npsn);
    return {
      npsn: s.npsn,
      namaSekolah: s.namaSekolah,
      jenjang: s.jenjang,
      kabupatenKota: s.kabupatenKota,
      matchedMaster,
      nameSource: srcInfo?.source ?? 'excel',
      originalExcelName: srcInfo?.originalExcelName,
      studentsCount: sts.length,
      buildingUnits: bUnits,
      equipmentCount: eqs.length,
      proposalsCount: props.length,
      ekskulCount: eks.length,
    };
  });

  // Catatan hasil analisis berbasis NPSN
  anomalies.unshift(
    `${matchedMasterCount} dari ${schools.length} sekolah dicocokkan langsung berdasarkan NPSN dengan Tabel Acuan Resmi Sultra (595 sekolah).`
  );
  if (blankNamesFilledByNpsn > 0) {
    anomalies.push(
      `${blankNamesFilledByNpsn} baris dengan nama sekolah kosong dilengkapi otomatis dari NPSN.`
    );
  }
  if (subTabOnlySchoolsCount > 0) {
    anomalies.push(
      `${subTabOnlySchoolsCount} sekolah hanya muncul di sub-tab (Siswa/Gedung/Alat/Usulan/Ekskul) dan dilengkapi identitas resminya lewat NPSN.`
    );
  }
  if (dupStudentsSkipped > 0) {
    anomalies.push(`${dupStudentsSkipped} baris siswa duplikat (NISN/Nama sama) dibersihkan otomatis.`);
  }
  if (dupBuildingsSkipped > 0) {
    anomalies.push(`${dupBuildingsSkipped} baris ruang/gedung duplikat dibersihkan otomatis.`);
  }
  if (toiletFixedCount > 0) {
    anomalies.push(
      `${toiletFixedCount} baris Toilet Guru dikoreksi kategorinya ke Toilet / Sanitasi Siswa & Guru.`
    );
  }
  if (invalidNpsnRows > 0) {
    anomalies.push(`${invalidNpsnRows} baris tanpa NPSN valid (8–12 digit) dilewati.`);
  }

  if (schools.length === 0) {
    throw new Error(
      'Tidak ditemukan baris dengan NPSN valid (8–12 digit) pada file ini. Pastikan sheet memiliki kolom "NPSN".'
    );
  }

  const bundle: RekapMasterSultraBundle = {
    sourceTitle: `${file.name} (Analisis NPSN · ${schools.length} Sekolah)`,
    schools,
    studentsByNpsn,
    buildingsByNpsn,
    equipmentByNpsn,
    proposalsByNpsn,
    ekskulByNpsn,
    summary: {
      totalSchools: schools.length,
      totalStudents,
      totalBuildingRecords,
      totalBuildingUnits,
      totalEquipment,
      totalProposals,
      totalEkskul,
      cleanedAnomalies: anomalies,
    },
  };

  return {
    fileName: file.name,
    bundle,
    detectedSheets,
    schoolPreviews,
  };
}
