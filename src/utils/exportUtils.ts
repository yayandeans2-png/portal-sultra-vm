import {
  Building,
  Equipment,
  Extracurricular,
  Proposal,
  School,
  Student,
} from '../types/education';

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('id-ID').format(Number.isFinite(n) ? n : 0);
}

export function formatRupiah(n: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(n) ? n : 0);
}

export function formatTanggalIndo(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!year || !month || !day) return isoDate;
  const bulan = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ];
  return `${String(day).padStart(2, '0')} ${bulan[month - 1] || parts[1]} ${year}`;
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function downloadCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const bom = '\uFEFF';
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([bom + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportStudentsCsv(school: School, students: Student[]): void {
  const safeName = school.namaSekolah.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 40);
  const headers = [
    'No',
    'NISN',
    'Nama',
    'L/P',
    'Tanggal Lahir',
    'Kelas',
    'Mampu',
    'Tidak Mampu',
    'Penerima PIP',
    'Penerima KIP',
    'Tidak Menerima KIP/PIP',
  ];
  const rows = students.map((s, idx) => [
    idx + 1,
    s.nisn,
    s.nama,
    s.jenisKelamin,
    s.tanggalLahir,
    s.kelas,
    s.statusEkonomi === 'Mampu' ? 'Ya' : '',
    s.statusEkonomi === 'Tidak Mampu' ? 'Ya' : '',
    s.statusBantuan === 'Penerima PIP' ? 'Ya' : '',
    s.statusBantuan === 'Penerima KIP' ? 'Ya' : '',
    s.statusBantuan === 'Tidak Menerima KIP/PIP' ? 'Ya' : '',
  ]);
  downloadCsv(`Data_Siswa_${school.npsn}_${safeName}.csv`, headers, rows);
}

export function exportFullSchoolCsv(
  school: School,
  students: Student[],
  buildings: Building[],
  equipment: Equipment[],
  proposals: Proposal[],
  ekskuls: Extracurricular[]
): void {
  const safeName = school.namaSekolah.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 40);
  const headers = [
    'Bagian',
    'No / Kode',
    'Nama / Item',
    'Detail 1',
    'Detail 2',
    'Detail 3',
    'Detail 4',
    'Keterangan',
  ];
  const rows: unknown[][] = [];

  rows.push([
    '1. Identitas Sekolah',
    school.npsn,
    school.namaSekolah,
    `${school.jenjang} ${school.statusSekolah}`,
    school.kabupatenKota,
    `Kepsek: ${school.namaKepalaSekolah}`,
    `Listrik: ${school.sumberListrik} (${school.dayaListrikVa} VA) | Internet: ${school.aksesInternet}`,
    school.alamat,
  ]);

  students.forEach((s, idx) => {
    rows.push([
      '2. Data Siswa',
      idx + 1,
      s.nama,
      `NISN: ${s.nisn}`,
      `L/P: ${s.jenisKelamin} | Tgl Lahir: ${s.tanggalLahir}`,
      `Kelas: ${s.kelas}`,
      `Ekonomi: ${s.statusEkonomi}`,
      `Bantuan: ${s.statusBantuan}`,
    ]);
  });

  buildings.forEach((b, idx) => {
    rows.push([
      '3. Data Gedung/Ruang',
      idx + 1,
      b.namaGedung,
      b.jenisRuang,
      `Jumlah: ${b.jumlahUnit} unit`,
      `Kondisi: ${b.kondisi}`,
      '',
      b.keterangan,
    ]);
  });

  equipment.forEach((e) => {
    rows.push([
      '4. Data Peralatan',
      e.namaGedung,
      e.namaAlat,
      e.kategoriAlat,
      `Baik: ${e.jumlahBaik}`,
      `Rusak Ringan: ${e.jumlahRusakRingan}`,
      `Rusak Berat: ${e.jumlahRusakBerat}`,
      `${e.sumberDana} (${e.tahunPerolehan}) ${e.keterangan}`,
    ]);
  });

  proposals.forEach((p) => {
    rows.push([
      '5. Usulan Kebutuhan',
      p.jenisUsulan,
      p.namaUsulan,
      p.jenisPengadaan,
      `Volume: ${p.jumlah} ${p.satuan}`,
      `Prioritas: ${p.prioritas}`,
      `Estimasi: ${formatRupiah(p.estimasiAnggaran)} | Status: ${p.statusUsulan}`,
      p.alasanKebutuhan,
    ]);
  });

  ekskuls.forEach((ek) => {
    const sarprasDetail = ek.sarprasTersedia
      ? `Sarpras: ${ek.sarprasTersedia} (${ek.jumlahAda ?? 0}${ek.kondisiSarpras ? `, ${ek.kondisiSarpras}` : ''})`
      : 'Sarpras: -';
    const kebutuhanDetail = [
      ek.kebutuhanBelumTerpenuhi
        ? `Kebutuhan: ${ek.kebutuhanBelumTerpenuhi} (${ek.jumlahButuh ?? 0})`
        : '',
      ek.tindakLanjut ? `Tindak Lanjut: ${ek.tindakLanjut}` : '',
      ek.prestasiTerakhir ? `Prestasi: ${ek.prestasiTerakhir}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    rows.push([
      '6. Ekstrakurikuler',
      ek.kategori,
      ek.namaEkskul,
      `Pembina: ${ek.pembina || '-'} | Jadwal: ${ek.jadwalLatihan || '-'}`,
      `Peserta L: ${ek.jumlahPesertaL} / P: ${ek.jumlahPesertaP}`,
      `Status: ${ek.statusAktif}`,
      sarprasDetail,
      kebutuhanDetail,
    ]);
  });

  downloadCsv(`Pendataan_Pendidikan_Sultra_${school.npsn}_${safeName}.csv`, headers, rows);
}

export function exportSchoolsSummaryCsv(schools: School[]): void {
  const headers = [
    'NPSN',
    'Nama Sekolah',
    'Jenjang',
    'Status',
    'Kabupaten / Kota',
    'Kecamatan',
    'Kepala Sekolah',
    'Listrik',
    'Daya (VA)',
    'Internet',
  ];
  const rows = schools.map((s) => [
    s.npsn,
    s.namaSekolah,
    s.jenjang,
    s.statusSekolah,
    s.kabupatenKota,
    s.kecamatan,
    s.namaKepalaSekolah,
    s.sumberListrik,
    s.dayaListrikVa,
    s.aksesInternet,
  ]);
  downloadCsv(`Rekap_Sekolah_Sultra_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
}
