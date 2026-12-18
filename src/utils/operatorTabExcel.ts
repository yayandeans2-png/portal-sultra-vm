import * as XLSX from 'xlsx';
import {
  DEFAULT_GEDUNG_RUANG_LIST,
  EkstrakurikulerRow,
  GedungRuangRow,
  generateRowId,
  getSumberTabelPeralatanByJenjang,
  IdentitasSekolahData,
  Jenjang,
  KONDISI_EKSKUL_OPTIONS,
  KondisiEkskul,
  LayananInternet,
  normalizeKabupatenResmi,
  PartisipasiBosp,
  PeralatanRow,
  PRIORITAS_KEBUTUHAN_OPTIONS,
  PrioritasKebutuhan,
  StatusSekolah,
  TINDAK_LANJUT_OPTIONS,
  TindakLanjutEkskul,
  UsulanKebutuhanRow,
} from '../types/portal';
import { exportRowsToExcel } from '../services/portalDataService';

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

function cellInt(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) {
    return Math.max(0, Math.round(v));
  }
  const cleaned = cellStr(v).replace(/[^\d-]/g, '');
  if (!cleaned) return fallback;
  const n = Number.parseInt(cleaned, 10);
  return Number.isFinite(n) ? Math.max(0, n) : fallback;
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
    if (p && p.y >= 1900 && p.y <= 2100) {
      return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
    }
  }
  const raw = cellStr(v);
  if (!raw) return '';
  const iso = raw.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  const dmy = raw.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  return raw;
}

async function readSheetMatrix(file: File, preferredKeyword?: string): Promise<unknown[][]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  const sheetName =
    (preferredKeyword
      ? wb.SheetNames.find((n) => n.toLowerCase().includes(preferredKeyword.toLowerCase()))
      : undefined) || wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  if (!ws) throw new Error('Sheet tidak ditemukan pada file Excel/CSV.');
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    defval: '',
    blankrows: false,
  });
  if (matrix.length < 2) {
    throw new Error('File kosong atau hanya berisi header tanpa data.');
  }
  return matrix;
}

