import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  Jenjang,
  JENJANG_LIST,
  KABUPATEN_KOTA_SULTRA_RESMI,
  NormalizedMasterSchool,
  PortalSchoolRecord,
} from '../../types/portal';
import {
  DatabaseExportSheetKey,
  downloadFullDatabaseExcel,
} from '../../services/portalDataService';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../../firebase';
import { formatNumber } from '../../utils/exportUtils';

interface DatabaseExportModalProps {
  open: boolean;
  onClose: () => void;
  schools: PortalSchoolRecord[];
  masterSchools: NormalizedMasterSchool[];
  canExportDatabase: boolean;
  googleAuthBusy?: boolean;
  onConnectGoogleAdmin?: () => Promise<void>;
}

const ALL_SHEETS: { key: DatabaseExportSheetKey; label: string; desc: string }[] = [
  {
    key: 'ringkasan',
    label: 'Ringkasan',
    desc: 'Total sekolah, peserta didik, kategori bantuan & rekap jenjang',
  },
  {
    key: 'sekolah',
    label: 'Identitas & Rekap Sekolah',
    desc: 'Profil sekolah, operator, WA, listrik, internet, BOSP & rekap siswa',
  },
  {
    key: 'siswa',
    label: 'Data Siswa Individu',
    desc: 'Seluruh baris peserta didik dari database (NISN, nama, tgl lahir, kelas, bantuan)',
  },
  {
    key: 'gedung',
    label: 'Gedung & Ruang',
    desc: 'Rincian kondisi gedung/ruang (Baik, RR, RS, RB) & link foto',
  },
  {
    key: 'peralatan',
    label: 'Peralatan',
    desc: 'Inventaris peralatan, ruang induk, kelompok keahlian & kondisi',
  },
  {
    key: 'usulan',
    label: 'Usulan Kebutuhan',
    desc: 'Kebutuhan sarpras, jumlah butuh/tersedia, kekurangan & prioritas',
  },
  {
    key: 'ekskul',
    label: 'Ekstrakurikuler',
    desc: 'Daftar ekskul, sarpras tersedia, kebutuhan & tindak lanjut',
  },
  {
    key: 'master',
    label: 'Master & Status Sekolah',
    desc: 'Daftar seluruh satuan pendidikan patokan (Sudah / Belum Mengirim)',
  },
];

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DatabaseExportModal({
  open,
  onClose,
  schools,
  masterSchools,
  canExportDatabase,
  googleAuthBusy = false,
  onConnectGoogleAdmin,
}: DatabaseExportModalProps) {
  const [jenjang, setJenjang] = useState<'Semua' | Jenjang>('Semua');
  const [kab, setKab] = useState<string>('Semua');
  const [selectedSheets, setSelectedSheets] = useState<Set<DatabaseExportSheetKey>>(
    () => new Set(ALL_SHEETS.map((s) => s.key))
  );
  const [exporting, setExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{ filename: string; sizeBytes: number } | null>(
    null
  );

  const scopeSummary = useMemo(() => {
    const matchedSchools = schools.filter((s) => {
      if (jenjang !== 'Semua' && s.identitas.jenjang !== jenjang) return false;
      if (kab !== 'Semua' && s.identitas.kabupatenKota !== kab) return false;
      return true;
    });
    const matchedMaster = masterSchools.filter((m) => {
      if (jenjang !== 'Semua' && m.jenjang !== jenjang) return false;
      if (kab !== 'Semua' && m.kabupatenKota !== kab) return false;
      return true;
    });
    const totalSiswa = matchedSchools.reduce(
      (sum, s) => sum + (s.rekapSiswa?.totalSiswa || s.siswa?.length || 0),
      0
    );
    return {
      masterCount: matchedMaster.length,
      reportedCount: matchedSchools.length,
      totalSiswa,
    };
  }, [schools, masterSchools, jenjang, kab]);

  if (!open) return null;

  const toggleSheet = (key: DatabaseExportSheetKey) => {
    setSelectedSheets((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleExport = async () => {
    if (selectedSheets.size === 0) {
      setErrorMsg('Pilih minimal 1 sheet untuk diekspor.');
      return;
    }
    setExporting(true);
    setErrorMsg(null);
    setSuccessInfo(null);
    try {
      const orderedSheets = ALL_SHEETS.map((s) => s.key).filter((k) => selectedSheets.has(k));
      const res = await downloadFullDatabaseExcel({
        jenjang,
        kabupatenKota: kab,
        sheets: orderedSheets,
      });
      setSuccessInfo(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengekspor database ke Excel.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget && !exporting) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-[#1F4E78] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-emerald-500 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">Export Database Lengkap ke Excel</h2>
              <p className="text-xs text-blue-100/90 truncate">
                Unduh file Excel (.xlsx) multi-sheet langsung dari database server
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={exporting}
            onClick={onClose}
            className="p-2 rounded-lg text-blue-100 hover:text-white hover:bg-white/10 disabled:opacity-50"
            aria-label="Tutup modal export"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Cakupan Data */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <p className="text-[11px] font-medium text-slate-500">Satuan Pendidikan</p>
              <p className="text-lg font-bold text-[#1F4E78] font-mono tabular-nums mt-0.5">
                {formatNumber(scopeSummary.masterCount)}
              </p>
            </div>
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3">
              <p className="text-[11px] font-medium text-emerald-800">Sudah Mengirim</p>
              <p className="text-lg font-bold text-emerald-700 font-mono tabular-nums mt-0.5">
                {formatNumber(scopeSummary.reportedCount)}
              </p>
            </div>
            <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3">
              <p className="text-[11px] font-medium text-blue-800">Total Peserta Didik</p>
              <p className="text-lg font-bold text-[#0D6EFD] font-mono tabular-nums mt-0.5">
                {formatNumber(scopeSummary.totalSiswa)}
              </p>
            </div>
          </div>

          {/* Filter Wilayah & Jenjang */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Filter Satuan Pendidikan
              </label>
              <select
                value={jenjang}
                onChange={(e) => setJenjang(e.target.value as 'Semua' | Jenjang)}
                disabled={exporting}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:border-[#0D6EFD] outline-none"
              >
                <option value="Semua">Semua Satuan Pendidikan (SMA, SMK, SLB)</option>
                {JENJANG_LIST.map((j) => (
                  <option key={j} value={j}>
                    Khusus {j}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Filter Kabupaten / Kota
              </label>
              <select
                value={kab}
                onChange={(e) => setKab(e.target.value)}
                disabled={exporting}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:border-[#0D6EFD] outline-none"
              >
                <option value="Semua">Semua Kabupaten / Kota (17 Wilayah)</option>
                {KABUPATEN_KOTA_SULTRA_RESMI.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Pilihan Sheet */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-[#1F4E78]" />
                Pilih Sheet yang Disertakan ({selectedSheets.size}/{ALL_SHEETS.length})
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => setSelectedSheets(new Set(ALL_SHEETS.map((s) => s.key)))}
                  className="px-2 py-1 text-[11px] font-semibold text-[#1F4E78] bg-blue-50 hover:bg-blue-100 rounded-md"
                >
                  Pilih Semua
                </button>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() =>
                    setSelectedSheets(
                      new Set(ALL_SHEETS.map((s) => s.key).filter((k) => k !== 'siswa'))
                    )
                  }
                  className="px-2 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                >
                  Tanpa Data Siswa (Cepat)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ALL_SHEETS.map((sheet) => {
                const checked = selectedSheets.has(sheet.key);
                return (
                  <label
                    key={sheet.key}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                      checked
                        ? 'bg-emerald-50/50 border-emerald-300'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={exporting}
                      onChange={() => toggleSheet(sheet.key)}
                      className="mt-0.5 w-4 h-4 accent-emerald-600 rounded"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900">{sheet.label}</p>
                      <p className="text-[11px] text-slate-500 leading-snug mt-0.5">{sheet.desc}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {selectedSheets.has('siswa') && scopeSummary.totalSiswa > 10_000 && (
            <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-[#1F4E78]">
              Karena sheet <strong>Data Siswa Individu</strong> mencakup{' '}
              <strong>{formatNumber(scopeSummary.totalSiswa)} baris</strong>, proses pembuatan file
              Excel di server biasanya memakan waktu 3&ndash;10 detik. Mohon tunggu hingga unduhan
              otomatis dimulai.
            </div>
          )}

          {!canExportDatabase && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
              <p>
                Masuk menggunakan <strong>Sandi Admin / Sandi Presentasi</strong> atau hubungkan akun{' '}
                <strong>Google Admin ({BOOTSTRAPPED_ADMIN_EMAIL})</strong> terlebih dahulu untuk
                mengekspor seluruh isi database secara aman.
              </p>
              {onConnectGoogleAdmin && (
                <button
                  type="button"
                  disabled={googleAuthBusy}
                  onClick={() => void onConnectGoogleAdmin()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1F4E78] hover:bg-[#163A59] text-white text-xs font-semibold disabled:opacity-60"
                >
                  {googleAuthBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  )}
                  Hubungkan Google Admin
                </button>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {errorMsg}
            </div>
          )}

          {successInfo && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Berhasil mengunduh <strong>{successInfo.filename}</strong> (
                {formatFileSize(successInfo.sizeBytes)}).
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={exporting}
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg disabled:opacity-50"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={exporting || !canExportDatabase || selectedSheets.size === 0}
            onClick={() => void handleExport()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs disabled:opacity-50 transition-colors"
          >
            {exporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Menyiapkan File Excel...
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                Unduh Database Excel (.xlsx)
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
