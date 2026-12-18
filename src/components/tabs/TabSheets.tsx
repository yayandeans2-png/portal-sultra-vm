import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  Database,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  Link2,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  getSheetsAccessToken,
  requestGoogleSheetsAccess,
} from '../../firebase';
import {
  autoDetectProposalMapping,
  autoDetectSchoolMapping,
  buildFullDatabaseSheetPayloads,
  createNewSpreadsheetInDrive,
  DatabaseSheetPayload,
  extractSpreadsheetId,
  fetchSpreadsheetMetadata,
  ParsedSheetTable,
  parseProposalImportRows,
  parseSchoolImportRows,
  ProposalColumnMapping,
  readSheetTable,
  SchoolColumnMapping,
  SheetsAuthError,
  SpreadsheetMeta,
  syncFullDatabaseToSpreadsheet,
} from '../../services/googleSheetsService';
import {
  bulkImportProposalsFromSheets,
  bulkUpsertSchoolsFromSheets,
  FullProvinceDatabase,
  loadFullProvinceDatabase,
} from '../../services/firestoreService';
import { Proposal, School } from '../../types/education';
import { formatNumber, formatRupiah } from '../../utils/exportUtils';

interface TabSheetsProps {
  currentUid: string;
  defaultOperatorName: string;
  isAdmin: boolean;
  schools: School[];
  activeSchool: School | null;
  activeProposals: Proposal[];
  onDataImported: () => Promise<void>;
}

type SheetsSubTab = 'sync_database' | 'import_schools' | 'import_proposals';

interface PendingFullSyncConfirmation {
  spreadsheetId: string;
  spreadsheetTitle: string;
  payloads: DatabaseSheetPayload[];
  existingTitlesLower: Set<string>;
}

const STORAGE_SPREADSHEET_KEY = 'sipendik_sultra_sheets_url';
const STORAGE_LAST_SYNC_KEY = 'sipendik_sultra_sheets_last_sync';

function GoogleLogoIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