function findHeaderRow(matrix: unknown[][], keywords: string[]): number {
  let bestIdx = 0;
  let bestScore = -1;
  for (let i = 0; i < Math.min(matrix.length, 10); i++) {
    const row = (matrix[i] || []).map(normCol);
    let score = 0;
    for (const kw of keywords) {
      if (row.some((c) => c.includes(kw))) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function findCol(headers: string[], exact: string[], includes: string[]): number {
  for (const e of exact) {
    const idx = headers.indexOf(e);
    if (idx !== -1) return idx;
  }
  for (const inc of includes) {
    const idx = headers.findIndex((h) => h.includes(inc));
    if (idx !== -1) return idx;
  }
  return -1;
}

// =============================================================================
// TAB 1 — IDENTITAS SEKOLAH (TEMPLATE & IMPORT)
// =============================================================================

const IDENTITAS_FIELDS: { label: string; key: keyof IdentitasSekolahData }[] = [
  { label: 'Nama Sekolah', key: 'namaSekolah' },
  { label: 'Status Sekolah (Negeri / Swasta)', key: 'statusSekolah' },
  { label: 'Status Kepemilikan', key: 'statusKepemilikan' },
  { label: 'Kabupaten / Kota', key: 'kabupatenKota' },
  { label: 'Nama Kepala Sekolah', key: 'namaKepalaSekolah' },
  { label: 'Nomor SK Pendirian', key: 'skPendirian' },
  { label: 'Tanggal SK Pendirian (YYYY-MM-DD)', key: 'tglSkPendirian' },
  { label: 'Nomor SK Izin Operasional', key: 'skIzinOperasional' },
  { label: 'Tanggal SK Izin Operasional (YYYY-MM-DD)', key: 'tglSkIzinOperasional' },
  { label: 'Sumber Listrik', key: 'sumberListrik' },
  { label: 'Daya Listrik (Watt)', key: 'dayaListrikWatt' },
  { label: 'Layanan Internet (Ada / Tidak Ada)', key: 'layananInternet' },
  { label: 'Jenis Koneksi Internet', key: 'jenisKoneksi' },
  { label: 'Provider Internet', key: 'internetProvider' },
  { label: 'Bandwidth Internet', key: 'bandwidthInternet' },
  { label: 'Partisipasi BOSP (Bersedia Menerima / Tidak)', key: 'partisipasiBosp' },
  { label: 'Alamat Lengkap', key: 'alamatLengkap' },
  { label: 'Koordinat (Lat, Lng)', key: 'koordinat' },
  { label: 'Nama Operator Sekolah', key: 'namaOperator' },
  { label: 'No WhatsApp Operator', key: 'noWaOperator' },
];

export function downloadIdentitasExcelTemplate(current: IdentitasSekolahData): void {
  const headers = ['Nama Field', 'Isian Data Sekolah'];
  const rows: (string | number)[][] = IDENTITAS_FIELDS.map((f) => {
    const val = current[f.key];
    return [f.label, typeof val === 'number' ? val : String(val || '')];
  });
  exportRowsToExcel(
    `Template_Identitas_${current.npsn || current.jenjang}_Sultra.xlsx`,
    'Template_Identitas',
    headers,
    rows
  );
}

export async function parseIdentitasImportFile(
  file: File,
  current: IdentitasSekolahData,
  lockSchoolIdentity: boolean
): Promise<{ next: IdentitasSekolahData; updatedFields: number }> {
  const matrix = await readSheetMatrix(file, 'identitas');
  const next: IdentitasSekolahData = { ...current };
  let updatedFields = 0;

  // Format 1: 2 kolom vertikal (Nama Field | Isian Data Sekolah)
  const firstHeaders = (matrix[0] || []).map(normCol);
  const isVertical =
    firstHeaders.some((h) => h.includes('field') || h.includes('isian') || h.includes('uraian')) ||
    (matrix.length >= 6 && (matrix[0] || []).length <= 3);

  const applyField = (rawKey: string, rawVal: unknown) => {
    const k = normCol(rawKey);
    const valStr = cellStr(rawVal);
    if (!k) return;

    if (k.includes('nama_sekolah') && !lockSchoolIdentity && valStr) {
      next.namaSekolah = valStr;
      updatedFields += 1;
    } else if (k.includes('status_sekolah') && !lockSchoolIdentity && valStr) {
      next.statusSekolah = (valStr.toLowerCase().includes('swasta') ? 'Swasta' : 'Negeri') as StatusSekolah;
      updatedFields += 1;
    } else if (k.includes('kepemilikan') && valStr) {
      next.statusKepemilikan = valStr;
      updatedFields += 1;
    } else if ((k.includes('kabupaten') || k.includes('kota')) && !lockSchoolIdentity && valStr) {
      next.kabupatenKota = normalizeKabupatenResmi(valStr);
      updatedFields += 1;
    } else if (k.includes('kepala_sekolah') && valStr) {
      next.namaKepalaSekolah = valStr;
      updatedFields += 1;
    } else if (k.includes('tgl') && k.includes('pendirian')) {
      const d = parseExcelDate(rawVal);
      if (d) {
        next.tglSkPendirian = d;
        updatedFields += 1;
      }
    } else if (k.includes('tanggal') && k.includes('pendirian')) {
      const d = parseExcelDate(rawVal);
      if (d) {
        next.tglSkPendirian = d;
        updatedFields += 1;
      }
    } else if (k.includes('sk_pendirian') && valStr) {
      next.skPendirian = valStr;
      updatedFields += 1;
    } else if ((k.includes('tgl') || k.includes('tanggal')) && k.includes('operasional')) {
      const d = parseExcelDate(rawVal);
      if (d) {
        next.tglSkIzinOperasional = d;
        updatedFields += 1;
      }
    } else if (k.includes('izin_operasional') || k.includes('sk_izin')) {
      if (valStr) {
        next.skIzinOperasional = valStr;
        updatedFields += 1;
      }
    } else if (k.includes('sumber_listrik') && valStr) {
      next.sumberListrik = valStr;
      updatedFields += 1;
    } else if (k.includes('daya_listrik') || k.includes('watt')) {
      if (valStr !== '') {
        next.dayaListrikWatt = cellInt(rawVal, next.dayaListrikWatt);
        updatedFields += 1;
      }
    } else if (k.includes('layanan_internet') && valStr) {
      next.layananInternet = (
        valStr.toLowerCase().includes('tidak') ? 'Tidak Ada' : 'Ada'
      ) as LayananInternet;
      updatedFields += 1;
    } else if (k.includes('jenis_koneksi') && valStr) {
      next.jenisKoneksi = valStr;
      updatedFields += 1;
    } else if (k.includes('provider') && valStr) {
      next.internetProvider = valStr;
      updatedFields += 1;
    } else if (k.includes('bandwidth') && valStr) {
      next.bandwidthInternet = valStr;
      updatedFields += 1;
    } else if (k.includes('bosp') && valStr) {
      next.partisipasiBosp = (
        valStr.toLowerCase().includes('tidak') ? 'Tidak' : 'Bersedia Menerima'
      ) as PartisipasiBosp;
      updatedFields += 1;
    } else if (k.includes('alamat') && valStr) {
      next.alamatLengkap = valStr;
      updatedFields += 1;
    } else if (k.includes('koordinat') && valStr) {
      next.koordinat = valStr;
      updatedFields += 1;
    } else if (k.includes('nama_operator') && valStr) {
      next.namaOperator = valStr;
      updatedFields += 1;
    } else if ((k.includes('wa_operator') || k.includes('whatsapp') || k.includes('no_wa')) && valStr) {
      next.noWaOperator = valStr;
      updatedFields += 1;
    }
  };

  if (isVertical) {
    for (let r = 1; r < matrix.length; r++) {
      const row = matrix[r] || [];
      applyField(cellStr(row[0]), row[1]);
    }
  } else {
    // Format 2: Horizontal 1 baris header + 1 baris nilai
    const headers = (matrix[0] || []).map(cellStr);
    const values = matrix[1] || [];
    headers.forEach((h, idx) => applyField(h, values[idx]));
  }

  if (updatedFields === 0) {
    throw new Error(
      'Tidak ada kolom identitas yang dikenali. Gunakan tombol "Unduh Template Excel" terlebih dahulu agar format sesuai.'
    );
  }
  return { next, updatedFields };
}

// =============================================================================
// TAB 3 — GEDUNG & RUANG (TEMPLATE & IMPORT)
// =============================================================================

export function downloadGedungExcelTemplate(jenjang: Jenjang): void {
  const headers = [
    'Jenis Gedung / Ruang',
    'Baik',
    'Rusak Ringan',
    'Rusak Sedang',
    'Rusak Berat',
    'Keterangan',
    'Link Foto Google Drive',
  ];
  const rows: (string | number)[][] = DEFAULT_GEDUNG_RUANG_LIST.map((jenis, idx) => [
    jenis,
    idx === 0 ? 12 : 1,
    idx === 0 ? 2 : 0,
    0,
    0,
    '',
    '',
  ]);
  exportRowsToExcel(
    `Template_Gedung_Ruang_${jenjang}_Sultra.xlsx`,
    'Template_Gedung',
    headers,
    rows
  );
}

export async function parseGedungImportFile(file: File): Promise<GedungRuangRow[]> {
  const matrix = await readSheetMatrix(file, 'gedung');
  const headerIdx = findHeaderRow(matrix, ['jenis', 'ruang', 'baik', 'rusak']);
  const headers = (matrix[headerIdx] || []).map(normCol);

  const colJenis = findCol(
    headers,
    ['jenis_gedung_ruang', 'jenis_ruang', 'nama_ruang'],
    ['jenis', 'ruang', 'gedung']
  );
  const colBaik = findCol(headers, ['baik'], ['baik']);
  const colRingan = findCol(headers, ['rusak_ringan', 'r_ringan'], ['ringan']);
  const colSedang = findCol(headers, ['rusak_sedang', 'r_sedang'], ['sedang']);
  const colBerat = findCol(headers, ['rusak_berat', 'r_berat'], ['berat']);
  const colKet = findCol(headers, ['keterangan', 'ket'], ['ket']);
  const colFoto = findCol(
    headers,
    ['link_foto_google_drive', 'link_foto', 'foto'],
    ['foto', 'drive', 'gdrive', 'link']
  );

  if (colJenis === -1) {
    throw new Error(
      'Kolom "Jenis Gedung / Ruang" tidak ditemukan. Gunakan Template Excel Gedung & Ruang.'
    );
  }

  const rows: GedungRuangRow[] = [];
  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const jenisRuang = cellStr(row[colJenis]);
    if (!jenisRuang) continue;
    rows.push({
      id: generateRowId('gdg'),
      jenisRuang,
      baik: colBaik >= 0 ? cellInt(row[colBaik]) : 0,
      rusakRingan: colRingan >= 0 ? cellInt(row[colRingan]) : 0,
      rusakSedang: colSedang >= 0 ? cellInt(row[colSedang]) : 0,
      rusakBerat: colBerat >= 0 ? cellInt(row[colBerat]) : 0,
      keterangan: colKet >= 0 ? cellStr(row[colKet]) : '',
      linkFotoGdrive: colFoto >= 0 ? cellStr(row[colFoto]) : '',
    });
  }

  if (rows.length === 0) {
    throw new Error('Tidak ada baris data gedung/ruang yang terbaca dari file.');
  }
  return rows;
}

// =============================================================================
// TAB 4 — PERALATAN (TEMPLATE & IMPORT)
// =============================================================================

export function downloadPeralatanExcelTemplate(jenjang: Jenjang): void {
  const sumberOpts = getSumberTabelPeralatanByJenjang(jenjang);
  const headers = [
    'Sumber Tabel',
    'Ruang Induk / RPS',
    'Kelompok Keahlian',
    'Nama Peralatan',
    'Baik',
    'Rusak Sedang',
    'Rusak Berat',
    'Keterangan',
  ];
  const rows: (string | number)[][] = [
    [
      sumberOpts[0],
      'Laboratorium Komputer',
      jenjang === 'SMK' ? 'TKJ' : jenjang === 'SLB' ? 'Keterampilan Umum' : 'Umum',
      'Komputer PC / Laptop',
      20,
      2,
      1,
      'Digunakan untuk ANBK dan praktik harian',
    ],
    [
      sumberOpts[1] || sumberOpts[0],
      jenjang === 'SMK' ? 'RPS Bengkel Utama' : 'Ruang Praktik',
      jenjang === 'SMK' ? 'Teknik Otomotif' : 'Umum',
      'Proyektor LCD',
      4,
      1,
      0,
      '',
    ],
  ];
  exportRowsToExcel(
    `Template_Peralatan_${jenjang}_Sultra.xlsx`,
    'Template_Peralatan',
    headers,
    rows
  );
}

export async function parsePeralatanImportFile(
  file: File,
  jenjang: Jenjang
): Promise<PeralatanRow[]> {
  const matrix = await readSheetMatrix(file, 'peralatan');
  const headerIdx = findHeaderRow(matrix, ['peralatan', 'nama', 'ruang', 'baik', 'rusak']);
  const headers = (matrix[headerIdx] || []).map(normCol);
  const sumberOpts = getSumberTabelPeralatanByJenjang(jenjang);

  const colSumber = findCol(headers, ['sumber_tabel', 'sumber'], ['sumber']);
  const colRuang = findCol(headers, ['ruang_induk_rps', 'ruang_induk', 'ruang'], ['ruang', 'rps']);
  const colKeahlian = findCol(
    headers,
    ['kelompok_keahlian', 'keahlian', 'jurusan'],
    ['keahlian', 'jurusan', 'konsentrasi']
  );
  const colNama = findCol(
    headers,
    ['nama_peralatan', 'nama_alat', 'peralatan'],
    ['peralatan', 'nama_alat', 'nama']
  );
  const colBaik = findCol(headers, ['baik'], ['baik']);
  const colSedang = findCol(headers, ['rusak_sedang', 'r_sedang'], ['sedang']);
  const colBerat = findCol(headers, ['rusak_berat', 'r_berat'], ['berat']);
  const colKet = findCol(headers, ['keterangan', 'ket'], ['ket']);

  if (colNama === -1) {
    throw new Error(
      'Kolom "Nama Peralatan" tidak ditemukan. Gunakan Template Excel Peralatan.'
    );
  }

  const rows: PeralatanRow[] = [];
  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const namaPeralatan = cellStr(row[colNama]);
    if (!namaPeralatan) continue;

    const rawSumber = colSumber >= 0 ? cellStr(row[colSumber]) : '';
    const matchedSumber =
      sumberOpts.find((opt) => opt.toLowerCase() === rawSumber.toLowerCase()) ||
      sumberOpts.find((opt) => rawSumber && opt.toLowerCase().includes(rawSumber.toLowerCase())) ||
      sumberOpts[0];

    rows.push({
      id: generateRowId('alt'),
      sumberTabel: matchedSumber,
      ruangInduk: colRuang >= 0 ? cellStr(row[colRuang]) : '',
      kelompokKeahlian: colKeahlian >= 0 ? cellStr(row[colKeahlian]) : '',
      namaPeralatan,
      baik: colBaik >= 0 ? cellInt(row[colBaik]) : 0,
      rusakSedang: colSedang >= 0 ? cellInt(row[colSedang]) : 0,
      rusakBerat: colBerat >= 0 ? cellInt(row[colBerat]) : 0,
      keterangan: colKet >= 0 ? cellStr(row[colKet]) : '',
    });
  }

  if (rows.length === 0) {
    throw new Error('Tidak ada baris data peralatan yang terbaca dari file.');
  }
  return rows;
}

// =============================================================================
// TAB 5 — USULAN KEBUTUHAN (TEMPLATE & IMPORT)
// =============================================================================

export function downloadUsulanExcelTemplate(jenjang: Jenjang): void {
  const headers = [
    'Kelompok',
    'Ruang Penggunaan',
    'Nama Barang / Ruang',
    'Spesifikasi',
    'Jumlah Butuh',
    'Jumlah Tersedia',
    'Prioritas (Tinggi / Sedang / Rendah)',
    'Alasan Kebutuhan',
  ];
  const rows: (string | number)[][] = [
    [
      'Gedung / Ruang',
      'Area Belajar',
      'Ruang Kelas Baru (RKB)',
      'Ukuran standar 8x9 meter lengkap meubeler',
      3,
      1,
      'Tinggi',
      'Jumlah rombel meningkat tahun ajaran berjalan',
    ],
    [
      'Peralatan',
      'Laboratorium Komputer',
      'Komputer All-in-One',
      'RAM 8GB, SSD 256GB, Layar 21 inch',
      20,
      5,
      'Sedang',
      'Mendukung pelaksanaan ANBK dan asesmen berbasis komputer',
    ],
  ];
  exportRowsToExcel(
    `Template_Usulan_Kebutuhan_${jenjang}_Sultra.xlsx`,
    'Template_Usulan',
    headers,
    rows
  );
}

export async function parseUsulanImportFile(file: File): Promise<UsulanKebutuhanRow[]> {
  const matrix = await readSheetMatrix(file, 'usulan');
  const headerIdx = findHeaderRow(matrix, ['barang', 'kelompok', 'butuh', 'prioritas']);
  const headers = (matrix[headerIdx] || []).map(normCol);

  const colKelompok = findCol(headers, ['kelompok', 'kategori'], ['kelompok', 'kategori']);
  const colRuang = findCol(
    headers,
    ['ruang_penggunaan', 'ruang', 'lokasi'],
    ['ruang', 'lokasi']
  );
  const colNama = findCol(
    headers,
    ['nama_barang_ruang', 'nama_barang', 'usulan'],
    ['barang', 'nama', 'usulan']
  );
  const colSpek = findCol(headers, ['spesifikasi', 'spek'], ['spek', 'spesifikasi']);
  const colButuh = findCol(headers, ['jumlah_butuh', 'butuh', 'kebutuhan'], ['butuh']);
  const colTersedia = findCol(headers, ['jumlah_tersedia', 'tersedia', 'ada'], ['tersedia', 'ada']);
  const colPrio = findCol(
    headers,
    ['prioritas_tinggi_sedang_rendah', 'prioritas'],
    ['prioritas']
  );
  const colAlasan = findCol(headers, ['alasan_kebutuhan', 'alasan', 'keterangan'], ['alasan', 'ket']);

  if (colNama === -1) {
    throw new Error(
      'Kolom "Nama Barang / Ruang" tidak ditemukan. Gunakan Template Excel Usulan Kebutuhan.'
    );
  }

  const rows: UsulanKebutuhanRow[] = [];
  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const namaBarang = cellStr(row[colNama]);
    if (!namaBarang) continue;

    const rawPrio = colPrio >= 0 ? cellStr(row[colPrio]).toLowerCase() : '';
    const prioritas: PrioritasKebutuhan =
      PRIORITAS_KEBUTUHAN_OPTIONS.find((p) => rawPrio.includes(p.toLowerCase())) || 'Tinggi';

    rows.push({
      id: generateRowId('usl'),
      kelompok: (colKelompok >= 0 ? cellStr(row[colKelompok]) : '') || 'Gedung / Ruang',
      ruangPenggunaan: colRuang >= 0 ? cellStr(row[colRuang]) : '',
      namaBarang,
      spesifikasi: colSpek >= 0 ? cellStr(row[colSpek]) : '',
      butuh: colButuh >= 0 ? cellInt(row[colButuh], 1) : 1,
      tersedia: colTersedia >= 0 ? cellInt(row[colTersedia], 0) : 0,
      prioritas,
      alasan: colAlasan >= 0 ? cellStr(row[colAlasan]) : '',
    });
  }

  if (rows.length === 0) {
    throw new Error('Tidak ada baris usulan kebutuhan yang terbaca dari file.');
  }
  return rows;
}

