import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  Eye,
  FileSpreadsheet,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  computeSchoolStats,
  Jenjang,
  JENJANG_LIST,
  NormalizedMasterSchool,
  PortalSchoolRecord,
} from '../../types/portal';
import { exportRowsToCsv, exportRowsToExcel } from '../../services/portalDataService';
import { formatNumber } from '../../utils/exportUtils';

interface KabupatenSchoolsModalProps {
  kabupatenKota: string | null;
  schools: PortalSchoolRecord[];
  masterSchools: NormalizedMasterSchool[];
  patokanCount: number;
  isAdmin: boolean;
  onClose: () => void;
  onOpenDetail: (record: PortalSchoolRecord) => void;
  onEditSchool: (jenjang: Jenjang, npsn: string) => void;
  onChatSchool?: (school: {
    npsn: string;
    namaSekolah: string;
    jenjang: Jenjang;
    kabupatenKota: string;
  }) => void;
  onDeleteSchool?: (npsn: string) => Promise<void>;
}

type ModalSortKey =
  | 'npsn'
  | 'namaSekolah'
  | 'jenjang'
  | 'statusSekolah'
  | 'statusPengiriman'
  | 'siswa'
  | 'km'
  | 'ruang'
  | 'rusak'
  | 'usulanKurang';

export function KabupatenSchoolsModal({
  kabupatenKota,
  schools,
  masterSchools,
  patokanCount,
  isAdmin,
  onClose,
  onOpenDetail,
  onEditSchool,
  onChatSchool,
  onDeleteSchool,
}: KabupatenSchoolsModalProps) {
  const [statusTab, setStatusTab] = useState<'semua' | 'sudah' | 'belum'>('semua');
  const [filterJenjang, setFilterJenjang] = useState<'Semua' | Jenjang>('Semua');
  const [search, setSearch] = useState('');
  const [exportScope, setExportScope] = useState<'aktif' | 'sudah' | 'belum' | 'semua'>('aktif');
  const [sortState, setSortState] = useState<{ key: ModalSortKey; dir: 'asc' | 'desc' }>({
    key: 'namaSekolah',
    dir: 'asc',
  });
  const [deleteTarget, setDeleteTarget] = useState<{
    npsn: string;
    namaSekolah: string;
    jenjang: Jenjang;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setStatusTab('semua');
    setFilterJenjang('Semua');
    setSearch('');
    setExportScope('aktif');
    setSortState({ key: 'namaSekolah', dir: 'asc' });
    setDeleteTarget(null);
  }, [kabupatenKota]);

  const toggleSort = (key: ModalSortKey) => {
    setSortState((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' }
    );
  };

  const renderSortIcon = (key: ModalSortKey) => {
    if (sortState.key !== key) {
      return <ArrowUpDown className="w-3 h-3 opacity-70 inline-block ml-1 shrink-0 align-middle" />;
    }
    return sortState.dir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-amber-300 inline-block ml-1 shrink-0 align-middle" />
    ) : (
      <ArrowDown className="w-3 h-3 text-amber-300 inline-block ml-1 shrink-0 align-middle" />
    );
  };

  const reportedNpsnSet = useMemo(
    () => new Set(schools.map((s) => s.npsn.replace(/\D/g, ''))),
    [schools]
  );

  const unreportedMasterSchools = useMemo(
    () => masterSchools.filter((m) => !reportedNpsnSet.has(m.npsn.replace(/\D/g, ''))),
    [masterSchools, reportedNpsnSet]
  );

  const filteredSudah = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = schools
      .filter((s) => {
        if (filterJenjang !== 'Semua' && s.identitas.jenjang !== filterJenjang) return false;
        if (
          q &&
          !s.identitas.namaSekolah.toLowerCase().includes(q) &&
          !s.npsn.includes(q)
        ) {
          return false;
        }
        return true;
      })
      .map((rec) => ({ rec, stats: computeSchoolStats(rec) }));

    const dirMult = sortState.dir === 'asc' ? 1 : -1;
    return [...base].sort((a, b) => {
      const getVal = (item: typeof base[number]): string | number => {
        switch (sortState.key) {
          case 'npsn':
            return item.rec.npsn;
          case 'jenjang':
            return item.rec.identitas.jenjang;
          case 'statusSekolah':
            return item.rec.identitas.statusSekolah;
          case 'statusPengiriman':
            return 0;
          case 'siswa':
            return item.stats.rekapSiswa.totalSiswa;
          case 'km':
            return item.stats.rekapSiswa.totalKurangMampu;
          case 'ruang':
            return item.stats.totalRuang;
          case 'rusak':
            return item.stats.ruangRusakTotal;
          case 'usulanKurang':
            return item.stats.totalUsulanKurang;
          default:
            return item.rec.identitas.namaSekolah;
        }
      };
      const va = getVal(a);
      const vb = getVal(b);
      if (typeof va === 'number' && typeof vb === 'number') {
        return (va - vb) * dirMult;
      }
      return String(va).localeCompare(String(vb), 'id') * dirMult;
    });
  }, [schools, filterJenjang, search, sortState]);

  const filteredBelum = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = unreportedMasterSchools.filter((m) => {
      if (filterJenjang !== 'Semua' && m.jenjang !== filterJenjang) return false;
      if (
        q &&
        !m.namaSekolah.toLowerCase().includes(q) &&
        !m.npsn.includes(q)
      ) {
        return false;
      }
      return true;
    });

    const dirMult = sortState.dir === 'asc' ? 1 : -1;
    return [...base].sort((a, b) => {
      const getVal = (m: NormalizedMasterSchool): string | number => {
        switch (sortState.key) {
          case 'npsn':
            return m.npsn;
          case 'jenjang':
            return m.jenjang;
          case 'statusSekolah':
            return m.statusSekolah;
          case 'statusPengiriman':
            return 1;
          default:
            return m.namaSekolah;
        }
      };
      const va = getVal(a);
      const vb = getVal(b);
      if (typeof va === 'number' && typeof vb === 'number') {
        return (va - vb) * dirMult;
      }
      return String(va).localeCompare(String(vb), 'id') * dirMult;
    });
  }, [unreportedMasterSchools, filterJenjang, search, sortState]);

  const filteredSemua = useMemo(() => {
    type CombinedRow =
      | {
          kind: 'sudah';
          rec: PortalSchoolRecord;
          stats: ReturnType<typeof computeSchoolStats>;
        }
      | {
          kind: 'belum';
          master: NormalizedMasterSchool;
        };

    const combined: CombinedRow[] = [
      ...filteredSudah.map(({ rec, stats }) => ({ kind: 'sudah' as const, rec, stats })),
      ...filteredBelum.map((master) => ({ kind: 'belum' as const, master })),
    ];

    const dirMult = sortState.dir === 'asc' ? 1 : -1;
    return combined.sort((a, b) => {
      const getVal = (item: CombinedRow): string | number => {
        if (item.kind === 'sudah') {
          switch (sortState.key) {
            case 'npsn':
              return item.rec.npsn;
            case 'jenjang':
              return item.rec.identitas.jenjang;
            case 'statusSekolah':
              return item.rec.identitas.statusSekolah;
            case 'statusPengiriman':
              return 0;
            case 'siswa':
              return item.stats.rekapSiswa.totalSiswa;
            case 'km':
              return item.stats.rekapSiswa.totalKurangMampu;
            case 'ruang':
              return item.stats.totalRuang;
            case 'rusak':
              return item.stats.ruangRusakTotal;
            case 'usulanKurang':
              return item.stats.totalUsulanKurang;
            default:
              return item.rec.identitas.namaSekolah;
          }
        }
        switch (sortState.key) {
          case 'npsn':
            return item.master.npsn;
          case 'jenjang':
            return item.master.jenjang;
          case 'statusSekolah':
            return item.master.statusSekolah;
          case 'statusPengiriman':
            return 1;
          case 'siswa':
          case 'km':
          case 'ruang':
          case 'rusak':
          case 'usulanKurang':
            return -1;
          default:
            return item.master.namaSekolah;
        }
      };

      const va = getVal(a);
      const vb = getVal(b);
      if (typeof va === 'number' && typeof vb === 'number') {
        if (va !== vb) return (va - vb) * dirMult;
      } else {
        const cmp = String(va).localeCompare(String(vb), 'id');
        if (cmp !== 0) return cmp * dirMult;
      }
      const nameA = a.kind === 'sudah' ? a.rec.identitas.namaSekolah : a.master.namaSekolah;
      const nameB = b.kind === 'sudah' ? b.rec.identitas.namaSekolah : b.master.namaSekolah;
      return nameA.localeCompare(nameB, 'id');
    });
  }, [filteredSudah, filteredBelum, sortState]);

  if (!kabupatenKota) return null;

  const handleExport = (format: 'xlsx' | 'csv') => {
    if (!isAdmin) return;
    const effectiveScope = exportScope === 'aktif' ? statusTab : exportScope;
    const dateTag = new Date().toISOString().slice(0, 10);
    const safeKab = kabupatenKota.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');

    if (effectiveScope === 'sudah') {
      const headers = [
        'No',
        'NPSN',
        'Nama Sekolah',
        'Satuan Pendidikan',
        'Status Sekolah',
        'Kabupaten / Kota',
        'Status Pengiriman',
        'Kepala Sekolah',
        'Total Siswa',
        'Kurang Mampu',
        'Total Ruang',
        'Ruang Rusak',
        'Usulan Kurang',
        'Terakhir Diperbarui',
      ];
      const rows = filteredSudah.map(({ rec, stats: st }, idx) => [
        idx + 1,
        rec.npsn,
        rec.identitas.namaSekolah,
        rec.identitas.jenjang,
        rec.identitas.statusSekolah,
        rec.identitas.kabupatenKota,
        'Sudah Mengirim',
        rec.identitas.namaKepalaSekolah || '-',
        st.rekapSiswa.totalSiswa,
        st.rekapSiswa.totalKurangMampu,
        st.totalRuang,
        st.ruangRusakTotal,
        st.totalUsulanKurang,
        rec.updatedAt ? new Date(rec.updatedAt).toLocaleString('id-ID') : '-',
      ]);
      if (format === 'xlsx') {
        exportRowsToExcel(
          `Sekolah_Sudah_Mengirim_${safeKab}_${dateTag}.xlsx`,
          'Sudah_Mengirim',
          headers,
          rows
        );
      } else {
        exportRowsToCsv(`Sekolah_Sudah_Mengirim_${safeKab}_${dateTag}.csv`, headers, rows);
      }
      return;
    }

    if (effectiveScope === 'belum') {
      const headers = [
        'No',
        'NPSN',
        'Nama Sekolah',
        'Satuan Pendidikan',
        'Status Sekolah',
        'Kabupaten / Kota',
        'Status Pengiriman',
      ];
      const rows = filteredBelum.map((m, idx) => [
        idx + 1,
        m.npsn,
        m.namaSekolah,
        m.jenjang,
        m.statusSekolah,
        m.kabupatenKota,
        'Belum Mengirim',
      ]);
      if (format === 'xlsx') {
        exportRowsToExcel(
          `Sekolah_Belum_Mengirim_${safeKab}_${dateTag}.xlsx`,
          'Belum_Mengirim',
          headers,
          rows
        );
      } else {
        exportRowsToCsv(`Sekolah_Belum_Mengirim_${safeKab}_${dateTag}.csv`, headers, rows);
      }
      return;
    }

    // Gabungan Sudah & Belum
    const headers = [
      'No',
      'NPSN',
      'Nama Sekolah',
      'Satuan Pendidikan',
      'Status Sekolah',
      'Kabupaten / Kota',
      'Status Pengiriman',
      'Total Siswa',
      'Total Ruang',
      'Ruang Rusak',
      'Terakhir Diperbarui',
    ];
    const combinedRows: (string | number)[][] = filteredSemua.map((item, idx) => {
      if (item.kind === 'sudah') {
        return [
          idx + 1,
          item.rec.npsn,
          item.rec.identitas.namaSekolah,
          item.rec.identitas.jenjang,
          item.rec.identitas.statusSekolah,
          item.rec.identitas.kabupatenKota,
          'Sudah Mengirim',
          item.stats.rekapSiswa.totalSiswa,
          item.stats.totalRuang,
          item.stats.ruangRusakTotal,
          item.rec.updatedAt ? new Date(item.rec.updatedAt).toLocaleString('id-ID') : '-',
        ];
      }
      return [
        idx + 1,
        item.master.npsn,
        item.master.namaSekolah,
        item.master.jenjang,
        item.master.statusSekolah,
        item.master.kabupatenKota,
        'Belum Mengirim',
        0,
        0,
        0,
        '-',
      ];
    });
    if (format === 'xlsx') {
      exportRowsToExcel(
        `Status_Pengiriman_Sekolah_${safeKab}_${dateTag}.xlsx`,
        'Status_Pengiriman',
        headers,
        combinedRows
      );
    } else {
      exportRowsToCsv(`Status_Pengiriman_Sekolah_${safeKab}_${dateTag}.csv`, headers, combinedRows);
    }
  };

  const activeTabLabel =
    statusTab === 'semua'
      ? 'Semua'
      : statusTab === 'sudah'
      ? 'Sudah Mengirim'
      : 'Belum Mengirim';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#1F4E78] text-white flex items-start justify-between gap-4 shrink-0">
          <div>
            <p className="text-xs text-sky-200 font-medium">Daftar Sekolah per Wilayah</p>
            <h3 className="text-lg font-bold mt-0.5">{kabupatenKota}</h3>
            <p className="text-xs text-sky-100 mt-0.5 font-mono tabular-nums">
              Sudah Mengirim: {formatNumber(schools.length)} · Belum Mengirim:{' '}
              {formatNumber(unreportedMasterSchools.length)} · Total Patokan:{' '}
              {formatNumber(patokanCount)} satuan pendidikan
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
            aria-label="Tutup modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Status, Jenjang, Pencarian & Export Khusus Admin */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-col gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusTab}
                onChange={(e) => setStatusTab(e.target.value as 'semua' | 'sudah' | 'belum')}
                aria-label="Filter status pengiriman"
                className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
              >
                <option value="semua">
                  Semua ({formatNumber(filteredSudah.length + filteredBelum.length)})
                </option>
                <option value="sudah">
                  Sudah Mengirim ({formatNumber(filteredSudah.length)})
                </option>
                <option value="belum">
                  Belum Mengirim ({formatNumber(filteredBelum.length)})
                </option>
              </select>

              <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg w-fit">
                {(['Semua', ...JENJANG_LIST] as const).map((j) => (
                  <button
                    key={j}
                    type="button"
                    onClick={() => setFilterJenjang(j)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      filterJenjang === j
                        ? 'bg-[#1F4E78] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {j}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari NPSN atau nama sekolah..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
              />
            </div>
          </div>

          {isAdmin && (
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200/80">
              <span className="text-[11px] font-semibold text-slate-500 mr-auto">
                Ekspor Status Pengiriman Wilayah (Khusus Admin):
              </span>
              <select
                value={exportScope}
                onChange={(e) =>
                  setExportScope(e.target.value as 'aktif' | 'sudah' | 'belum' | 'semua')
                }
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
              >
                <option value="aktif">Tab Aktif ({activeTabLabel})</option>
                <option value="sudah">
                  Hanya Sudah Mengirim ({formatNumber(filteredSudah.length)})
                </option>
                <option value="belum">
                  Hanya Belum Mengirim ({formatNumber(filteredBelum.length)})
                </option>
                <option value="semua">
                  Gabungan Sudah &amp; Belum ({formatNumber(filteredSudah.length + filteredBelum.length)})
                </option>
              </select>
              <button
                type="button"
                onClick={() => handleExport('xlsx')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#173B5B] rounded-lg transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Export Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => handleExport('csv')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1F4E78] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
            </div>
          )}
        </div>

        {/* Tabel Daftar Sekolah */}
        <div className="overflow-auto flex-1">
          {statusTab === 'semua' ? (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-3 font-semibold w-10 text-center">No</th>
                  <th
                    onClick={() => toggleSort('npsn')}
                    className="py-2.5 px-3 font-semibold whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    NPSN {renderSortIcon('npsn')}
                  </th>
                  <th
                    onClick={() => toggleSort('namaSekolah')}
                    className="py-2.5 px-3 font-semibold min-w-[200px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Nama Sekolah {renderSortIcon('namaSekolah')}
                  </th>
                  <th
                    onClick={() => toggleSort('jenjang')}
                    className="py-2.5 px-3 font-semibold whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Satuan Pendidikan {renderSortIcon('jenjang')}
                  </th>
                  <th
                    onClick={() => toggleSort('statusPengiriman')}
                    className="py-2.5 px-3 font-semibold whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Status Pengiriman {renderSortIcon('statusPengiriman')}
                  </th>
                  <th
                    onClick={() => toggleSort('siswa')}
                    className="py-2.5 px-3 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Siswa {renderSortIcon('siswa')}
                  </th>
                  <th
                    onClick={() => toggleSort('km')}
                    className="py-2.5 px-3 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    KM {renderSortIcon('km')}
                  </th>
                  <th
                    onClick={() => toggleSort('ruang')}
                    className="py-2.5 px-3 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Ruang {renderSortIcon('ruang')}
                  </th>
                  <th
                    onClick={() => toggleSort('rusak')}
                    className="py-2.5 px-3 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Rusak {renderSortIcon('rusak')}
                  </th>
                  <th
                    onClick={() => toggleSort('usulanKurang')}
                    className="py-2.5 px-3 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Usulan Kurang {renderSortIcon('usulanKurang')}
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredSemua.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-10 text-center text-slate-500">
                      Tidak ada sekolah yang sesuai dengan filter pada wilayah ini.
                    </td>
                  </tr>
                ) : (
                  filteredSemua.map((item, idx) => {
                    if (item.kind === 'sudah') {
                      const { rec, stats: st } = item;
                      return (
                        <tr key={`sudah-${rec.npsn}`} className="hover:bg-sky-50/50 transition-colors">
                          <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-[#1F4E78] whitespace-nowrap">
                            {rec.npsn}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">
                              {rec.identitas.namaSekolah}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {rec.identitas.statusSekolah} · Kepsek:{' '}
                              {rec.identitas.namaKepalaSekolah || '-'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                            {rec.identitas.jenjang}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Sudah Mengirim
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                            {formatNumber(st.rekapSiswa.totalSiswa)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700">
                            {formatNumber(st.rekapSiswa.totalKurangMampu)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                            {formatNumber(st.totalRuang)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-700">
                            {formatNumber(st.ruangRusakTotal)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#1F4E78]">
                            {formatNumber(st.totalUsulanKurang)}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onOpenDetail(rec)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#1F4E78] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-md transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Detail
                              </button>
                              <button
                                type="button"
                                onClick={() => onEditSchool(rec.identitas.jenjang, rec.npsn)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-md transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Edit
                              </button>
                              {isAdmin && onChatSchool && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onChatSchool({
                                      npsn: rec.npsn,
                                      namaSekolah: rec.identitas.namaSekolah,
                                      jenjang: rec.identitas.jenjang,
                                      kabupatenKota: rec.identitas.kabupatenKota,
                                    })
                                  }
                                  title={`Chat dengan ${rec.identitas.namaSekolah}`}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md transition-colors"
                                >
                                  <MessageSquare className="w-3.5 h-3.5" />
                                  Chat
                                </button>
                              )}
                              {isAdmin && onDeleteSchool && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteTarget({
                                      npsn: rec.npsn,
                                      namaSekolah: rec.identitas.namaSekolah,
                                      jenjang: rec.identitas.jenjang,
                                    })
                                  }
                                  title={`Hapus data laporan ${rec.identitas.namaSekolah}`}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-md transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Hapus
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    const m = item.master;
                    return (
                      <tr key={`belum-${m.npsn}`} className="hover:bg-amber-50/40 transition-colors">
                        <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-[#1F4E78] whitespace-nowrap">
                          {m.npsn}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{m.namaSekolah}</div>
                          <div className="text-[11px] text-slate-500">{m.statusSekolah}</div>
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                          {m.jenjang}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            Belum Mengirim
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400">
                          -
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400">
                          -
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400">
                          -
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400">
                          -
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400">
                          -
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {isAdmin ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onEditSchool(m.jenjang, m.npsn)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-md transition-colors"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Input Data
                              </button>
                              {onChatSchool && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onChatSchool({
                                      npsn: m.npsn,
                                      namaSekolah: m.namaSekolah,
                                      jenjang: m.jenjang,
                                      kabupatenKota: m.kabupatenKota,
                                    })
                                  }
                                  title={`Chat dengan ${m.namaSekolah}`}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md transition-colors"
                                >
                                  <MessageSquare className="w-3.5 h-3.5" />
                                  Chat
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : statusTab === 'sudah' ? (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-3 font-semibold w-10 text-center">No</th>
                  <th
                    onClick={() => toggleSort('npsn')}
                    className="py-2.5 px-3 font-semibold whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    NPSN {renderSortIcon('npsn')}
                  </th>
                  <th
                    onClick={() => toggleSort('namaSekolah')}
                    className="py-2.5 px-3 font-semibold min-w-[200px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Nama Sekolah {renderSortIcon('namaSekolah')}
                  </th>
                  <th
                    onClick={() => toggleSort('jenjang')}
                    className="py-2.5 px-3 font-semibold whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Satuan Pendidikan {renderSortIcon('jenjang')}
                  </th>
                  <th
                    onClick={() => toggleSort('siswa')}
                    className="py-2.5 px-3 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Siswa {renderSortIcon('siswa')}
                  </th>
                  <th
                    onClick={() => toggleSort('km')}
                    className="py-2.5 px-3 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    KM {renderSortIcon('km')}
                  </th>
                  <th
                    onClick={() => toggleSort('ruang')}
                    className="py-2.5 px-3 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Ruang {renderSortIcon('ruang')}
                  </th>
                  <th
                    onClick={() => toggleSort('rusak')}
                    className="py-2.5 px-3 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Rusak {renderSortIcon('rusak')}
                  </th>
                  <th
                    onClick={() => toggleSort('usulanKurang')}
                    className="py-2.5 px-3 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Usulan Kurang {renderSortIcon('usulanKurang')}
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredSudah.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-slate-500">
                      Belum ada sekolah yang mengirim data pada filter wilayah ini.
                    </td>
                  </tr>
                ) : (
                  filteredSudah.map(({ rec, stats: st }, idx) => (
                    <tr key={rec.npsn} className="hover:bg-sky-50/50 transition-colors">
                      <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-[#1F4E78] whitespace-nowrap">
                        {rec.npsn}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">
                          {rec.identitas.namaSekolah}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {rec.identitas.statusSekolah} · Kepsek:{' '}
                          {rec.identitas.namaKepalaSekolah || '-'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                        {rec.identitas.jenjang}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                        {formatNumber(st.rekapSiswa.totalSiswa)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700">
                        {formatNumber(st.rekapSiswa.totalKurangMampu)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                        {formatNumber(st.totalRuang)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-red-700">
                        {formatNumber(st.ruangRusakTotal)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#1F4E78]">
                        {formatNumber(st.totalUsulanKurang)}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenDetail(rec)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#1F4E78] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-md transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Detail
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditSchool(rec.identitas.jenjang, rec.npsn)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-md transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          {isAdmin && onChatSchool && (
                            <button
                              type="button"
                              onClick={() =>
                                onChatSchool({
                                  npsn: rec.npsn,
                                  namaSekolah: rec.identitas.namaSekolah,
                                  jenjang: rec.identitas.jenjang,
                                  kabupatenKota: rec.identitas.kabupatenKota,
                                })
                              }
                              title={`Chat dengan ${rec.identitas.namaSekolah}`}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md transition-colors"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              Chat
                            </button>
                          )}
                          {isAdmin && onDeleteSchool && (
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  npsn: rec.npsn,
                                  namaSekolah: rec.identitas.namaSekolah,
                                  jenjang: rec.identitas.jenjang,
                                })
                              }
                              title={`Hapus data laporan ${rec.identitas.namaSekolah}`}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-md transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Hapus
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-3 font-semibold w-10 text-center">No</th>
                  <th
                    onClick={() => toggleSort('npsn')}
                    className="py-2.5 px-3 font-semibold whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    NPSN {renderSortIcon('npsn')}
                  </th>
                  <th
                    onClick={() => toggleSort('namaSekolah')}
                    className="py-2.5 px-3 font-semibold min-w-[220px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Nama Sekolah {renderSortIcon('namaSekolah')}
                  </th>
                  <th
                    onClick={() => toggleSort('jenjang')}
                    className="py-2.5 px-3 font-semibold whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Satuan Pendidikan {renderSortIcon('jenjang')}
                  </th>
                  <th
                    onClick={() => toggleSort('statusSekolah')}
                    className="py-2.5 px-3 font-semibold whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Status {renderSortIcon('statusSekolah')}
                  </th>
                  <th
                    onClick={() => toggleSort('statusPengiriman')}
                    className="py-2.5 px-3 font-semibold whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Status Pengiriman {renderSortIcon('statusPengiriman')}
                  </th>
                  {isAdmin && (
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredBelum.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 7 : 6} className="py-10 text-center text-emerald-700 font-medium">
                      Semua sekolah pada filter wilayah ini sudah mengirim data.
                    </td>
                  </tr>
                ) : (
                  filteredBelum.map((m, idx) => (
                    <tr key={m.npsn} className="hover:bg-amber-50/40 transition-colors">
                      <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums font-semibold text-[#1F4E78] whitespace-nowrap">
                        {m.npsn}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{m.namaSekolah}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                        {m.jenjang}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {m.statusSekolah}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                          Belum Mengirim
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onEditSchool(m.jenjang, m.npsn)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-md transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Input Data
                            </button>
                            {onChatSchool && (
                              <button
                                type="button"
                                onClick={() =>
                                  onChatSchool({
                                    npsn: m.npsn,
                                    namaSekolah: m.namaSekolah,
                                    jenjang: m.jenjang,
                                    kabupatenKota: m.kabupatenKota,
                                  })
                                }
                                title={`Chat dengan ${m.namaSekolah}`}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md transition-colors"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                Chat
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {isAdmin && onDeleteSchool && deleteTarget && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-red-600 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                <h4 className="text-sm font-bold">Konfirmasi Hapus Data Sekolah</h4>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="p-1 text-white/80 hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm text-slate-700">
              <p>Hapus seluruh data laporan sekolah berikut dari database?</p>
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs space-y-1">
                <div className="font-bold text-slate-900">{deleteTarget.namaSekolah}</div>
                <div className="font-mono text-red-800">
                  NPSN: {deleteTarget.npsn} · {deleteTarget.jenjang}
                </div>
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  const target = deleteTarget;
                  if (!target) return;
                  setDeleting(true);
                  try {
                    await onDeleteSchool(target.npsn);
                    setDeleteTarget(null);
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg disabled:opacity-50"
              >
                {deleting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                {deleting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
