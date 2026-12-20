import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building2,
  Download,
  Eye,
  FileSpreadsheet,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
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

export type KabupatenModalViewMode = 'siswa' | 'ruang';

interface KabupatenSchoolsModalProps {
  kabupatenKota: string | null;
  viewMode?: KabupatenModalViewMode;
  onViewModeChange?: (mode: KabupatenModalViewMode) => void;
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
  | 'mampuTidak'
  | 'mampuKip'
  | 'mampuPip'
  | 'totalMampu'
  | 'kip'
  | 'pip'
  | 'belum'
  | 'km'
  | 'ruang'
  | 'baik'
  | 'rusakRingan'
  | 'rusakSedang'
  | 'rusakBerat'
  | 'rusak'
  | 'usulanKurang';

function getStudentBreakdown(st: ReturnType<typeof computeSchoolStats>) {
  const totalSiswa = st.rekapSiswa.totalSiswa;
  const totalKm = st.rekapSiswa.totalKurangMampu;
  const totalMampu = Math.max(0, totalSiswa - totalKm);
  const mampuPip = Math.min(totalMampu, Math.max(0, Number(st.rekapSiswa.mampuPip) || 0));
  const mampuKip = Math.min(
    Math.max(0, totalMampu - mampuPip),
    Math.max(0, Number(st.rekapSiswa.mampuKip) || 0)
  );
  const mampuBantuan = Math.min(
    totalMampu,
    Math.max(mampuPip + mampuKip, Number(st.rekapSiswa.mampuBantuan) || 0)
  );
  const mampuTidak = Math.max(0, totalMampu - mampuBantuan);
  return {
    totalSiswa,
    mampuTidak,
    mampuKip,
    mampuPip,
    totalMampu,
    kip: st.rekapSiswa.kurangMampuKip,
    pip: st.rekapSiswa.kurangMampuPip,
    belum: st.rekapSiswa.kurangMampuBelum,
    totalKm,
  };
}

export function KabupatenSchoolsModal({
  kabupatenKota,
  viewMode = 'siswa',
  onViewModeChange,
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
  const [internalMode, setInternalMode] = useState<KabupatenModalViewMode>(viewMode);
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
    setInternalMode(viewMode);
  }, [viewMode]);

  const activeMode: KabupatenModalViewMode = onViewModeChange ? viewMode : internalMode;

  const handleModeChange = (nextMode: KabupatenModalViewMode) => {
    if (nextMode === activeMode) return;
    if (onViewModeChange) {
      onViewModeChange(nextMode);
    } else {
      setInternalMode(nextMode);
    }
  };

  useEffect(() => {
    setStatusTab('semua');
    setFilterJenjang('Semua');
    setSearch('');
    setExportScope('aktif');
    setSortState({ key: 'namaSekolah', dir: 'asc' });
    setDeleteTarget(null);
  }, [kabupatenKota]);

  useEffect(() => {
    const sharedSortKeys: ModalSortKey[] = [
      'npsn',
      'namaSekolah',
      'jenjang',
      'statusSekolah',
      'statusPengiriman',
    ];
    setSortState((prev) =>
      sharedSortKeys.includes(prev.key) ? prev : { key: 'namaSekolah', dir: 'asc' }
    );
  }, [activeMode]);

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
        const sb = getStudentBreakdown(item.stats);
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
            return sb.totalSiswa;
          case 'mampuTidak':
            return sb.mampuTidak;
          case 'mampuKip':
            return sb.mampuKip;
          case 'mampuPip':
            return sb.mampuPip;
          case 'totalMampu':
            return sb.totalMampu;
          case 'kip':
            return sb.kip;
          case 'pip':
            return sb.pip;
          case 'belum':
            return sb.belum;
          case 'km':
            return sb.totalKm;
          case 'ruang':
            return item.stats.totalRuang;
          case 'baik':
            return item.stats.ruangBaik;
          case 'rusakRingan':
            return item.stats.ruangRusakRingan;
          case 'rusakSedang':
            return item.stats.ruangRusakSedang;
          case 'rusakBerat':
            return item.stats.ruangRusakBerat;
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
          const sb = getStudentBreakdown(item.stats);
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
              return sb.totalSiswa;
            case 'mampuTidak':
              return sb.mampuTidak;
            case 'mampuKip':
              return sb.mampuKip;
            case 'mampuPip':
              return sb.mampuPip;
            case 'totalMampu':
              return sb.totalMampu;
            case 'kip':
              return sb.kip;
            case 'pip':
              return sb.pip;
            case 'belum':
              return sb.belum;
            case 'km':
              return sb.totalKm;
            case 'ruang':
              return item.stats.totalRuang;
            case 'baik':
              return item.stats.ruangBaik;
            case 'rusakRingan':
              return item.stats.ruangRusakRingan;
            case 'rusakSedang':
              return item.stats.ruangRusakSedang;
            case 'rusakBerat':
              return item.stats.ruangRusakBerat;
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
          case 'mampuTidak':
          case 'mampuKip':
          case 'mampuPip':
          case 'totalMampu':
          case 'kip':
          case 'pip':
          case 'belum':
          case 'km':
          case 'ruang':
          case 'baik':
          case 'rusakRingan':
          case 'rusakSedang':
          case 'rusakBerat':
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

