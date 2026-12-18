import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  Table2,
  UploadCloud,
} from 'lucide-react';
import { REKAP_MASTER_SULTRA_DATA } from '../data/rekapMasterSultraData';
import {
  hasSchoolIdentityInput,
  importRekapMasterBundle,
  RekapMasterImportProgress,
  RekapMasterImportResult,
  SchoolDashboardMetrics,
} from '../services/firestoreService';
import type { School } from '../types/education';
import {
  analyzeExcelRekapFile,
  AnalyzedExcelResult,
  DetectedSheetRole,
} from '../utils/excelRekapAnalyzer';
import { formatNumber } from '../utils/exportUtils';

interface MasterRekapImporterCardProps {
  currentUid: string;
  registeredSchools: School[];
  dashboardMetrics: SchoolDashboardMetrics[];
  loading?: boolean;
  onImported: () => Promise<void>;
  compact?: boolean;
}

const SHEET_ROLE_LABELS: Record<DetectedSheetRole, string> = {
  identitas: 'Identitas',
  siswa: 'Siswa',
  gedung: 'Gedung/Ruang',
  peralatan: 'Peralatan',
  usulan: 'Usulan',
  ekskul: 'Ekskul',
  ignored: 'Rekap/Dilewati',
};

export function MasterRekapImporterCard({
  currentUid,
  registeredSchools,
  dashboardMetrics,
  loading = false,
  onImported,
  compact = false,
}: MasterRekapImporterCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [excelAnalysis, setExcelAnalysis] = useState<AnalyzedExcelResult | null>(null);
  const [analyzingFile, setAnalyzingFile] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<RekapMasterImportProgress | null>(null);
  const [result, setResult] = useState<RekapMasterImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAnomalies, setShowAnomalies] = useState(false);
  const [showSchoolPreview, setShowSchoolPreview] = useState(false);

  const activeBundle = excelAnalysis ? excelAnalysis.bundle : REKAP_MASTER_SULTRA_DATA;
  const summary = activeBundle.summary;

  // Hitung berapa dari sekolah & siswa pada dataset aktif (Excel unggahan / Rekap bawaan) yang sudah tersimpan berdasarkan NPSN
  const { importedCount, importedStudentCount, missingStudentSchools } = useMemo(() => {
    const metricByNpsn = new Map<string, SchoolDashboardMetrics>();
    dashboardMetrics.forEach((m) => {
      metricByNpsn.set(m.school.npsn.replace(/\D/g, ''), m);
    });
    const schoolByNpsn = new Map<string, School>();
    registeredSchools.forEach((s) => {
      schoolByNpsn.set(s.npsn.replace(/\D/g, ''), s);
    });

    let count = 0;
    let studentCount = 0;
    const missingList: { npsn: string; namaSekolah: string; current: number; expected: number }[] =
      [];

    for (const s of activeBundle.schools) {
      const m = metricByNpsn.get(s.npsn);
      const expectedStudents = (activeBundle.studentsByNpsn[s.npsn] || []).length;
      const currentStudents = m ? m.totalSiswa : 0;

      if (m) {
        studentCount += currentStudents;
        if (m.hasOperatorInput) count += 1;
      } else {
        const reg = schoolByNpsn.get(s.npsn);
        if (reg && hasSchoolIdentityInput(reg)) {
          count += 1;
        }
      }

      if (expectedStudents > 0 && currentStudents < expectedStudents) {
        missingList.push({
          npsn: s.npsn,
          namaSekolah: s.namaSekolah,
          current: currentStudents,
          expected: expectedStudents,
        });
      }
    }
    return {
      importedCount: count,
      importedStudentCount: studentCount,
      missingStudentSchools: missingList,
    };
  }, [activeBundle, dashboardMetrics, registeredSchools]);

  const isFullyImported =
    !loading && importedCount >= summary.totalSchools && missingStudentSchools.length === 0;

  // Pada tampilan compact (Dashboard Utama), sembunyikan otomatis jika seluruh sekolah & siswa bawaan sudah lengkap dan belum ada file Excel yang sedang dianalisis
  if (compact && !excelAnalysis && !loading && isFullyImported && !result && !importing) {
    return null;
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setAnalyzingFile(true);
    setError(null);
    setResult(null);
    try {
      const analyzed = await analyzeExcelRekapFile(file);
      setExcelAnalysis(analyzed);
      setShowSchoolPreview(true);
      setShowAnomalies(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal membaca file Excel. Pastikan format file adalah .xlsx, .xls, atau .csv yang valid.'
      );
    } finally {
      setAnalyzingFile(false);
    }
  };

  const handleResetToDefault = () => {
    setExcelAnalysis(null);
    setResult(null);
    setError(null);
    setShowSchoolPreview(false);
    setShowAnomalies(false);
  };

  const handleImport = async () => {
    setImporting(true);
    setError(null);
    setResult(null);
    setProgress({
      stage: excelAnalysis
        ? `Memulai impor hasil analisis Excel (${excelAnalysis.fileName})...`
        : 'Memulai impor Rekap Master Sultra...',
      done: 0,
      total: summary.totalSchools,
    });
    try {
      const res = await importRekapMasterBundle(
        currentUid,
        registeredSchools,
        activeBundle,
        (prog) => setProgress(prog)
      );
      setResult(res);
      await onImported();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal mengimpor data ke database.'
      );
    } finally {
      setImporting(false);
      setProgress(null);
    }
  };

  const progressPct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.done / progress.total) * 100))
      : 0;

  const activeSheets = excelAnalysis
    ? excelAnalysis.detectedSheets.filter((s) => s.role !== 'ignored' && s.rowCount > 0)
    : [];

  return (
    <div className="bg-white border border-sky-200 rounded-xl p-5 space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={(e) => void handleFileChange(e)}
        className="hidden"
      />

      <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0F4C81]">
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span>
              {excelAnalysis
                ? 'Hasil Analisis File Excel Berbasis NPSN (Siap Impor)'
                : 'Impor Excel / Rekap Master Sultra (Admin Dinas)'}
            </span>
          </div>
          <h3 className="text-base font-bold text-slate-900">
            {excelAnalysis
              ? `${excelAnalysis.fileName} (${formatNumber(summary.totalSchools)} NPSN Terdeteksi)`
              : `Database Pendataan SULTRA Master (${formatNumber(summary.totalSchools)} Sekolah · 6 Tab Lengkap)`}
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
            {excelAnalysis ? (
              <>
                Seluruh tab dianalisis menggunakan <strong>NPSN</strong> sebagai acuan utama. Nama
                sekolah kosong atau berbeda diselaraskan otomatis dengan Tabel Acuan Resmi Sultra,
                dan data operator yang sudah tersimpan tetap aman (anti-dobel otomatis).
              </>
            ) : (
              <>
                Unggah file Excel terbaru (<strong>.xlsx</strong>, <strong>.xls</strong>, atau{' '}
                <strong>.csv</strong>) langsung dari Google Sheets untuk dianalisis otomatis
                berdasarkan <strong>NPSN</strong>, atau impor paket rekap bawaan di bawah ini.
              </>
            )}
          </p>

          {excelAnalysis && activeSheets.length > 0 && (
            <div className="text-xs text-slate-500 pt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-medium text-slate-700">Tab terbaca:</span>
              {activeSheets.map((sh, idx) => (
                <span key={sh.sheetName} className="font-mono tabular-nums">
                  {idx > 0 && <span className="mr-2 text-slate-300">·</span>}
                  {sh.sheetName} ({SHEET_ROLE_LABELS[sh.role]}: {formatNumber(sh.rowCount)})
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={importing || analyzingFile}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#065F46] bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {analyzingFile ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Menganalisis Excel...</span>
              </>
            ) : (
              <>
                <FileSpreadsheet className="w-4 h-4" />
                <span>{excelAnalysis ? 'Ganti File Excel (.xlsx)' : 'Unggah File Excel (.xlsx)'}</span>
              </>
            )}
          </button>

          {excelAnalysis && (
            <button
              type="button"
              disabled={importing || analyzingFile}
              onClick={handleResetToDefault}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Batal</span>
            </button>
          )}

          <button
            type="button"
            disabled={importing || loading || analyzingFile}
            onClick={() => void handleImport()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {importing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Mengimpor Data...</span>
              </>
            ) : loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Memeriksa Database...</span>
              </>
            ) : (
              <>
                <UploadCloud className="w-4 h-4" />
                <span>
                  {excelAnalysis
                    ? `Impor ${formatNumber(summary.totalSchools)} Sekolah dari Excel`
                    : isFullyImported
                    ? 'Sinkronisasi Ulang Rekap Master'
                    : importedCount > 0
                    ? `Lengkapi Data ${formatNumber(summary.totalSchools)} Sekolah & ${formatNumber(summary.totalStudents)} Siswa`
                    : `Impor ${formatNumber(summary.totalSchools)} Sekolah ke Database`}
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Ringkasan Isi Dataset */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
          <p className="text-[11px] text-slate-500">Sekolah (NPSN)</p>
          <p className="text-base font-bold font-mono tabular-nums text-slate-900">
            {formatNumber(summary.totalSchools)}
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
            {loading ? 'Memeriksa...' : `${formatNumber(importedCount)} sudah ada`}
          </p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
          <p className="text-[11px] text-slate-500">Individu Siswa</p>
          <p className="text-base font-bold font-mono tabular-nums text-[#0F4C81]">
            {formatNumber(summary.totalStudents)}
          </p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
            {loading ? 'Memeriksa...' : `${formatNumber(importedStudentCount)} tersimpan`}
          </p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
          <p className="text-[11px] text-slate-500">Gedung / Ruang</p>
          <p className="text-base font-bold font-mono tabular-nums text-[#0F4C81]">
            {formatNumber(summary.totalBuildingUnits)}
          </p>
          <p className="text-[11px] text-slate-500">
            {formatNumber(summary.totalBuildingRecords)} rincian kondisi
          </p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
          <p className="text-[11px] text-slate-500">Peralatan</p>
          <p className="text-base font-bold font-mono tabular-nums text-slate-900">
            {formatNumber(summary.totalEquipment)}
          </p>
          <p className="text-[11px] text-slate-500">Item terinventarisasi</p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
          <p className="text-[11px] text-slate-500">Usulan Kebutuhan</p>
          <p className="text-base font-bold font-mono tabular-nums text-slate-900">
            {formatNumber(summary.totalProposals)}
          </p>
          <p className="text-[11px] text-slate-500">Gedung &amp; alat</p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
          <p className="text-[11px] text-slate-500">Ekstrakurikuler</p>
          <p className="text-base font-bold font-mono tabular-nums text-slate-900">
            {formatNumber(summary.totalEkskul)}
          </p>
          <p className="text-[11px] text-slate-500">Termasuk sarpras &amp; TL</p>
        </div>
      </div>

      {!loading && missingStudentSchools.length > 0 && !importing && (
        <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
          <p className="font-semibold">
            {formatNumber(missingStudentSchools.length)} sekolah belum lengkap data siswanya di
            database:
          </p>
          <p className="text-amber-900/90 leading-relaxed">
            {missingStudentSchools
              .map((s) => `${s.npsn} ${s.namaSekolah} (${s.current}/${s.expected})`)
              .join(' · ')}
          </p>
        </div>
      )}

      {/* Progress Bar Saat Impor Berjalan */}
      {importing && progress && (
        <div className="p-3.5 rounded-lg bg-sky-50 border border-sky-200 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#0F4C81]">
            <span className="flex items-center gap-2">
              <Database className="w-3.5 h-3.5" />
              {progress.stage}
            </span>
            <span className="font-mono tabular-nums">
              {formatNumber(progress.done)} / {formatNumber(progress.total)} ({progressPct}%)
            </span>
          </div>
          <div className="w-full h-2 bg-sky-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#0F4C81] transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Hasil Impor */}
      {result && (
        <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 space-y-2 text-xs text-emerald-950">
          <div className="flex items-center gap-2 font-semibold text-[#15803D] text-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Impor Data ke Database Selesai</span>
          </div>
          <p>
            Sekolah baru:{' '}
            <strong className="font-mono">{formatNumber(result.schoolsCreated)}</strong> ·
            Diperbarui:{' '}
            <strong className="font-mono">{formatNumber(result.schoolsUpdated)}</strong> ·
            Siswa masuk:{' '}
            <strong className="font-mono">{formatNumber(result.studentsAdded)}</strong> ·
            Gedung/Ruang:{' '}
            <strong className="font-mono">{formatNumber(result.buildingsAdded)}</strong> ·
            Peralatan:{' '}
            <strong className="font-mono">{formatNumber(result.equipmentAdded)}</strong> ·
            Usulan:{' '}
            <strong className="font-mono">{formatNumber(result.proposalsAdded)}</strong> ·
            Ekstrakurikuler:{' '}
            <strong className="font-mono">{formatNumber(result.ekskulsAdded)}</strong>.
            {result.skippedDuplicates > 0 && (
              <>
                {' '}
                (Dilewati anti-dobel:{' '}
                <strong className="font-mono">{formatNumber(result.skippedDuplicates)}</strong>{' '}
                baris yang sudah tersimpan sebelumnya.)
              </>
            )}
          </p>
          {result.errors.length > 0 && (
            <div className="pt-1 text-[#B91C1C]">
              <p className="font-semibold">Sebagian batch terkendala:</p>
              <ul className="list-disc pl-4 mt-0.5 space-y-0.5">
                {result.errors.slice(0, 5).map((msg, idx) => (
                  <li key={idx}>{msg}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-[#B91C1C] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Pratinjau Tabel Sekolah Berdasarkan NPSN (Muncul setelah unggah Excel) */}
      {excelAnalysis && excelAnalysis.schoolPreviews.length > 0 && (
        <div className="pt-2 border-t border-slate-100 space-y-2.5">
          <button
            type="button"
            onClick={() => setShowSchoolPreview((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F4C81] hover:text-[#0B3B66] transition-colors"
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>
              Pratinjau {formatNumber(excelAnalysis.schoolPreviews.length)} Sekolah Hasil Analisis
              Berbasis NPSN
            </span>
            {showSchoolPreview ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          {showSchoolPreview && (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="max-h-72 overflow-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                    <tr className="text-slate-600">
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">NPSN</th>
                      <th className="py-2 px-3 font-semibold">Nama Sekolah (Acuan NPSN)</th>
                      <th className="py-2 px-3 font-semibold whitespace-nowrap">Wilayah</th>
                      <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Siswa</th>
                      <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Gedung</th>
                      <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Alat</th>
                      <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Usulan</th>
                      <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Ekskul</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {excelAnalysis.schoolPreviews.map((sp) => (
                      <tr key={sp.npsn} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                          {sp.npsn}
                        </td>
                        <td className="py-2 px-3">
                          <div className="font-medium text-slate-900">{sp.namaSekolah}</div>
                          {sp.nameSource === 'master-filled' && (
                            <div className="text-[11px] text-[#0F4C81]">
                              Nama dilengkapi otomatis dari Tabel Acuan Sultra
                            </div>
                          )}
                          {sp.nameSource === 'master-normalized' && sp.originalExcelName && (
                            <div className="text-[11px] text-slate-500">
                              Di Excel: {sp.originalExcelName}
                            </div>
                          )}
                          {!sp.matchedMaster && (
                            <div className="text-[11px] text-amber-700">
                              NPSN belum ada di Tabel Acuan 595 Sultra
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                          {sp.jenjang} · {sp.kabupatenKota}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800">
                          {formatNumber(sp.studentsCount)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800">
                          {formatNumber(sp.buildingUnits)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800">
                          {formatNumber(sp.equipmentCount)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800">
                          {formatNumber(sp.proposalsCount)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800">
                          {formatNumber(sp.ekskulCount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Ringkasan Pembersihan & Analisis Otomatis */}
      <div className="pt-1 border-t border-slate-100">
        <button
          type="button"
          onClick={() => setShowAnomalies((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
        >
          {showAnomalies ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
          <span>
            Catatan analisis &amp; pembersihan otomatis ({summary.cleanedAnomalies.length} catatan)
          </span>
        </button>

        {showAnomalies && (
          <ul className="mt-2.5 space-y-1 text-xs text-slate-600 list-disc pl-5">
            {summary.cleanedAnomalies.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
