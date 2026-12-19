import { MASTER_SEKOLAH_SULTRA, type MasterSchoolRef } from '../data/masterSekolahSultra.ts';

export type Jenjang = 'SMA' | 'SMK' | 'SLB';
export type StatusSekolah = 'Negeri' | 'Swasta';
export type LayananInternet = 'Ada' | 'Tidak Ada';
export type PartisipasiBosp = 'Bersedia Menerima' | 'Tidak';
export type JenisKelamin = 'L' | 'P';
export type StatusKeluarga = 'Mampu' | 'Kurang Mampu';
export type StatusBantuanSiswa = 'Tidak' | 'PIP' | 'KIP';
export type PrioritasKebutuhan = 'Tinggi' | 'Sedang' | 'Rendah';
export type KondisiEkskul = '' | 'Baik' | 'Rusak Ringan' | 'Rusak Sedang' | 'Rusak Berat' | 'Tidak Ada';
export type TindakLanjutEkskul =
  | ''
  | 'Pengadaan Baru'
  | 'Penambahan'
  | 'Perbaikan'
  | 'Penggantian';

export const KABUPATEN_KOTA_SULTRA_RESMI: string[] = [
  'Kabupaten Bombana',
  'Kabupaten Buton',
  'Kabupaten Buton Selatan',
  'Kabupaten Buton Tengah',
  'Kabupaten Buton Utara',
  'Kabupaten Kolaka',
  'Kabupaten Kolaka Timur',
  'Kabupaten Kolaka Utara',
  'Kabupaten Konawe',
  'Kabupaten Konawe Kepulauan',
  'Kabupaten Konawe Selatan',
  'Kabupaten Konawe Utara',
  'Kabupaten Muna',
  'Kabupaten Muna Barat',
  'Kabupaten Wakatobi',
  'Kota Baubau',
  'Kota Kendari',
];

export const JENJANG_LIST: Jenjang[] = ['SMA', 'SMK', 'SLB'];

export const STATUS_KEPEMILIKAN_OPTIONS: string[] = [
  'Pemerintah Daerah',
  'Pemerintah Pusat',
  'Yayasan',
  'Lainnya',
];

export const SUMBER_LISTRIK_OPTIONS: string[] = [
  'PLN',
  'PLTS / Tenaga Surya',
  'Genset',
  'Campuran (PLN & Genset/PLTS)',
  'Belum Ada',
];

export const JENIS_KONEKSI_OPTIONS: string[] = [
  'Fiber Optik',
  'VSAT / Starlink',
  'Seluler 4G/5G',
  'Radio / Wireless',
  'Lainnya',
];

export const PRIORITAS_KEBUTUHAN_OPTIONS: PrioritasKebutuhan[] = ['Tinggi', 'Sedang', 'Rendah'];

export const KONDISI_EKSKUL_OPTIONS: Exclude<KondisiEkskul, ''>[] = [
  'Baik',
  'Rusak Ringan',
  'Rusak Sedang',
  'Rusak Berat',
  'Tidak Ada',
];

export const TINDAK_LANJUT_OPTIONS: Exclude<TindakLanjutEkskul, ''>[] = [
  'Pengadaan Baru',
  'Penambahan',
  'Perbaikan',
  'Penggantian',
];

export const DEFAULT_GEDUNG_RUANG_LIST: string[] = [
  'Ruang Teori/Kelas',
  'Ruang Kepala Sekolah',
  'Ruang Guru',
  'Ruang Tata Usaha',
  'Perpustakaan',
  'Laboratorium Komputer',
  'Ruang UKS',
  'Ruang Ibadah',
  'Toilet Siswa (Laki-laki)',
  'Toilet Siswa (Perempuan)',
  'Toilet Guru (Laki-laki)',
  'Toilet Guru (Perempuan)',
  'Gudang',
  'Ruang Bimbingan/Konseling',
  'Ruang Organisasi Siswa',
  'Ruang Kegiatan/Serbaguna',
];

export function getKelasOptionsByJenjang(jenjang: Jenjang): string[] {
  if (jenjang === 'SLB') return ['SDLB', 'SMPLB', 'SMALB'];
  return ['X', 'XI', 'XII'];
}

export function getSumberTabelPeralatanByJenjang(jenjang: Jenjang): string[] {
  if (jenjang === 'SMK') return ['Peralatan Umum', 'SMK - RPS'];
  if (jenjang === 'SLB') return ['Peralatan Umum', 'SLB - Keterampilan'];
  return ['Peralatan Umum'];
}

