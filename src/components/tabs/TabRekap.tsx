import { CheckCircle2, Circle, Download, Printer } from 'lucide-react';
import {
  Building,
  Equipment,
  Extracurricular,
  Proposal,
  School,
  Student,
  TabKey,
} from '../../types/education';
import { exportFullSchoolCsv, formatNumber, formatRupiah } from '../../utils/exportUtils';

interface TabRekapProps {
  school: School;
  students: Student[];
  buildings: Building[];
  equipment: Equipment[];
  proposals: Proposal[];
  extracurriculars: Extracurricular[];
  onNavigateTab: (tab: TabKey) => void;
}

export function TabRekap({
  school,
  students,
  buildings,
  equipment,
  proposals,
  extracurriculars,
  onNavigateTab,
}: TabRekapProps) {
  const siswaL = students.filter((s) => s.jenisKelamin === 'L').length;
  const siswaP = students.filter((s) => s.jenisKelamin === 'P').length;
  const totalSiswa = students.length;
  const totalMampu = students.filter((s) => s.statusEkonomi === 'Mampu').length;
  const totalTidakMampu = students.filter((s) => s.statusEkonomi === 'Tidak Mampu').length;
  const totalKip = students.filter((s) => s.statusBantuan === 'Penerima KIP').length;
  const totalPip = students.filter((s) => s.statusBantuan === 'Penerima PIP').length;
  const totalBelum = students.filter(
    (s) => s.statusEkonomi === 'Tidak Mampu' && s.statusBantuan === 'Tidak Menerima KIP/PIP'
  ).length;
  const totalKelas = new Set(students.map((s) => s.kelas).filter(Boolean)).size;

  const gdgBaik = buildings.filter((b) => b.kondisi === 'Baik').reduce((s, b) => s + b.jumlahUnit, 0);
  const gdgRingan = buildings
    .filter((b) => b.kondisi === 'Rusak Ringan')
    .reduce((s, b) => s + b.jumlahUnit, 0);
  const gdgBerat = buildings
    .filter((b) => b.kondisi === 'Rusak Berat')
    .reduce((s, b) => s + b.jumlahUnit, 0);

  const alatBaik = equipment.reduce((s, e) => s + e.jumlahBaik, 0);
  const alatRingan = equipment.reduce((s, e) => s + e.jumlahRusakRingan, 0);
  const alatBerat = equipment.reduce((s, e) => s + e.jumlahRusakBerat, 0);

  const totalEstimasi = proposals.reduce((s, p) => s + p.estimasiAnggaran, 0);
  const ekskulAktif = extracurriculars.filter((e) => e.statusAktif === 'Aktif').length;

  const checklist: { tab: TabKey; label: string; done: boolean; detail: string }[] = [
    {
      tab: 'identitas',
      label: '01. Identitas Sekolah',
      done: Boolean(school.npsn && school.namaKepalaSekolah && school.alamat),
      detail: `${school.jenjang} ${school.statusSekolah} · NPSN ${school.npsn}`,
    },
    {
      tab: 'siswa',
      label: '02. Data Siswa',
      done: students.length > 0,
      detail: `${formatNumber(totalSiswa)} siswa · ${totalKelas} kelas`,
    },
    {
      tab: 'gedung',
      label: '03. Data Gedung & Ruang',
      done: buildings.length > 0,
      detail: `${formatNumber(gdgBaik + gdgRingan + gdgBerat)} ruang terdata`,
    },
    {
      tab: 'peralatan',
      label: '04. Data Peralatan',
      done: equipment.length > 0,
      detail: `${formatNumber(alatBaik + alatRingan + alatBerat)} unit alat`,
    },
    {
      tab: 'usulan',
      label: '05. Usulan Kebutuhan',
      done: proposals.length > 0,
      detail: `${proposals.length} usulan diajukan`,
    },
    {
      tab: 'ekskul',
      label: '06. Ekstrakurikuler',
      done: extracurriculars.length > 0,
      detail: `${ekskulAktif} kegiatan aktif`,
    },
  ];

  const completedCount = checklist.filter((c) => c.done).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Ringkasan Profil &amp; Laporan Sekolah</h2>
          <p className="text-sm text-slate-600 mt-1">
            {school.namaSekolah} · NPSN {school.npsn} · {school.kabupatenKota}, Sulawesi Tenggara
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 no-print">
          <button
            type="button"
            onClick={() =>
              exportFullSchoolCsv(
                school,
                students,
                buildings,
                equipment,
                proposals,
                extracurriculars
              )
            }
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Unduh CSV Lengkap
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Cetak Laporan
          </button>
        </div>
      </div>

      {/* Checklist Kelengkapan 6 Tab */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 no-print">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-slate-900">Kelengkapan Pengisian 6 Tab Utama</h3>
          <span className="text-xs font-mono tabular-nums font-semibold text-[#0F4C81]">
            {completedCount} / 6 modul terisi
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {checklist.map((c) => (
            <button
              key={c.tab}
              type="button"
              onClick={() => onNavigateTab(c.tab)}
              className="flex items-start gap-3 p-3.5 text-left border border-slate-200 hover:border-[#0F4C81]/50 hover:bg-slate-50 rounded-lg transition-colors"
            >
              {c.done ? (
                <CheckCircle2 className="w-4 h-4 text-[#15803D] mt-0.5 shrink-0" />
              ) : (
                <Circle className="w-4 h-4 text-slate-300 mt-0.5 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">{c.label}</p>
                <p className="text-xs text-slate-500 mt-0.5 truncate">{c.detail}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Ringkasan Eksekutif (Siap Cetak) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-sm font-bold text-slate-900 pb-3 mb-4 border-b border-slate-100">
            Ringkasan Identitas &amp; Utilitas
          </h3>
          <dl className="grid grid-cols-2 gap-y-3 gap-x-4 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Jenjang / Status</dt>
              <dd className="font-medium text-slate-900">
                {school.jenjang} {school.statusSekolah}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Kepala Sekolah</dt>
              <dd className="font-medium text-slate-900">{school.namaKepalaSekolah || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Sumber Listrik</dt>
              <dd className="font-medium text-slate-900 font-mono tabular-nums">
                {school.sumberListrik} ({formatNumber(school.dayaListrikVa)} VA)
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Akses Internet</dt>
              <dd className="font-medium text-slate-900 font-mono tabular-nums">
                {school.aksesInternet} ({school.kecepatanInternetMbps} Mbps)
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Air Bersih &amp; Lahan</dt>
              <dd className="font-medium text-slate-900 font-mono tabular-nums">
                {school.sumberAir} · {formatNumber(school.luasTanahM2)} m²
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Operator Sekolah</dt>
              <dd className="font-medium text-slate-900">
                {school.namaOperator || '—'}
                {school.teleponOperator ? ` (${school.teleponOperator})` : ''}
              </dd>
            </div>
          </dl>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-sm font-bold text-slate-900 pb-3 mb-4 border-b border-slate-100">
            Ringkasan Peserta Didik &amp; Bantuan Sosial
          </h3>
          <dl className="grid grid-cols-2 gap-y-3 gap-x-4 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Total Siswa ({totalKelas} Kelas)</dt>
              <dd className="text-lg font-bold font-mono tabular-nums text-slate-900">
                {formatNumber(totalSiswa)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Komposisi Gender</dt>
              <dd className="font-medium font-mono tabular-nums text-slate-900 mt-1">
                L: {formatNumber(siswaL)} · P: {formatNumber(siswaP)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Mampu / Tidak Mampu</dt>
              <dd className="font-bold font-mono tabular-nums text-slate-900">
                {formatNumber(totalMampu)} / {formatNumber(totalTidakMampu)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Penerima PIP / KIP</dt>
              <dd className="font-medium font-mono tabular-nums text-[#15803D]">
                PIP: {formatNumber(totalPip)} · KIP: {formatNumber(totalKip)}
              </dd>
            </div>
            <div className="col-span-2 pt-2 border-t border-slate-100">
              <dt className="text-xs text-[#B91C1C] font-semibold">
                Siswa Tidak Mampu Belum Menerima KIP / PIP
              </dt>
              <dd className="text-lg font-bold font-mono tabular-nums text-[#B91C1C]">
                {formatNumber(totalBelum)} siswa
              </dd>
            </div>
          </dl>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-sm font-bold text-slate-900 pb-3 mb-4 border-b border-slate-100">
            Kondisi Gedung &amp; Peralatan (3 Kategori)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-slate-500 border-b border-slate-100">
                  <th className="text-left py-2 font-semibold">Komponen</th>
                  <th className="text-right py-2 font-semibold text-[#15803D]">Baik</th>
                  <th className="text-right py-2 font-semibold text-[#B45309]">Rusak Ringan</th>
                  <th className="text-right py-2 font-semibold text-[#B91C1C]">Rusak Berat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                <tr>
                  <td className="py-2.5 font-sans font-medium text-slate-900">Gedung / Ruang</td>
                  <td className="py-2.5 text-right text-[#15803D]">{formatNumber(gdgBaik)}</td>
                  <td className="py-2.5 text-right text-[#B45309]">{formatNumber(gdgRingan)}</td>
                  <td className="py-2.5 text-right text-[#B91C1C] font-semibold">
                    {formatNumber(gdgBerat)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 font-sans font-medium text-slate-900">Unit Peralatan</td>
                  <td className="py-2.5 text-right text-[#15803D]">{formatNumber(alatBaik)}</td>
                  <td className="py-2.5 text-right text-[#B45309]">{formatNumber(alatRingan)}</td>
                  <td className="py-2.5 text-right text-[#B91C1C] font-semibold">
                    {formatNumber(alatBerat)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-sm font-bold text-slate-900 pb-3 mb-4 border-b border-slate-100">
            Usulan Kebutuhan &amp; Ekstrakurikuler
          </h3>
          <dl className="grid grid-cols-2 gap-y-3 gap-x-4 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Jumlah Usulan Kebutuhan</dt>
              <dd className="font-bold font-mono tabular-nums text-slate-900">
                {formatNumber(proposals.length)} usulan
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Total Estimasi Usulan</dt>
              <dd className="font-bold font-mono tabular-nums text-[#0F4C81]">
                {formatRupiah(totalEstimasi)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Kegiatan Ekstrakurikuler</dt>
              <dd className="font-bold font-mono tabular-nums text-slate-900">
                {formatNumber(extracurriculars.length)} ({ekskulAktif} aktif)
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Status Kepemilikan Tanah</dt>
              <dd className="font-semibold text-slate-900">
                {school.statusTanah || '—'}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}
