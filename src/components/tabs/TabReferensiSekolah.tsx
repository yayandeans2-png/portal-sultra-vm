import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { MASTER_SEKOLAH_SULTRA, MasterSchoolRef } from '../../data/masterSekolahSultra';
import {
  Jenjang,
  JENJANG_OPTIONS,
  KABUPATEN_SULTRA,
  School,
} from '../../types/education';
import {
  bulkDeleteEmptySchools,
  hasSchoolIdentityInput,
  SchoolDashboardMetrics,
  SchoolFormInput,
} from '../../services/firestoreService';
import { downloadCsv, formatNumber } from '../../utils/exportUtils';
import { MasterRekapImporterCard } from '../MasterRekapImporterCard';

interface TabReferensiSekolahProps {
  currentUid: string;
  defaultOperatorName: string;
  isAdmin: boolean;
  registeredSchools: School[];
  dashboardMetrics: SchoolDashboardMetrics[];
  metricsLoading: boolean;
  onSelectRegisteredSchool: (schoolId: string) => void;
  onStartFromReference: (input: SchoolFormInput) => Promise<void>;
  onBulkSynced: () => Promise<void>;
}

const PAGE_SIZE = 50;

export function buildSchoolFormFromRef(
  ref: MasterSchoolRef,
  defaultOperatorName: string
): SchoolFormInput {
  return {
    npsn: ref.npsn,
    namaSekolah: ref.namaSekolah,
    jenjang: ref.jenjang,
    statusSekolah: ref.statusSekolah,
    kabupatenKota: ref.kabupatenKota,
    kecamatan: '',
    alamat: '',
    kodePos: '',
    namaKepalaSekolah: '',
    nipKepalaSekolah: '',
    teleponSekolah: '',
    emailSekolah: '',
    namaOperator: defaultOperatorName,
    teleponOperator: '',
    akreditasi: 'B',
    kurikulum: 'Kurikulum Merdeka',
    sumberListrik: 'PLN',
    dayaListrikVa: 13200,
    aksesInternet: 'Fiber Optik',
    kecepatanInternetMbps: 50,
    penyediaInternet: '',
    sumberAir: 'PDAM',
    luasTanahM2: 0,
    statusTanah:
      ref.statusSekolah === 'Negeri' ? 'Milik Pemda / Pemerintah' : 'Yayasan',
    statusPendataan: 'draft',
    catatanVerifikasi: '',
  };
}