const KABUPATEN_ALIAS_MAP: Record<string, string> = {
  bombana: 'Kabupaten Bombana',
  buton: 'Kabupaten Buton',
  'buton selatan': 'Kabupaten Buton Selatan',
  busel: 'Kabupaten Buton Selatan',
  'buton sel': 'Kabupaten Buton Selatan',
  'buton tengah': 'Kabupaten Buton Tengah',
  buteng: 'Kabupaten Buton Tengah',
  'buton utara': 'Kabupaten Buton Utara',
  butur: 'Kabupaten Buton Utara',
  kolaka: 'Kabupaten Kolaka',
  'kolaka timur': 'Kabupaten Kolaka Timur',
  koltim: 'Kabupaten Kolaka Timur',
  'kolaka utara': 'Kabupaten Kolaka Utara',
  kolut: 'Kabupaten Kolaka Utara',
  konawe: 'Kabupaten Konawe',
  'konawe kepulauan': 'Kabupaten Konawe Kepulauan',
  konkep: 'Kabupaten Konawe Kepulauan',
  'konawe kep': 'Kabupaten Konawe Kepulauan',
  'konawe selatan': 'Kabupaten Konawe Selatan',
  konsel: 'Kabupaten Konawe Selatan',
  'konawe sel': 'Kabupaten Konawe Selatan',
  'konawe utara': 'Kabupaten Konawe Utara',
  konut: 'Kabupaten Konawe Utara',
  muna: 'Kabupaten Muna',
  'muna barat': 'Kabupaten Muna Barat',
  mubar: 'Kabupaten Muna Barat',
  wakatobi: 'Kabupaten Wakatobi',
  baubau: 'Kota Baubau',
  'bau-bau': 'Kota Baubau',
  'bau bau': 'Kota Baubau',
  kendari: 'Kota Kendari',
};