// =============================================================================
// TAB 6 — EKSTRAKURIKULER (TEMPLATE & IMPORT)
// =============================================================================

export function downloadEkskulExcelTemplate(jenjang: Jenjang): void {
  const headers = [
    'Nama Ekskul',
    'Sarpras Tersedia',
    'Jumlah Ada',
    'Kondisi (Baik / Rusak Ringan / Rusak Sedang / Rusak Berat / Tidak Ada)',
    'Kebutuhan Belum Terpenuhi',
    'Jumlah Butuh',
    'Tindak Lanjut (Pengadaan Baru / Penambahan / Perbaikan / Penggantian)',
  ];
  const rows: (string | number)[][] = [
    ['Pramuka', 'Tenda Regu & Tongkat', 4, 'Baik', 'Tenda Besar & Kompas', 2, 'Penambahan'],
    ['Futsal / Sepak Bola', 'Bola & Gawang Portabel', 2, 'Rusak Ringan', 'Jaring Gawang & Bola', 5, 'Penggantian'],
    ['Drumband / Seni Musik', 'Alat Perkusi Dasar', 1, 'Rusak Sedang', 'Set Lengkap Drumband', 1, 'Pengadaan Baru'],
  ];
  exportRowsToExcel(
    `Template_Ekstrakurikuler_${jenjang}_Sultra.xlsx`,
    'Template_Ekskul',
    headers,
    rows
  );
}