export function TabReferensiSekolah({
  currentUid,
  defaultOperatorName,
  isAdmin,
  registeredSchools,
  dashboardMetrics,
  metricsLoading,
  onSelectRegisteredSchool,
  onStartFromReference,
  onBulkSynced,
}: TabReferensiSekolahProps) {
  const [filterJenjang, setFilterJenjang] = useState<'Semua' | Jenjang>('Semua');
  const [filterKab, setFilterKab] = useState<string>('Semua');
  const [filterDataStatus, setFilterDataStatus] = useState<'Semua' | 'sudah' | 'belum'>('Semua');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [startingNpsn, setStartingNpsn] = useState<string | null>(null);
  const [confirmCleanup, setConfirmCleanup] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [cleanProgress, setCleanProgress] = useState<{ done: number; total: number } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const registeredByNpsn = useMemo(() => {
    const map = new Map<string, School>();
    registeredSchools.forEach((s) => {
      map.set(s.npsn.replace(/\D/g, ''), s);
    });
    return map;
  }, [registeredSchools]);

  const metricsBySchoolId = useMemo(() => {
    const map = new Map<string, SchoolDashboardMetrics>();
    dashboardMetrics.forEach((m) => {
      map.set(m.school.id, m);
    });
    return map;
  }, [dashboardMetrics]);

  const hasActualInput = (reg: School | undefined): boolean => {
    if (!reg) return false;
    const m = metricsBySchoolId.get(reg.id);
    if (m) return m.hasOperatorInput;
    return hasSchoolIdentityInput(reg);
  };

  const emptySyncedSchools = useMemo(() => {
    if (metricsLoading) return [];
    return registeredSchools.filter((s) => !hasActualInput(s));
  }, [registeredSchools, metricsBySchoolId, metricsLoading]);

  const counts = useMemo(() => {
    let sma = 0;
    let smk = 0;
    let slb = 0;
    let terdata = 0;
    MASTER_SEKOLAH_SULTRA.forEach((s) => {
      if (s.jenjang === 'SMA') sma += 1;
      else if (s.jenjang === 'SMK') smk += 1;
      else if (s.jenjang === 'SLB') slb += 1;
      const reg = registeredByNpsn.get(s.npsn);
      if (hasActualInput(reg)) terdata += 1;
    });
    return {
      total: MASTER_SEKOLAH_SULTRA.length,
      sma,
      smk,
      slb,
      terdata,
    };
  }, [registeredByNpsn, metricsBySchoolId]);

  const countByKab = useMemo(() => {
    const map: Record<string, number> = {};
    MASTER_SEKOLAH_SULTRA.forEach((s) => {
      map[s.kabupatenKota] = (map[s.kabupatenKota] || 0) + 1;
    });
    return map;
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return MASTER_SEKOLAH_SULTRA.filter((s) => {
      if (filterJenjang !== 'Semua' && s.jenjang !== filterJenjang) return false;
      if (filterKab !== 'Semua' && s.kabupatenKota !== filterKab) return false;
      const reg = registeredByNpsn.get(s.npsn);
      const reported = hasActualInput(reg);
      if (filterDataStatus === 'sudah' && !reported) return false;
      if (filterDataStatus === 'belum' && reported) return false;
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
  }, [filterJenjang, filterKab, filterDataStatus, search, registeredByNpsn, metricsBySchoolId]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const handleStartSchool = async (ref: MasterSchoolRef) => {
    setStartingNpsn(ref.npsn);
    setFeedback(null);
    try {
      await onStartFromReference(buildSchoolFormFromRef(ref, defaultOperatorName));
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mendaftarkan sekolah dari tabel acuan.',
      });
    } finally {
      setStartingNpsn(null);
    }
  };

  const handleCleanupEmptySchools = async () => {
    if (emptySyncedSchools.length === 0) return;
    setCleaning(true);
    setFeedback(null);
    setCleanProgress({ done: 0, total: emptySyncedSchools.length });
    try {
      const res = await bulkDeleteEmptySchools(emptySyncedSchools, (done, total) =>
        setCleanProgress({ done, total })
      );
      await onBulkSynced();
      setConfirmCleanup(false);
      setFeedback({
        type: 'success',
        text: `Berhasil membersihkan ${formatNumber(
          res.deleted
        )} sekolah kosong yang belum pernah diinput operator. Sekolah yang sudah memiliki data tetap aman.${
          res.failed > 0 ? ` (${formatNumber(res.failed)} gagal)` : ''
        }`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membersihkan sekolah kosong.',
      });
    } finally {
      setCleaning(false);
      setCleanProgress(null);
    }
  };

  const handleExportReferenceCsv = () => {
    const headers = [
      'No',
      'NPSN',
      'Nama Sekolah',
      'Satuan Pendidikan',
      'Status Sekolah',
      'Kabupaten / Kota',
      'Status Pendataan',
    ];
    const rows = filtered.map((s, idx) => {
      const reg = registeredByNpsn.get(s.npsn);
      const statusLabel = hasActualInput(reg) ? 'Sudah Menginput' : 'Belum Menginput';
      return [
        idx + 1,
        s.npsn,
        s.namaSekolah,
        s.jenjang,
        s.statusSekolah,
        s.kabupatenKota,
        statusLabel,
      ];
    });
    downloadCsv(`Database_Acuan_Sekolah_Sultra_${filtered.length}.csv`, headers, rows);
  };

  const pctTerdata =
    counts.total > 0 ? Math.round((counts.terdata / counts.total) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Database &amp; Tabel Acuan Sekolah Sultra
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Daftar induk resmi {formatNumber(counts.total)} satuan pendidikan SMA, SMK, dan SLB
            pada 17 Kabupaten/Kota Provinsi Sulawesi Tenggara. Status &ldquo;Sudah Menginput&rdquo;
            hanya aktif jika operator sudah mengisi data sekolah/siswa/sarpras.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportReferenceCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Unduh CSV
          </button>
        </div>
      </div>

      {isAdmin && (
        <MasterRekapImporterCard
          currentUid={currentUid}
          registeredSchools={registeredSchools}
          dashboardMetrics={dashboardMetrics}
          loading={metricsLoading}
          onImported={onBulkSynced}
        />
      )}

      {isAdmin && emptySyncedSchools.length > 0 && !metricsLoading && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                Terdapat {formatNumber(emptySyncedSchools.length)} kerangka sekolah kosong di
                database (belum pernah diinput operator)
              </p>
              <p className="text-xs text-amber-900/90 mt-0.5">
                Sekolah kosong ini berasal dari sinkronisasi acuan sebelumnya. Anda dapat
                membersihkannya agar database hanya berisi sekolah yang benar-benar sudah diinput
                operator (data yang sudah diisi tidak akan terhapus).
              </p>
            </div>
          </div>

          {!confirmCleanup ? (
            <button
              type="button"
              onClick={() => setConfirmCleanup(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#B91C1C] bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Bersihkan {formatNumber(emptySyncedSchools.length)} Sekolah Kosong
            </button>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={cleaning}
                onClick={() => setConfirmCleanup(false)}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={cleaning}
                onClick={() => void handleCleanupEmptySchools()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#B91C1C] hover:bg-red-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {cleaning && cleanProgress
                  ? `Menghapus (${cleanProgress.done}/${cleanProgress.total})...`
                  : 'Ya, Hapus Sekolah Kosong'}
              </button>
            </div>
          )}
        </div>
      )}

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-center gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-[#15803D]'
              : 'bg-red-50 border-red-200 text-[#B91C1C]'
          }`}
        >
          {feedback.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Ringkasan Master Acuan */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Acuan Sultra</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatNumber(counts.total)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">17 Kabupaten / Kota</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">SMA</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F4C81] mt-1">
            {formatNumber(counts.sma)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">Satuan pendidikan</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">SMK</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F4C81] mt-1">
            {formatNumber(counts.smk)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">Satuan pendidikan</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">SLB</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0F4C81] mt-1">
            {formatNumber(counts.slb)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">Satuan pendidikan</p>
        </div>
        <div className="col-span-2 lg:col-span-1 bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Sudah Menginput</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
            {metricsLoading ? '...' : formatNumber(counts.terdata)}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
            {metricsLoading ? 'Memeriksa data...' : `${pctTerdata}% dari total acuan`}
          </p>
        </div>
      </div>

      {/* Filter & Pencarian */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['Semua', ...JENJANG_OPTIONS] as const).map((j) => (
              <button
                key={j}
                type="button"
                onClick={() => {
                  setFilterJenjang(j);
                  setPage(1);
                }}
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
            onChange={(e) => {
              setFilterKab(e.target.value);
              setPage(1);
            }}
            aria-label="Filter kabupaten atau kota"
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
          >
            <option value="Semua">Semua Kab/Kota ({formatNumber(counts.total)})</option>
            {KABUPATEN_SULTRA.map((kab) => (
              <option key={kab} value={kab}>
                {kab} ({countByKab[kab] || 0})
              </option>
            ))}
          </select>

          <select
            value={filterDataStatus}
            onChange={(e) => {
              setFilterDataStatus(e.target.value as 'Semua' | 'sudah' | 'belum');
              setPage(1);
            }}
            aria-label="Filter status pendataan"
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
          >
            <option value="Semua">Semua Status Pendataan</option>
            <option value="sudah">Sudah Menginput</option>
            <option value="belum">Belum Menginput</option>
          </select>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari NPSN atau nama sekolah..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
          />
        </div>
      </div>

      {/* Tabel Acuan Sekolah */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Tidak ada sekolah acuan yang cocok dengan filter pencarian.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="text-center px-3 py-3 whitespace-nowrap w-12">No.</th>
                    <th className="text-left px-3 py-3 whitespace-nowrap">NPSN</th>
                    <th className="text-left px-3 py-3 whitespace-nowrap">Nama Sekolah</th>
                    <th className="text-left px-3 py-3 whitespace-nowrap">Satuan Pendidikan</th>
                    <th className="text-left px-3 py-3 whitespace-nowrap">Kabupaten / Kota</th>
                    <th className="text-left px-3 py-3 whitespace-nowrap">Status Pendataan</th>
                    <th className="text-right px-4 py-3 whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginated.map((row, idx) => {
                    const rowNo = (safePage - 1) * PAGE_SIZE + idx + 1;
                    const reg = registeredByNpsn.get(row.npsn);
                    const reported = hasActualInput(reg);
                    const isStarting = startingNpsn === row.npsn;
                    return (
                      <tr key={row.npsn} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-3 py-2.5 text-center font-mono tabular-nums text-xs text-slate-500">
                          {rowNo}
                        </td>
                        <td className="px-3 py-2.5 font-mono tabular-nums text-xs font-semibold text-slate-700 whitespace-nowrap">
                          {row.npsn}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-slate-900">
                          {row.namaSekolah}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-xs text-slate-700">
                          <span className="font-semibold text-slate-900">{row.jenjang}</span>
                          <span className="text-slate-400"> · </span>
                          <span>{row.statusSekolah}</span>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-xs text-slate-700">
                          {row.kabupatenKota}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {reported ? (
                            <span className="text-xs font-semibold text-[#15803D]">
                              Sudah Menginput
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">Belum Menginput</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          {reg ? (
                            <button
                              type="button"
                              onClick={() => onSelectRegisteredSchool(reg.id)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F4C81] hover:underline whitespace-nowrap"
                            >
                              Buka 6 Tab
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isStarting || cleaning}
                              onClick={() => void handleStartSchool(row)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#0F4C81] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              {isStarting ? 'Memproses...' : 'Mulai Pendataan'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Paginasi */}
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
              <p>
                Menampilkan{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {formatNumber((safePage - 1) * PAGE_SIZE + 1)}–
                  {formatNumber(Math.min(safePage * PAGE_SIZE, filtered.length))}
                </strong>{' '}
                dari{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {formatNumber(filtered.length)}
                </strong>{' '}
                sekolah acuan
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Sebelumnya
                </button>
                <span className="font-mono tabular-nums px-2">
                  Hal {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-md font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 whitespace-nowrap"
                >
                  Berikutnya
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
