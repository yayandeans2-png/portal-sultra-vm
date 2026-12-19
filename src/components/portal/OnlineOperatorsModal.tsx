import { useMemo, useState } from 'react';
import {
  Activity,
  Clock,
  ClipboardEdit,
  Eye,
  Loader2,
  MessageSquare,
  Pencil,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react';
import { OperatorPresenceRecord } from '../../services/portalDataService';
import { Jenjang } from '../../types/portal';

interface OnlineOperatorsModalProps {
  open: boolean;
  onClose: () => void;
  onlineOperators: OperatorPresenceRecord[];
  loading: boolean;
  lastCheckedMs: number | null;
  errorMsg?: string | null;
  onRefresh: () => void;
  isAdmin?: boolean;
  isPresentationMode?: boolean;
  currentOperatorNpsn?: string | null;
  onOpenSchoolForm?: (jenjang: Jenjang, npsn: string) => void;
  onOpenSchoolDetail?: (npsn: string) => void;
  onChatOperator?: (op: OperatorPresenceRecord) => void;
  savedSchoolNpsns?: Set<string>;
}

function formatRelativeSeconds(lastActiveMs: number, referenceMs: number): string {
  const diffSec = Math.max(0, Math.floor((referenceMs - lastActiveMs) / 1000));
  if (diffSec < 15) return 'Baru saja';
  if (diffSec < 60) return `${diffSec} detik lalu`;
  const mins = Math.floor(diffSec / 60);
  if (mins === 1) return '1 menit lalu';
  return `${mins} menit lalu`;
}

export function OnlineOperatorsModal({
  open,
  onClose,
  onlineOperators,
  loading,
  lastCheckedMs,
  errorMsg,
  onRefresh,
  isAdmin = true,
  isPresentationMode = false,
  currentOperatorNpsn = null,
  onOpenSchoolForm,
  onOpenSchoolDetail,
  onChatOperator,
  savedSchoolNpsns,
}: OnlineOperatorsModalProps) {
  const isViewerOrAdmin = isAdmin || isPresentationMode;
  const showActionColumn =
    isAdmin || Boolean(onOpenSchoolDetail);
  const [filterMode, setFilterMode] = useState<'all' | 'inputting' | 'online'>('all');
  const [search, setSearch] = useState('');
  const [unsavedNotice, setUnsavedNotice] = useState<OperatorPresenceRecord | null>(null);

  const normalizedSavedNpsns = useMemo(() => {
    const set = new Set<string>();
    if (!savedSchoolNpsns) return set;
    for (const n of savedSchoolNpsns) {
      set.add(n);
      const clean = n.replace(/\D/g, '');
      if (clean) set.add(clean);
    }
    return set;
  }, [savedSchoolNpsns]);

  const hasSavedSchool = (npsn: string) =>
    normalizedSavedNpsns.has(npsn) || normalizedSavedNpsns.has(npsn.replace(/\D/g, ''));

  const handleOpenDetailForOp = (op: OperatorPresenceRecord) => {
    if (!onOpenSchoolDetail) return;
    if (hasSavedSchool(op.npsn)) {
      setUnsavedNotice(null);
      onClose();
      onOpenSchoolDetail(op.npsn);
    } else {
      setUnsavedNotice(op);
    }
  };

  const referenceMs = lastCheckedMs ?? Date.now();

  const counts = useMemo(() => {
    let inputting = 0;
    let onlineOnly = 0;
    for (const op of onlineOperators) {
      if (op.activity === 'inputting') inputting += 1;
      else onlineOnly += 1;
    }
    return { total: onlineOperators.length, inputting, onlineOnly };
  }, [onlineOperators]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return onlineOperators.filter((op) => {
      if (filterMode === 'inputting' && op.activity !== 'inputting') return false;
      if (filterMode === 'online' && op.activity !== 'online') return false;
      if (!q) return true;
      return (
        op.npsn.toLowerCase().includes(q) ||
        op.namaSekolah.toLowerCase().includes(q) ||
        op.kabupatenKota.toLowerCase().includes(q) ||
        op.currentSection.toLowerCase().includes(q)
      );
    });
  }, [onlineOperators, filterMode, search]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modal */}
        <div className="bg-[#1F4E78] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-300/35 flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold truncate">
                {isViewerOrAdmin
                  ? 'Pantau Operator Online & Sedang Menginput'
                  : 'Rekan Operator Sedang Online & Menginput'}
              </h3>
              <p className="text-[11px] text-blue-100/90 truncate">
                {isPresentationMode
                  ? 'Mode Presentasi (Baca Saja) • Pemantauan Real-Time tanpa login Google'
                  : isAdmin
                    ? 'Pemantauan Real-Time • Diperbarui otomatis tanpa perlu refresh'
                    : 'Semangat bersama! Lihat sekolah lain yang sedang aktif mengisi data sekarang'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={loading}
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Memuat...' : 'Refresh'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-white/80 hover:text-white p-1"
              aria-label="Tutup modal pantau operator"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Konten */}
        <div className="p-5 flex-1 overflow-y-auto space-y-4">
          <>
              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                  {errorMsg}
                </div>
              )}

              {unsavedNotice && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>{unsavedNotice.namaSekolah || `Sekolah ${unsavedNotice.npsn}`}</strong>{' '}
                    ({unsavedNotice.npsn}) belum mengirim/menyimpan data ke database sehingga rincian
                    detail sekolah belum tersedia.
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isAdmin && onOpenSchoolForm && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = unsavedNotice;
                          setUnsavedNotice(null);
                          onClose();
                          onOpenSchoolForm(target.jenjang, target.npsn);
                        }}
                        className="px-2.5 py-1 rounded-md bg-[#0D6EFD] hover:bg-[#0B5ED7] text-white text-[11px] font-semibold"
                      >
                        Buka Form
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setUnsavedNotice(null)}
                      className="px-2 py-1 rounded-md text-amber-800 hover:bg-amber-100 text-[11px] font-semibold"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              )}

              {/* Ringkasan KPI Kehadiran */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-semibold text-slate-500">Total Aktif</div>
                  <div className="mt-1 flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        counts.total > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'
                      }`}
                    />
                    <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
                      {counts.total}
                    </span>
                    <span className="text-xs text-slate-500">operator</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200">
                  <div className="text-[11px] font-semibold text-[#1F4E78]">Sedang Menginput</div>
                  <div className="mt-1 flex items-center gap-2">
                    <ClipboardEdit className="w-4 h-4 text-[#0D6EFD]" />
                    <span className="text-xl font-bold font-mono tabular-nums text-[#0D6EFD]">
                      {counts.inputting}
                    </span>
                    <span className="text-xs text-slate-600">sekolah</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                  <div className="text-[11px] font-semibold text-emerald-800">
                    Online di Dashboard
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <Users className="w-4 h-4 text-emerald-700" />
                    <span className="text-xl font-bold font-mono tabular-nums text-emerald-700">
                      {counts.onlineOnly}
                    </span>
                    <span className="text-xs text-slate-600">sekolah</span>
                  </div>
                </div>
              </div>

              {/* Filter & Pencarian */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFilterMode('all')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                      filterMode === 'all'
                        ? 'bg-[#1F4E78] text-white border-[#1F4E78]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Semua Aktif ({counts.total})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('inputting')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                      filterMode === 'inputting'
                        ? 'bg-[#0D6EFD] text-white border-[#0D6EFD]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Sedang Menginput ({counts.inputting})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterMode('online')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                      filterMode === 'online'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Online Dashboard ({counts.onlineOnly})
                  </button>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari NPSN, sekolah, kab/kota..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                  />
                </div>
              </div>

              {/* Daftar Operator Aktif */}
              {loading && onlineOperators.length === 0 ? (
                <div className="py-12 px-4 text-center rounded-xl border border-slate-200 bg-slate-50/70">
                  <Loader2 className="w-7 h-7 text-[#1F4E78] mx-auto mb-2 animate-spin" />
                  <p className="text-sm font-semibold text-slate-700">
                    Memeriksa daftar operator yang sedang online...
                  </p>
                </div>
              ) : filtered.length === 0 ? (
                <div className="py-12 px-4 text-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70">
                  <Activity className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-700">
                    {counts.total === 0
                      ? 'Belum ada operator sekolah yang sedang online saat ini'
                      : 'Tidak ada operator yang sesuai dengan filter pencarian'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Daftar ini diperbarui otomatis secara real-time begitu ada operator sekolah
                    yang masuk atau mulai menginput.
                  </p>
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">Status</th>
                          <th className="py-2.5 px-3 font-semibold">Sekolah &amp; NPSN</th>
                          <th className="py-2.5 px-3 font-semibold">Kabupaten / Kota</th>
                          <th className="py-2.5 px-3 font-semibold">Bagian Dibuka</th>
                          <th className="py-2.5 px-3 font-semibold">Aktivitas</th>
                          {showActionColumn && (
                            <th className="py-2.5 px-3 font-semibold text-right">Aksi</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filtered.map((op) => {
                          const isInputting = op.activity === 'inputting';
                          const hasSavedRecord = hasSavedSchool(op.npsn);
                          const isSelf = Boolean(currentOperatorNpsn && op.npsn === currentOperatorNpsn);
                          const canClickRow = Boolean(onOpenSchoolDetail);
                          return (
                            <tr
                              key={op.npsn}
                              onClick={canClickRow ? () => handleOpenDetailForOp(op) : undefined}
                              title={
                                hasSavedRecord
                                  ? `Klik untuk melihat detail ${op.namaSekolah || op.npsn}`
                                  : 'Sekolah ini belum menyimpan data'
                              }
                              className={`transition-colors ${
                                canClickRow ? 'cursor-pointer' : ''
                              } ${
                                isSelf ? 'bg-sky-50/75 hover:bg-sky-100/70' : 'hover:bg-sky-50/60'
                              }`}
                            >
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold border ${
                                    isInputting
                                      ? 'bg-blue-50 text-[#0D6EFD] border-blue-200'
                                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  }`}
                                >
                                  <span
                                    className={`w-2 h-2 rounded-full ${
                                      isInputting ? 'bg-[#0D6EFD]' : 'bg-emerald-500'
                                    }`}
                                  />
                                  {isInputting ? 'Sedang Menginput' : 'Online'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-slate-900 leading-snug flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={
                                      hasSavedRecord && onOpenSchoolDetail
                                        ? 'text-[#1F4E78] hover:text-[#0D6EFD] hover:underline'
                                        : ''
                                    }
                                  >
                                    {op.namaSekolah || `Sekolah ${op.npsn}`}
                                  </span>
                                  {isSelf && (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#1F4E78] text-white">
                                      Anda
                                    </span>
                                  )}
                                  {!hasSavedRecord && (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                                      Belum Kirim
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                                  {op.npsn} &bull; {op.jenjang}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-slate-700">
                                {op.kabupatenKota || '-'}
                              </td>
                              <td className="py-2.5 px-3">
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                                  {op.currentSection ||
                                    (isInputting ? 'Formulir Input' : 'Dashboard Rekap')}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap text-[11px] text-slate-500">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3 text-slate-400" />
                                  {formatRelativeSeconds(op.lastActiveMs, referenceMs)}
                                </span>
                              </td>
                              {showActionColumn && (
                                <td
                                  className="py-2.5 px-3 text-right whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="inline-flex items-center gap-1.5">
                                    {isAdmin && onChatOperator && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onClose();
                                          onChatOperator(op);
                                        }}
                                        title={`Kirim pesan langsung ke operator ${op.namaSekolah || op.npsn}`}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors"
                                      >
                                        <MessageSquare className="w-3 h-3" />
                                        Chat
                                      </button>
                                    )}
                                    {hasSavedRecord && onOpenSchoolDetail && (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenDetailForOp(op)}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#1F4E78] bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-md"
                                      >
                                        <Eye className="w-3 h-3" />
                                        Detail
                                      </button>
                                    )}
                                    {isAdmin && onOpenSchoolForm && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onClose();
                                          onOpenSchoolForm(op.jenjang, op.npsn);
                                        }}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-md"
                                      >
                                        <Pencil className="w-3 h-3" />
                                        Buka Form
                                      </button>
                                    )}
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] text-slate-500">
                <span>
                  Operator otomatis dianggap offline jika keluar (logout) atau tidak aktif lebih
                  dari 2 menit.
                </span>
                {lastCheckedMs && (
                  <span className="font-mono tabular-nums text-slate-600 shrink-0">
                    Diperiksa:{' '}
                    {new Date(lastCheckedMs).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                )}
              </div>
          </>
        </div>
      </div>
    </div>
  );
}
