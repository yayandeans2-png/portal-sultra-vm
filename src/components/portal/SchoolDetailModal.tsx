import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  MessageSquare,
  Pencil,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  computeSchoolStats,
  Jenjang,
  PortalSchoolRecord,
  SiswaIndividuRow,
} from '../../types/portal';
import {
  loadSchoolPrivateOperator,
  loadSchoolStudents,
} from '../../services/portalDataService';
import { formatNumber } from '../../utils/exportUtils';

export type SchoolDetailSubTab =
  | 'identitas'
  | 'rekapSiswa'
  | 'siswa'
  | 'gedung'
  | 'peralatan'
  | 'usulan'
  | 'ekskul';

interface SchoolDetailModalProps {
  record: PortalSchoolRecord | null;
  initialSubTab?: SchoolDetailSubTab;
  isAdmin: boolean;
  isPresentationMode?: boolean;
  activeOperatorNpsn?: string | null;
  onClose: () => void;
  onEditSchool: (jenjang: Jenjang, npsn: string) => void;
  onDeleteSchool: (npsn: string) => Promise<void>;
  onChatSchool?: (school: {
    npsn: string;
    namaSekolah: string;
    jenjang: Jenjang;
    kabupatenKota: string;
  }) => void;
}

function formatDateTimeId(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SchoolDetailModal({
  record,
  initialSubTab = 'identitas',
  isAdmin,
  isPresentationMode = false,
  activeOperatorNpsn = null,
  onClose,
  onEditSchool,
  onDeleteSchool,
  onChatSchool,
}: SchoolDetailModalProps) {
  const [subTab, setSubTab] = useState<SchoolDetailSubTab>(initialSubTab);
  const [studentQuery, setStudentQuery] = useState('');
  const [studentSort, setStudentSort] = useState<{
    key:
      | 'nisn'
      | 'namaSiswa'
      | 'tanggalLahir'
      | 'jenisKelamin'
      | 'kelas'
      | 'statusKeluarga'
      | 'statusBantuan'
      | null;
    dir: 'asc' | 'desc';
  }>({ key: null, dir: 'asc' });
  const [gedungSort, setGedungSort] = useState<{
    key:
      | 'jenisRuang'
      | 'baik'
      | 'rusakRingan'
      | 'rusakSedang'
      | 'rusakBerat'
      | 'total'
      | 'keterangan'
      | 'foto'
      | null;
    dir: 'asc' | 'desc';
  }>({ key: null, dir: 'asc' });
  const [peralatanSort, setPeralatanSort] = useState<{
    key:
      | 'sumberTabel'
      | 'ruangInduk'
      | 'kelompokKeahlian'
      | 'namaPeralatan'
      | 'baik'
      | 'rusakSedang'
      | 'rusakBerat'
      | 'jumlah'
      | 'keterangan'
      | null;
    dir: 'asc' | 'desc';
  }>({ key: null, dir: 'asc' });
  const [usulanSort, setUsulanSort] = useState<{
    key:
      | 'kelompok'
      | 'ruangPenggunaan'
      | 'namaBarang'
      | 'spesifikasi'
      | 'butuh'
      | 'tersedia'
      | 'kurang'
      | 'prioritas'
      | 'alasan'
      | null;
    dir: 'asc' | 'desc';
  }>({ key: null, dir: 'asc' });
  const [ekskulSort, setEkskulSort] = useState<{
    key:
      | 'namaEkskul'
      | 'sarprasTersedia'
      | 'jumlahAda'
      | 'kondisi'
      | 'kebutuhanBelumTerpenuhi'
      | 'jumlahButuh'
      | 'tindakLanjut'
      | null;
    dir: 'asc' | 'desc';
  }>({ key: null, dir: 'asc' });
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [loadedStudents, setLoadedStudents] = useState<SiswaIndividuRow[] | null>(null);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [privateOp, setPrivateOp] = useState<{
    namaOperator: string;
    waOperator: string;
    lastLoginAt: string | null;
  } | null>(null);
  const [copiedNpsn, setCopiedNpsn] = useState(false);

  useEffect(() => {
    setSubTab(initialSubTab);
    setConfirmDeleteOpen(false);
    setStudentQuery('');
    setStudentSort({ key: null, dir: 'asc' });
    setGedungSort({ key: null, dir: 'asc' });
    setPeralatanSort({ key: null, dir: 'asc' });
    setUsulanSort({ key: null, dir: 'asc' });
    setEkskulSort({ key: null, dir: 'asc' });
    setLoadedStudents(null);
    setPrivateOp(null);
    setCopiedNpsn(false);
  }, [record?.npsn, initialSubTab]);

  const handleCopyNpsn = async (npsn: string) => {
    const cleanNpsn = String(npsn || '').trim();
    if (!cleanNpsn) return;
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(cleanNpsn);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = cleanNpsn;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '-9999px';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedNpsn(true);
      window.setTimeout(() => setCopiedNpsn(false), 1800);
    }
  };

  const canViewPrivate = Boolean(
    record &&
      (isAdmin || isPresentationMode || (activeOperatorNpsn && activeOperatorNpsn === record.npsn))
  );

  // Muat kontak operator privat & daftar siswa individu dari cloud untuk Admin / pemilik sekolah
  useEffect(() => {
    if (!record || !canViewPrivate) return;
    let cancelled = false;
    void loadSchoolPrivateOperator(record.npsn).then((op) => {
      if (!cancelled) {
        setPrivateOp({
          namaOperator: op?.namaOperator || '',
          waOperator: op?.waOperator || '',
          lastLoginAt: op?.lastLoginAt || null,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [record?.npsn, canViewPrivate]);

  useEffect(() => {
    if (!record || !canViewPrivate || subTab !== 'siswa') return;
    if (record.siswa.length > 0 || loadedStudents !== null) return;
    let cancelled = false;
    setLoadingStudents(true);
    void loadSchoolStudents(record.npsn)
      .then((rows) => {
        if (!cancelled) setLoadedStudents(rows);
      })
      .finally(() => {
        if (!cancelled) setLoadingStudents(false);
      });
    return () => {
      cancelled = true;
    };
  }, [record, canViewPrivate, subTab, loadedStudents]);

  const effectiveStudents = useMemo(() => {
    if (!record) return [];
    if (record.siswa.length > 0) return record.siswa;
    return loadedStudents || [];
  }, [record, loadedStudents]);

  const stats = useMemo(() => (record ? computeSchoolStats(record) : null), [record]);

  const toggleStudentSort = (
    key:
      | 'nisn'
      | 'namaSiswa'
      | 'tanggalLahir'
      | 'jenisKelamin'
      | 'kelas'
      | 'statusKeluarga'
      | 'statusBantuan'
  ) => {
    setStudentSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'asc' }
    );
  };

  const renderSortIcon = (activeKey: string | null, dir: 'asc' | 'desc', colKey: string) => {
    if (activeKey !== colKey) {
      return <ArrowUpDown className="w-3 h-3 opacity-70 inline-block ml-1 shrink-0 align-middle" />;
    }
    return dir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-amber-300 inline-block ml-1 shrink-0 align-middle" />
    ) : (
      <ArrowDown className="w-3 h-3 text-amber-300 inline-block ml-1 shrink-0 align-middle" />
    );
  };

  const renderStudentSortIcon = (
    key:
      | 'nisn'
      | 'namaSiswa'
      | 'tanggalLahir'
      | 'jenisKelamin'
      | 'kelas'
      | 'statusKeluarga'
      | 'statusBantuan'
  ) => renderSortIcon(studentSort.key, studentSort.dir, key);

  const toggleGedungSort = (
    key:
      | 'jenisRuang'
      | 'baik'
      | 'rusakRingan'
      | 'rusakSedang'
      | 'rusakBerat'
      | 'total'
      | 'keterangan'
      | 'foto',
    defaultDir: 'asc' | 'desc' = 'asc'
  ) => {
    setGedungSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: defaultDir }
    );
  };

  const togglePeralatanSort = (
    key:
      | 'sumberTabel'
      | 'ruangInduk'
      | 'kelompokKeahlian'
      | 'namaPeralatan'
      | 'baik'
      | 'rusakSedang'
      | 'rusakBerat'
      | 'jumlah'
      | 'keterangan',
    defaultDir: 'asc' | 'desc' = 'asc'
  ) => {
    setPeralatanSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: defaultDir }
    );
  };

  const toggleUsulanSort = (
    key:
      | 'kelompok'
      | 'ruangPenggunaan'
      | 'namaBarang'
      | 'spesifikasi'
      | 'butuh'
      | 'tersedia'
      | 'kurang'
      | 'prioritas'
      | 'alasan',
    defaultDir: 'asc' | 'desc' = 'asc'
  ) => {
    setUsulanSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: defaultDir }
    );
  };

  const toggleEkskulSort = (
    key:
      | 'namaEkskul'
      | 'sarprasTersedia'
      | 'jumlahAda'
      | 'kondisi'
      | 'kebutuhanBelumTerpenuhi'
      | 'jumlahButuh'
      | 'tindakLanjut',
    defaultDir: 'asc' | 'desc' = 'asc'
  ) => {
    setEkskulSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: defaultDir }
    );
  };

  const filteredStudents = useMemo(() => {
    if (!record) return [];
    const q = studentQuery.trim().toLowerCase();
    const base = !q
      ? effectiveStudents
      : effectiveStudents.filter(
          (s) =>
            s.nisn.toLowerCase().includes(q) ||
            s.namaSiswa.toLowerCase().includes(q) ||
            s.kelas.toLowerCase().includes(q)
        );
    if (!studentSort.key) return base;
    const key = studentSort.key;
    const mult = studentSort.dir === 'asc' ? 1 : -1;
    return [...base].sort((a, b) =>
      String(a[key] || '').localeCompare(String(b[key] || ''), 'id', { numeric: true }) * mult
    );
  }, [record, effectiveStudents, studentQuery, studentSort]);

  const sortedGedung = useMemo(() => {
    if (!record) return [];
    const base = record.gedung.filter(
      (g) =>
        g.baik + g.rusakRingan + g.rusakSedang + g.rusakBerat > 0 ||
        g.keterangan.trim() !== '' ||
        (g.linkFotoGdrive || '').trim() !== ''
    );
    if (!gedungSort.key) return base;
    const key = gedungSort.key;
    const mult = gedungSort.dir === 'asc' ? 1 : -1;
    return [...base].sort((a, b) => {
      if (key === 'baik' || key === 'rusakRingan' || key === 'rusakSedang' || key === 'rusakBerat') {
        return (a[key] - b[key]) * mult;
      }
      if (key === 'total') {
        const totA = a.baik + a.rusakRingan + a.rusakSedang + a.rusakBerat;
        const totB = b.baik + b.rusakRingan + b.rusakSedang + b.rusakBerat;
        return (totA - totB) * mult;
      }
      if (key === 'foto') {
        const fa = (a.linkFotoGdrive || '').trim();
        const fb = (b.linkFotoGdrive || '').trim();
        const hasDiff = (fa ? 1 : 0) - (fb ? 1 : 0);
        if (hasDiff !== 0) return hasDiff * mult;
        return fa.localeCompare(fb, 'id', { numeric: true }) * mult;
      }
      return String(a[key] || '').localeCompare(String(b[key] || ''), 'id', { numeric: true }) * mult;
    });
  }, [record, gedungSort]);

  const sortedPeralatan = useMemo(() => {
    if (!record) return [];
    const base = record.peralatan;
    if (!peralatanSort.key) return base;
    const key = peralatanSort.key;
    const mult = peralatanSort.dir === 'asc' ? 1 : -1;
    return [...base].sort((a, b) => {
      if (key === 'baik' || key === 'rusakSedang' || key === 'rusakBerat') {
        return (a[key] - b[key]) * mult;
      }
      if (key === 'jumlah') {
        const jA = a.baik + a.rusakSedang + a.rusakBerat;
        const jB = b.baik + b.rusakSedang + b.rusakBerat;
        return (jA - jB) * mult;
      }
      return String(a[key] || '').localeCompare(String(b[key] || ''), 'id', { numeric: true }) * mult;
    });
  }, [record, peralatanSort]);

  const sortedUsulan = useMemo(() => {
    if (!record) return [];
    const base = record.usulan;
    if (!usulanSort.key) return base;
    const key = usulanSort.key;
    const mult = usulanSort.dir === 'asc' ? 1 : -1;
    const prioritasRank = (p: string) => {
      const low = p.toLowerCase();
      if (low.includes('tinggi')) return 3;
      if (low.includes('sedang')) return 2;
      if (low.includes('rendah')) return 1;
      return 0;
    };
    return [...base].sort((a, b) => {
      if (key === 'butuh' || key === 'tersedia') {
        return (a[key] - b[key]) * mult;
      }
      if (key === 'kurang') {
        const kA = Math.max(0, a.butuh - a.tersedia);
        const kB = Math.max(0, b.butuh - b.tersedia);
        return (kA - kB) * mult;
      }
      if (key === 'prioritas') {
        const diff = prioritasRank(a.prioritas) - prioritasRank(b.prioritas);
        if (diff !== 0) return diff * mult;
        return a.prioritas.localeCompare(b.prioritas, 'id') * mult;
      }
      return String(a[key] || '').localeCompare(String(b[key] || ''), 'id', { numeric: true }) * mult;
    });
  }, [record, usulanSort]);

  const sortedEkskul = useMemo(() => {
    if (!record) return [];
    const base = record.ekskul;
    if (!ekskulSort.key) return base;
    const key = ekskulSort.key;
    const mult = ekskulSort.dir === 'asc' ? 1 : -1;
    return [...base].sort((a, b) => {
      if (key === 'jumlahAda' || key === 'jumlahButuh') {
        return (a[key] - b[key]) * mult;
      }
      return String(a[key] || '').localeCompare(String(b[key] || ''), 'id', { numeric: true }) * mult;
    });
  }, [record, ekskulSort]);

  if (!record || !stats) return null;

  const id = record.identitas;
  const displayNamaOperator = privateOp?.namaOperator || id.namaOperator;
  const displayWaOperator = privateOp?.waOperator || id.noWaOperator;
  const subTabs: { id: SchoolDetailSubTab; label: string; adminOnly?: boolean }[] = [
    { id: 'identitas', label: 'Identitas & Sarana' },
    { id: 'rekapSiswa', label: 'Rekap Siswa' },
    {
      id: 'siswa',
      label: `Siswa (${formatNumber(
        effectiveStudents.length > 0 ? effectiveStudents.length : stats.rekapSiswa.totalSiswa
      )})`,
      adminOnly: true,
    },
    { id: 'gedung', label: `Gedung/Ruang (${formatNumber(stats.totalRuang)})` },
    { id: 'peralatan', label: `Peralatan (${formatNumber(record.peralatan.length)})` },
    { id: 'usulan', label: `Usulan Kebutuhan (${formatNumber(record.usulan.length)})` },
    { id: 'ekskul', label: `Ekstrakurikuler (${formatNumber(record.ekskul.length)})` },
  ];

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteSchool(record.npsn);
      setConfirmDeleteOpen(false);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header Modal */}
        <div className="px-5 py-4 bg-[#1F4E78] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="text-xs text-sky-200 font-mono flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span>NPSN</span>
              <span className="select-all font-bold text-white cursor-text">{record.npsn}</span>
              <button
                type="button"
                onClick={() => void handleCopyNpsn(record.npsn)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-sans font-semibold text-sky-100 bg-white/15 hover:bg-white/25 rounded transition-colors"
                title="Salin NPSN"
              >
                {copiedNpsn ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-300" />
                    <span className="text-emerald-200">Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Salin</span>
                  </>
                )}
              </button>
              <span>
                · {id.jenjang} · {id.statusSekolah} · {id.kabupatenKota}
              </span>
            </div>
            <h3 className="text-lg font-bold mt-0.5 truncate">{id.namaSekolah}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-sky-100/95">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3 text-sky-200 shrink-0" />
                <span>Pembaruan Terakhir:</span>
                <strong className="font-mono font-semibold text-white">
                  {formatDateTimeId(record.updatedAt)}
                </strong>
              </span>
              {canViewPrivate && (
                <span className="inline-flex items-center gap-1">
                  <span className="text-sky-300/70 hidden sm:inline">·</span>
                  <span>Login Terakhir:</span>
                  <strong className="font-mono font-semibold text-white">
                    {privateOp
                      ? privateOp.lastLoginAt
                        ? formatDateTimeId(privateOp.lastLoginAt)
                        : 'Belum tercatat'
                      : 'Memuat...'}
                  </strong>
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isAdmin && onChatSchool && (
              <button
                type="button"
                onClick={() =>
                  onChatSchool({
                    npsn: record.npsn,
                    namaSekolah: id.namaSekolah,
                    jenjang: id.jenjang,
                    kabupatenKota: id.kabupatenKota,
                  })
                }
                title={`Chat langsung dengan ${id.namaSekolah}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Chat
              </button>
            )}

            {!isPresentationMode && (
              <button
                type="button"
                onClick={() => onEditSchool(id.jenjang, record.npsn)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-lg transition-colors whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Data
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-100 bg-red-600/80 hover:bg-red-600 rounded-lg transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus Sekolah
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
              aria-label="Tutup detail sekolah"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Konfirmasi Hapus Sekolah (Admin) */}
        {confirmDeleteOpen && isAdmin && (
          <div className="px-5 py-3.5 bg-red-50 border-b border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
            <div className="flex items-start gap-2.5 text-xs text-red-900">
              <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <span>
                Yakin ingin menghapus seluruh data <strong>{id.namaSekolah}</strong> (NPSN{' '}
                <span className="font-mono">{record.npsn}</span>) termasuk siswa, gedung, peralatan,
                usulan, dan ekstrakurikuler? Tindakan ini tidak dapat dibatalkan.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus Permanen'}
              </button>
            </div>
          </div>
        )}

        {/* Sub-tab Navigation */}
        <div className="px-4 pt-2 bg-slate-50 border-b border-slate-200 flex items-center gap-1 overflow-x-auto shrink-0">
          {subTabs
            .filter((t) => !t.adminOnly || canViewPrivate)
            .map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 rounded-t-md ${
                  subTab === t.id
                    ? 'border-[#0D6EFD] text-[#1F4E78] bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
        </div>

        {/* Content Body */}
        <div
          className={`p-5 flex-1 min-h-0 bg-white ${
            subTab === 'identitas' || subTab === 'rekapSiswa'
              ? 'overflow-auto'
              : 'flex flex-col overflow-hidden'
          }`}
        >
          {/* 1. IDENTITAS & SARANA */}
          {subTab === 'identitas' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-[#1F4E78] pb-2 border-b border-slate-100">
                  Identitas &amp; Legalitas Sekolah
                </h4>
                <dl className="grid grid-cols-3 gap-y-2.5 gap-x-3">
                  <dt className="text-slate-500">NPSN</dt>
                  <dd className="col-span-2 font-mono font-semibold text-slate-900 flex items-center gap-2">
                    <span className="select-all">{id.npsn}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopyNpsn(id.npsn)}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-sans font-medium text-[#1F4E78] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded transition-colors"
                      title="Salin NPSN"
                    >
                      {copiedNpsn ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span className="text-emerald-700">Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                  </dd>
                  <dt className="text-slate-500">Satuan Pendidikan</dt>
                  <dd className="col-span-2 font-medium text-slate-900">
                    {id.jenjang} · {id.statusSekolah}
                  </dd>
                  <dt className="text-slate-500">Kepemilikan</dt>
                  <dd className="col-span-2 text-slate-800">{id.statusKepemilikan || '-'}</dd>
                  <dt className="text-slate-500">Kabupaten / Kota</dt>
                  <dd className="col-span-2 text-slate-800">{id.kabupatenKota}</dd>
                  <dt className="text-slate-500">Kepala Sekolah</dt>
                  <dd className="col-span-2 text-slate-800">{id.namaKepalaSekolah || '-'}</dd>
                  <dt className="text-slate-500">SK Pendirian</dt>
                  <dd className="col-span-2 text-slate-800">
                    {id.skPendirian || '-'}{' '}
                    {id.tglSkPendirian ? `(${id.tglSkPendirian})` : ''}
                  </dd>
                  <dt className="text-slate-500">SK Izin Ops</dt>
                  <dd className="col-span-2 text-slate-800">
                    {id.skIzinOperasional || '-'}{' '}
                    {id.tglSkIzinOperasional ? `(${id.tglSkIzinOperasional})` : ''}
                  </dd>
                  <dt className="text-slate-500">Partisipasi BOSP</dt>
                  <dd className="col-span-2 text-slate-800">{id.partisipasiBosp}</dd>
                </dl>
              </div>

              <div className="space-y-3">
                <h4 className="text-sm font-bold text-[#1F4E78] pb-2 border-b border-slate-100">
                  Listrik, Internet, Alamat &amp; Kontak Operator
                </h4>
                <dl className="grid grid-cols-3 gap-y-2.5 gap-x-3">
                  <dt className="text-slate-500">Sumber Listrik</dt>
                  <dd className="col-span-2 text-slate-800">
                    {id.sumberListrik} ·{' '}
                    <span className="font-mono tabular-nums">
                      {formatNumber(id.dayaListrikWatt)} Watt
                    </span>
                  </dd>
                  <dt className="text-slate-500">Layanan Internet</dt>
                  <dd className="col-span-2 text-slate-800">
                    {id.layananInternet}
                    {id.layananInternet === 'Ada' && id.jenisKoneksi
                      ? ` (${id.jenisKoneksi})`
                      : ''}
                  </dd>
                  <dt className="text-slate-500">Provider / BW</dt>
                  <dd className="col-span-2 text-slate-800">
                    {id.internetProvider || '-'} · {id.bandwidthInternet || '-'}
                  </dd>
                  <dt className="text-slate-500">Alamat Lengkap</dt>
                  <dd className="col-span-2 text-slate-800">{id.alamatLengkap || '-'}</dd>
                  <dt className="text-slate-500">Koordinat</dt>
                  <dd className="col-span-2 font-mono text-slate-800">
                    {(() => {
                      const coordClean = (id.koordinat || '').trim();
                      if (!coordClean || coordClean === '-') return '-';
                      const pairMatch = coordClean.match(
                        /(-?\d+(?:[.,]\d+)?)\s*[,;\s]+\s*(-?\d+(?:[.,]\d+)?)/
                      );
                      const mapsQuery = pairMatch
                        ? `${pairMatch[1].replace(',', '.')},${pairMatch[2].replace(',', '.')}`
                        : coordClean;
                      const isLinkable =
                        Boolean(pairMatch) ||
                        /°|lintang|bujur|lat|long/i.test(coordClean);
                      if (!isLinkable) return coordClean;
                      return (
                        <a
                          href={`https://www.google.com/maps?q=${encodeURIComponent(mapsQuery)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#0D6EFD] hover:underline break-all"
                          title="Buka lokasi di Google Maps"
                        >
                          <span>{coordClean}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        </a>
                      );
                    })()}
                  </dd>
                  <dt className="text-slate-500">Operator Sekolah</dt>
                  <dd className="col-span-2 text-slate-800">{displayNamaOperator || '-'}</dd>
                  <dt className="text-slate-500">No. WA Operator</dt>
                  <dd className="col-span-2 font-mono text-slate-800">{displayWaOperator || '-'}</dd>
                  <dt className="text-slate-500">Pembaruan Terakhir</dt>
                  <dd className="col-span-2 font-mono text-slate-700">
                    {formatDateTimeId(record.updatedAt)}
                  </dd>
                  {canViewPrivate && (
                    <>
                      <dt className="text-slate-500">Login Terakhir</dt>
                      <dd className="col-span-2 font-mono text-slate-700">
                        {privateOp
                          ? privateOp.lastLoginAt
                            ? formatDateTimeId(privateOp.lastLoginAt)
                            : 'Belum tercatat'
                          : 'Memuat...'}
                      </dd>
                    </>
                  )}
                </dl>
              </div>
            </div>
          )}

          {/* 2. REKAP SISWA (SERAGAM TABEL HEADER NAVY) */}
          {subTab === 'rekapSiswa' && (() => {
            const totalSiswa = stats.rekapSiswa.totalSiswa;
            const pct = (val: number) =>
              totalSiswa > 0 ? `${((val / totalSiswa) * 100).toFixed(1)}%` : '0.0%';
            const mampuTotal = Math.max(0, Number(stats.rekapSiswa.siswaMampu) || 0);
            const mampuPip = Math.min(
              mampuTotal,
              Math.max(0, Number(stats.rekapSiswa.mampuPip) || 0)
            );
            const mampuKip = Math.min(
              Math.max(0, mampuTotal - mampuPip),
              Math.max(0, Number(stats.rekapSiswa.mampuKip) || 0)
            );
            const mampuBantuan = Math.min(
              mampuTotal,
              Math.max(mampuPip + mampuKip, Number(stats.rekapSiswa.mampuBantuan) || 0)
            );
            const mampuTidak = Math.max(0, mampuTotal - mampuBantuan);

            const rows: {
              label: string;
              value: number;
              valueClass: string;
              keterangan: string;
            }[] = [
              {
                label: 'Laki-laki',
                value: stats.rekapSiswa.siswaL,
                valueClass: 'text-slate-900',
                keterangan: 'Berdasarkan jenis kelamin',
              },
              {
                label: 'Perempuan',
                value: stats.rekapSiswa.siswaP,
                valueClass: 'text-slate-900',
                keterangan: 'Berdasarkan jenis kelamin',
              },
              {
                label: 'Keluarga Mampu (Non KIP/PIP)',
                value: mampuTidak,
                valueClass: 'text-slate-700 font-semibold',
                keterangan: 'Status ekonomi keluarga mampu, tidak menerima KIP/PIP',
              },
              {
                label: 'Keluarga Mampu · Penerima PIP',
                value: mampuPip,
                valueClass: 'text-violet-700 font-semibold',
                keterangan: 'Keluarga mampu tercatat menerima bantuan PIP',
              },
              {
                label: 'Keluarga Mampu · Penerima KIP',
                value: mampuKip,
                valueClass: 'text-pink-700 font-semibold',
                keterangan: 'Keluarga mampu tercatat menerima bantuan KIP',
              },
              {
                label: 'Total Keluarga Mampu',
                value: mampuTotal,
                valueClass: 'text-emerald-700 font-bold',
                keterangan: 'Gabungan Mampu Non KIP/PIP + Mampu PIP + Mampu KIP',
              },
              {
                label: 'Kurang Mampu · Penerima PIP',
                value: stats.rekapSiswa.kurangMampuPip,
                valueClass: 'text-[#0D6EFD] font-semibold',
                keterangan: 'Sudah menerima bantuan PIP',
              },
              {
                label: 'Kurang Mampu · Penerima KIP',
                value: stats.rekapSiswa.kurangMampuKip,
                valueClass: 'text-emerald-700 font-semibold',
                keterangan: 'Sudah menerima bantuan KIP',
              },
              {
                label: 'Kurang Mampu Belum KIP/PIP',
                value: stats.rekapSiswa.kurangMampuBelum,
                valueClass: 'text-red-700 font-bold',
                keterangan: 'Prioritas usulan bantuan KIP/PIP',
              },
              {
                label: 'Total Kurang Mampu',
                value: stats.rekapSiswa.totalKurangMampu,
                valueClass: 'text-amber-700 font-bold',
                keterangan: 'Gabungan PIP + KIP + Belum KIP/PIP',
              },
            ];

            return (
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                    <tr>
                      <th className="py-2.5 px-3">Kategori Data Siswa</th>
                      <th className="py-2.5 px-3 text-right">Jumlah</th>
                      <th className="py-2.5 px-3 text-right">Persentase</th>
                      <th className="py-2.5 px-3">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row) => (
                      <tr key={row.label} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-medium text-slate-900">{row.label}</td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono tabular-nums ${row.valueClass}`}
                        >
                          {formatNumber(row.value)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                          {pct(row.value)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{row.keterangan}</td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 font-bold border-t-2 border-slate-200">
                      <td className="py-2.5 px-3 text-[#1F4E78]">Total Peserta Didik</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#1F4E78]">
                        {formatNumber(totalSiswa)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {totalSiswa > 0 ? '100.0%' : '0.0%'}
                      </td>
                      <td className="py-2.5 px-3 font-normal text-slate-600 font-mono tabular-nums">
                        L {formatNumber(stats.rekapSiswa.siswaL)} · P{' '}
                        {formatNumber(stats.rekapSiswa.siswaP)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            );
          })()}

          {/* 3. SISWA INDIVIDU (ADMIN DINAS / MODE PRESENTASI / PEMILIK SEKOLAH) */}
          {subTab === 'siswa' && canViewPrivate && (
            <div className="flex flex-col gap-3 flex-1 min-h-0">
              <div className="flex items-center justify-between gap-3 shrink-0">
                <p className="text-xs text-slate-600">
                  {loadingStudents
                    ? 'Memuat daftar siswa individu dari database cloud...'
                    : `Menampilkan ${formatNumber(filteredStudents.length)} dari ${formatNumber(
                        effectiveStudents.length
                      )} siswa individu.`}
                </p>
                <div className="relative w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.target.value)}
                    placeholder="Cari NISN / nama / kelas..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
                  />
                </div>
              </div>
              <div className="flex-1 min-h-0 border border-slate-200 rounded-xl overflow-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#1F4E78] text-white sticky top-0 z-10 shadow-xs">
                    <tr>
                      <th className="py-2 px-3 w-10 text-center">No</th>
                      <th
                        onClick={() => toggleStudentSort('nisn')}
                        className="py-2 px-3 cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                      >
                        NISN {renderStudentSortIcon('nisn')}
                      </th>
                      <th
                        onClick={() => toggleStudentSort('namaSiswa')}
                        className="py-2 px-3 cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                      >
                        Nama Siswa {renderStudentSortIcon('namaSiswa')}
                      </th>
                      <th
                        onClick={() => toggleStudentSort('tanggalLahir')}
                        className="py-2 px-3 cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                      >
                        Tgl Lahir {renderStudentSortIcon('tanggalLahir')}
                      </th>
                      <th
                        onClick={() => toggleStudentSort('jenisKelamin')}
                        className="py-2 px-3 cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                      >
                        JK {renderStudentSortIcon('jenisKelamin')}
                      </th>
                      <th
                        onClick={() => toggleStudentSort('kelas')}
                        className="py-2 px-3 cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                      >
                        Kelas {renderStudentSortIcon('kelas')}
                      </th>
                      <th
                        onClick={() => toggleStudentSort('statusKeluarga')}
                        className="py-2 px-3 cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                      >
                        Status Keluarga {renderStudentSortIcon('statusKeluarga')}
                      </th>
                      <th
                        onClick={() => toggleStudentSort('statusBantuan')}
                        className="py-2 px-3 cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                      >
                        Bantuan {renderStudentSortIcon('statusBantuan')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loadingStudents ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-500">
                          <span className="inline-flex items-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin text-[#0D6EFD]" />
                            Memuat daftar siswa dari database cloud...
                          </span>
                        </td>
                      </tr>
                    ) : filteredStudents.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 px-4 text-center text-slate-600">
                          {stats.rekapSiswa.totalSiswa > 0 && !studentQuery.trim() ? (
                            <div className="space-y-1 max-w-xl mx-auto">
                              <p className="font-semibold text-[#1F4E78]">
                                Rekap jumlah siswa tersimpan: {formatNumber(stats.rekapSiswa.totalSiswa)} siswa (L {formatNumber(stats.rekapSiswa.siswaL)} · P {formatNumber(stats.rekapSiswa.siswaP)}), namun daftar nama/NISN individu belum terunggah di database.
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {(record.studentChunkCount ?? 0) > 0
                                  ? 'Pastikan akun Google Admin sudah terhubung untuk memuat daftar siswa individu.'
                                  : 'Impor tab/file DB_SISWA_INDIVIDU melalui menu Sinkron Google Sheets (mode Gabungkan per NPSN) atau unggah file Excel siswa sekolah ini di Form Input.'}
                              </p>
                            </div>
                          ) : (
                            'Tidak ada data siswa individu tersimpan untuk sekolah ini.'
                          )}
                        </td>
                      </tr>
                    ) : (
                      filteredStudents.map((s, idx) => (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 text-center font-mono tabular-nums text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums text-slate-800">
                            {s.nisn}
                          </td>
                          <td className="py-2 px-3 font-medium text-slate-900">{s.namaSiswa}</td>
                          <td className="py-2 px-3 font-mono text-slate-600">
                            {s.tanggalLahir || '-'}
                          </td>
                          <td className="py-2 px-3">{s.jenisKelamin}</td>
                          <td className="py-2 px-3">{s.kelas}</td>
                          <td className="py-2 px-3">{s.statusKeluarga}</td>
                          <td className="py-2 px-3 font-medium">{s.statusBantuan}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. GEDUNG / RUANG */}
          {subTab === 'gedung' && (
            <div className="flex-1 min-h-0 border border-slate-200 rounded-xl overflow-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#1F4E78] text-white sticky top-0 z-10 shadow-xs">
                  <tr>
                    <th
                      onClick={() => toggleGedungSort('jenisRuang', 'asc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Jenis Gedung / Ruang {renderSortIcon(gedungSort.key, gedungSort.dir, 'jenisRuang')}
                    </th>
                    <th
                      onClick={() => toggleGedungSort('baik', 'desc')}
                      className="py-2.5 px-3 bg-[#1F4E78] text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Baik {renderSortIcon(gedungSort.key, gedungSort.dir, 'baik')}
                    </th>
                    <th
                      onClick={() => toggleGedungSort('rusakRingan', 'desc')}
                      className="py-2.5 px-3 bg-[#1F4E78] text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      R. Ringan {renderSortIcon(gedungSort.key, gedungSort.dir, 'rusakRingan')}
                    </th>
                    <th
                      onClick={() => toggleGedungSort('rusakSedang', 'desc')}
                      className="py-2.5 px-3 bg-[#1F4E78] text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      R. Sedang {renderSortIcon(gedungSort.key, gedungSort.dir, 'rusakSedang')}
                    </th>
                    <th
                      onClick={() => toggleGedungSort('rusakBerat', 'desc')}
                      className="py-2.5 px-3 bg-[#1F4E78] text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      R. Berat {renderSortIcon(gedungSort.key, gedungSort.dir, 'rusakBerat')}
                    </th>
                    <th
                      onClick={() => toggleGedungSort('total', 'desc')}
                      className="py-2.5 px-3 bg-[#1F4E78] text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Total {renderSortIcon(gedungSort.key, gedungSort.dir, 'total')}
                    </th>
                    <th
                      onClick={() => toggleGedungSort('keterangan', 'asc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Keterangan {renderSortIcon(gedungSort.key, gedungSort.dir, 'keterangan')}
                    </th>
                    <th
                      onClick={() => toggleGedungSort('foto', 'desc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Foto {renderSortIcon(gedungSort.key, gedungSort.dir, 'foto')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedGedung.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-500">
                        Belum ada data gedung/ruang.
                      </td>
                    </tr>
                  ) : (
                    sortedGedung.map((g) => {
                      const tot = g.baik + g.rusakRingan + g.rusakSedang + g.rusakBerat;
                      const trimmedDrive = (g.linkFotoGdrive || '').trim();
                      const safeHref = /^https?:\/\//i.test(trimmedDrive) ? trimmedDrive : null;
                      return (
                        <tr key={g.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 font-medium text-slate-900">{g.jenisRuang}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">
                            {formatNumber(g.baik)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-700">
                            {formatNumber(g.rusakRingan)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-orange-700">
                            {formatNumber(g.rusakSedang)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-red-700">
                            {formatNumber(g.rusakBerat)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-[#1F4E78]">
                            {formatNumber(tot)}
                          </td>
                          <td className="py-2 px-3 text-slate-600">{g.keterangan || '-'}</td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            {safeHref ? (
                              <a
                                href={safeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#0D6EFD] hover:underline"
                              >
                                Buka Drive <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : trimmedDrive ? (
                              <span className="text-slate-500 font-mono">{trimmedDrive}</span>
                            ) : (
                              '-'
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* 5. PERALATAN */}
          {subTab === 'peralatan' && (
            <div className="flex-1 min-h-0 border border-slate-200 rounded-xl overflow-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#1F4E78] text-white sticky top-0 z-10 shadow-xs">
                  <tr>
                    <th
                      onClick={() => togglePeralatanSort('sumberTabel', 'asc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Sumber {renderSortIcon(peralatanSort.key, peralatanSort.dir, 'sumberTabel')}
                    </th>
                    <th
                      onClick={() => togglePeralatanSort('ruangInduk', 'asc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Ruang Induk / RPS {renderSortIcon(peralatanSort.key, peralatanSort.dir, 'ruangInduk')}
                    </th>
                    <th
                      onClick={() => togglePeralatanSort('kelompokKeahlian', 'asc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Kelompok / Keahlian {renderSortIcon(peralatanSort.key, peralatanSort.dir, 'kelompokKeahlian')}
                    </th>
                    <th
                      onClick={() => togglePeralatanSort('namaPeralatan', 'asc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Nama Peralatan {renderSortIcon(peralatanSort.key, peralatanSort.dir, 'namaPeralatan')}
                    </th>
                    <th
                      onClick={() => togglePeralatanSort('baik', 'desc')}
                      className="py-2.5 px-3 bg-[#1F4E78] text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Baik {renderSortIcon(peralatanSort.key, peralatanSort.dir, 'baik')}
                    </th>
                    <th
                      onClick={() => togglePeralatanSort('rusakSedang', 'desc')}
                      className="py-2.5 px-3 bg-[#1F4E78] text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      R. Sedang {renderSortIcon(peralatanSort.key, peralatanSort.dir, 'rusakSedang')}
                    </th>
                    <th
                      onClick={() => togglePeralatanSort('rusakBerat', 'desc')}
                      className="py-2.5 px-3 bg-[#1F4E78] text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      R. Berat {renderSortIcon(peralatanSort.key, peralatanSort.dir, 'rusakBerat')}
                    </th>
                    <th
                      onClick={() => togglePeralatanSort('jumlah', 'desc')}
                      className="py-2.5 px-3 bg-[#1F4E78] text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Jumlah {renderSortIcon(peralatanSort.key, peralatanSort.dir, 'jumlah')}
                    </th>
                    <th
                      onClick={() => togglePeralatanSort('keterangan', 'asc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Keterangan {renderSortIcon(peralatanSort.key, peralatanSort.dir, 'keterangan')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedPeralatan.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500">
                        Belum ada data peralatan.
                      </td>
                    </tr>
                  ) : (
                    sortedPeralatan.map((p) => {
                      const jml = p.baik + p.rusakSedang + p.rusakBerat;
                      return (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 text-slate-600">{p.sumberTabel}</td>
                          <td className="py-2 px-3 text-slate-800">{p.ruangInduk || '-'}</td>
                          <td className="py-2 px-3 text-slate-700">{p.kelompokKeahlian || '-'}</td>
                          <td className="py-2 px-3 font-medium text-slate-900">
                            {p.namaPeralatan}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">
                            {formatNumber(p.baik)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-700">
                            {formatNumber(p.rusakSedang)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-red-700">
                            {formatNumber(p.rusakBerat)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-[#1F4E78]">
                            {formatNumber(jml)}
                          </td>
                          <td className="py-2 px-3 text-slate-600">{p.keterangan || '-'}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* 6. USULAN KEBUTUHAN */}
          {subTab === 'usulan' && (
            <div className="flex-1 min-h-0 border border-slate-200 rounded-xl overflow-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#1F4E78] text-white sticky top-0 z-10 shadow-xs">
                  <tr>
                    <th
                      onClick={() => toggleUsulanSort('kelompok', 'asc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Kelompok {renderSortIcon(usulanSort.key, usulanSort.dir, 'kelompok')}
                    </th>
                    <th
                      onClick={() => toggleUsulanSort('ruangPenggunaan', 'asc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Lokasi / Ruang {renderSortIcon(usulanSort.key, usulanSort.dir, 'ruangPenggunaan')}
                    </th>
                    <th
                      onClick={() => toggleUsulanSort('namaBarang', 'asc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Nama Barang {renderSortIcon(usulanSort.key, usulanSort.dir, 'namaBarang')}
                    </th>
                    <th
                      onClick={() => toggleUsulanSort('spesifikasi', 'asc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Spesifikasi {renderSortIcon(usulanSort.key, usulanSort.dir, 'spesifikasi')}
                    </th>
                    <th
                      onClick={() => toggleUsulanSort('butuh', 'desc')}
                      className="py-2.5 px-3 bg-[#1F4E78] text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Dibutuhkan {renderSortIcon(usulanSort.key, usulanSort.dir, 'butuh')}
                    </th>
                    <th
                      onClick={() => toggleUsulanSort('tersedia', 'desc')}
                      className="py-2.5 px-3 bg-[#1F4E78] text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Tersedia {renderSortIcon(usulanSort.key, usulanSort.dir, 'tersedia')}
                    </th>
                    <th
                      onClick={() => toggleUsulanSort('kurang', 'desc')}
                      className="py-2.5 px-3 bg-[#1F4E78] text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Kekurangan {renderSortIcon(usulanSort.key, usulanSort.dir, 'kurang')}
                    </th>
                    <th
                      onClick={() => toggleUsulanSort('prioritas', 'desc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Prioritas {renderSortIcon(usulanSort.key, usulanSort.dir, 'prioritas')}
                    </th>
                    <th
                      onClick={() => toggleUsulanSort('alasan', 'asc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Alasan {renderSortIcon(usulanSort.key, usulanSort.dir, 'alasan')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedUsulan.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500">
                        Belum ada data usulan kebutuhan.
                      </td>
                    </tr>
                  ) : (
                    sortedUsulan.map((u) => {
                      const kurang = Math.max(0, u.butuh - u.tersedia);
                      return (
                        <tr key={u.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 text-slate-700">{u.kelompok}</td>
                          <td className="py-2 px-3 text-slate-700">{u.ruangPenggunaan || '-'}</td>
                          <td className="py-2 px-3 font-medium text-slate-900">{u.namaBarang}</td>
                          <td className="py-2 px-3 text-slate-600">{u.spesifikasi || '-'}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {formatNumber(u.butuh)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {formatNumber(u.tersedia)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-amber-700">
                            {formatNumber(kurang)}
                          </td>
                          <td className="py-2 px-3 font-semibold">{u.prioritas}</td>
                          <td className="py-2 px-3 text-slate-600">{u.alasan || '-'}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* 7. EKSTRAKURIKULER */}
          {subTab === 'ekskul' && (
            <div className="flex-1 min-h-0 border border-slate-200 rounded-xl overflow-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#1F4E78] text-white sticky top-0 z-10 shadow-xs">
                  <tr>
                    <th
                      onClick={() => toggleEkskulSort('namaEkskul', 'asc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Kegiatan Ekskul {renderSortIcon(ekskulSort.key, ekskulSort.dir, 'namaEkskul')}
                    </th>
                    <th
                      onClick={() => toggleEkskulSort('sarprasTersedia', 'asc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Sarpras Ada {renderSortIcon(ekskulSort.key, ekskulSort.dir, 'sarprasTersedia')}
                    </th>
                    <th
                      onClick={() => toggleEkskulSort('jumlahAda', 'desc')}
                      className="py-2.5 px-3 bg-[#1F4E78] text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Jml Ada {renderSortIcon(ekskulSort.key, ekskulSort.dir, 'jumlahAda')}
                    </th>
                    <th
                      onClick={() => toggleEkskulSort('kondisi', 'asc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Kondisi {renderSortIcon(ekskulSort.key, ekskulSort.dir, 'kondisi')}
                    </th>
                    <th
                      onClick={() => toggleEkskulSort('kebutuhanBelumTerpenuhi', 'asc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Kebutuhan Belum Terpenuhi {renderSortIcon(ekskulSort.key, ekskulSort.dir, 'kebutuhanBelumTerpenuhi')}
                    </th>
                    <th
                      onClick={() => toggleEkskulSort('jumlahButuh', 'desc')}
                      className="py-2.5 px-3 bg-[#1F4E78] text-right cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Jml Butuh {renderSortIcon(ekskulSort.key, ekskulSort.dir, 'jumlahButuh')}
                    </th>
                    <th
                      onClick={() => toggleEkskulSort('tindakLanjut', 'asc')}
                      className="py-2.5 px-3 bg-[#1F4E78] cursor-pointer select-none hover:bg-[#173B5B] transition-colors whitespace-nowrap"
                    >
                      Tindak Lanjut {renderSortIcon(ekskulSort.key, ekskulSort.dir, 'tindakLanjut')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedEkskul.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        Belum ada data ekstrakurikuler.
                      </td>
                    </tr>
                  ) : (
                    sortedEkskul.map((e) => (
                      <tr key={e.id} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-medium text-slate-900">{e.namaEkskul}</td>
                        <td className="py-2 px-3 text-slate-700">{e.sarprasTersedia || '-'}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {formatNumber(e.jumlahAda)}
                        </td>
                        <td className="py-2 px-3 text-slate-700">{e.kondisi || '-'}</td>
                        <td className="py-2 px-3 text-slate-700">
                          {e.kebutuhanBelumTerpenuhi || '-'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-[#1F4E78]">
                          {formatNumber(e.jumlahButuh)}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-800">
                          {e.tindakLanjut || '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