  const visibleTotals = useMemo(() => {
    return filteredSudah.reduce(
      (acc, { stats }) => {
        const sb = getStudentBreakdown(stats);
        return {
          totalSiswa: acc.totalSiswa + sb.totalSiswa,
          mampuTidak: acc.mampuTidak + sb.mampuTidak,
          mampuKip: acc.mampuKip + sb.mampuKip,
          mampuPip: acc.mampuPip + sb.mampuPip,
          totalMampu: acc.totalMampu + sb.totalMampu,
          kip: acc.kip + sb.kip,
          pip: acc.pip + sb.pip,
          belum: acc.belum + sb.belum,
          totalKm: acc.totalKm + sb.totalKm,
          ruang: acc.ruang + stats.totalRuang,
          baik: acc.baik + stats.ruangBaik,
          rusakRingan: acc.rusakRingan + stats.ruangRusakRingan,
          rusakSedang: acc.rusakSedang + stats.ruangRusakSedang,
          rusakBerat: acc.rusakBerat + stats.ruangRusakBerat,
          rusak: acc.rusak + stats.ruangRusakTotal,
          usulanKurang: acc.usulanKurang + stats.totalUsulanKurang,
        };
      },
      {
        totalSiswa: 0,
        mampuTidak: 0,
        mampuKip: 0,
        mampuPip: 0,
        totalMampu: 0,
        kip: 0,
        pip: 0,
        belum: 0,
        totalKm: 0,
        ruang: 0,
        baik: 0,
        rusakRingan: 0,
        rusakSedang: 0,
        rusakBerat: 0,
        rusak: 0,
        usulanKurang: 0,
      }
    );
  }, [filteredSudah]);

  if (!kabupatenKota) return null;

  const isRuangMode = activeMode === 'ruang';