export function normalizeKabupatenResmi(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return 'Kota Kendari';
  const cleaned = trimmed
    .toLowerCase()
    .replace(/\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const normalizedPrefix = cleaned
    .replace(/^kab\s+/, 'kabupaten ')
    .replace(/^kabupaten\s+/, 'kabupaten ')
    .replace(/^kota\s+/, 'kota ');

  const exact = KABUPATEN_KOTA_SULTRA_RESMI.find((k) => k.toLowerCase() === normalizedPrefix);
  if (exact) return exact;

  const bare = normalizedPrefix.replace(/^(kabupaten|kota)\s+/, '').trim();
  if (KABUPATEN_ALIAS_MAP[bare]) {
    return KABUPATEN_ALIAS_MAP[bare];
  }

  // Urutkan yang lebih panjang dulu agar "konawe selatan" dicek sebelum "konawe"
  const sortedOfficial = [...KABUPATEN_KOTA_SULTRA_RESMI].sort((a, b) => b.length - a.length);
  const partial = sortedOfficial.find((k) => {
    const kBare = k.toLowerCase().replace(/^(kabupaten|kota)\s+/, '');
    return bare.includes(kBare) || normalizedPrefix.includes(kBare);
  });
  return partial || trimmed;
}

export interface NormalizedMasterSchool {
  npsn: string;
  namaSekolah: string;
  jenjang: Jenjang;
  statusSekolah: StatusSekolah;
  kabupatenKota: string;
}

export const MASTER_SEKOLAH_NORMALIZED: NormalizedMasterSchool[] = MASTER_SEKOLAH_SULTRA.map(
  (s: MasterSchoolRef) => ({
    npsn: s.npsn.replace(/\D/g, ''),
    namaSekolah: s.namaSekolah,
    jenjang: s.jenjang,
    statusSekolah: s.statusSekolah,
    kabupatenKota: normalizeKabupatenResmi(s.kabupatenKota),
  })
);

export const MASTER_BY_NPSN_MAP: Map<string, NormalizedMasterSchool> = new Map(
  MASTER_SEKOLAH_NORMALIZED.map((s) => [s.npsn, s])
);

// =============================================================================
// DATA MODELS PER SATUAN PENDIDIKAN (6 TAB)
// =============================================================================

export interface IdentitasSekolahData {
  jenjang: Jenjang;
  npsn: string;
  namaSekolah: string;
  statusSekolah: StatusSekolah;
  statusKepemilikan: string;
  kabupatenKota: string;
  namaKepalaSekolah: string;
  skPendirian: string;
  tglSkPendirian: string;
  skIzinOperasional: string;
  tglSkIzinOperasional: string;
  sumberListrik: string;
  dayaListrikWatt: number;
  layananInternet: LayananInternet;
  jenisKoneksi: string;
  internetProvider: string;
  bandwidthInternet: string;
  partisipasiBosp: PartisipasiBosp;
  alamatLengkap: string;
  koordinat: string;
  namaOperator: string;
  noWaOperator: string;
}

export interface SiswaIndividuRow {
  id: string;
  nisn: string;
  namaSiswa: string;
  tanggalLahir: string;
  jenisKelamin: JenisKelamin;
  kelas: string;
  statusKeluarga: StatusKeluarga;
  statusBantuan: StatusBantuanSiswa;
}

export interface GedungRuangRow {
  id: string;
  jenisRuang: string;
  baik: number;
  rusakRingan: number;
  rusakSedang: number;
  rusakBerat: number;
  keterangan: string;
  linkFotoGdrive: string;
}

export interface PeralatanRow {
  id: string;
  sumberTabel: string;
  ruangInduk: string;
  kelompokKeahlian: string;
  namaPeralatan: string;
  baik: number;
  rusakSedang: number;
  rusakBerat: number;
  keterangan: string;
}

export interface UsulanKebutuhanRow {
  id: string;
  kelompok: string;
  ruangPenggunaan: string;
  namaBarang: string;
  spesifikasi: string;
  butuh: number;
  tersedia: number;
  prioritas: PrioritasKebutuhan;
  alasan: string;
}

export interface EkstrakurikulerRow {
  id: string;
  namaEkskul: string;
  sarprasTersedia: string;
  jumlahAda: number;
  kondisi: KondisiEkskul;
  kebutuhanBelumTerpenuhi: string;
  jumlahButuh: number;
  tindakLanjut: TindakLanjutEkskul;
}

export interface RekapSiswaSummary {
  totalSiswa: number;
  siswaL: number;
  siswaP: number;
  siswaMampu: number;
  mampuPip?: number;
  mampuKip?: number;
  mampuBantuan?: number;
  mampuTidak?: number;
  kurangMampuPip: number;
  kurangMampuKip: number;
  kurangMampuBelum: number;
  totalKurangMampu: number;
}

export interface PortalSchoolRecord {
  npsn: string;
  ownerId?: string;
  identitas: IdentitasSekolahData;
  siswa: SiswaIndividuRow[];
  rekapSiswa: RekapSiswaSummary;
  gedung: GedungRuangRow[];
  peralatan: PeralatanRow[];
  usulan: UsulanKebutuhanRow[];
  ekskul: EkstrakurikulerRow[];
  operatorPasswordHash?: string;
  passwordEnabled?: boolean;
  studentChunkCount?: number;
  updatedAt: string;
  createdAt: string;
}

// =============================================================================
// COMPUTATION & DEFAULT BUILDERS
// =============================================================================

export function generateRowId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createDefaultIdentitas(
  jenjang: Jenjang = 'SMA',
  npsn = '',
  namaSekolah = '',
  kabupatenKota = 'Kota Kendari',
  statusSekolah: StatusSekolah = 'Negeri'
): IdentitasSekolahData {
  return {
    jenjang,
    npsn,
    namaSekolah,
    statusSekolah,
    statusKepemilikan: statusSekolah === 'Negeri' ? 'Pemerintah Daerah' : 'Yayasan',
    kabupatenKota,
    namaKepalaSekolah: '',
    skPendirian: '',
    tglSkPendirian: '',
    skIzinOperasional: '',
    tglSkIzinOperasional: '',
    sumberListrik: 'PLN',
    dayaListrikWatt: 0,
    layananInternet: 'Ada',
    jenisKoneksi: 'Fiber Optik',
    internetProvider: '',
    bandwidthInternet: '',
    partisipasiBosp: 'Bersedia Menerima',
    alamatLengkap: '',
    koordinat: '',
    namaOperator: '',
    noWaOperator: '',
  };
}

export function createDefaultGedungRows(): GedungRuangRow[] {
  return DEFAULT_GEDUNG_RUANG_LIST.map((jenisRuang, idx) => ({
    id: `gdg_def_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    jenisRuang,
    baik: 0,
    rusakRingan: 0,
    rusakSedang: 0,
    rusakBerat: 0,
    keterangan: '',
    linkFotoGdrive: '',
  }));
}

export function computeRekapSiswa(siswa: SiswaIndividuRow[]): RekapSiswaSummary {
  let siswaL = 0;
  let siswaP = 0;
  let siswaMampu = 0;
  let mampuPip = 0;
  let mampuKip = 0;
  let mampuTidak = 0;
  let kurangMampuPip = 0;
  let kurangMampuKip = 0;
  let kurangMampuBelum = 0;

  for (const s of siswa) {
    if (s.jenisKelamin === 'P') siswaP += 1;
    else siswaL += 1;

    if (s.statusKeluarga === 'Kurang Mampu') {
      if (s.statusBantuan === 'PIP') kurangMampuPip += 1;
      else if (s.statusBantuan === 'KIP') kurangMampuKip += 1;
      else kurangMampuBelum += 1;
    } else {
      siswaMampu += 1;
      if (s.statusBantuan === 'PIP') mampuPip += 1;
      else if (s.statusBantuan === 'KIP') mampuKip += 1;
      else mampuTidak += 1;
    }
  }

  const mampuBantuan = mampuPip + mampuKip;

  return {
    totalSiswa: siswa.length,
    siswaL,
    siswaP,
    siswaMampu,
    mampuPip,
    mampuKip,
    mampuBantuan,
    mampuTidak,
    kurangMampuPip,
    kurangMampuKip,
    kurangMampuBelum,
    totalKurangMampu: kurangMampuPip + kurangMampuKip + kurangMampuBelum,
  };
}

export interface ComputedSchoolStats {
  rekapSiswa: RekapSiswaSummary;
  totalRuang: number;
  ruangBaik: number;
  ruangRusakRingan: number;
  ruangRusakSedang: number;
  ruangRusakBerat: number;
  ruangRusakTotal: number;
  totalPeralatan: number;
  alatBaik: number;
  alatRusak: number;
  totalUsulanButuh: number;
  totalUsulanTersedia: number;
  totalUsulanKurang: number;
  totalEkskul: number;
}

export function computeSchoolStats(record: PortalSchoolRecord): ComputedSchoolStats {
  const rekapSiswa =
    record.siswa.length > 0
      ? computeRekapSiswa(record.siswa)
      : record.rekapSiswa && record.rekapSiswa.totalSiswa > 0
        ? record.rekapSiswa
        : computeRekapSiswa([]);

  let ruangBaik = 0;
  let ruangRusakRingan = 0;
  let ruangRusakSedang = 0;
  let ruangRusakBerat = 0;
  for (const g of record.gedung) {
    ruangBaik += Math.max(0, Number(g.baik) || 0);
    ruangRusakRingan += Math.max(0, Number(g.rusakRingan) || 0);
    ruangRusakSedang += Math.max(0, Number(g.rusakSedang) || 0);
    ruangRusakBerat += Math.max(0, Number(g.rusakBerat) || 0);
  }
  const ruangRusakTotal = ruangRusakRingan + ruangRusakSedang + ruangRusakBerat;
  const totalRuang = ruangBaik + ruangRusakTotal;

  let alatBaik = 0;
  let alatRusak = 0;
  for (const p of record.peralatan) {
    alatBaik += Math.max(0, Number(p.baik) || 0);
    alatRusak +=
      Math.max(0, Number(p.rusakSedang) || 0) + Math.max(0, Number(p.rusakBerat) || 0);
  }
  const totalPeralatan = alatBaik + alatRusak;

  let totalUsulanButuh = 0;
  let totalUsulanTersedia = 0;
  let totalUsulanKurang = 0;
  for (const u of record.usulan) {
    const butuh = Math.max(0, Number(u.butuh) || 0);
    const tersedia = Math.max(0, Number(u.tersedia) || 0);
    totalUsulanButuh += butuh;
    totalUsulanTersedia += tersedia;
    totalUsulanKurang += Math.max(0, butuh - tersedia);
  }

  return {
    rekapSiswa,
    totalRuang,
    ruangBaik,
    ruangRusakRingan,
    ruangRusakSedang,
    ruangRusakBerat,
    ruangRusakTotal,
    totalPeralatan,
    alatBaik,
    alatRusak,
    totalUsulanButuh,
    totalUsulanTersedia,
    totalUsulanKurang,
    totalEkskul: record.ekskul.length,
  };
}
