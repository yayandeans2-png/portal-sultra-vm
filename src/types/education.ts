import type { Timestamp } from 'firebase/firestore';

export type Jenjang = 'SMA' | 'SMK' | 'SLB';
export type StatusSekolah = 'Negeri' | 'Swasta';
export type Akreditasi = 'A' | 'B' | 'C' | 'Belum Terakreditasi';
export type Kurikulum = 'Kurikulum Merdeka' | 'K-13' | 'Kombinasi';
export type SumberListrik = 'PLN' | 'PLTS / Tenaga Surya' | 'Genset' | 'Campuran' | 'Belum Ada';
export type AksesInternet = 'Fiber Optik' | 'VSAT / Starlink' | 'Seluler 4G/5G' | 'Belum Ada';
export type SumberAir = 'PDAM' | 'Sumur Bor' | 'Sumur Gali' | 'Mata Air' | 'Belum Ada';
export type StatusTanah = string;
export type StatusPendataan = 'draft' | 'submitted' | 'verified';
export type KondisiSarpras = 'Baik' | 'Rusak Ringan' | 'Rusak Berat';
export type JenisUsulan = 'Gedung / Ruang' | 'Peralatan';
export type PrioritasUsulan = 'Mendesak' | 'Tinggi' | 'Sedang';
export type StatusUsulan = 'Diusulkan' | 'Diproses Dinas' | 'Disetujui' | 'Ditolak';
export type StatusEkskul = 'Aktif' | 'Tidak Aktif';
export type KondisiSarprasEkskul = '' | 'Baik' | 'Rusak Ringan' | 'Rusak Berat' | 'Tidak Ada';
export type TindakLanjutEkskul =
  | ''
  | 'Pengadaan Baru'
  | 'Perbaikan'
  | 'Penambahan'
  | 'Penggantian';
export type UserRole = 'operator' | 'admin';
export type JenisKelamin = 'L' | 'P';
export type StatusEkonomi = 'Mampu' | 'Tidak Mampu';
export type StatusBantuan = 'Penerima PIP' | 'Penerima KIP' | 'Tidak Menerima KIP/PIP';

