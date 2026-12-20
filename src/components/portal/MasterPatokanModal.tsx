import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  Jenjang,
  JENJANG_LIST,
  KABUPATEN_KOTA_SULTRA_RESMI,
  MASTER_SEKOLAH_NORMALIZED,
  NormalizedMasterSchool,
  PortalSchoolRecord,
  StatusSekolah,
} from '../../types/portal';
import {
  downloadMasterPatokanTemplate,
  exportMasterPatokanExcel,
  MasterPatokanParseResult,
  parseMasterPatokanFile,
  resetMasterSchoolsToDefault,
  saveCustomMasterSchools,
} from '../../services/portalDataService';
import { formatNumber } from '../../utils/exportUtils';

interface MasterPatokanModalProps {
  open: boolean;
  initialTab?: 'manual' | 'upload' | 'list';
  masterSchools: NormalizedMasterSchool[];
  isCustomMaster: boolean;
  reportedSchools: PortalSchoolRecord[];
  onClose: () => void;
  onMasterUpdated: (message: string) => void;
  onOpenForm: (jenjang: Jenjang, npsn: string) => void;
}

export function MasterPatokanModal({
  open,
  initialTab = 'manual',
  masterSchools,
  isCustomMaster,
  reportedSchools,
  onClose,
  onMasterUpdated,
  onOpenForm,
}: MasterPatokanModalProps) {
  const [activeTab, setActiveTab] = useState<'manual' | 'upload' | 'list'>(initialTab);
  const [importMode, setImportMode] = useState<'replace' | 'merge'>('replace');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [parseResult, setParseResult] = useState<MasterPatokanParseResult | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [deleteMasterTarget, setDeleteMasterTarget] = useState<NormalizedMasterSchool | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Form tambah 1 satuan pendidikan secara manual
  const [manualNpsn, setManualNpsn] = useState('');
  const [manualNama, setManualNama] = useState('');
  const [manualJenjang, setManualJenjang] = useState<Jenjang>('SMA');
  const [manualStatus, setManualStatus] = useState<StatusSekolah>('Negeri');
  const [manualKab, setManualKab] = useState<string>(KABUPATEN_KOTA_SULTRA_RESMI[0]);
  const [manualSuccess, setManualSuccess] = useState<string | null>(null);
  const [lastCreatedSchool, setLastCreatedSchool] = useState<{
    npsn: string;
    namaSekolah: string;
    jenjang: Jenjang;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setErrorMsg(null);
      setManualSuccess(null);
      setLastCreatedSchool(null);
    }
  }, [open, initialTab]);

  // Filter daftar patokan aktif
  const [listSearch, setListSearch] = useState('');
  const [listJenjang, setListJenjang] = useState<'Semua' | Jenjang>('Semua');
  const [listKab, setListKab] = useState<string>('Semua');
  const [showAllMasterList, setShowAllMasterList] = useState(false);

  const existingManualMatch = useMemo(() => {
    const clean = manualNpsn.replace(/\D/g, '');
    if (clean.length !== 8) return null;
    return masterSchools.find((m) => m.npsn === clean) || null;
  }, [manualNpsn, masterSchools]);

  const reportedNpsnSet = useMemo(
    () => new Set(reportedSchools.map((s) => s.npsn.replace(/\D/g, ''))),
    [reportedSchools]
  );

  const activeSummary = useMemo(() => {
    let sma = 0;
    let smk = 0;
    let slb = 0;
    for (const m of masterSchools) {
      if (m.jenjang === 'SMA') sma += 1;
      else if (m.jenjang === 'SMK') smk += 1;
      else if (m.jenjang === 'SLB') slb += 1;
    }
    return { total: masterSchools.length, sma, smk, slb };
  }, [masterSchools]);

  const previewSummary = useMemo(() => {
    if (!parseResult) return null;
    let sma = 0;
    let smk = 0;
    let slb = 0;
    const kabCount = new Map<string, number>();
    for (const m of parseResult.rows) {
      if (m.jenjang === 'SMA') sma += 1;
      else if (m.jenjang === 'SMK') smk += 1;
      else if (m.jenjang === 'SLB') slb += 1;
      kabCount.set(m.kabupatenKota, (kabCount.get(m.kabupatenKota) || 0) + 1);
    }
    return { total: parseResult.rows.length, sma, smk, slb, kabUnique: kabCount.size };
  }, [parseResult]);

  const filteredMasterList = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    return masterSchools.filter((m) => {
      if (listJenjang !== 'Semua' && m.jenjang !== listJenjang) return false;
      if (listKab !== 'Semua' && m.kabupatenKota !== listKab) return false;
      if (!q) return true;
      return (
        m.npsn.includes(q) ||
        m.namaSekolah.toLowerCase().includes(q) ||
        m.kabupatenKota.toLowerCase().includes(q)
      );
    });
  }, [masterSchools, listSearch, listJenjang, listKab]);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setParseResult(null);
    setSelectedFileName(file.name);
    setParsing(true);
    try {
      const res = await parseMasterPatokanFile(file);
      setParseResult(res);
      if (res.rows.length === 0) {
        setErrorMsg(
          res.warnings[0] ||
            'Tidak ada baris sekolah valid (dengan NPSN) yang terbaca dari file ini.'
        );
      }
    } catch {
      setErrorMsg('Gagal membaca file Excel/CSV. Pastikan format file valid (.xlsx, .xls, atau .csv).');
    } finally {
      setParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleApplyParsedMaster = async () => {
    if (!parseResult || parseResult.rows.length === 0) return;
    setErrorMsg(null);
    setSaving(true);
    try {
      const res = await saveCustomMasterSchools(parseResult.rows, importMode);
      setParseResult(null);
      setSelectedFileName('');
      onMasterUpdated(
        importMode === 'replace'
          ? `Database Satuan Pendidikan diperbarui di cloud: ${formatNumber(res.total)} satuan pendidikan kini menjadi acuan aktif.`
          : `Database Satuan Pendidikan digabungkan di cloud: +${formatNumber(res.added)} baru, ${formatNumber(res.updated)} diperbarui (Total: ${formatNumber(res.total)} satuan pendidikan).`
      );
      setActiveTab('list');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan Database Satuan Pendidikan ke database cloud.'
      );
    } finally {
      setSaving(false);
    }
  };

  const saveManualSchool = async (openFormAfter: boolean) => {
    setErrorMsg(null);
    setManualSuccess(null);
    setLastCreatedSchool(null);

    const cleanNpsn = manualNpsn.replace(/\D/g, '');
    const cleanNama = manualNama.trim();

    if (!/^[0-9]{8}$/.test(cleanNpsn)) {
      setErrorMsg('NPSN wajib terdiri dari tepat 8 digit angka.');
      return;
    }
    if (!cleanNama) {
      setErrorMsg('Nama Sekolah wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const wasExisting = Boolean(masterSchools.find((m) => m.npsn === cleanNpsn));
      const newEntry: NormalizedMasterSchool = {
        npsn: cleanNpsn,
        namaSekolah: cleanNama,
        jenjang: manualJenjang,
        statusSekolah: manualStatus,
        kabupatenKota: manualKab,
      };
      await saveCustomMasterSchools([newEntry], 'merge');

      const successText = wasExisting
        ? `Data ${cleanNama} (NPSN ${cleanNpsn}) berhasil diperbarui di Database Satuan Pendidikan.`
        : `${cleanNama} (NPSN ${cleanNpsn}) berhasil didaftarkan. Operator kini dapat langsung login menggunakan NPSN ${cleanNpsn} sebagai username & password awal.`;

      onMasterUpdated(successText);
      if (openFormAfter) {
        onClose();
        onOpenForm(manualJenjang, cleanNpsn);
        return;
      }

      setManualSuccess(successText);
      setLastCreatedSchool({ npsn: cleanNpsn, namaSekolah: cleanNama, jenjang: manualJenjang });
      setManualNpsn('');
      setManualNama('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan satuan pendidikan baru ke database cloud.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveManualSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveManualSchool(false);
  };

  const handleResetDefault = async () => {
    setErrorMsg(null);
    setSaving(true);
    try {
      const restored = await resetMasterSchoolsToDefault();
      setConfirmReset(false);
      setParseResult(null);
      onMasterUpdated(
        `Database Satuan Pendidikan dikembalikan ke bawaan sistem (${formatNumber(restored.length)} satuan pendidikan).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal mereset Database Satuan Pendidikan di database cloud.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMasterSchool = async () => {
    if (!deleteMasterTarget) return;
    setErrorMsg(null);
    setSaving(true);
    try {
      const remaining = masterSchools.filter((m) => m.npsn !== deleteMasterTarget.npsn);
      await saveCustomMasterSchools(remaining, 'replace');
      const deleted = deleteMasterTarget;
      setDeleteMasterTarget(null);
      onMasterUpdated(
        `${deleted.namaSekolah} (NPSN ${deleted.npsn}) berhasil dihapus dari Database Satuan Pendidikan.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menghapus satuan pendidikan dari database.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header Modal */}
        <div className="px-5 py-4 bg-[#1F4E78] text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Database className="w-5 h-5 text-sky-200 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-base font-bold truncate">
                Database Satuan Pendidikan (Referensi NPSN Provinsi)
              </h3>
              <p className="text-xs text-blue-100/90 font-mono tabular-nums truncate">
                Aktif: {formatNumber(activeSummary.total)} sekolah (SMA {formatNumber(activeSummary.sma)} · SMK{' '}
                {formatNumber(activeSummary.smk)} · SLB {formatNumber(activeSummary.slb)}) ·{' '}
                {isCustomMaster ? 'Database Kustom Unggahan' : 'Database Bawaan'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/80 hover:text-white p-1 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-navigasi Modal */}
        <div className="px-5 pt-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab('manual');
                setErrorMsg(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'manual'
                  ? 'border-[#0D6EFD] text-[#1F4E78] bg-white rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah 1 Satuan Pendidikan
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('upload');
                setErrorMsg(null);
              }}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'upload'
                  ? 'border-[#0D6EFD] text-[#1F4E78] bg-white rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Unggah Excel / CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('list');
                setErrorMsg(null);
              }}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'list'
                  ? 'border-[#0D6EFD] text-[#1F4E78] bg-white rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Daftar Aktif ({formatNumber(masterSchools.length)})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 pb-2">
            <button
              type="button"
              onClick={() => downloadMasterPatokanTemplate()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 shadow-sm ring-1 ring-amber-700/20 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Unduh Template (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => exportMasterPatokanExcel(masterSchools)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export Aktif
            </button>
            {isCustomMaster && (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Bawaan ({formatNumber(MASTER_SEKOLAH_NORMALIZED.length)})
              </button>
            )}
          </div>
        </div>

        {/* Konfirmasi Reset Bawaan */}
        {confirmReset && (
          <div className="px-5 py-3 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 shrink-0">
            <span>
              Kembalikan database satuan pendidikan ke data bawaan ({formatNumber(MASTER_SEKOLAH_NORMALIZED.length)} satuan pendidikan)?
              Data laporan yang sudah dikirim operator tidak akan terhapus.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-medium text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleResetDefault()}
                className="px-3 py-1.5 bg-amber-700 text-white rounded-lg font-semibold hover:bg-amber-800 disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : 'Ya, Reset Bawaan'}
              </button>
            </div>
          </div>
        )}

        {/* Konfirmasi Hapus 1 Satuan Pendidikan dari Master Patokan */}
        {deleteMasterTarget && (
          <div className="px-5 py-3 bg-red-50 border-b border-red-200 flex flex-wrap items-center justify-between gap-3 text-xs text-red-900 shrink-0">
            <span>
              Hapus <strong>{deleteMasterTarget.namaSekolah}</strong> (NPSN{' '}
              <span className="font-mono">{deleteMasterTarget.npsn}</span> ·{' '}
              {deleteMasterTarget.jenjang}) dari Database Satuan Pendidikan?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setDeleteMasterTarget(null)}
                className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-medium text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDeleteMasterSchool()}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700 disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {saving ? 'Menghapus...' : 'Ya, Hapus dari Master'}
              </button>
            </div>
          </div>
        )}

        {/* Body Modal */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'manual' ? (
            <form onSubmit={(e) => void handleSaveManualSchool(e)} className="space-y-4 max-w-2xl">
              <div className="bg-[#F4F7FA] border border-slate-200 rounded-xl p-4">
                <h4 className="text-sm font-bold text-[#1F4E78]">
                  Daftarkan 1 Satuan Pendidikan Baru (Hasil Permintaan Chat Admin)
                </h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Gunakan formulir ini untuk menambahkan sekolah yang NPSN-nya belum terdaftar di
                  database. Begitu disimpan, operator sekolah langsung dapat masuk di halaman login
                  menggunakan <strong>8 digit NPSN</strong> sebagai username dan password awal.
                </p>
              </div>

              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {manualSuccess && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-2.5">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{manualSuccess}</span>
                  </div>
                  {lastCreatedSchool && (
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenForm(lastCreatedSchool.jenjang, lastCreatedSchool.npsn);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Langsung Input Data {lastCreatedSchool.namaSekolah}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="manual-npsn"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    NPSN (8 Digit Angka) <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="manual-npsn"
                    type="text"
                    inputMode="numeric"
                    required
                    value={manualNpsn}
                    onChange={(e) => {
                      setManualNpsn(e.target.value.replace(/\D/g, '').slice(0, 8));
                      setErrorMsg(null);
                      setManualSuccess(null);
                    }}
                    onPaste={(e) => {
                      e.preventDefault();
                      const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 8);
                      if (pasted) {
                        setManualNpsn(pasted);
                        setErrorMsg(null);
                        setManualSuccess(null);
                      }
                    }}
                    placeholder="Contoh: 40409999"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                  />
                  {existingManualMatch && (
                    <p className="mt-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5 leading-snug">
                      NPSN ini sudah terdaftar atas nama{' '}
                      <strong>{existingManualMatch.namaSekolah}</strong> (
                      {existingManualMatch.jenjang} · {existingManualMatch.kabupatenKota}). Jika
                      disimpan, datanya akan diperbarui.
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="manual-jenjang"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Satuan Pendidikan <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="manual-jenjang"
                    value={manualJenjang}
                    onChange={(e) => setManualJenjang(e.target.value as Jenjang)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                  >
                    {JENJANG_LIST.map((j) => (
                      <option key={j} value={j}>
                        {j}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="manual-nama"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Nama Sekolah Resmi <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="manual-nama"
                    type="text"
                    required
                    value={manualNama}
                    onChange={(e) => {
                      setManualNama(e.target.value);
                      setErrorMsg(null);
                      setManualSuccess(null);
                    }}
                    placeholder="Contoh: SMAN 12 KENDARI atau SMKS BINA KARYA"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manual-status"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Status Sekolah <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="manual-status"
                    value={manualStatus}
                    onChange={(e) => setManualStatus(e.target.value as StatusSekolah)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                  >
                    <option value="Negeri">Negeri</option>
                    <option value="Swasta">Swasta</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="manual-kab"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Kabupaten / Kota <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="manual-kab"
                    value={manualKab}
                    onChange={(e) => setManualKab(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                  >
                    {KABUPATEN_KOTA_SULTRA_RESMI.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-2.5">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] disabled:opacity-60 rounded-lg shadow-xs transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  {saving
                    ? 'Menyimpan ke Database...'
                    : existingManualMatch
                      ? 'Perbarui Satuan Pendidikan'
                      : 'Simpan & Daftarkan NPSN'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveManualSchool(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#173B5B] disabled:opacity-60 rounded-lg shadow-xs transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Simpan &amp; Langsung Input Data
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setManualNpsn('');
                    setManualNama('');
                    setErrorMsg(null);
                    setManualSuccess(null);
                    setLastCreatedSchool(null);
                  }}
                  className="px-3.5 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
                >
                  Bersihkan Form
                </button>
              </div>
            </form>
          ) : activeTab === 'upload' ? (
            <div className="space-y-4">
              {/* Petunjuk & Mode Import */}
              <div className="bg-[#F4F7FA] border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-[#1F4E78]">
                      Unggah File Excel / CSV Database Satuan Pendidikan Anda
                    </h4>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Mendukung file <strong>.xlsx</strong>, <strong>.xls</strong>, atau <strong>.csv</strong>{' '}
                      (termasuk multi-sheet <code>SMA</code> / <code>SMK</code> / <code>SLB</code>). Sistem otomatis
                      mengenali kolom <strong>NPSN</strong> sebagai acuan utama, <strong>Nama Sekolah</strong>,{' '}
                      <strong>Satuan Pendidikan</strong>, <strong>Status</strong>, dan <strong>Kabupaten/Kota</strong>.
                    </p>
                  </div>

                  <div className="shrink-0">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={parsing}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] disabled:opacity-60 rounded-lg shadow-xs whitespace-nowrap"
                    >
                      <Upload className="w-4 h-4" />
                      {parsing ? 'Membaca File...' : 'Pilih File Excel / CSV'}
                    </button>
                  </div>
                </div>

                {/* Pilihan Mode Pembaruan */}
                <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-200 text-xs">
                  <span className="font-semibold text-slate-700">Mode Penerapan:</span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-800">
                    <input
                      type="radio"
                      name="patokanMode"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                      className="accent-[#0D6EFD]"
                    />
                    <span>
                      <strong>Timpa Seluruh Satuan Pendidikan</strong> (Gunakan daftar dari file ini sebagai acuan resmi)
                    </span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-800">
                    <input
                      type="radio"
                      name="patokanMode"
                      checked={importMode === 'merge'}
                      onChange={() => setImportMode('merge')}
                      className="accent-[#0D6EFD]"
                    />
                    <span>
                      <strong>Gabungkan per NPSN</strong> (Tambah NPSN baru & perbarui NPSN yang sudah ada)
                    </span>
                  </label>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Preview Hasil Pembacaan File */}
              {parseResult && previewSummary && parseResult.rows.length > 0 && (
                <div className="border border-emerald-200 bg-white rounded-xl overflow-hidden shadow-xs">
                  <div className="px-4 py-3 bg-emerald-50 border-b border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2 text-xs text-emerald-900">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          File &ldquo;{selectedFileName}&rdquo; berhasil dibaca:{' '}
                          <span className="font-mono">{formatNumber(previewSummary.total)}</span> NPSN valid
                        </p>
                        <p className="text-[11px] text-emerald-800 font-mono tabular-nums mt-0.5">
                          SMA {formatNumber(previewSummary.sma)} · SMK {formatNumber(previewSummary.smk)} · SLB{' '}
                          {formatNumber(previewSummary.slb)} · {previewSummary.kabUnique} Kab/Kota · Sheet:{' '}
                          {parseResult.sheetNamesProcessed.join(', ')}
                          {parseResult.duplicatesRemoved > 0 &&
                            ` · ${formatNumber(parseResult.duplicatesRemoved)} duplikat NPSN dirapikan`}
                          {parseResult.skipped > 0 && ` · ${formatNumber(parseResult.skipped)} baris non-NPSN dilewati`}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleApplyParsedMaster()}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {saving ? 'Menyimpan ke Cloud...' : 'Terapkan sebagai Database Satuan Pendidikan'}
                    </button>
                  </div>

                  {/* Preview Tabel (50 baris pertama) */}
                  <div className="max-h-72 overflow-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead className="sticky top-0 bg-[#1F4E78] text-white z-10">
                        <tr>
                          <th className="py-2 px-3 text-left font-semibold w-10">No</th>
                          <th className="py-2 px-3 text-left font-semibold">NPSN</th>
                          <th className="py-2 px-3 text-left font-semibold">Nama Sekolah</th>
                          <th className="py-2 px-3 text-left font-semibold">Satuan Pendidikan</th>
                          <th className="py-2 px-3 text-left font-semibold">Status</th>
                          <th className="py-2 px-3 text-left font-semibold">Kabupaten / Kota</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parseResult.rows.slice(0, 80).map((row, idx) => (
                          <tr key={row.npsn} className="hover:bg-slate-50">
                            <td className="py-1.5 px-3 font-mono text-slate-500">{idx + 1}</td>
                            <td className="py-1.5 px-3 font-mono font-semibold text-[#1F4E78]">{row.npsn}</td>
                            <td className="py-1.5 px-3 font-medium text-slate-900">{row.namaSekolah}</td>
                            <td className="py-1.5 px-3 font-semibold">{row.jenjang}</td>
                            <td className="py-1.5 px-3 text-slate-600">{row.statusSekolah}</td>
                            <td className="py-1.5 px-3 text-slate-700">{row.kabupatenKota}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {parseResult.rows.length > 80 && (
                      <div className="px-4 py-2 text-[11px] text-slate-500 bg-slate-50 border-t border-slate-200">
                        Menampilkan 80 dari {formatNumber(parseResult.rows.length)} sekolah. Seluruh data akan disimpan saat Anda klik tombol Terapkan.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {/* Filter Bar */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={listSearch}
                    onChange={(e) => setListSearch(e.target.value)}
                    placeholder="Cari NPSN atau Nama Sekolah..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:border-[#0D6EFD] outline-none"
                  />
                </div>
                <select
                  value={listJenjang}
                  onChange={(e) => setListJenjang(e.target.value as 'Semua' | Jenjang)}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
                >
                  <option value="Semua">Semua Satuan Pendidikan</option>
                  {JENJANG_LIST.map((j) => (
                    <option key={j} value={j}>
                      {j}
                    </option>
                  ))}
                </select>
                <select
                  value={listKab}
                  onChange={(e) => setListKab(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
                >
                  <option value="Semua">Semua 17 Kab/Kota</option>
                  {KABUPATEN_KOTA_SULTRA_RESMI.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-slate-500 font-mono tabular-nums ml-auto">
                  {formatNumber(filteredMasterList.length)} sekolah
                </span>
              </div>

              {/* Tabel Patokan Aktif */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="max-h-[420px] overflow-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead className="sticky top-0 bg-[#1F4E78] text-white z-10">
                      <tr>
                        <th className="py-2.5 px-3 text-left font-semibold w-10">No</th>
                        <th className="py-2.5 px-3 text-left font-semibold">NPSN</th>
                        <th className="py-2.5 px-3 text-left font-semibold">Nama Sekolah</th>
                        <th className="py-2.5 px-3 text-left font-semibold">Satuan Pendidikan</th>
                        <th className="py-2.5 px-3 text-left font-semibold">Status</th>
                        <th className="py-2.5 px-3 text-left font-semibold">Kabupaten / Kota</th>
                        <th className="py-2.5 px-3 text-left font-semibold">Laporan</th>
                        <th className="py-2.5 px-3 text-right font-semibold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(showAllMasterList
                        ? filteredMasterList
                        : filteredMasterList.slice(0, 1000)
                      ).map((m, idx) => {
                        const reported = reportedNpsnSet.has(m.npsn);
                        return (
                          <tr key={m.npsn} className="hover:bg-slate-50">
                            <td className="py-2 px-3 font-mono text-slate-500">{idx + 1}</td>
                            <td className="py-2 px-3 font-mono font-semibold text-[#1F4E78]">{m.npsn}</td>
                            <td className="py-2 px-3 font-medium text-slate-900">{m.namaSekolah}</td>
                            <td className="py-2 px-3 font-semibold">{m.jenjang}</td>
                            <td className="py-2 px-3 text-slate-600">{m.statusSekolah}</td>
                            <td className="py-2 px-3 text-slate-700">{m.kabupatenKota}</td>
                            <td className="py-2 px-3">
                              <span
                                className={`text-[11px] font-semibold ${
                                  reported ? 'text-emerald-700' : 'text-slate-400'
                                }`}
                              >
                                {reported ? 'Sudah Lapor' : 'Belum'}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onOpenForm(m.jenjang, m.npsn);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#0D6EFD] hover:bg-blue-50 rounded-md"
                                >
                                  <Pencil className="w-3 h-3" />
                                  {reported ? 'Edit' : 'Input'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteMasterTarget(m)}
                                  title={`Hapus ${m.namaSekolah} dari daftar referensi`}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 rounded-md"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  Hapus
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {!showAllMasterList && filteredMasterList.length > 1000 && (
                    <div className="px-4 py-2.5 text-[11px] text-slate-600 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Menampilkan 1.000 dari {formatNumber(filteredMasterList.length)} sekolah.
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAllMasterList(true)}
                        className="px-2.5 py-1 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#163A59] rounded-md transition-colors"
                      >
                        Tampilkan Semua ({formatNumber(filteredMasterList.length)})
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