export async function parseEkskulImportFile(file: File): Promise<EkstrakurikulerRow[]> {
  const matrix = await readSheetMatrix(file, 'ekskul');
  const headerIdx = findHeaderRow(matrix, ['ekskul', 'sarpras', 'kondisi', 'butuh']);
  const headers = (matrix[headerIdx] || []).map(normCol);

  const colNama = findCol(
    headers,
    ['nama_ekskul', 'nama_ekstrakurikuler', 'ekskul'],
    ['ekskul', 'ekstrakurikuler', 'nama']
  );
  const colSarpras = findCol(headers, ['sarpras_tersedia', 'sarpras'], ['sarpras', 'tersedia']);
  const colAda = findCol(headers, ['jumlah_ada', 'jml_ada'], ['ada']);
  const colKondisi = findCol(headers, ['kondisi'], ['kondisi']);
  const colKebutuhan = findCol(
    headers,
    ['kebutuhan_belum_terpenuhi', 'kebutuhan_sarpras', 'kebutuhan'],
    ['kebutuhan']
  );
  const colButuh = findCol(headers, ['jumlah_butuh', 'jml_butuh'], ['butuh']);
  const colTindak = findCol(headers, ['tindak_lanjut'], ['tindak', 'lanjut']);

  if (colNama === -1) {
    throw new Error(
      'Kolom "Nama Ekskul" tidak ditemukan. Gunakan Template Excel Ekstrakurikuler.'
    );
  }

  const rows: EkstrakurikulerRow[] = [];
  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const namaEkskul = cellStr(row[colNama]);
    if (!namaEkskul) continue;

    const rawKondisi = colKondisi >= 0 ? cellStr(row[colKondisi]).toLowerCase() : '';
    const kondisi: KondisiEkskul =
      KONDISI_EKSKUL_OPTIONS.find((k) => rawKondisi.includes(k.toLowerCase())) || 'Baik';

    const rawTindak = colTindak >= 0 ? cellStr(row[colTindak]).toLowerCase() : '';
    const tindakLanjut: TindakLanjutEkskul =
      TINDAK_LANJUT_OPTIONS.find((t) => rawTindak.includes(t.toLowerCase())) || 'Pengadaan Baru';

    rows.push({
      id: generateRowId('eks'),
      namaEkskul,
      sarprasTersedia: colSarpras >= 0 ? cellStr(row[colSarpras]) : '',
      jumlahAda: colAda >= 0 ? cellInt(row[colAda], 0) : 0,
      kondisi,
      kebutuhanBelumTerpenuhi: colKebutuhan >= 0 ? cellStr(row[colKebutuhan]) : '',
      jumlahButuh: colButuh >= 0 ? cellInt(row[colButuh], 0) : 0,
      tindakLanjut,
    });
  }

  if (rows.length === 0) {
    throw new Error('Tidak ada baris data ekstrakurikuler yang terbaca dari file.');
  }
  return rows;
}
