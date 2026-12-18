import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Database,
  Download,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Jenjang,
  JENJANG_OPTIONS,
  KABUPATEN_SULTRA,
  School,
} from '../../types/education';
import { MASTER_SEKOLAH_SULTRA } from '../../data/masterSekolahSultra';
import {
  hasSchoolIdentityInput,
  normalizeDuplicateKey,
  SchoolDashboardMetrics,
} from '../../services/firestoreService';
import { exportSchoolsSummaryCsv, formatNumber } from '../../utils/exportUtils';

interface TabProvinsiProps {
  schools: School[];
  dashboardMetrics: SchoolDashboardMetrics[];
  activeSchoolId: string | null;
  onSelectSchool: (schoolId: string) => void;
  onOpenReference: () => void;
  onDeleteSchool?: (school: School) => Promise<void>;
}

const MASTER_NPSN_SET = new Set(
  MASTER_SEKOLAH_SULTRA.map((m) => m.npsn.replace(/\D/g, ''))
);

export function TabProvinsi({
  schools,
  dashboardMetrics,
  activeSchoolId,
  onSelectSchool,
  onOpenReference,
  onDeleteSchool,
}: TabProvinsiProps) {
  const [filterJenjang, setFilterJenjang] = useState<'Semua' | Jenjang>('Semua');
  const [filterKab, setFilterKab] = useState<string>('Semua');
  const [filterInputStatus, setFilterInputStatus] = useState<'Semua' | 'sudah' | 'belum'>('Semua');
  const [onlyAnomalous, setOnlyAnomalous] = useState(false);
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const metricsBySchoolId = useMemo(() => {
    const map = new Map<string, SchoolDashboardMetrics>();
    dashboardMetrics.forEach((m) => map.set(m.school.id, m));
    return map;
  }, [dashboardMetrics]);

  const hasInput = (s: School): boolean => {
    const m = metricsBySchoolId.get(s.id);
    if (m) return m.hasOperatorInput;
    return hasSchoolIdentityInput(s);
  };

  const anomalyMap = useMemo(() => {
    const npsnCounts = new Map<string, number>();
    const nameKabCounts = new Map<string, number>();

    schools.forEach((s) => {
      const cleanNpsn = s.npsn.replace(/\D/g, '');
      if (cleanNpsn) {
        npsnCounts.set(cleanNpsn, (npsnCounts.get(cleanNpsn) || 0) + 1);
      }
      const nameKab = `${normalizeDuplicateKey(s.namaSekolah)}|${normalizeDuplicateKey(s.kabupatenKota)}`;
      nameKabCounts.set(nameKab, (nameKabCounts.get(nameKab) || 0) + 1);
    });

    const map = new Map<string, { isDuplicate: boolean; isOutsideMaster: boolean }>();
    schools.forEach((s) => {
      const cleanNpsn = s.npsn.replace(/\D/g, '');
      const nameKab = `${normalizeDuplicateKey(s.namaSekolah)}|${normalizeDuplicateKey(s.kabupatenKota)}`;
      const isDuplicate =
        (cleanNpsn ? (npsnCounts.get(cleanNpsn) || 0) > 1 : false) ||
        (nameKabCounts.get(nameKab) || 0) > 1;
      const isOutsideMaster = !MASTER_NPSN_SET.has(cleanNpsn);
      map.set(s.id, { isDuplicate, isOutsideMaster });
    });

    return map;
  }, [schools]);

  const anomalousCount = useMemo(() => {
    let count = 0;
    anomalyMap.forEach((v) => {
      if (v.isDuplicate || v.isOutsideMaster) count += 1;
    });
    return count;
  }, [anomalyMap]);

  const counts = useMemo(() => {
    const reported = schools.filter((s) => hasInput(s));
    return {
      totalReported: reported.length,
      totalInDb: schools.length,
      sma: reported.filter((s) => s.jenjang === 'SMA').length,
      smk: reported.filter((s) => s.jenjang === 'SMK').length,
      slb: reported.filter((s) => s.jenjang === 'SLB').length,
    };
  }, [schools, metricsBySchoolId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return schools.filter((s) => {
      if (onlyAnomalous) {
        const flags = anomalyMap.get(s.id);
        if (!flags || (!flags.isDuplicate && !flags.isOutsideMaster)) return false;
      }
      if (filterInputStatus === 'sudah' && !hasInput(s)) return false;
      if (filterInputStatus === 'belum' && hasInput(s)) return false;
      if (filterJenjang !== 'Semua' && s.jenjang !== filterJenjang) return false;
      if (filterKab !== 'Semua' && s.kabupatenKota !== filterKab) return false;
      if (
        q &&
        !s.namaSekolah.toLowerCase().includes(q) &&
        !s.npsn.includes(q) &&
        !s.kabupatenKota.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [
    schools,
    onlyAnomalous,
    anomalyMap,
    filterInputStatus,
    metricsBySchoolId,
    filterJenjang,
    filterKab,
    search,
  ]);

  const handleConfirmDelete = async (school: School) => {
    if (!onDeleteSchool) return;
    setDeletingId(school.id);
    setDeleteError(null);
    try {
      await onDeleteSchool(school);
      setConfirmDeleteId(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Gagal menghapus data sekolah.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Rekapitulasi Sekolah Provinsi Sulawesi Tenggara
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Pemantauan pendataan seluruh satuan pendidikan SMA, SMK, dan SLB pada 17
            Kabupaten/Kota.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenReference}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Database className="w-4 h-4" />
            Tabel Acuan ({formatNumber(MASTER_SEKOLAH_SULTRA.length)})
          </button>

          <button
            type="button"
            onClick={() => exportSchoolsSummaryCsv(filtered)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Ekspor Rekap Provinsi (CSV)
          </button>
        </div>
      </div>

      {/* Ringkasan Provinsi */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Sekolah Sudah Menginput</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatNumber(counts.totalReported)}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
            dari {formatNumber(MASTER_SEKOLAH_SULTRA.length)} acuan Sultra
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">SMA Sudah Menginput</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F4C81] mt-1">
            {formatNumber(counts.sma)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">SMK Sudah Menginput</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F4C81] mt-1">
            {formatNumber(counts.smk)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">SLB Sudah Menginput</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F4C81] mt-1">
            {formatNumber(counts.slb)}
          </p>
        </div>
      </div>

      {/* Peringatan Selisih / Duplikat / Di Luar Acuan 595 */}
      {anomalousCount > 0 && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                Terdeteksi {formatNumber(anomalousCount)} entri sekolah duplikat atau di luar Tabel
                Acuan ({formatNumber(MASTER_SEKOLAH_SULTRA.length)} sekolah)
              </p>
              <p className="text-xs text-amber-900/90 mt-0.5">
                Entri tambahan ini berasal dari input manual/uji coba sebelumnya atau NPSN yang
                berbeda dari daftar acuan resmi. Saring dan hapus entri yang tidak diperlukan agar
                jumlah sekolah sesuai dengan acuan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOnlyAnomalous((prev) => !prev)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              onlyAnomalous
                ? 'bg-amber-900 text-white hover:bg-amber-950'
                : 'bg-white text-amber-900 border border-amber-300 hover:bg-amber-100'
            }`}
          >
            {onlyAnomalous
              ? 'Tampilkan Semua Sekolah'
              : `Lihat ${formatNumber(anomalousCount)} Data Dobel / Di Luar Acuan`}
          </button>
        </div>
      )}

      {deleteError && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-[#B91C1C]">
          {deleteError}
        </div>
      )}

      {/* Filter Provinsi */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['Semua', ...JENJANG_OPTIONS] as const).map((j) => (
              <button
                key={j}
                type="button"
                onClick={() => setFilterJenjang(j)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  filterJenjang === j
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {j}
              </button>
            ))}
          </div>

          <select
            value={filterKab}
            onChange={(e) => setFilterKab(e.target.value)}
            aria-label="Filter kabupaten atau kota"
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
          >
            <option value="Semua">Semua Kabupaten / Kota</option>
            {KABUPATEN_SULTRA.map((kab) => (
              <option key={kab} value={kab}>
                {kab}
              </option>
            ))}
          </select>

          <select
            value={filterInputStatus}
            onChange={(e) => setFilterInputStatus(e.target.value as 'Semua' | 'sudah' | 'belum')}
            aria-label="Filter status input"
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
          >
            <option value="Semua">Semua Status Input</option>
            <option value="sudah">Sudah Menginput ({formatNumber(counts.totalReported)})</option>
            <option value="belum">
              Belum Menginput / Kosong ({formatNumber(counts.totalInDb - counts.totalReported)})
            </option>
          </select>
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari NPSN atau nama sekolah..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
          />
        </div>
      </div>

      {/* Tabel Sekolah Se-Sultra */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Tidak ada satuan pendidikan yang cocok dengan kriteria pencarian.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="text-left px-4 py-3 whitespace-nowrap">NPSN &amp; Nama Sekolah</th>
                  <th className="text-left px-3 py-3 whitespace-nowrap">Jenjang</th>
                  <th className="text-left px-3 py-3 whitespace-nowrap">Kabupaten / Kota</th>
                  <th className="text-left px-3 py-3 whitespace-nowrap">Kepala Sekolah</th>
                  <th className="text-left px-3 py-3 whitespace-nowrap">Listrik &amp; Internet</th>
                  <th className="text-right px-4 py-3 whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => {
                  const flags = anomalyMap.get(s.id);
                  const isConfirming = confirmDeleteId === s.id;
                  const isDeleting = deletingId === s.id;
                  return (
                    <tr
                      key={s.id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        s.id === activeSchoolId ? 'bg-[#0F4C81]/[0.03]' : ''
                      }`}
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{s.namaSekolah}</p>
                        <div className="flex flex-wrap items-center gap-2 mt-0.5">
                          <span className="text-xs font-mono text-slate-500">NPSN {s.npsn}</span>
                          {hasInput(s) ? (
                            <span className="text-[11px] font-semibold text-[#15803D]">
                              Sudah Menginput
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">Belum Menginput</span>
                          )}
                          {flags?.isDuplicate && (
                            <span className="text-[11px] font-semibold text-[#B91C1C] bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
                              Duplikat
                            </span>
                          )}
                          {flags?.isOutsideMaster && (
                            <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                              Di luar acuan 595
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-slate-700">
                        {s.jenjang} · {s.statusSekolah}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-slate-700">
                        {s.kabupatenKota}
                      </td>
                      <td className="px-3 py-3 text-slate-700">{s.namaKepalaSekolah || '—'}</td>
                      <td className="px-3 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {s.sumberListrik} · {s.aksesInternet}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-3">
                          <button
                            type="button"
                            onClick={() => onSelectSchool(s.id)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F4C81] hover:underline whitespace-nowrap"
                          >
                            Buka 6 Tab
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>

                          {onDeleteSchool && (
                            isConfirming ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => void handleConfirmDelete(s)}
                                  className="px-2 py-1 text-[11px] font-semibold text-white bg-[#B91C1C] hover:bg-red-800 disabled:opacity-60 rounded transition-colors whitespace-nowrap"
                                >
                                  {isDeleting ? 'Menghapus...' : 'Ya, Hapus'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 rounded transition-colors whitespace-nowrap"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(s.id)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-[#B91C1C] transition-colors whitespace-nowrap"
                                title={`Hapus ${s.namaSekolah}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Hapus
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