export type TabKey =
  | 'identitas'
  | 'siswa'
  | 'gedung'
  | 'peralatan'
  | 'usulan'
  | 'ekskul'
  | 'rekap'
  | 'provinsi'
  | 'referensi'
  | 'sheets';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  activeSchoolId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface School {
  id: string;
  ownerId: string;
  npsn: string;
  namaSekolah: string;
  jenjang: Jenjang;
  statusSekolah: StatusSekolah;
  kabupatenKota: string;
  kecamatan: string;
  alamat: string;
  kodePos: string;
  namaKepalaSekolah: string;
  nipKepalaSekolah: string;
  teleponSekolah: string;
  emailSekolah: string;
  namaOperator: string;
  teleponOperator: string;
  akreditasi: Akreditasi;
  kurikulum: Kurikulum;
  sumberListrik: SumberListrik;
  dayaListrikVa: number;
  aksesInternet: AksesInternet;
  kecepatanInternetMbps: number;
  penyediaInternet: string;
  sumberAir: SumberAir;
  luasTanahM2: number;
  statusTanah: StatusTanah;
  statusPendataan: StatusPendataan;
  catatanVerifikasi: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Student {
  id: string;
  ownerId: string;
  schoolId: string;
  nisn: string;
  nama: string;
  jenisKelamin: JenisKelamin;
  tanggalLahir: string;
  kelas: string;
  statusEkonomi: StatusEkonomi;
  statusBantuan: StatusBantuan;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Building {
  id: string;
  ownerId: string;
  schoolId: string;
  kodeGedung: string;
  namaGedung: string;
  jenisRuang: string;
  jumlahUnit: number;
  luasM2: number;
  tahunBangun: number;
  kondisi: KondisiSarpras;
  keterangan: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Equipment {
  id: string;
  ownerId: string;
  schoolId: string;
  buildingId: string;
  namaGedung: string;
  namaAlat: string;
  kategoriAlat: string;
  jumlahBaik: number;
  jumlahRusakRingan: number;
  jumlahRusakBerat: number;
  kondisiDominan: KondisiSarpras;
  tahunPerolehan: number;
  sumberDana: string;
  keterangan: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Proposal {
  id: string;
  ownerId: string;
  schoolId: string;
  jenisUsulan: JenisUsulan;
  namaUsulan: string;
  jenisPengadaan: string;
  jumlah: number;
  satuan: string;
  prioritas: PrioritasUsulan;
  estimasiAnggaran: number;
  alasanKebutuhan: string;
  statusUsulan: StatusUsulan;
  catatanDinas: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Extracurricular {
  id: string;
  ownerId: string;
  schoolId: string;
  namaEkskul: string;
  kategori: string;
  pembina: string;
  jumlahPesertaL: number;
  jumlahPesertaP: number;
  jadwalLatihan: string;
  statusAktif: StatusEkskul;
  prestasiTerakhir: string;
  sarprasTersedia?: string;
  jumlahAda?: number;
  kondisiSarpras?: KondisiSarprasEkskul;
  kebutuhanBelumTerpenuhi?: string;
  jumlahButuh?: number;
  tindakLanjut?: TindakLanjutEkskul;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

// =============================================================================
// CONSTANTS — PROVINSI SULAWESI TENGGARA & PENDATAAN PENDIDIKAN
// =============================================================================

export const KABUPATEN_SULTRA: string[] = [
  'Kota Kendari',
  'Kota Baubau',
  'Kab. Konawe',
  'Kab. Konawe Selatan',
  'Kab. Konawe Utara',
  'Kab. Konawe Kepulauan',
  'Kab. Kolaka',
  'Kab. Kolaka Utara',
  'Kab. Kolaka Timur',
  'Kab. Bombana',
  'Kab. Muna',
  'Kab. Muna Barat',
  'Kab. Buton',
  'Kab. Buton Selatan',
  'Kab. Buton Tengah',
  'Kab. Buton Utara',
  'Kab. Wakatobi',
];

export const JENJANG_OPTIONS: Jenjang[] = ['SMA', 'SMK', 'SLB'];
export const STATUS_SEKOLAH_OPTIONS: StatusSekolah[] = ['Negeri', 'Swasta'];
export const AKREDITASI_OPTIONS: Akreditasi[] = ['A', 'B', 'C', 'Belum Terakreditasi'];
export const KURIKULUM_OPTIONS: Kurikulum[] = ['Kurikulum Merdeka', 'K-13', 'Kombinasi'];
export const SUMBER_LISTRIK_OPTIONS: SumberListrik[] = [
  'PLN',
  'PLTS / Tenaga Surya',
  'Genset',
  'Campuran',
  'Belum Ada',
];
export const AKSES_INTERNET_OPTIONS: AksesInternet[] = [
  'Fiber Optik',
  'VSAT / Starlink',
  'Seluler 4G/5G',
  'Belum Ada',
];
export const SUMBER_AIR_OPTIONS: SumberAir[] = [
  'PDAM',
  'Sumur Bor',
  'Sumur Gali',
  'Mata Air',
  'Belum Ada',
];
export const STATUS_TANAH_OPTIONS: StatusTanah[] = [
  'Milik Pemda / Pemerintah',
  'Yayasan',
  'Hibah',
  'Sewa / Pinjam',
];
export const KONDISI_OPTIONS: KondisiSarpras[] = ['Baik', 'Rusak Ringan', 'Rusak Berat'];

export const STATUS_EKONOMI_OPTIONS: StatusEkonomi[] = ['Mampu', 'Tidak Mampu'];
export const STATUS_BANTUAN_OPTIONS: StatusBantuan[] = [
  'Penerima PIP',
  'Penerima KIP',
  'Tidak Menerima KIP/PIP',
];

export const KELAS_SUGGESTIONS_BY_JENJANG: Record<Jenjang, string[]> = {
  SMA: ['X-1', 'X-2', 'XI IPA 1', 'XI IPS 1', 'XII IPA 1', 'XII IPS 1'],
  SMK: ['X TKJ 1', 'X AKL 1', 'XI TKJ 1', 'XI OTKP 1', 'XII TKJ 1', 'XII TKR 1'],
  SLB: ['SDLB I', 'SDLB IV', 'SMPLB VII', 'SMPLB IX', 'SMALB X', 'SMALB XII'],
};

export const JENIS_RUANG_OPTIONS: string[] = [
  'Ruang Kelas',
  'Laboratorium IPA / Fisika / Kimia / Biologi',
  'Laboratorium Komputer / TIK',
  'Laboratorium Bahasa',
  'Bengkel / Ruang Praktik Siswa (SMK)',
  'Ruang Terapi / Layanan Khusus (SLB)',
  'Perpustakaan',
  'Ruang Kepala Sekolah',
  'Ruang Guru & Tata Usaha',
  'Ruang UKS & BK',
  'Ruang Ibadah / Musholla',
  'Toilet / Sanitasi Siswa & Guru',
  'Aula / Ruang Serbaguna',
  'Asrama / Rumah Dinas / Lainnya',
];

export const KATEGORI_ALAT_OPTIONS: string[] = [
  'TIK & Komputer',
  'Mebelair (Meja, Kursi, Lemari)',
  'Alat Praktik Lab / Bengkel Kejuruan',
  'Alat Bantu Pembelajaran SLB',
  'Media Pembelajaran & Buku',
  'Elektronik, AC & Proyektor',
  'Sarana Olahraga & Seni',
  'Peralatan Lainnya',
];

export const SUMBER_DANA_OPTIONS: string[] = [
  'BOS Reguler / Kinerja',
  'DAK Fisik',
  'APBD Provinsi Sultra',
  'APBN / Kemendikdasmen',
  'Hibah / Komite / Yayasan',
];

export const JENIS_USULAN_OPTIONS: JenisUsulan[] = ['Gedung / Ruang', 'Peralatan'];
export const JENIS_PENGADAAN_BY_USULAN: Record<JenisUsulan, string[]> = {
  'Gedung / Ruang': [
    'Pembangunan Ruang Kelas Baru (RKB)',
    'Pembangunan Lab / Bengkel / Perpustakaan',
    'Rehabilitasi Berat Gedung / Atap',
    'Rehabilitasi Sedang / Ringan',
    'Pembangunan Toilet / Sanitasi',
    'Pembangunan Pagar / Aksesibilitas SLB',
  ],
  Peralatan: [
    'Pengadaan Peralatan TIK / Komputer',
    'Pengadaan Alat Praktik Kejuruan (SMK)',
    'Pengadaan Alat Lab IPA / Bahasa',
    'Pengadaan Alat Bantu / Terapi SLB',
    'Pengadaan Mebelair Kelas',
    'Penggantian Peralatan Rusak Berat',
  ],
};

export const SATUAN_OPTIONS: string[] = ['Ruang', 'Unit', 'Paket', 'Set', 'm²'];
export const PRIORITAS_OPTIONS: PrioritasUsulan[] = ['Mendesak', 'Tinggi', 'Sedang'];
export const STATUS_USULAN_OPTIONS: StatusUsulan[] = [
  'Diusulkan',
  'Diproses Dinas',
  'Disetujui',
  'Ditolak',
];

export const KATEGORI_EKSKUL_OPTIONS: string[] = [
  'Kepramukaan & Kepemimpinan',
  'Olahraga',
  'Seni & Budaya Daerah',
  'Sains, Riset & Teknologi',
  'Keagamaan',
  'Keterampilan & Vokasi',
  'PMR, UKS & Lingkungan Hidup',
];

export const SARPRAS_EKSKUL_SUGGESTIONS: string[] = [
  'Lapangan Olahraga (Voli / Basket / Futsal)',
  'Peralatan Olahraga (Bola, Net, Raket, Matras)',
  'Perlengkapan Pramuka (Tenda, Tongkat, Tali, Kompas)',
  'Kostum & Alat Musik Seni Daerah',
  'Perlengkapan Paskibra (Seragam, Bendera, Tiang)',
  'Peralatan PMR & UKS (Tandu, Kotak P3K, Obat)',
  'Alat Praktik Sains, Robotika & Komputer',
  'Perlengkapan Keagamaan (Al-Quran, Sound System, Hadroh)',
  'Alat Keterampilan & Vokasi / Tata Boga / Kerajinan',
  'Belum Ada Sarpras',
];

export const KONDISI_SARPRAS_EKSKUL_OPTIONS: Exclude<KondisiSarprasEkskul, ''>[] = [
  'Baik',
  'Rusak Ringan',
  'Rusak Berat',
  'Tidak Ada',
];

export const TINDAK_LANJUT_EKSKUL_OPTIONS: Exclude<TindakLanjutEkskul, ''>[] = [
  'Pengadaan Baru',
  'Perbaikan',
  'Penambahan',
  'Penggantian',
];

// Validation helpers synchronized verbatim with firebase-blueprint.json
export const NPSN_REGEX = /^[0-9]{8,12}$/;

export function clampString(value: string, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

export function clampNumber(value: number, min: number, max: number): number {
  const num = Number.isFinite(value) ? value : min;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function computeDominantCondition(
  baik: number,
  ringan: number,
  berat: number
): KondisiSarpras {
  if (berat > 0 && berat >= ringan && berat >= baik) return 'Rusak Berat';
  if (ringan > 0 && ringan >= baik) return 'Rusak Ringan';
  return 'Baik';
}
