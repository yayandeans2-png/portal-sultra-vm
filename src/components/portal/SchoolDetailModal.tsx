import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Copy,
  ExternalLink,
  Loader2,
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
  activeOperatorNpsn?: string | null;
  onClose: () => void;
  onEditSchool: (jenjang: Jenjang, npsn: string) => void;
  onDeleteSchool: (npsn: string) => Promise<void>;
}

export function SchoolDetailModal({
  record,
  initialSubTab = 'identitas',
  isAdmin,
  activeOperatorNpsn = null,
  onClose,
  onEditSchool,
  onDeleteSchool,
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
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [loadedStudents, setLoadedStudents] = useState<SiswaIndividuRow[] | null>(null);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [privateOp, setPrivateOp] = useState<{ namaOperator: string; waOperator: string } | null>(null);
  const [copiedNpsn, setCopiedNpsn] = useState(false);

  useEffect(() => {
    setSubTab(initialSubTab);
    setConfirmDeleteOpen(false);
    setStudentQuery('');
    setStudentSort({ key: null, dir: 'asc' });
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
    record && (isAdmin || (activeOperatorNpsn && activeOperatorNpsn === record.npsn))
  );

  // Muat kontak operator privat & daftar siswa individu dari cloud untuk Admin / pemilik sekolah
  useEffect(() => {
    if (!record || !canViewPrivate) return;
    let cancelled = false;
    void loadSchoolPrivateOperator(record.npsn).then((op) => {
      if (!cancelled && op) {
        setPrivateOp({ namaOperator: op.namaOperator, waOperator: op.waOperator });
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

  const renderStudentSortIcon = (
    key:
      | 'nisn'
      | 'namaSiswa'
      | 'tanggalLahir'
      | 'jenisKelamin'
      | 'kelas'
      | 'statusKeluarga'
      | 'statusBantuan'
  ) => {
    if (studentSort.key !== key) {
      return <ArrowUpDown className="w-3 h-3 opacity-70 inline-block ml-1 shrink-0 align-middle" />;
    }
    return studentSort.dir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-amber-300 inline-block ml-1 shrink-0 align-middle" />
    ) : (
      <ArrowDown className="w-3 h-3 text-amber-300 inline-block ml-1 shrink-0 align-middle" />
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
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onEditSchool(id.jenjang, record.npsn)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-lg transition-colors whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Data
            </button>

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
        <div className="p-5 overflow-auto flex-1 bg-white">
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
                  <dd className="col-span-2 font-mono text-slate-800">{id.koordinat || '-'}</dd>
                  <dt className="text-slate-500">Operator Sekolah</dt>
                  <dd className="col-span-2 text-slate-800">{displayNamaOperator || '-'}</dd>
                  <dt className="text-slate-500">No. WA Operator</dt>
                  <dd className="col-span-2 font-mono text-slate-800">{displayWaOperator || '-'}</dd>
                  <dt className="text-slate-500">Pembaruan Terakhir</dt>
                  <dd className="col-span-2 font-mono text-slate-600">
                    {new Date(record.updatedAt).toLocaleString('id-ID')}
                  </dd>
                </dl>
              </div>
            </div>
          )}

          {/* 2. REKAP SISWA (SERAGAM TABEL HEADER NAVY) */}
          {subTab === 'rekapSiswa' && (() => {
            const totalSiswa = stats.rekapSiswa.totalSiswa;
            const pct = (val: number) =>
              totalSiswa > 0 ? `${((val / totalSiswa) * 100).toFixed(1)}%` : '0.0%';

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
                label: 'Keluarga Mampu',
                value: stats.rekapSiswa.siswaMampu,
                valueClass: 'text-emerald-700 font-semibold',
                keterangan: 'Status ekonomi keluarga mampu',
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

          {/* 3. SISWA INDIVIDU (ADMIN DINAS) */}
          {subTab === 'siswa' && isAdmin && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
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
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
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
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3">Jenis Gedung / Ruang</th>
                    <th className="py-2.5 px-3 text-right">Baik</th>
                    <th className="py-2.5 px-3 text-right">R. Ringan</th>
                    <th className="py-2.5 px-3 text-right">R. Sedang</th>
                    <th className="py-2.5 px-3 text-right">R. Berat</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                    <th className="py-2.5 px-3">Keterangan</th>
                    <th className="py-2.5 px-3">Foto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {record.gedung
                    .filter(
                      (g) =>
                        g.baik + g.rusakRingan + g.rusakSedang + g.rusakBerat > 0 ||
                        g.keterangan.trim() !== '' ||
                        (g.linkFotoGdrive || '').trim() !== ''
                    )
                    .map((g) => {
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
                    })}
                </tbody>
              </table>
            </div>
          )}

          {/* 5. PERALATAN */}
          {subTab === 'peralatan' && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3">Sumber</th>
                    <th className="py-2.5 px-3">Ruang Induk / RPS</th>
                    <th className="py-2.5 px-3">Kelompok / Keahlian</th>
                    <th className="py-2.5 px-3">Nama Peralatan</th>
                    <th className="py-2.5 px-3 text-right">Baik</th>
                    <th className="py-2.5 px-3 text-right">R. Sedang</th>
                    <th className="py-2.5 px-3 text-right">R. Berat</th>
                    <th className="py-2.5 px-3 text-right">Jumlah</th>
                    <th className="py-2.5 px-3">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {record.peralatan.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500">
                        Belum ada data peralatan.
                      </td>
                    </tr>
                  ) : (
                    record.peralatan.map((p) => {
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
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3">Kelompok</th>
                    <th className="py-2.5 px-3">Lokasi / Ruang</th>
                    <th className="py-2.5 px-3">Nama Barang</th>
                    <th className="py-2.5 px-3">Spesifikasi</th>
                    <th className="py-2.5 px-3 text-right">Dibutuhkan</th>
                    <th className="py-2.5 px-3 text-right">Tersedia</th>
                    <th className="py-2.5 px-3 text-right">Kekurangan</th>
                    <th className="py-2.5 px-3">Prioritas</th>
                    <th className="py-2.5 px-3">Alasan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {record.usulan.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500">
                        Belum ada data usulan kebutuhan.
                      </td>
                    </tr>
                  ) : (
                    record.usulan.map((u) => {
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
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#1F4E78] text-white sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3">Kegiatan Ekskul</th>
                    <th className="py-2.5 px-3">Sarpras Ada</th>
                    <th className="py-2.5 px-3 text-right">Jml Ada</th>
                    <th className="py-2.5 px-3">Kondisi</th>
                    <th className="py-2.5 px-3">Kebutuhan Belum Terpenuhi</th>
                    <th className="py-2.5 px-3 text-right">Jml Butuh</th>
                    <th className="py-2.5 px-3">Tindak Lanjut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {record.ekskul.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        Belum ada data ekstrakurikuler.
                      </td>
                    </tr>
                  ) : (
                    record.ekskul.map((e) => (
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