  const handleExport = (format: 'xlsx' | 'csv') => {
    if (!isAdmin) return;
    const effectiveScope = exportScope === 'aktif' ? statusTab : exportScope;
    const dateTag = new Date().toISOString().slice(0, 10);
    const safeKab = kabupatenKota.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
    const modeTag = isRuangMode ? 'Gedung_Ruang' : 'Peserta_Didik';

    if (effectiveScope === 'sudah') {
      const headers = isRuangMode
        ? [
            'No',
            'NPSN',
            'Nama Sekolah',
            'Satuan Pendidikan',
            'Status Sekolah',
            'Kabupaten / Kota',
            'Status Pengiriman',
            'Kepala Sekolah',
            'Total Ruang',
            'Baik',
            'Rusak Ringan',
            'Rusak Sedang',
            'Rusak Berat',
            'Total Rusak',
            'Usulan Kekurangan',
            'Terakhir Diperbarui',
          ]
        : [
            'No',
            'NPSN',
            'Nama Sekolah',
            'Satuan Pendidikan',
            'Status Sekolah',
            'Kabupaten / Kota',
            'Status Pengiriman',
            'Kepala Sekolah',
            'Total Siswa',
            'Siswa Mampu Non KIP/PIP',
            'Siswa Mampu KIP',
            'Siswa Mampu PIP',
            'Total Siswa Mampu',
            'Kurang Mampu KIP',
            'Kurang Mampu PIP',
            'Kurang Mampu Belum KIP/PIP',
            'Total Kurang Mampu',
            'Terakhir Diperbarui',
          ];
      const rows = filteredSudah.map(({ rec, stats: st }, idx) => {
        if (isRuangMode) {
          return [
            idx + 1,
            rec.npsn,
            rec.identitas.namaSekolah,
            rec.identitas.jenjang,
            rec.identitas.statusSekolah,
            rec.identitas.kabupatenKota,
            'Sudah Input',
            rec.identitas.namaKepalaSekolah || '-',
            st.totalRuang,
            st.ruangBaik,
            st.ruangRusakRingan,
            st.ruangRusakSedang,
            st.ruangRusakBerat,
            st.ruangRusakTotal,
            st.totalUsulanKurang,
            rec.updatedAt ? new Date(rec.updatedAt).toLocaleString('id-ID') : '-',
          ];
        }
        const sb = getStudentBreakdown(st);
        return [
          idx + 1,
          rec.npsn,
          rec.identitas.namaSekolah,
          rec.identitas.jenjang,
          rec.identitas.statusSekolah,
          rec.identitas.kabupatenKota,
          'Sudah Input',
          rec.identitas.namaKepalaSekolah || '-',
          sb.totalSiswa,
          sb.mampuTidak,
          sb.mampuKip,
          sb.mampuPip,
          sb.totalMampu,
          sb.kip,
          sb.pip,
          sb.belum,
          sb.totalKm,
          rec.updatedAt ? new Date(rec.updatedAt).toLocaleString('id-ID') : '-',
        ];
      });
      if (format === 'xlsx') {
        exportRowsToExcel(
          `Rekap_${modeTag}_Sudah_Input_${safeKab}_${dateTag}.xlsx`,
          'Sudah_Input',
          headers,
          rows
        );
      } else {
        exportRowsToCsv(`Rekap_${modeTag}_Sudah_Input_${safeKab}_${dateTag}.csv`, headers, rows);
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
        'Belum Input',
      ]);
      if (format === 'xlsx') {
        exportRowsToExcel(
          `Sekolah_Belum_Input_${safeKab}_${dateTag}.xlsx`,
          'Belum_Input',
          headers,
          rows
        );
      } else {
        exportRowsToCsv(`Sekolah_Belum_Input_${safeKab}_${dateTag}.csv`, headers, rows);
      }
      return;
    }