export function TabSheets({
  currentUid,
  defaultOperatorName,
  isAdmin,
  schools,
  activeSchool,
  activeProposals,
  onDataImported,
}: TabSheetsProps) {
  const [accessToken, setAccessToken] = useState<string | null>(() => getSheetsAccessToken());
  const [connecting, setConnecting] = useState(false);

  const [spreadsheetInput, setSpreadsheetInput] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_SPREADSHEET_KEY) || '';
    } catch {
      return '';
    }
  });
  const [meta, setMeta] = useState<SpreadsheetMeta | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(false);

  const [subTab, setSubTab] = useState<SheetsSubTab>('sync_database');
  const [selectedSchoolSheet, setSelectedSchoolSheet] = useState<string>('');
  const [selectedProposalSheet, setSelectedProposalSheet] = useState<string>('');

  const [schoolTable, setSchoolTable] = useState<ParsedSheetTable | null>(null);
  const [proposalTable, setProposalTable] = useState<ParsedSheetTable | null>(null);
  const [loadingSheet, setLoadingSheet] = useState(false);

  const [schoolMapping, setSchoolMapping] = useState<SchoolColumnMapping | null>(null);
  const [proposalMapping, setProposalMapping] = useState<ProposalColumnMapping | null>(null);
  const [useFallbackSchool, setUseFallbackSchool] = useState(true);

  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(
    null
  );

  // Full 7-sheet database snapshot & sync states
  const [dbSnapshot, setDbSnapshot] = useState<FullProvinceDatabase | null>(null);
  const [loadingSnapshot, setLoadingSnapshot] = useState(false);
  const [creatingSpreadsheet, setCreatingSpreadsheet] = useState(false);
  const [pendingFullSync, setPendingFullSync] = useState<PendingFullSyncConfirmation | null>(null);
  const [writingSheets, setWritingSheets] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_LAST_SYNC_KEY);
    } catch {
      return null;
    }
  });

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const refreshDatabaseSnapshot = useCallback(async () => {
    setLoadingSnapshot(true);
    try {
      const snap = await loadFullProvinceDatabase(schools, currentUid, isAdmin);
      setDbSnapshot(snap);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal mengumpulkan data 6 tab dari seluruh sekolah.'
      );
    } finally {
      setLoadingSnapshot(false);
    }
  }, [schools, currentUid, isAdmin]);

  useEffect(() => {
    void refreshDatabaseSnapshot();
  }, [refreshDatabaseSnapshot]);

  useEffect(() => {
    const token = getSheetsAccessToken();
    if (token && !accessToken) {
      setAccessToken(token);
    }
  }, [accessToken]);

  const handleConnectGoogleSheets = async () => {
    setConnecting(true);
    setErrorMsg(null);
    try {
      const token = await requestGoogleSheetsAccess();
      setAccessToken(token);
      setSuccessMsg('Akses Google Sheets aktif. Masukkan tautan file Google Sheets Anda di bawah.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menghubungkan ke Google Sheets. Pastikan popup tidak diblokir.'
      );
    } finally {
      setConnecting(false);
    }
  };

  const handleApiError = (err: unknown) => {
    if (err instanceof SheetsAuthError) {
      setAccessToken(null);
    }
    setErrorMsg(err instanceof Error ? err.message : 'Terjadi kesalahan saat mengakses Google Sheets.');
  };

  const handleLoadSpreadsheet = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!accessToken) {
      setErrorMsg('Silakan hubungkan akun Google Sheets terlebih dahulu.');
      return;
    }
    const id = extractSpreadsheetId(spreadsheetInput);
    if (!id) {
      setErrorMsg(
        'Format tautan atau ID Google Sheets tidak valid. Tempel URL lengkap dari browser (https://docs.google.com/spreadsheets/d/...).'
      );
      return;
    }
    setLoadingMeta(true);
    try {
      const fetched = await fetchSpreadsheetMetadata(id, accessToken);
      setMeta(fetched);
      try {
        localStorage.setItem(STORAGE_SPREADSHEET_KEY, spreadsheetInput.trim());
      } catch {
        // Ignore storage errors
      }

      // Smart default sheet tab selection based on tab names
      const schoolCandidate =
        fetched.sheets.find((s) => /sekolah|satuan|data\s*sekolah|sultra|master/i.test(s.title)) ||
        fetched.sheets[0];
      const proposalCandidate =
        fetched.sheets.find((s) => /kebutuhan|usulan|sarpras|proposal|pengadaan/i.test(s.title)) ||
        fetched.sheets[1] ||
        fetched.sheets[0];

      setSelectedSchoolSheet(schoolCandidate?.title || '');
      setSelectedProposalSheet(proposalCandidate?.title || '');
      setSchoolTable(null);
      setProposalTable(null);
      setSchoolMapping(null);
      setProposalMapping(null);

      if (schoolCandidate) {
        const tbl = await readSheetTable(fetched.spreadsheetId, schoolCandidate.title, accessToken);
        setSchoolTable(tbl);
        setSchoolMapping(autoDetectSchoolMapping(tbl.headers));
      }
      if (proposalCandidate && proposalCandidate.title !== schoolCandidate?.title) {
        const pTbl = await readSheetTable(
          fetched.spreadsheetId,
          proposalCandidate.title,
          accessToken
        );
        setProposalTable(pTbl);
        setProposalMapping(autoDetectProposalMapping(pTbl.headers));
      }
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoadingMeta(false);
    }
  };

  const handleReadSchoolTab = async (sheetTitle: string) => {
    setSelectedSchoolSheet(sheetTitle);
    if (!meta || !accessToken || !sheetTitle) return;
    setLoadingSheet(true);
    setErrorMsg(null);
    try {
      const tbl = await readSheetTable(meta.spreadsheetId, sheetTitle, accessToken);
      setSchoolTable(tbl);
      setSchoolMapping(autoDetectSchoolMapping(tbl.headers));
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoadingSheet(false);
    }
  };

  const handleReadProposalTab = async (sheetTitle: string) => {
    setSelectedProposalSheet(sheetTitle);
    if (!meta || !accessToken || !sheetTitle) return;
    setLoadingSheet(true);
    setErrorMsg(null);
    try {
      const tbl = await readSheetTable(meta.spreadsheetId, sheetTitle, accessToken);
      setProposalTable(tbl);
      setProposalMapping(autoDetectProposalMapping(tbl.headers));
    } catch (err) {
      handleApiError(err);
    } finally {
      setLoadingSheet(false);
    }
  };

  const parsedSchools = useMemo(() => {
    if (!schoolTable || !schoolMapping) return [];
    return parseSchoolImportRows(
      schoolTable.rows,
      schoolMapping,
      defaultOperatorName,
      schoolTable.headerRowIndex
    );
  }, [schoolTable, schoolMapping, defaultOperatorName]);

  const validSchools = useMemo(() => parsedSchools.filter((r) => r.valid), [parsedSchools]);
  const invalidSchools = useMemo(() => parsedSchools.filter((r) => !r.valid), [parsedSchools]);

  const parsedProposals = useMemo(() => {
    if (!proposalTable || !proposalMapping) return [];
    return parseProposalImportRows(
      proposalTable.rows,
      proposalMapping,
      schools,
      useFallbackSchool ? activeSchool : null,
      isAdmin,
      proposalTable.headerRowIndex
    );
  }, [proposalTable, proposalMapping, schools, useFallbackSchool, activeSchool, isAdmin]);

  const validProposals = useMemo(() => parsedProposals.filter((r) => r.valid), [parsedProposals]);
  const invalidProposals = useMemo(() => parsedProposals.filter((r) => !r.valid), [parsedProposals]);

  const handleImportSchools = async () => {
    if (validSchools.length === 0) return;
    setImporting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setImportProgress({ done: 0, total: validSchools.length });
    try {
      const result = await bulkUpsertSchoolsFromSheets(
        currentUid,
        schools,
        validSchools.map((r) => r.input),
        isAdmin,
        (done, total) => setImportProgress({ done, total })
      );
      await onDataImported();
      setSuccessMsg(
        `Impor sekolah selesai: ${formatNumber(result.created)} sekolah baru ditambahkan, ${formatNumber(
          result.updated
        )} diperbarui${result.failed > 0 ? `, ${formatNumber(result.failed)} gagal` : ''}.`
      );
      if (result.errors.length > 0) {
        setErrorMsg(result.errors.slice(0, 3).join(' | '));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengimpor data sekolah.');
    } finally {
      setImporting(false);
      setImportProgress(null);
    }
  };

  const handleImportProposals = async () => {
    if (validProposals.length === 0) return;
    setImporting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setImportProgress({ done: 0, total: validProposals.length });
    try {
      const payload = validProposals
        .filter((r): r is typeof r & { matchedSchool: School } => Boolean(r.matchedSchool))
        .map((r) => ({ school: r.matchedSchool, input: r.input }));
      const result = await bulkImportProposalsFromSheets(
        payload,
        currentUid,
        isAdmin,
        (done, total) => setImportProgress({ done, total })
      );
      await onDataImported();
      setSuccessMsg(
        `Impor data kebutuhan selesai: ${formatNumber(
          result.created
        )} usulan kebutuhan berhasil disimpan ke database${
          result.failed > 0 ? ` (${formatNumber(result.failed)} gagal)` : ''
        }.`
      );
      if (result.errors.length > 0) {
        setErrorMsg(result.errors.slice(0, 3).join(' | '));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengimpor data kebutuhan.');
    } finally {
      setImporting(false);
      setImportProgress(null);
    }
  };

  const fullPayloads = useMemo(() => {
    if (!dbSnapshot) return [];
    return buildFullDatabaseSheetPayloads(dbSnapshot);
  }, [dbSnapshot]);

  const handleCreateNewDatabaseFile = async () => {
    if (!accessToken) {
      setErrorMsg('Silakan hubungkan akun Google Sheets terlebih dahulu.');
      return;
    }
    setCreatingSpreadsheet(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const created = await createNewSpreadsheetInDrive(
        `Pendataan Pendidikan Sulawesi Tenggara (${today})`,
        accessToken
      );
      const newUrl = `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`;
      setSpreadsheetInput(newUrl);
      setMeta(created);
      try {
        localStorage.setItem(STORAGE_SPREADSHEET_KEY, newUrl);
      } catch {
        // Ignore storage errors
      }
      setSubTab('sync_database');
      setSuccessMsg(
        `File Google Spreadsheet "${created.title}" berhasil dibuat dengan 7 tab database siap pakai. Klik "Salin Semua Input Operator ke Spreadsheet" untuk mengisi seluruh data.`
      );
    } catch (err) {
      handleApiError(err);
    } finally {
      setCreatingSpreadsheet(false);
    }
  };

  // Prepare explicit confirmation dialog before ANY write to Google Sheets
  const handleRequestFullDatabaseSync = async () => {
    if (!meta || !accessToken) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoadingSnapshot(true);
    try {
      const freshSnap = await loadFullProvinceDatabase(schools, currentUid, isAdmin);
      setDbSnapshot(freshSnap);
      const payloads = buildFullDatabaseSheetPayloads(freshSnap);
      setPendingFullSync({
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        payloads,
        existingTitlesLower: new Set(meta.sheets.map((s) => s.title.toLowerCase())),
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyiapkan seluruh data database untuk disalin.'
      );
    } finally {
      setLoadingSnapshot(false);
    }
  };

  const handleConfirmFullSync = async () => {
    if (!pendingFullSync || !accessToken) return;
    setWritingSheets(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await syncFullDatabaseToSpreadsheet(
        pendingFullSync.spreadsheetId,
        pendingFullSync.payloads,
        accessToken
      );
      const refreshedMeta = await fetchSpreadsheetMetadata(
        pendingFullSync.spreadsheetId,
        accessToken
      );
      setMeta(refreshedMeta);
      const nowStr = new Date().toLocaleString('id-ID', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
      setLastSyncedAt(nowStr);
      try {
        localStorage.setItem(STORAGE_LAST_SYNC_KEY, nowStr);
      } catch {
        // Ignore storage errors
      }
      setSuccessMsg(
        `Seluruh database berhasil disalin ke "${pendingFullSync.spreadsheetTitle}" (${res.updatedTabs} tab sheet diperbarui, total ${formatNumber(
          res.totalDataRows
        )} baris data dari semua operator).`
      );
      setPendingFullSync(null);
    } catch (err) {
      handleApiError(err);
      setPendingFullSync(null);
    } finally {
      setWritingSheets(false);
    }
  };

  const renderColumnSelect = (
    label: string,
    headers: string[],
    value: number,
    onChange: (idx: number) => void,
    required?: boolean
  ) => (
    <div>
      <label className="block text-xs font-semibold text-slate-700 mb-1">
        {label} {required && <span className="text-[#B91C1C]">*</span>}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
      >
        <option value={-1}>— Tidak Dipetakan —</option>
        {headers.map((h, idx) => (
          <option key={`${h}-${idx}`} value={idx}>
            {h} (Kolom {idx + 1})
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Database Google Spreadsheet</h2>
          <p className="text-sm text-slate-600 mt-1">
            Salin seluruh data yang diinput semua operator sekolah (6 tab pendataan lengkap + rekap
            17 Kabupaten/Kota) ke 1 file Google Spreadsheet sebagai database utama Anda.
          </p>
        </div>

        <button
          type="button"
          onClick={handleConnectGoogleSheets}
          disabled={connecting}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <GoogleLogoIcon />
          {connecting
            ? 'Menghubungkan...'
            : accessToken
            ? 'Perbarui Izin Google Sheets'
            : 'Hubungkan Google Sheets'}
        </button>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-[#B91C1C] flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="break-words">{errorMsg}</p>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="p-1 text-red-700 hover:bg-red-100 rounded"
            aria-label="Tutup pesan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-[#15803D] flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <p>{successMsg}</p>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="p-1 text-emerald-700 hover:bg-emerald-100 rounded"
            aria-label="Tutup pesan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Langkah 1: Koneksi & URL Spreadsheet */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        {!accessToken ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                Langkah 1: Berikan Izin Akses Google Sheets (Khusus Admin)
              </p>
              <p className="text-xs text-slate-600">
                Semua input dari seluruh akun operator sekolah otomatis terkumpul di database cloud.
                Hubungkan akun Google Anda di sini untuk menyalin seluruhnya ke file Google
                Spreadsheet Anda.
              </p>
            </div>
            <button
              type="button"
              onClick={handleConnectGoogleSheets}
              disabled={connecting}
              className="inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-xs"
            >
              <GoogleLogoIcon />
              {connecting ? 'Menghubungkan...' : 'Masuk & Hubungkan Google Sheets'}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#0F4C81]" />
                File Google Spreadsheet Tujuan Database
              </label>
              {meta && (
                <a
                  href={`https://docs.google.com/spreadsheets/d/${meta.spreadsheetId}/edit`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F4C81] hover:underline whitespace-nowrap"
                >
                  Buka &ldquo;{meta.title}&rdquo; di Google Sheets
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            <div className="flex flex-col lg:flex-row gap-2.5">
              <input
                type="text"
                value={spreadsheetInput}
                onChange={(e) => setSpreadsheetInput(e.target.value)}
                placeholder="Tempel link Google Sheets, contoh: https://docs.google.com/spreadsheets/d/1ABC.../edit"
                className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
              />
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleLoadSpreadsheet}
                  disabled={loadingMeta || !spreadsheetInput.trim()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingMeta ? 'animate-spin' : ''}`} />
                  {loadingMeta ? 'Membaca File...' : 'Hubungkan File'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCreateNewDatabaseFile()}
                  disabled={creatingSpreadsheet}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-sm font-semibold text-[#0F4C81] bg-sky-50 border border-sky-200 hover:bg-sky-100 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  <FilePlus2 className="w-4 h-4" />
                  {creatingSpreadsheet ? 'Membuat File...' : 'Buat File Spreadsheet Baru'}
                </button>
              </div>
            </div>

            <p className="text-xs text-slate-500">
              Tempel link file Google Sheets Anda yang sudah ada, atau klik{' '}
              <strong className="text-slate-700">Buat File Spreadsheet Baru</strong> untuk otomatis
              membuat 1 file database dengan 7 sheet lengkap (Rekap Kab/Kota + 6 Tab Pendataan
              Operator).
            </p>
          </div>
        )}
      </div>

      {/* Langkah 2: Operasi Setelah Spreadsheet Terhubung */}
      {meta && accessToken && (
        <div className="space-y-5">
          {/* Info Spreadsheet & Switcher */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm min-w-0">
              <FileSpreadsheet className="w-5 h-5 text-[#15803D] shrink-0" />
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 truncate">{meta.title}</p>
                <p className="text-xs text-slate-500 truncate">
                  {formatNumber(meta.sheets.length)} sheet ditemukan
                  {lastSyncedAt ? ` · Terakhir disalin: ${lastSyncedAt}` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto shrink-0">
              <button
                type="button"
                onClick={() => setSubTab('sync_database')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  subTab === 'sync_database'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                Salin Database (7 Sheet)
              </button>
              <button
                type="button"
                onClick={() => setSubTab('import_schools')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  subTab === 'import_schools'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ArrowDownToLine className="w-3.5 h-3.5" />
                Impor Sekolah
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubTab('import_proposals');
                  if (!proposalTable && selectedProposalSheet) {
                    void handleReadProposalTab(selectedProposalSheet);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  subTab === 'import_proposals'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ArrowDownToLine className="w-3.5 h-3.5" />
                Impor Kebutuhan
              </button>
            </div>
          </div>

          {/* SUB-TAB 1: IMPOR DATABASE SEKOLAH SULTRA */}
          {subTab === 'import_schools' && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200">
                <div className="w-full sm:max-w-sm">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Pilih Tab Sheet Database Sekolah
                  </label>
                  <select
                    value={selectedSchoolSheet}
                    onChange={(e) => void handleReadSchoolTab(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                  >
                    {meta.sheets.map((s) => (
                      <option key={s.sheetId} value={s.title}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleImportSchools}
                  disabled={importing || validSchools.length === 0}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowDownToLine className="w-4 h-4" />
                  {importing && importProgress
                    ? `Mengimpor (${importProgress.done}/${importProgress.total})...`
                    : `Impor ${formatNumber(validSchools.length)} Sekolah ke Database`}
                </button>
              </div>

              {loadingSheet ? (
                <p className="text-sm text-slate-500 py-6 text-center">Membaca isi sheet...</p>
              ) : schoolTable && schoolMapping ? (
                <>
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-2.5">
                      Pemetaan Kolom Otomatis (sesuaikan jika nama kolom berbeda)
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                      {renderColumnSelect(
                        'NPSN',
                        schoolTable.headers,
                        schoolMapping.npsn,
                        (v) => setSchoolMapping({ ...schoolMapping, npsn: v }),
                        true
                      )}
                      {renderColumnSelect(
                        'Nama Sekolah',
                        schoolTable.headers,
                        schoolMapping.namaSekolah,
                        (v) => setSchoolMapping({ ...schoolMapping, namaSekolah: v }),
                        true
                      )}
                      {renderColumnSelect(
                        'Jenjang (SMA/SMK/SLB)',
                        schoolTable.headers,
                        schoolMapping.jenjang,
                        (v) => setSchoolMapping({ ...schoolMapping, jenjang: v })
                      )}
                      {renderColumnSelect(
                        'Status (Negeri/Swasta)',
                        schoolTable.headers,
                        schoolMapping.statusSekolah,
                        (v) => setSchoolMapping({ ...schoolMapping, statusSekolah: v })
                      )}
                      {renderColumnSelect(
                        'Kabupaten / Kota',
                        schoolTable.headers,
                        schoolMapping.kabupatenKota,
                        (v) => setSchoolMapping({ ...schoolMapping, kabupatenKota: v })
                      )}
                      {renderColumnSelect(
                        'Kecamatan',
                        schoolTable.headers,
                        schoolMapping.kecamatan,
                        (v) => setSchoolMapping({ ...schoolMapping, kecamatan: v })
                      )}
                      {renderColumnSelect(
                        'Alamat',
                        schoolTable.headers,
                        schoolMapping.alamat,
                        (v) => setSchoolMapping({ ...schoolMapping, alamat: v })
                      )}
                      {renderColumnSelect(
                        'Kepala Sekolah',
                        schoolTable.headers,
                        schoolMapping.namaKepalaSekolah,
                        (v) => setSchoolMapping({ ...schoolMapping, namaKepalaSekolah: v })
                      )}
                    </div>
                  </div>

                  {/* Ringkasan Hasil Parsing */}
                  <div className="grid grid-cols-3 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <div>
                      <p className="text-xs text-slate-500">Total Baris Sheet</p>
                      <p className="text-lg font-bold font-mono tabular-nums text-slate-900">
                        {formatNumber(parsedSchools.length)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Siap Diimpor</p>
                      <p className="text-lg font-bold font-mono tabular-nums text-[#15803D]">
                        {formatNumber(validSchools.length)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Dilewati (Tidak Valid)</p>
                      <p className="text-lg font-bold font-mono tabular-nums text-[#B45309]">
                        {formatNumber(invalidSchools.length)}
                      </p>
                    </div>
                  </div>

                  {/* Pratinjau 10 Baris Pertama */}
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                          <th className="text-left px-3 py-2 whitespace-nowrap">Baris</th>
                          <th className="text-left px-3 py-2 whitespace-nowrap">NPSN</th>
                          <th className="text-left px-3 py-2 whitespace-nowrap">Nama Sekolah</th>
                          <th className="text-left px-3 py-2 whitespace-nowrap">Jenjang</th>
                          <th className="text-left px-3 py-2 whitespace-nowrap">Kabupaten / Kota</th>
                          <th className="text-left px-3 py-2 whitespace-nowrap">Status Cek</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parsedSchools.slice(0, 10).map((row) => (
                          <tr key={row.rowNumber}>
                            <td className="px-3 py-2 font-mono tabular-nums text-slate-500">
                              {row.rowNumber}
                            </td>
                            <td className="px-3 py-2 font-mono tabular-nums text-slate-800">
                              {row.input.npsn || '—'}
                            </td>
                            <td className="px-3 py-2 font-medium text-slate-900">
                              {row.input.namaSekolah || '—'}
                            </td>
                            <td className="px-3 py-2 text-slate-700">
                              {row.input.jenjang} ({row.input.statusSekolah})
                            </td>
                            <td className="px-3 py-2 text-slate-700">{row.input.kabupatenKota}</td>
                            <td className="px-3 py-2">
                              {row.valid ? (
                                <span className="font-semibold text-[#15803D]">Siap impor</span>
                              ) : (
                                <span className="font-semibold text-[#B91C1C]">{row.reason}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {parsedSchools.length > 10 && (
                    <p className="text-xs text-slate-500">
                      Menampilkan 10 baris pertama dari {formatNumber(parsedSchools.length)} baris
                      yang terbaca. Sekolah dengan NPSN yang sama akan diperbarui otomatis (tidak
                      ganda).
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-slate-500">
                  Pilih tab sheet yang memuat daftar sekolah Sulawesi Tenggara.
                </p>
              )}
            </div>
          )}

          {/* SUB-TAB 2: IMPOR DATA KEBUTUHAN PER SEKOLAH */}
          {subTab === 'import_proposals' && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200">
                <div className="w-full sm:max-w-sm">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Pilih Tab Sheet Data Kebutuhan Sekolah
                  </label>
                  <select
                    value={selectedProposalSheet}
                    onChange={(e) => void handleReadProposalTab(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/30 focus:border-[#0F4C81]"
                  >
                    {meta.sheets.map((s) => (
                      <option key={s.sheetId} value={s.title}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleImportProposals}
                  disabled={importing || validProposals.length === 0}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowDownToLine className="w-4 h-4" />
                  {importing && importProgress
                    ? `Mengimpor (${importProgress.done}/${importProgress.total})...`
                    : `Impor ${formatNumber(validProposals.length)} Kebutuhan ke Database`}
                </button>
              </div>

              {activeSchool && (
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useFallbackSchool}
                    onChange={(e) => setUseFallbackSchool(e.target.checked)}
                    className="rounded border-slate-300 text-[#0F4C81] focus:ring-[#0F4C81]"
                  />
                  <span>
                    Jika kolom NPSN &amp; Nama Sekolah kosong pada sheet kebutuhan, otomatis kaitkan
                    ke sekolah aktif (<strong>{activeSchool.namaSekolah}</strong>).
                  </span>
                </label>
              )}

              {loadingSheet ? (
                <p className="text-sm text-slate-500 py-6 text-center">Membaca isi sheet...</p>
              ) : proposalTable && proposalMapping ? (
                <>
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-2.5">
                      Pemetaan Kolom Data Kebutuhan (otomatis mendeteksi NPSN / Nama Sekolah)
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                      {renderColumnSelect(
                        'NPSN Sekolah',
                        proposalTable.headers,
                        proposalMapping.npsn,
                        (v) => setProposalMapping({ ...proposalMapping, npsn: v })
                      )}
                      {renderColumnSelect(
                        'Nama Sekolah',
                        proposalTable.headers,
                        proposalMapping.namaSekolah,
                        (v) => setProposalMapping({ ...proposalMapping, namaSekolah: v })
                      )}
                      {renderColumnSelect(
                        'Nama / Uraian Kebutuhan',
                        proposalTable.headers,
                        proposalMapping.namaUsulan,
                        (v) => setProposalMapping({ ...proposalMapping, namaUsulan: v }),
                        true
                      )}
                      {renderColumnSelect(
                        'Jenis (Gedung / Peralatan)',
                        proposalTable.headers,
                        proposalMapping.jenisUsulan,
                        (v) => setProposalMapping({ ...proposalMapping, jenisUsulan: v })
                      )}
                      {renderColumnSelect(
                        'Jumlah / Volume',
                        proposalTable.headers,
                        proposalMapping.jumlah,
                        (v) => setProposalMapping({ ...proposalMapping, jumlah: v })
                      )}
                      {renderColumnSelect(
                        'Satuan',
                        proposalTable.headers,
                        proposalMapping.satuan,
                        (v) => setProposalMapping({ ...proposalMapping, satuan: v })
                      )}
                      {renderColumnSelect(
                        'Prioritas',
                        proposalTable.headers,
                        proposalMapping.prioritas,
                        (v) => setProposalMapping({ ...proposalMapping, prioritas: v })
                      )}
                      {renderColumnSelect(
                        'Estimasi Anggaran',
                        proposalTable.headers,
                        proposalMapping.estimasiAnggaran,
                        (v) => setProposalMapping({ ...proposalMapping, estimasiAnggaran: v })
                      )}
                      {renderColumnSelect(
                        'Alasan / Keterangan',
                        proposalTable.headers,
                        proposalMapping.alasanKebutuhan,
                        (v) => setProposalMapping({ ...proposalMapping, alasanKebutuhan: v })
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                    <div>
                      <p className="text-xs text-slate-500">Total Baris Sheet</p>
                      <p className="text-lg font-bold font-mono tabular-nums text-slate-900">
                        {formatNumber(parsedProposals.length)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Cocok &amp; Siap Diimpor</p>
                      <p className="text-lg font-bold font-mono tabular-nums text-[#15803D]">
                        {formatNumber(validProposals.length)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Belum Cocok / Dilewati</p>
                      <p className="text-lg font-bold font-mono tabular-nums text-[#B45309]">
                        {formatNumber(invalidProposals.length)}
                      </p>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                          <th className="text-left px-3 py-2 whitespace-nowrap">Baris</th>
                          <th className="text-left px-3 py-2 whitespace-nowrap">Sekolah Tujuan</th>
                          <th className="text-left px-3 py-2 whitespace-nowrap">Kebutuhan</th>
                          <th className="text-left px-3 py-2 whitespace-nowrap">Jenis</th>
                          <th className="text-right px-3 py-2 whitespace-nowrap">Volume</th>
                          <th className="text-right px-3 py-2 whitespace-nowrap">Anggaran</th>
                          <th className="text-left px-3 py-2 whitespace-nowrap">Status Cek</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parsedProposals.slice(0, 10).map((row) => (
                          <tr key={row.rowNumber}>
                            <td className="px-3 py-2 font-mono tabular-nums text-slate-500">
                              {row.rowNumber}
                            </td>
                            <td className="px-3 py-2 text-slate-800">
                              {row.matchedSchool ? (
                                <span>
                                  <strong className="font-medium">
                                    {row.matchedSchool.namaSekolah}
                                  </strong>{' '}
                                  <span className="font-mono text-slate-500">
                                    ({row.matchedSchool.npsn})
                                  </span>
                                </span>
                              ) : (
                                <span className="text-[#B91C1C]">
                                  {row.schoolNameHint || row.schoolNpsn || 'Tidak ditemukan'}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 font-medium text-slate-900">
                              {row.input.namaUsulan || '—'}
                            </td>
                            <td className="px-3 py-2 text-slate-700">{row.input.jenisUsulan}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                              {formatNumber(row.input.jumlah)} {row.input.satuan}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                              {row.input.estimasiAnggaran > 0
                                ? formatRupiah(row.input.estimasiAnggaran)
                                : '—'}
                            </td>
                            <td className="px-3 py-2">
                              {row.valid ? (
                                <span className="font-semibold text-[#15803D]">Siap impor</span>
                              ) : (
                                <span className="font-semibold text-[#B91C1C]">{row.reason}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-500">
                  Pilih tab sheet yang memuat daftar kebutuhan sekolah.
                </p>
              )}
            </div>
          )}

          {/* SUB-TAB UTAMA: SALIN SEMUA DATABASE OPERATOR KE 7 SHEET SPREADSHEET */}
          {subTab === 'sync_database' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Struktur 7 Sheet Database Lengkap (Semua Input Operator Se-Sultra)
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Seluruh data yang diinput setiap operator pada 6 tab pendataan otomatis
                    terkumpul di bawah ini dan siap disalin sekaligus ke file Google Spreadsheet
                    Anda.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void refreshDatabaseSnapshot()}
                    disabled={loadingSnapshot}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingSnapshot ? 'animate-spin' : ''}`} />
                    Segarkan Hitungan
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRequestFullDatabaseSync()}
                    disabled={loadingSnapshot || writingSheets}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <ArrowUpFromLine className="w-4 h-4" />
                    Salin Semua Input Operator ke Spreadsheet (7 Sheet)
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="text-left px-5 py-3 whitespace-nowrap">Nama Tab di Spreadsheet</th>
                      <th className="text-left px-4 py-3 whitespace-nowrap">Isi Data Database</th>
                      <th className="text-right px-4 py-3 whitespace-nowrap">Jumlah Baris Siap Salin</th>
                      <th className="text-right px-5 py-3 whitespace-nowrap">Status Tab di File</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loadingSnapshot && fullPayloads.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-5 py-8 text-center text-xs text-slate-500">
                          Mengumpulkan seluruh data input operator dari semua sekolah...
                        </td>
                      </tr>
                    ) : (
                      fullPayloads.map((sheet) => {
                        const existsInFile = meta.sheets.some(
                          (s) => s.title.toLowerCase() === sheet.title.toLowerCase()
                        );
                        return (
                          <tr key={sheet.title} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                              {sheet.title}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-700">{sheet.label}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                              {formatNumber(sheet.rowCount)} baris
                            </td>
                            <td className="px-5 py-3 text-right text-xs whitespace-nowrap">
                              {existsInFile ? (
                                <span className="font-semibold text-[#15803D]">
                                  Sudah ada (diperbarui)
                                </span>
                              ) : (
                                <span className="font-medium text-[#0F4C81]">
                                  Otomatis dibuat
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODAL KONFIRMASI WAJIB SEBELUM MENULIS / MEMPERBARUI GOOGLE SHEETS */}
      {pendingFullSync && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                Konfirmasi Salin Database ke Google Sheets
              </h3>
              <button
                type="button"
                disabled={writingSheets}
                onClick={() => setPendingFullSync(null)}
                className="p-1 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-sm text-slate-700">
              <p>
                Aplikasi akan menyalin seluruh input dari semua operator ke{' '}
                <strong className="text-slate-900">7 tab sheet</strong> pada file{' '}
                <strong className="text-slate-900">{pendingFullSync.spreadsheetTitle}</strong>:
              </p>

              <div className="rounded-lg bg-slate-50 border border-slate-200 divide-y divide-slate-200 text-xs max-h-60 overflow-y-auto">
                {pendingFullSync.payloads.map((p) => {
                  const willOverwrite = pendingFullSync.existingTitlesLower.has(
                    p.title.toLowerCase()
                  );
                  return (
                    <div key={p.title} className="px-3.5 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono font-semibold text-slate-900 truncate">{p.title}</p>
                        <p className="text-slate-500 truncate">{p.label}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono tabular-nums font-semibold text-slate-900">
                          {formatNumber(p.rowCount)} baris
                        </p>
                        <p className={willOverwrite ? 'text-[#B45309]' : 'text-[#15803D]'}>
                          {willOverwrite ? 'Timpa isi tab' : 'Buat tab baru'}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="px-5 py-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={writingSheets}
                onClick={() => setPendingFullSync(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={writingSheets}
                onClick={() => void handleConfirmFullSync()}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#0F4C81] hover:bg-[#0B3B66] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                {writingSheets ? 'Menyalin 7 Sheet...' : 'Ya, Salin Semua ke Spreadsheet'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