    // Gabungan Sudah & Belum
    const headers = isRuangMode
      ? [
          'No',
          'NPSN',
          'Nama Sekolah',
          'Satuan Pendidikan',
          'Status Sekolah',
          'Kabupaten / Kota',
          'Status Pengiriman',
          'Total Ruang',
          'Baik',
          'Rusak Ringan',
          'Rusak Sedang',
          'Rusak Berat',
          'Total Rusak',
          'Usulan Kekurangan',
          'Terakhir Diperbarui',
        ]
      : [
          'No',
          'NPSN',
          'Nama Sekolah',
          'Satuan Pendidikan',
          'Status Sekolah',
          'Kabupaten / Kota',
          'Status Pengiriman',
          'Total Siswa',
          'Siswa Mampu Non KIP/PIP',
          'Siswa Mampu KIP',
          'Siswa Mampu PIP',
          'Total Siswa Mampu',
          'Kurang Mampu KIP',
          'Kurang Mampu PIP',
          'Kurang Mampu Belum KIP/PIP',
          'Total Kurang Mampu',
          'Terakhir Diperbarui',
        ];
    const combinedRows: (string | number)[][] = filteredSemua.map((item, idx) => {
      if (item.kind === 'sudah') {
        if (isRuangMode) {
          return [
            idx + 1,
            item.rec.npsn,
            item.rec.identitas.namaSekolah,
            item.rec.identitas.jenjang,
            item.rec.identitas.statusSekolah,
            item.rec.identitas.kabupatenKota,
            'Sudah Input',
            item.stats.totalRuang,
            item.stats.ruangBaik,
            item.stats.ruangRusakRingan,
            item.stats.ruangRusakSedang,
            item.stats.ruangRusakBerat,
            item.stats.ruangRusakTotal,
            item.stats.totalUsulanKurang,
            item.rec.updatedAt ? new Date(item.rec.updatedAt).toLocaleString('id-ID') : '-',
          ];
        }
        const sb = getStudentBreakdown(item.stats);
        return [
          idx + 1,
          item.rec.npsn,
          item.rec.identitas.namaSekolah,
          item.rec.identitas.jenjang,
          item.rec.identitas.statusSekolah,
          item.rec.identitas.kabupatenKota,
          'Sudah Input',
          sb.totalSiswa,
          sb.mampuTidak,
          sb.mampuKip,
          sb.mampuPip,
          sb.totalMampu,
          sb.kip,
          sb.pip,
          sb.belum,
          sb.totalKm,
          item.rec.updatedAt ? new Date(item.rec.updatedAt).toLocaleString('id-ID') : '-',
        ];
      }
      if (isRuangMode) {
        return [
          idx + 1,
          item.master.npsn,
          item.master.namaSekolah,
          item.master.jenjang,
          item.master.statusSekolah,
          item.master.kabupatenKota,
          'Belum Input',
          0,
          0,
          0,
          0,
          0,
          0,
          0,
          '-',
        ];
      }
      return [
        idx + 1,
        item.master.npsn,
        item.master.namaSekolah,
        item.master.jenjang,
        item.master.statusSekolah,
        item.master.kabupatenKota,
        'Belum Input',
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        '-',
      ];
    });
    if (format === 'xlsx') {
      exportRowsToExcel(
        `Rekap_${modeTag}_${safeKab}_${dateTag}.xlsx`,
        modeTag,
        headers,
        combinedRows
      );
    } else {
      exportRowsToCsv(`Rekap_${modeTag}_${safeKab}_${dateTag}.csv`, headers, combinedRows);
    }
  };

  const activeTabLabel =
    statusTab === 'semua'
      ? 'Semua'
      : statusTab === 'sudah'
      ? 'Sudah Input'
      : 'Belum Input';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-[96vw] xl:max-w-7xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#1F4E78] text-white flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <p className="text-xs text-sky-200 font-medium">
              {isRuangMode
                ? 'Rekap Gedung & Ruang per Sekolah'
                : 'Rekap Peserta Didik per Sekolah'}
            </p>
            <h3 className="text-lg font-bold mt-0.5">{kabupatenKota}</h3>
            <p className="text-xs text-sky-100 mt-0.5 font-mono tabular-nums">
              Satuan Pendidikan: {formatNumber(patokanCount)} · Satuan Pendidikan Sudah Input:{' '}
              {formatNumber(schools.length)} · Satuan Pendidikan Belum Input:{' '}
              {formatNumber(unreportedMasterSchools.length)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition-colors shrink-0"
            aria-label="Tutup modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Bar Pilihan Cepat: Peserta Didik | Gedung & Ruang */}
        <div className="px-5 py-2.5 bg-sky-50/90 border-b border-sky-200/80 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#1F4E78] mr-1">Tampilan Data:</span>
            <div
              role="tablist"
              aria-label="Pilih tampilan data"
              className="inline-flex items-center gap-2"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!isRuangMode}
                onClick={() => handleModeChange('siswa')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  !isRuangMode
                    ? 'bg-[#0D6EFD] text-white shadow-md ring-2 ring-[#0D6EFD]/25'
                    : 'bg-white text-[#1F4E78] border border-sky-300 hover:bg-sky-100 hover:border-[#0D6EFD]/60 hover:text-[#0D6EFD]'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                Peserta Didik
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isRuangMode}
                onClick={() => handleModeChange('ruang')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  isRuangMode
                    ? 'bg-[#0D6EFD] text-white shadow-md ring-2 ring-[#0D6EFD]/25'
                    : 'bg-white text-[#1F4E78] border border-sky-300 hover:bg-sky-100 hover:border-[#0D6EFD]/60 hover:text-[#0D6EFD]'
                }`}
              >
                <Building2 className="w-3.5 h-3.5 shrink-0" />
                Gedung &amp; Ruang
              </button>
            </div>
          </div>
          <span className="text-[11px] text-slate-600 hidden md:inline">
            Pindah cepat antara rincian peserta didik dan kondisi ruang/usulan tanpa menutup jendela.
          </span>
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
            <table className="w-full text-left border-collapse text-[11px] sm:text-xs">
              <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-2.5 font-semibold w-10 text-center">No</th>
                  <th
                    onClick={() => toggleSort('npsn')}
                    className="py-2.5 px-2.5 font-semibold whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    NPSN {renderSortIcon('npsn')}
                  </th>
                  <th
                    onClick={() => toggleSort('namaSekolah')}
                    className="py-2.5 px-2.5 font-semibold min-w-[190px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Data Sekolah {renderSortIcon('namaSekolah')}
                  </th>
                  <th
                    onClick={() => toggleSort('jenjang')}
                    className="py-2.5 px-2 font-semibold whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Satuan Pendidikan {renderSortIcon('jenjang')}
                  </th>
                  <th
                    onClick={() => toggleSort('statusPengiriman')}
                    className="py-2.5 px-2 font-semibold whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Status Input {renderSortIcon('statusPengiriman')}
                  </th>
                  {isRuangMode ? (
                    <>
                      <th
                        onClick={() => toggleSort('ruang')}
                        className="py-2.5 px-2 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Total Ruang {renderSortIcon('ruang')}
                      </th>
                      <th
                        onClick={() => toggleSort('baik')}
                        className="py-2.5 px-2 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Baik {renderSortIcon('baik')}
                      </th>
                      <th
                        onClick={() => toggleSort('rusakRingan')}
                        className="py-2.5 px-2 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Rusak Ringan {renderSortIcon('rusakRingan')}
                      </th>
                      <th
                        onClick={() => toggleSort('rusakSedang')}
                        className="py-2.5 px-2 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Rusak Sedang {renderSortIcon('rusakSedang')}
                      </th>
                      <th
                        onClick={() => toggleSort('rusakBerat')}
                        className="py-2.5 px-2 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Rusak Berat {renderSortIcon('rusakBerat')}
                      </th>
                      <th
                        onClick={() => toggleSort('rusak')}
                        className="py-2.5 px-2 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Total Rusak {renderSortIcon('rusak')}
                      </th>
                      <th
                        onClick={() => toggleSort('usulanKurang')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Usulan Kekurangan {renderSortIcon('usulanKurang')}
                      </th>
                    </>
                  ) : (
                    <>
                      <th
                        onClick={() => toggleSort('siswa')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Total Siswa {renderSortIcon('siswa')}
                      </th>
                      <th
                        onClick={() => toggleSort('mampuTidak')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[98px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Siswa Mampu Non KIP/PIP {renderSortIcon('mampuTidak')}
                      </th>
                      <th
                        onClick={() => toggleSort('mampuKip')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[86px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Siswa Mampu KIP {renderSortIcon('mampuKip')}
                      </th>
                      <th
                        onClick={() => toggleSort('mampuPip')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[86px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Siswa Mampu PIP {renderSortIcon('mampuPip')}
                      </th>
                      <th
                        onClick={() => toggleSort('totalMampu')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[90px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Total Siswa Mampu {renderSortIcon('totalMampu')}
                      </th>
                      <th
                        onClick={() => toggleSort('kip')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[88px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Kurang Mampu KIP {renderSortIcon('kip')}
                      </th>
                      <th
                        onClick={() => toggleSort('pip')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[88px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Kurang Mampu PIP {renderSortIcon('pip')}
                      </th>
                      <th
                        onClick={() => toggleSort('belum')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[102px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Kurang Mampu Belum KIP/PIP {renderSortIcon('belum')}
                      </th>
                      <th
                        onClick={() => toggleSort('km')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[92px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Total Kurang Mampu {renderSortIcon('km')}
                      </th>
                    </>
                  )}
                  <th className="py-2.5 px-2.5 font-semibold text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredSemua.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isRuangMode ? 13 : 15}
                      className="py-10 text-center text-slate-500"
                    >
                      Tidak ada sekolah yang sesuai dengan filter pada wilayah ini.
                    </td>
                  </tr>
                ) : (
                  <>
                    {filteredSemua.map((item, idx) => {
                      if (item.kind === 'sudah') {
                        const { rec, stats: st } = item;
                        const sb = getStudentBreakdown(st);
                        return (
                          <tr
                            key={`sudah-${rec.npsn}`}
                            className="hover:bg-sky-50/50 transition-colors"
                          >
                            <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-2.5 font-mono tabular-nums font-semibold text-[#1F4E78] whitespace-nowrap">
                              {rec.npsn}
                            </td>
                            <td className="py-2.5 px-2.5">
                              <div className="font-semibold text-slate-900">
                                {rec.identitas.namaSekolah}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {rec.identitas.statusSekolah} · Kepsek:{' '}
                                {rec.identitas.namaKepalaSekolah || '-'}
                              </div>
                            </td>
                            <td className="py-2.5 px-2 font-semibold text-slate-700 whitespace-nowrap">
                              {rec.identitas.jenjang}
                            </td>
                            <td className="py-2.5 px-2 whitespace-nowrap">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Sudah Input
                              </span>
                            </td>
                            {isRuangMode ? (
                              <>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                                  {formatNumber(st.totalRuang)}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-700">
                                  {formatNumber(st.ruangBaik)}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-700">
                                  {formatNumber(st.ruangRusakRingan)}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-orange-700">
                                  {formatNumber(st.ruangRusakSedang)}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-red-700">
                                  {formatNumber(st.ruangRusakBerat)}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-red-800">
                                  {formatNumber(st.ruangRusakTotal)}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-amber-700">
                                  {formatNumber(st.totalUsulanKurang)}
                                </td>
                              </>
                            ) : (
                              <>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                                  {formatNumber(sb.totalSiswa)}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600">
                                  {formatNumber(sb.mampuTidak)}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-pink-700">
                                  {formatNumber(sb.mampuKip)}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-violet-700">
                                  {formatNumber(sb.mampuPip)}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-emerald-700">
                                  {formatNumber(sb.totalMampu)}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-700">
                                  {formatNumber(sb.kip)}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#0D6EFD]">
                                  {formatNumber(sb.pip)}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-amber-700">
                                  {formatNumber(sb.belum)}
                                </td>
                                <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                                  {formatNumber(sb.totalKm)}
                                </td>
                              </>
                            )}
                            <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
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
                      const dashCount = isRuangMode ? 7 : 9;
                      return (
                        <tr
                          key={`belum-${m.npsn}`}
                          className="hover:bg-amber-50/40 transition-colors"
                        >
                          <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono tabular-nums font-semibold text-[#1F4E78] whitespace-nowrap">
                            {m.npsn}
                          </td>
                          <td className="py-2.5 px-2.5">
                            <div className="font-semibold text-slate-900">{m.namaSekolah}</div>
                            <div className="text-[11px] text-slate-500">{m.statusSekolah}</div>
                          </td>
                          <td className="py-2.5 px-2 font-semibold text-slate-700 whitespace-nowrap">
                            {m.jenjang}
                          </td>
                          <td className="py-2.5 px-2 whitespace-nowrap">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                              Belum Input
                            </span>
                          </td>
                          {Array.from({ length: dashCount }).map((_, dIdx) => (
                            <td
                              key={dIdx}
                              className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-400"
                            >
                              -
                            </td>
                          ))}
                          <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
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
                    })}
                    <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300 sticky bottom-0">
                      <td colSpan={5} className="py-2.5 px-2.5 text-[#1F4E78]">
                        TOTAL ({formatNumber(filteredSudah.length)} Sudah Input ·{' '}
                        {formatNumber(filteredBelum.length)} Belum Input)
                      </td>
                      {isRuangMode ? (
                        <>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                            {formatNumber(visibleTotals.ruang)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-800">
                            {formatNumber(visibleTotals.baik)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-800">
                            {formatNumber(visibleTotals.rusakRingan)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-orange-800">
                            {formatNumber(visibleTotals.rusakSedang)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-red-700">
                            {formatNumber(visibleTotals.rusakBerat)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-red-900">
                            {formatNumber(visibleTotals.rusak)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-800">
                            {formatNumber(visibleTotals.usulanKurang)}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                            {formatNumber(visibleTotals.totalSiswa)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700">
                            {formatNumber(visibleTotals.mampuTidak)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-pink-800">
                            {formatNumber(visibleTotals.mampuKip)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-violet-800">
                            {formatNumber(visibleTotals.mampuPip)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-800">
                            {formatNumber(visibleTotals.totalMampu)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                            {formatNumber(visibleTotals.kip)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                            {formatNumber(visibleTotals.pip)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-800">
                            {formatNumber(visibleTotals.belum)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                            {formatNumber(visibleTotals.totalKm)}
                          </td>
                        </>
                      )}
                      <td className="py-2.5 px-2.5" />
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          ) : statusTab === 'sudah' ? (
            <table className="w-full text-left border-collapse text-[11px] sm:text-xs">
              <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-2.5 font-semibold w-10 text-center">No</th>
                  <th
                    onClick={() => toggleSort('npsn')}
                    className="py-2.5 px-2.5 font-semibold whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    NPSN {renderSortIcon('npsn')}
                  </th>
                  <th
                    onClick={() => toggleSort('namaSekolah')}
                    className="py-2.5 px-2.5 font-semibold min-w-[190px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Data Sekolah {renderSortIcon('namaSekolah')}
                  </th>
                  <th
                    onClick={() => toggleSort('jenjang')}
                    className="py-2.5 px-2 font-semibold whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                  >
                    Satuan Pendidikan {renderSortIcon('jenjang')}
                  </th>
                  {isRuangMode ? (
                    <>
                      <th
                        onClick={() => toggleSort('ruang')}
                        className="py-2.5 px-2 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Total Ruang {renderSortIcon('ruang')}
                      </th>
                      <th
                        onClick={() => toggleSort('baik')}
                        className="py-2.5 px-2 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Baik {renderSortIcon('baik')}
                      </th>
                      <th
                        onClick={() => toggleSort('rusakRingan')}
                        className="py-2.5 px-2 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Rusak Ringan {renderSortIcon('rusakRingan')}
                      </th>
                      <th
                        onClick={() => toggleSort('rusakSedang')}
                        className="py-2.5 px-2 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Rusak Sedang {renderSortIcon('rusakSedang')}
                      </th>
                      <th
                        onClick={() => toggleSort('rusakBerat')}
                        className="py-2.5 px-2 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Rusak Berat {renderSortIcon('rusakBerat')}
                      </th>
                      <th
                        onClick={() => toggleSort('rusak')}
                        className="py-2.5 px-2 font-semibold text-right whitespace-nowrap cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Total Rusak {renderSortIcon('rusak')}
                      </th>
                      <th
                        onClick={() => toggleSort('usulanKurang')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Usulan Kekurangan {renderSortIcon('usulanKurang')}
                      </th>
                    </>
                  ) : (
                    <>
                      <th
                        onClick={() => toggleSort('siswa')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Total Siswa {renderSortIcon('siswa')}
                      </th>
                      <th
                        onClick={() => toggleSort('mampuTidak')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[98px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Siswa Mampu Non KIP/PIP {renderSortIcon('mampuTidak')}
                      </th>
                      <th
                        onClick={() => toggleSort('mampuKip')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[86px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Siswa Mampu KIP {renderSortIcon('mampuKip')}
                      </th>
                      <th
                        onClick={() => toggleSort('mampuPip')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[86px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Siswa Mampu PIP {renderSortIcon('mampuPip')}
                      </th>
                      <th
                        onClick={() => toggleSort('totalMampu')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[90px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Total Siswa Mampu {renderSortIcon('totalMampu')}
                      </th>
                      <th
                        onClick={() => toggleSort('kip')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[88px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Kurang Mampu KIP {renderSortIcon('kip')}
                      </th>
                      <th
                        onClick={() => toggleSort('pip')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[88px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Kurang Mampu PIP {renderSortIcon('pip')}
                      </th>
                      <th
                        onClick={() => toggleSort('belum')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[102px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Kurang Mampu Belum KIP/PIP {renderSortIcon('belum')}
                      </th>
                      <th
                        onClick={() => toggleSort('km')}
                        className="py-2.5 px-2 font-semibold text-right leading-tight max-w-[92px] cursor-pointer select-none hover:bg-[#173B5B] transition-colors"
                      >
                        Total Kurang Mampu {renderSortIcon('km')}
                      </th>
                    </>
                  )}
                  <th className="py-2.5 px-2.5 font-semibold text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredSudah.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isRuangMode ? 12 : 14}
                      className="py-10 text-center text-slate-500"
                    >
                      Belum ada sekolah yang mengirim data pada filter wilayah ini.
                    </td>
                  </tr>
                ) : (
                  <>
                    {filteredSudah.map(({ rec, stats: st }, idx) => {
                      const sb = getStudentBreakdown(st);
                      return (
                        <tr key={rec.npsn} className="hover:bg-sky-50/50 transition-colors">
                          <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono tabular-nums font-semibold text-[#1F4E78] whitespace-nowrap">
                            {rec.npsn}
                          </td>
                          <td className="py-2.5 px-2.5">
                            <div className="font-semibold text-slate-900">
                              {rec.identitas.namaSekolah}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {rec.identitas.statusSekolah} · Kepsek:{' '}
                              {rec.identitas.namaKepalaSekolah || '-'}
                            </div>
                          </td>
                          <td className="py-2.5 px-2 font-semibold text-slate-700 whitespace-nowrap">
                            {rec.identitas.jenjang}
                          </td>
                          {isRuangMode ? (
                            <>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                                {formatNumber(st.totalRuang)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-700">
                                {formatNumber(st.ruangBaik)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-700">
                                {formatNumber(st.ruangRusakRingan)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-orange-700">
                                {formatNumber(st.ruangRusakSedang)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-red-700">
                                {formatNumber(st.ruangRusakBerat)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-red-800">
                                {formatNumber(st.ruangRusakTotal)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-amber-700">
                                {formatNumber(st.totalUsulanKurang)}
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                                {formatNumber(sb.totalSiswa)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-600">
                                {formatNumber(sb.mampuTidak)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-pink-700">
                                {formatNumber(sb.mampuKip)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-violet-700">
                                {formatNumber(sb.mampuPip)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-emerald-700">
                                {formatNumber(sb.totalMampu)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-700">
                                {formatNumber(sb.kip)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#0D6EFD]">
                                {formatNumber(sb.pip)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-amber-700">
                                {formatNumber(sb.belum)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                                {formatNumber(sb.totalKm)}
                              </td>
                            </>
                          )}
                          <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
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
                    })}
                    <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300 sticky bottom-0">
                      <td colSpan={4} className="py-2.5 px-2.5 text-[#1F4E78]">
                        TOTAL ({formatNumber(filteredSudah.length)} Sekolah Sudah Input)
                      </td>
                      {isRuangMode ? (
                        <>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                            {formatNumber(visibleTotals.ruang)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-800">
                            {formatNumber(visibleTotals.baik)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-800">
                            {formatNumber(visibleTotals.rusakRingan)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-orange-800">
                            {formatNumber(visibleTotals.rusakSedang)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-red-700">
                            {formatNumber(visibleTotals.rusakBerat)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-red-900">
                            {formatNumber(visibleTotals.rusak)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-800">
                            {formatNumber(visibleTotals.usulanKurang)}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                            {formatNumber(visibleTotals.totalSiswa)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700">
                            {formatNumber(visibleTotals.mampuTidak)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-pink-800">
                            {formatNumber(visibleTotals.mampuKip)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-violet-800">
                            {formatNumber(visibleTotals.mampuPip)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-800">
                            {formatNumber(visibleTotals.totalMampu)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                            {formatNumber(visibleTotals.kip)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                            {formatNumber(visibleTotals.pip)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-amber-800">
                            {formatNumber(visibleTotals.belum)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                            {formatNumber(visibleTotals.totalKm)}
                          </td>
                        </>
                      )}
                      <td className="py-2.5 px-2.5" />
                    </tr>
                  </>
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
