import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  FileSpreadsheet,
  Link2,
  Loader2,
  LogOut,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import {
  auth,
  clearSheetsAccessToken,
  getSheetsAccessToken,
  requestGoogleSheetsAccess,
  signOutApp,
} from '../../firebase';
import { NormalizedMasterSchool, PortalSchoolRecord } from '../../types/portal';
import {
  exportRowsToCsv,
  importPortalSchoolRecords,
  loadAllPrivateOperatorsForAdmin,
  loadAllStudentsForAdmin,
  saveCustomMasterSchools,
} from '../../services/portalDataService';
import {
  autoDetectPortalSheetMapping,
  extractGoogleSpreadsheetId,
  fetchPortalSpreadsheetMeta,
  parsePortalWorkbookOrCsvFile,
  PORTAL_EXPORT_TAB_NAMES,
  PortalNpsnAudit,
  PortalSheetsAuthError,
  PortalSheetsPullPreview,
  PortalSheetTabMapping,
  PortalSpreadsheetMeta,
  pullMasterSchoolsFromSheetTab,
  pullPortalDataFromSpreadsheet,
  pushPortalDataToSpreadsheet,
} from '../../services/portalSheetsSyncService';
import { formatNumber } from '../../utils/exportUtils';

const STORAGE_KEY_LAST_SHEET_URL = 'portal_sultra_last_sheet_url_v1';

interface GoogleSheetsSyncModalProps {
  open: boolean;
  schools: PortalSchoolRecord[];
  masterSchools: NormalizedMasterSchool[];
  onClose: () => void;
  onPortalDataSynced: (message: string) => Promise<void>;
  onMasterSchoolsSynced: (message: string) => void;
}

function NpsnAuditPanel({
  audit,
  totalValidSchools,
}: {
  audit: PortalNpsnAudit;
  totalValidSchools: number;
}) {
  const hasAnyAnomaly =
    audit.invalidNpsnRows.length > 0 ||
    audit.duplicateIdentitas.length > 0 ||
    audit.notInMasterSchools.length > 0 ||
    audit.subTabOnlySchools.length > 0;

  const defaultSection: 'invalid' | 'typo' | 'duplicate' | 'subtab' =
    audit.invalidNpsnRows.length > 0
      ? 'invalid'
      : audit.notInMasterSchools.length > 0
        ? 'typo'
        : audit.duplicateIdentitas.length > 0
          ? 'duplicate'
          : 'subtab';

  const [expanded, setExpanded] = useState<boolean>(hasAnyAnomaly);
  const [section, setSection] = useState<'invalid' | 'typo' | 'duplicate' | 'subtab'>(defaultSection);

  useEffect(() => {
    setExpanded(hasAnyAnomaly);
    setSection(defaultSection);
  }, [hasAnyAnomaly, defaultSection]);

  if (!hasAnyAnomaly && audit.identitasTotalRows === 0) return null;

  const handleExportAudit = () => {
    const rows: (string | number)[][] = [];
    for (const item of audit.invalidNpsnRows) {
      rows.push([
        'NPSN Tidak 8 Digit (Dilewati)',
        item.tab,
        `Baris ${item.rowNum}`,
        item.rawNpsn,
        item.digitCount,
        item.namaSekolah,
        item.reason,
        '',
      ]);
    }
    for (const item of audit.notInMasterSchools) {
      rows.push([
        'NPSN 8 Digit Tidak di Master 595',
        'Semua Tab',
        '-',
        item.npsn,
        8,
        item.namaSekolah,
        item.matchHint || 'Tidak terdaftar di Master 595 sekolah',
        item.suggestedNpsn ? `${item.suggestedNpsn} - ${item.suggestedName || ''}` : 'Periksa NPSN di Dapodik',
      ]);
    }
    for (const item of audit.duplicateIdentitas) {
      rows.push([
        'Duplikat di DB_IDENTITAS (Digabung)',
        'DB_IDENTITAS',
        `Baris ${item.rowNumbers.join(', ')}`,
        item.npsn,
        8,
        item.namaSekolah,
        `Muncul ${item.count} kali (diambil Timestamp_Input terbaru)`,
        'Hapus baris duplikat lama di Google Sheets',
      ]);
    }
    for (const item of audit.subTabOnlySchools) {
      rows.push([
        'Hanya Ada di Sub-Tab',
        item.sources.join(', '),
        '-',
        item.npsn,
        8,
        item.namaSekolah,
        'Belum memiliki baris di DB_IDENTITAS',
        'Lengkapi identitas sekolah di DB_IDENTITAS',
      ]);
    }
    exportRowsToCsv(
      'Audit_NPSN_Selisih_Sekolah_SULTRA.csv',
      [
        'Kategori_Temuan',
        'Tab_Sumber',
        'Lokasi_Baris',
        'NPSN_Tertulis',
        'Jumlah_Digit',
        'Nama_Sekolah',
        'Keterangan',
        'Saran_Perbaikan',
      ],
      rows
    );
  };

  return (
    <div className="rounded-xl border border-slate-300 bg-white overflow-hidden">
      <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-2 text-left text-xs font-bold text-[#1F4E78]"
        >
          <AlertTriangle
            className={`w-4 h-4 shrink-0 ${
              audit.invalidNpsnRows.length > 0 || audit.notInMasterSchools.length > 0
                ? 'text-amber-600'
                : 'text-[#0D6EFD]'
            }`}
          />
          <span>Audit Selisih Jumlah Sekolah &amp; Validasi NPSN</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        {hasAnyAnomaly && (
          <button
            type="button"
            onClick={handleExportAudit}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-[#1F4E78] bg-white hover:bg-slate-100 border border-slate-300 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            Export Audit NPSN (.csv)
          </button>
        )}
      </div>

      {/* Ringkasan Rumus Rekonsiliasi Baris DB_IDENTITAS -> Total Sekolah Valid */}
      {audit.identitasTotalRows > 0 && (
        <div className="px-3.5 py-2.5 bg-[#F4F7FA] border-b border-slate-200 flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums text-slate-700">
          <span>
            Baris DB_IDENTITAS: <strong className="text-slate-900">{formatNumber(audit.identitasTotalRows)}</strong>
          </span>
          <span className="text-slate-400">−</span>
          <span>
            Duplikat NPSN:{' '}
            <strong className={audit.identitasDuplicateRows > 0 ? 'text-amber-700' : 'text-slate-900'}>
              {formatNumber(audit.identitasDuplicateRows)}
            </strong>
          </span>
          <span className="text-slate-400">−</span>
          <span>
            NPSN ≠ 8 Digit:{' '}
            <strong className={audit.identitasInvalidNpsnRows > 0 ? 'text-red-700' : 'text-slate-900'}>
              {formatNumber(audit.identitasInvalidNpsnRows)}
            </strong>
          </span>
          {audit.subTabOnlySchools.length > 0 && (
            <>
              <span className="text-slate-400">+</span>
              <span>
                Hanya di Sub-Tab:{' '}
                <strong className="text-[#0D6EFD]">{formatNumber(audit.subTabOnlySchools.length)}</strong>
              </span>
            </>
          )}
          <span className="text-slate-400">=</span>
          <span className="text-emerald-800 font-bold">
            Total Sekolah Valid: {formatNumber(totalValidSchools)}
          </span>
        </div>
      )}

      {expanded && hasAnyAnomaly && (
        <div className="p-3 space-y-2.5">
          <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
            <button
              type="button"
              onClick={() => setSection('invalid')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                section === 'invalid'
                  ? 'bg-red-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              NPSN ≠ 8 Digit ({formatNumber(audit.invalidNpsnRows.length)})
            </button>
            <button
              type="button"
              onClick={() => setSection('typo')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                section === 'typo'
                  ? 'bg-amber-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Tidak di Master 595 / Typo ({formatNumber(audit.notInMasterSchools.length)})
            </button>
            <button
              type="button"
              onClick={() => setSection('duplicate')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                section === 'duplicate'
                  ? 'bg-[#1F4E78] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Duplikat DB_IDENTITAS ({formatNumber(audit.duplicateIdentitas.length)} NPSN / +{formatNumber(audit.identitasDuplicateRows)} baris)
            </button>
            {audit.subTabOnlySchools.length > 0 && (
              <button
                type="button"
                onClick={() => setSection('subtab')}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                  section === 'subtab'
                    ? 'bg-[#0D6EFD] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Hanya di Sub-Tab ({formatNumber(audit.subTabOnlySchools.length)})
              </button>
            )}
          </div>

          {section === 'invalid' && (
            audit.invalidNpsnRows.length === 0 ? (
              <p className="text-xs text-emerald-800 py-1">
                Semua baris yang terisi memiliki NPSN tepat 8 digit. Tidak ada NPSN kurang atau lebih digit.
              </p>
            ) : (
              <div className="border border-red-200 rounded-lg max-h-48 overflow-auto">
                <table className="w-full text-[11px] border-collapse">
                  <thead className="sticky top-0 bg-red-800 text-white">
                    <tr>
                      <th className="py-1.5 px-2 text-left">Tab</th>
                      <th className="py-1.5 px-2 text-right">Baris</th>
                      <th className="py-1.5 px-2 text-left">NPSN Tertulis</th>
                      <th className="py-1.5 px-2 text-left">Nama Sekolah</th>
                      <th className="py-1.5 px-2 text-left">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-red-100">
                    {audit.invalidNpsnRows.map((item, idx) => (
                      <tr key={`${item.tab}-${item.rowNum}-${idx}`} className="bg-red-50/40">
                        <td className="py-1.5 px-2 font-mono">{item.tab}</td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums">{item.rowNum}</td>
                        <td className="py-1.5 px-2 font-mono font-bold text-red-800">{item.rawNpsn}</td>
                        <td className="py-1.5 px-2 font-medium text-slate-800">{item.namaSekolah}</td>
                        <td className="py-1.5 px-2 text-red-700">{item.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {section === 'typo' && (
            audit.notInMasterSchools.length === 0 ? (
              <p className="text-xs text-emerald-800 py-1">
                Seluruh NPSN 8 digit cocok 100% dengan daftar resmi Master 595 sekolah Sultra.
              </p>
            ) : (
              <div className="border border-amber-200 rounded-lg max-h-48 overflow-auto">
                <table className="w-full text-[11px] border-collapse">
                  <thead className="sticky top-0 bg-amber-700 text-white">
                    <tr>
                      <th className="py-1.5 px-2 text-left">NPSN Tertulis</th>
                      <th className="py-1.5 px-2 text-left">Nama Sekolah di Sheet</th>
                      <th className="py-1.5 px-2 text-left">Jenjang</th>
                      <th className="py-1.5 px-2 text-left">Saran NPSN Master 595</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-amber-100">
                    {audit.notInMasterSchools.map((item) => (
                      <tr key={item.npsn} className="bg-amber-50/40">
                        <td className="py-1.5 px-2 font-mono font-bold text-amber-900">{item.npsn}</td>
                        <td className="py-1.5 px-2 font-medium text-slate-800">{item.namaSekolah}</td>
                        <td className="py-1.5 px-2">{item.jenjang}</td>
                        <td className="py-1.5 px-2">
                          {item.suggestedNpsn ? (
                            <span className="font-mono text-emerald-800 font-semibold">
                              {item.suggestedNpsn} — {item.suggestedName}
                            </span>
                          ) : (
                            <span className="text-slate-500">Tidak ada di daftar Master 595</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {section === 'duplicate' && (
            audit.duplicateIdentitas.length === 0 ? (
              <p className="text-xs text-emerald-800 py-1">
                Tidak ada NPSN duplikat di tab DB_IDENTITAS.
              </p>
            ) : (
              <div className="border border-slate-200 rounded-lg max-h-48 overflow-auto">
                <table className="w-full text-[11px] border-collapse">
                  <thead className="sticky top-0 bg-[#1F4E78] text-white">
                    <tr>
                      <th className="py-1.5 px-2 text-left">NPSN</th>
                      <th className="py-1.5 px-2 text-left">Nama Sekolah</th>
                      <th className="py-1.5 px-2 text-right">Muncul</th>
                      <th className="py-1.5 px-2 text-left">Nomor Baris di DB_IDENTITAS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {audit.duplicateIdentitas.map((item) => (
                      <tr key={item.npsn}>
                        <td className="py-1.5 px-2 font-mono text-[#1F4E78] font-semibold">{item.npsn}</td>
                        <td className="py-1.5 px-2 font-medium text-slate-800">{item.namaSekolah}</td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums font-bold text-amber-800">
                          {item.count}x
                        </td>
                        <td className="py-1.5 px-2 font-mono text-slate-600">
                          Baris {item.rowNumbers.join(', ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {section === 'subtab' && (
            <div className="border border-blue-200 rounded-lg max-h-48 overflow-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead className="sticky top-0 bg-[#0D6EFD] text-white">
                  <tr>
                    <th className="py-1.5 px-2 text-left">NPSN</th>
                    <th className="py-1.5 px-2 text-left">Nama Sekolah</th>
                    <th className="py-1.5 px-2 text-left">Hanya Ditemukan di Tab</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-100">
                  {audit.subTabOnlySchools.map((item) => (
                    <tr key={item.npsn}>
                      <td className="py-1.5 px-2 font-mono text-[#1F4E78] font-semibold">{item.npsn}</td>
                      <td className="py-1.5 px-2 font-medium text-slate-800">{item.namaSekolah}</td>
                      <td className="py-1.5 px-2 font-mono text-slate-600">{item.sources.join(', ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function GoogleSheetsSyncModal({
  open,
  schools,
  masterSchools,
  onClose,
  onPortalDataSynced,
  onMasterSchoolsSynced,
}: GoogleSheetsSyncModalProps) {
  const [user, setUser] = useState<User | null>(() => auth.currentUser);
  const [accessToken, setAccessToken] = useState<string | null>(() => getSheetsAccessToken());
  const [authLoading, setAuthLoading] = useState(false);

  const [sheetUrlInput, setSheetUrlInput] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_LAST_SHEET_URL) || '';
    } catch {
      return '';
    }
  });
  const [meta, setMeta] = useState<PortalSpreadsheetMeta | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(false);

  const [activeTab, setActiveTab] = useState<'pull' | 'master' | 'push'>('pull');
  const [mapping, setMapping] = useState<PortalSheetTabMapping>({
    identitas: '',
    rekapSiswa: '',
    siswa: '',
    gedung: '',
    peralatan: '',
    usulan: '',
    ekskul: '',
  });
  const [pullMode, setPullMode] = useState<'merge' | 'replace'>('merge');
  const [onlyOperatorContacts, setOnlyOperatorContacts] = useState(false);
  const [pullPreview, setPullPreview] = useState<PortalSheetsPullPreview | null>(null);
  const [pulling, setPulling] = useState(false);
  const [applyingPull, setApplyingPull] = useState(false);
  const [applyProgress, setApplyProgress] = useState<string>('');
  const [sourceMode, setSourceMode] = useState<'sheets' | 'file'>('sheets');
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [parsingFile, setParsingFile] = useState<boolean>(false);

  // Tarik Database Satuan Pendidikan dari tab Google Sheets
  const [masterTabTitle, setMasterTabTitle] = useState<string>('');
  const [masterImportMode, setMasterImportMode] = useState<'replace' | 'merge'>('replace');
  const [masterPreview, setMasterPreview] = useState<{
    rows: NormalizedMasterSchool[];
    skipped: number;
  } | null>(null);
  const [pullingMaster, setPullingMaster] = useState(false);
  const [applyingMaster, setApplyingMaster] = useState(false);

  // Push ke Google Sheets (WAJIB konfirmasi eksplisit sebelum menulis)
  const [confirmPushOpen, setConfirmPushOpen] = useState(false);
  const [pushing, setPushing] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (!u) {
        clearSheetsAccessToken();
        setAccessToken(null);
      } else {
        setAccessToken(getSheetsAccessToken());
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (open) {
      setUser(auth.currentUser);
      setAccessToken(getSheetsAccessToken());
    }
  }, [open]);

  if (!open) return null;

  const handleGoogleConnect = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setAuthLoading(true);
    try {
      const token = await requestGoogleSheetsAccess();
      setAccessToken(token);
      setUser(auth.currentUser);
      setSuccessMsg('Akun Google terhubung untuk membaca & menyinkronkan Google Sheets.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghubungkan akun Google. Silakan coba lagi.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDisconnect = async () => {
    await signOutApp();
    setAccessToken(null);
    setUser(null);
    setMeta(null);
    setPullPreview(null);
    setMasterPreview(null);
    setConfirmPushOpen(false);
  };

  const handleLoadSpreadsheet = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setPullPreview(null);
    setMasterPreview(null);
    setConfirmPushOpen(false);

    if (!accessToken) {
      setErrorMsg('Silakan klik "Sign in with Google" terlebih dahulu.');
      return;
    }

    const spreadsheetId = extractGoogleSpreadsheetId(sheetUrlInput);
    if (!spreadsheetId) {
      setErrorMsg(
        'Tautan atau ID Google Sheets tidak valid. Tempel link Google Sheets lengkap dari browser Anda (contoh: https://docs.google.com/spreadsheets/d/...).'
      );
      return;
    }

    setLoadingMeta(true);
    try {
      const fetched = await fetchPortalSpreadsheetMeta(spreadsheetId, accessToken);
      setMeta(fetched);
      const detected = autoDetectPortalSheetMapping(fetched.sheets);
      setMapping(detected);
      setMasterTabTitle(detected.identitas || fetched.sheets[0]?.title || '');
      try {
        localStorage.setItem(STORAGE_KEY_LAST_SHEET_URL, sheetUrlInput.trim());
      } catch {
        // Abaikan jika storage penuh
      }
      setSuccessMsg(
        `Terhubung ke "${fetched.title}" (${fetched.sheets.length} tab ditemukan). Periksa pemetaan tab di bawah lalu tarik data.`
      );
    } catch (err) {
      if (err instanceof PortalSheetsAuthError) {
        clearSheetsAccessToken();
        setAccessToken(null);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca metadata Google Sheets.');
    } finally {
      setLoadingMeta(false);
    }
  };

  const handlePreviewPull = async () => {
    if (!meta || !accessToken) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setPulling(true);
    try {
      const preview = await pullPortalDataFromSpreadsheet(meta.spreadsheetId, mapping, accessToken);
      setPullPreview(preview);
      if (preview.records.length === 0) {
        setErrorMsg(
          'Tidak ditemukan baris sekolah dengan NPSN valid pada tab yang dipilih. Pastikan kolom NPSN ada pada baris header tab tersebut.'
        );
      }
    } catch (err) {
      if (err instanceof PortalSheetsAuthError) {
        clearSheetsAccessToken();
        setAccessToken(null);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca data dari Google Sheets.');
    } finally {
      setPulling(false);
    }
  };

  const handleLocalFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setSuccessMsg(null);
    setPullPreview(null);
    setUploadedFileName(file.name);
    setParsingFile(true);
    try {
      const preview = await parsePortalWorkbookOrCsvFile(file);
      setPullPreview(preview);
      setPullMode('merge');
      if (preview.records.length === 0) {
        setErrorMsg(
          'Tidak ditemukan baris sekolah dengan NPSN valid pada file tersebut. Pastikan baris header memiliki kolom NPSN.'
        );
      } else {
        const activeTabs = Object.entries(preview.importedSections)
          .filter(([, active]) => active)
          .map(([k]) => k)
          .join(', ');
        setSuccessMsg(
          `File "${file.name}" berhasil dianalisis (bagian terdeteksi: ${activeTabs || 'siswa'}). Mode default "Gabungkan per NPSN" aman karena tidak menimpa tab lain yang tidak ada di file.`
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal membaca file CSV / Excel. Pastikan format file valid (.csv, .xlsx, atau .xls).'
      );
    } finally {
      setParsingFile(false);
    }
  };

  const handleApplyPull = async () => {
    if (!pullPreview || pullPreview.records.length === 0) return;
    setErrorMsg(null);
    setApplyingPull(true);
    setApplyProgress(
      onlyOperatorContacts
        ? `Memperbarui Nama & No. WA Operator (${formatNumber(pullPreview.records.length)} sekolah)...`
        : `Menyimpan ${formatNumber(pullPreview.records.length)} sekolah ke database cloud...`
    );
    try {
      const effectiveMode = onlyOperatorContacts ? 'merge' : pullMode;
      const effectiveSections = onlyOperatorContacts
        ? { operatorContactsOnly: true }
        : pullPreview.importedSections;
      const res = await importPortalSchoolRecords(
        pullPreview.records,
        effectiveMode,
        (done, total) => {
          setApplyProgress(
            onlyOperatorContacts
              ? `Memperbarui kontak operator (${done}/${total} sekolah)...`
              : `Menyimpan data ke database cloud (${done}/${total} sekolah)...`
          );
        },
        effectiveSections
      );
      setPullPreview(null);
      setUploadedFileName('');
      const sourceLabel = sourceMode === 'file' ? 'Upload CSV/Excel' : 'Sinkronisasi Google Sheets';
      const baseMsg = onlyOperatorContacts
        ? `${sourceLabel} (Hanya Nama & No. WA Operator) selesai: ${formatNumber(
            res.updated
          )} sekolah diperbarui tanpa mengubah data lain.`
        : `${sourceLabel} berhasil disimpan ke database cloud: ${formatNumber(
            res.added
          )} sekolah baru, ${formatNumber(res.updated)} diperbarui (Total tersimpan: ${formatNumber(
            res.total
          )} sekolah).`;
      await onPortalDataSynced(res.storageNote ? `${baseMsg} ${res.storageNote}` : baseMsg);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan data sinkronisasi ke database cloud.'
      );
    } finally {
      setApplyingPull(false);
      setApplyProgress('');
    }
  };

  const handlePreviewMaster = async () => {
    if (!meta || !accessToken || !masterTabTitle) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setPullingMaster(true);
    try {
      const result = await pullMasterSchoolsFromSheetTab(
        meta.spreadsheetId,
        masterTabTitle,
        accessToken
      );
      setMasterPreview(result);
      if (result.rows.length === 0) {
        setErrorMsg('Tidak ada NPSN valid yang ditemukan pada tab terpilih.');
      }
    } catch (err) {
      if (err instanceof PortalSheetsAuthError) {
        clearSheetsAccessToken();
        setAccessToken(null);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca tab Satuan Pendidikan.');
    } finally {
      setPullingMaster(false);
    }
  };

  const handleApplyMaster = async () => {
    if (!masterPreview || masterPreview.rows.length === 0) return;
    setErrorMsg(null);
    setApplyingMaster(true);
    try {
      const res = await saveCustomMasterSchools(masterPreview.rows, masterImportMode);
      setMasterPreview(null);
      onMasterSchoolsSynced(
        `Database Satuan Pendidikan disinkronkan dari Google Sheets ke cloud (${formatNumber(res.total)} satuan pendidikan aktif).`
      );
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan Database Satuan Pendidikan ke database cloud.'
      );
    } finally {
      setApplyingMaster(false);
    }
  };

  const handleConfirmPush = async () => {
    if (!meta || !accessToken) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setPushing(true);
    try {
      // Muat data siswa individu & kontak operator privat dari cloud agar Google Sheets terisi lengkap
      const needsHydrate = schools.some(
        (s) => s.siswa.length === 0 && (s.studentChunkCount ?? 0) > 0
      );
      const [studentMap, privateOperators] = await Promise.all([
        needsHydrate ? loadAllStudentsForAdmin(schools) : Promise.resolve(null),
        loadAllPrivateOperatorsForAdmin(),
      ]);
      const schoolsToPush = schools.map((s) => {
        const priv = privateOperators[s.npsn];
        return {
          ...s,
          identitas: {
            ...s.identitas,
            namaOperator: priv?.namaOperator || s.identitas.namaOperator,
            noWaOperator: priv?.waOperator || s.identitas.noWaOperator,
          },
          siswa: s.siswa.length > 0 ? s.siswa : studentMap?.get(s.npsn) || [],
        };
      });

      const res = await pushPortalDataToSpreadsheet(
        meta.spreadsheetId,
        meta,
        schoolsToPush,
        masterSchools,
        accessToken
      );
      setConfirmPushOpen(false);
      setSuccessMsg(
        `Berhasil menulis ${formatNumber(res.schoolsCount)} sekolah (${formatNumber(
          res.siswaCount
        )} siswa) ke ${res.tabsWritten} tab pada "${meta.title}".`
      );
      // Segarkan metadata tab jika ada tab baru dibuat
      const refreshed = await fetchPortalSpreadsheetMeta(meta.spreadsheetId, accessToken);
      setMeta(refreshed);
    } catch (err) {
      if (err instanceof PortalSheetsAuthError) {
        clearSheetsAccessToken();
        setAccessToken(null);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menulis data ke Google Sheets.');
    } finally {
      setPushing(false);
    }
  };

  const mappingFields: { key: keyof PortalSheetTabMapping; label: string; hint: string }[] = [
    { key: 'identitas', label: 'Tab Identitas Sekolah', hint: 'NPSN, Nama Sekolah, Kab/Kota, Kepsek...' },
    { key: 'rekapSiswa', label: 'Tab Rekap Siswa (Opsional)', hint: 'NPSN, Total Siswa, L, P, PIP, KIP, Belum...' },
    { key: 'siswa', label: 'Tab Data Siswa (Individu / Rekap)', hint: 'NPSN, NISN, Nama Siswa, Kelas, PIP/KIP...' },
    { key: 'gedung', label: 'Tab Gedung & Ruang', hint: 'NPSN, Jenis Ruang, Baik, Rusak...' },
    { key: 'peralatan', label: 'Tab Peralatan', hint: 'NPSN, Nama Peralatan, Kondisi...' },
    { key: 'usulan', label: 'Tab Usulan Kebutuhan', hint: 'NPSN, Nama Barang, Butuh, Tersedia...' },
    { key: 'ekskul', label: 'Tab Ekstrakurikuler', hint: 'NPSN, Nama Ekskul, Sarpras, Tindak Lanjut...' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#1F4E78] text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="w-5 h-5 text-emerald-300 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-base font-bold truncate">
                Sinkronisasi Google Sheets (Google Drive)
              </h3>
              <p className="text-xs text-blue-100/90 truncate">
                Tarik database yang sudah terisi di Google Sheets atau kirim pembaruan dari portal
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Pemilih Sumber Data: Google Sheets vs Upload File CSV / Excel */}
          <div className="flex flex-wrap items-center gap-2 bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setSourceMode('sheets');
                setErrorMsg(null);
                setSuccessMsg(null);
                setPullPreview(null);
              }}
              className={`flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                sourceMode === 'sheets'
                  ? 'bg-[#1F4E78] text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              Sinkronisasi Google Sheets (Link Drive)
            </button>
            <button
              type="button"
              onClick={() => {
                setSourceMode('file');
                setErrorMsg(null);
                setSuccessMsg(null);
                setPullPreview(null);
                setPullMode('merge');
              }}
              className={`flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                sourceMode === 'file'
                  ? 'bg-[#1F4E78] text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Upload File CSV / Excel (.csv, .xlsx)
            </button>
          </div>

          {sourceMode === 'sheets' ? (
            <>
              {/* Langkah 1: Autentikasi Google */}
              <div className="bg-[#F4F7FA] border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#1F4E78]">
                    1. Koneksi Akun Google Sheets
                  </p>
                  {accessToken && user ? (
                    <p className="text-xs text-emerald-800 mt-0.5 truncate">
                      Terhubung sebagai <strong>{user.email || user.displayName}</strong>
                    </p>
                  ) : (
                    <p className="text-xs text-slate-600 mt-0.5">
                      Masuk dengan akun Google pemilik/editor file Google Sheets Anda untuk membaca atau menyinkronkan data.
                    </p>
                  )}
                </div>

                <div className="shrink-0">
                  {!accessToken ? (
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={() => void handleGoogleConnect()}
                      className="inline-flex items-center gap-2.5 px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg shadow-xs text-xs font-semibold text-slate-800 transition-colors disabled:opacity-60 whitespace-nowrap"
                    >
                      {authLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#0D6EFD]" />
                      ) : (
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
                      )}
                      <span>Sign in with Google</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleDisconnect()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg whitespace-nowrap"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Putuskan Akun
                    </button>
                  )}
                </div>
              </div>

              {/* Langkah 2: Tempel Link / ID Google Sheets */}
              <form onSubmit={handleLoadSpreadsheet} className="space-y-2">
                <label className="block text-xs font-bold text-[#1F4E78]">
                  2. Tautan (URL) atau ID File Google Sheets di Drive Anda
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={sheetUrlInput}
                      onChange={(e) => setSheetUrlInput(e.target.value)}
                      placeholder="https://docs.google.com/spreadsheets/d/1ABC.../edit"
                      className="w-full pl-9 pr-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loadingMeta || !accessToken}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] disabled:opacity-50 rounded-lg whitespace-nowrap"
                  >
                    {loadingMeta ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Muat Tab Sheet
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Buka file Google Sheets Anda di Google Drive, salin alamat URL di browser, lalu tempel di kolom atas.
                </p>
              </form>
            </>
          ) : (
            <div className="bg-[#F4F7FA] border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[#1F4E78]">
                    Upload File CSV / Excel Multi-Sekolah (seperti DB_SISWA_INDIVIDU.csv atau Master .xlsx)
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Mendukung kolom <strong>Timestamp_Input, NPSN, Jenjang, NISN, Nama_Siswa, Tanggal_Lahir, Jenis_Kelamin, Kelas, Status_Keluarga, Status_Bantuan_PIP_KIP_Tidak, Asal_Sekolah</strong>. Saat menggunakan mode <strong>Gabungkan per NPSN</strong>, data Identitas/Gedung/Peralatan/Usulan/Ekskul yang sudah ada di cloud tetap dipertahankan aman.
                  </p>
                </div>
                <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-lg cursor-pointer whitespace-nowrap shrink-0">
                  {parsingFile ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>{parsingFile ? 'Menganalisis File...' : 'Pilih File CSV / Excel'}</span>
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    disabled={parsingFile || applyingPull}
                    onChange={(e) => void handleLocalFileChange(e)}
                    className="hidden"
                  />
                </label>
              </div>

              {uploadedFileName && (
                <p className="text-[11px] font-mono text-slate-600">
                  File terpilih: <strong>{uploadedFileName}</strong>
                </p>
              )}

              <div className="flex flex-wrap items-center gap-4 text-xs pt-2 border-t border-slate-200">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="filePullMode"
                    checked={pullMode === 'merge' && !onlyOperatorContacts}
                    onChange={() => {
                      setPullMode('merge');
                      setOnlyOperatorContacts(false);
                    }}
                    className="accent-[#0D6EFD]"
                  />
                  <span>
                    <strong>Gabungkan per NPSN</strong> (aman: hanya memperbarui bagian yang ada di file)
                  </span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="filePullMode"
                    checked={onlyOperatorContacts}
                    onChange={() => {
                      setPullMode('merge');
                      setOnlyOperatorContacts(true);
                    }}
                    className="accent-emerald-600"
                  />
                  <span className="text-emerald-900">
                    <strong>Hanya Nama &amp; No. WA Operator</strong> (tidak mengubah identitas, siswa, gedung, atau tanggal pembaruan)
                  </span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="filePullMode"
                    checked={pullMode === 'replace' && !onlyOperatorContacts}
                    onChange={() => {
                      setPullMode('replace');
                      setOnlyOperatorContacts(false);
                    }}
                    className="accent-[#0D6EFD]"
                  />
                  <span>
                    <strong>Timpa Seluruh Database</strong> (hapus sekolah lain yang tidak ada di file)
                  </span>
                </label>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Preview untuk Mode Upload File CSV / Excel */}
          {sourceMode === 'file' && pullPreview && pullPreview.records.length > 0 && (
            <div className="border border-emerald-200 bg-emerald-50/70 rounded-xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-emerald-950">
                  <p className="font-bold">
                    {onlyOperatorContacts
                      ? `Mode Hanya Kontak Operator: ${formatNumber(
                          pullPreview.records.filter((r) => Boolean(r.identitas.namaOperator?.trim())).length
                        )} Nama Operator · ${formatNumber(
                          pullPreview.records.filter((r) => Boolean(r.identitas.noWaOperator?.trim())).length
                        )} No. WA Terbaca (dari ${formatNumber(pullPreview.summary.schools)} sekolah)`
                      : `Siap Diunggah ke Database Cloud: ${formatNumber(pullPreview.summary.schools)} Satuan Pendidikan Terbaca`}
                  </p>
                  <p className="font-mono tabular-nums text-[11px] text-emerald-800 mt-0.5">
                    {onlyOperatorContacts ? (
                      'Hanya kolom Nama Operator & No. WA pada sekolah yang sudah ada di Neon yang akan diperbarui.'
                    ) : (
                      <>
                        Total Siswa: {formatNumber(pullPreview.summary.siswa)}
                        {pullPreview.summary.siswaIndividuRows > 0
                          ? ` (${formatNumber(pullPreview.summary.siswaIndividuRows)} individu bersih)`
                          : ''}{' '}
                        · Gedung terisi: {formatNumber(pullPreview.summary.gedung)} · Peralatan:{' '}
                        {formatNumber(pullPreview.summary.peralatan)} · Usulan:{' '}
                        {formatNumber(pullPreview.summary.usulan)} · Ekskul:{' '}
                        {formatNumber(pullPreview.summary.ekskul)}
                      </>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={applyingPull}
                  onClick={() => void handleApplyPull()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
                >
                  {applyingPull ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  {applyingPull
                    ? applyProgress || 'Menyimpan ke Cloud...'
                    : onlyOperatorContacts
                      ? 'Perbarui Nama & No. WA Operator'
                      : 'Simpan ke Database Cloud'}
                </button>
              </div>

              {pullPreview.diagnostics.length > 0 && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 space-y-1">
                  {pullPreview.diagnostics.map((d, idx) => (
                    <p key={idx}>{d}</p>
                  ))}
                </div>
              )}

              <NpsnAuditPanel
                audit={pullPreview.npsnAudit}
                totalValidSchools={pullPreview.summary.schools}
              />

              <div className="bg-white border border-emerald-200 rounded-lg max-h-56 overflow-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 bg-[#1F4E78] text-white z-10">
                    <tr>
                      <th className="py-1.5 px-2.5 text-left">NPSN</th>
                      <th className="py-1.5 px-2.5 text-left">Nama Sekolah</th>
                      {onlyOperatorContacts ? (
                        <>
                          <th className="py-1.5 px-2.5 text-left">Nama Operator</th>
                          <th className="py-1.5 px-2.5 text-left">No. WA Operator</th>
                        </>
                      ) : (
                        <>
                          <th className="py-1.5 px-2.5 text-left">Jenjang</th>
                          <th className="py-1.5 px-2.5 text-left">Kabupaten / Kota</th>
                          <th className="py-1.5 px-2.5 text-right">Siswa</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pullPreview.records.slice(0, 50).map((r) => (
                      <tr key={r.npsn}>
                        <td className="py-1.5 px-2.5 font-mono text-[#1F4E78]">{r.npsn}</td>
                        <td className="py-1.5 px-2.5 font-medium">{r.identitas.namaSekolah}</td>
                        {onlyOperatorContacts ? (
                          <>
                            <td className="py-1.5 px-2.5 text-slate-700">
                              {r.identitas.namaOperator || '-'}
                            </td>
                            <td className="py-1.5 px-2.5 font-mono text-emerald-700">
                              {r.identitas.noWaOperator || '-'}
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="py-1.5 px-2.5">{r.identitas.jenjang}</td>
                            <td className="py-1.5 px-2.5">{r.identitas.kabupatenKota}</td>
                            <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                              {formatNumber(r.rekapSiswa.totalSiswa)}
                            </td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Langkah 3: Operasi Sinkronisasi (Tampil setelah Spreadsheet dimuat) */}
          {sourceMode === 'sheets' && meta && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#1F4E78]">{meta.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {meta.sheets.length} tab tersedia: {meta.sheets.map((s) => s.title).join(', ')}
                  </p>
                </div>
                <div className="flex items-center gap-1 bg-white border border-slate-200 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('pull');
                      setConfirmPushOpen(false);
                    }}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
                      activeTab === 'pull'
                        ? 'bg-[#0D6EFD] text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Tarik Data Laporan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('master');
                      setConfirmPushOpen(false);
                    }}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
                      activeTab === 'master'
                        ? 'bg-[#0D6EFD] text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Tarik Satuan Pendidikan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('push');
                      setConfirmPushOpen(false);
                    }}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
                      activeTab === 'push'
                        ? 'bg-[#1F4E78] text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Kirim ke Sheets
                  </button>
                </div>
              </div>

              {/* TAB A: TARIK DATA LAPORAN DARI GOOGLE SHEETS */}
              {activeTab === 'pull' && (
                <div className="p-4 space-y-4">
                  <p className="text-xs text-slate-600">
                    Pilih tab Google Sheets yang ingin ditarik (sistem otomatis mendeteksi nama tab & mencocokkan data berdasarkan <strong>NPSN</strong>). Biarkan <em>— Lewati —</em> untuk tab yang tidak ada.
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {mappingFields.map((f) => (
                      <div key={f.key}>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {f.label}
                        </label>
                        <select
                          value={mapping[f.key]}
                          onChange={(e) =>
                            setMapping((prev) => ({ ...prev, [f.key]: e.target.value }))
                          }
                          className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
                        >
                          <option value="">— Lewati Tab Ini —</option>
                          {meta.sheets.map((s) => (
                            <option key={s.sheetId} value={s.title}>
                              {s.title}
                            </option>
                          ))}
                        </select>
                        <p className="text-[11px] text-slate-400 mt-0.5">{f.hint}</p>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="sheetsPullMode"
                          checked={pullMode === 'merge' && !onlyOperatorContacts}
                          onChange={() => {
                            setPullMode('merge');
                            setOnlyOperatorContacts(false);
                          }}
                          className="accent-[#0D6EFD]"
                        />
                        <span>
                          <strong>Gabungkan per NPSN</strong> (pertahankan sekolah lain)
                        </span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="sheetsPullMode"
                          checked={onlyOperatorContacts}
                          onChange={() => {
                            setPullMode('merge');
                            setOnlyOperatorContacts(true);
                          }}
                          className="accent-emerald-600"
                        />
                        <span className="text-emerald-900">
                          <strong>Hanya Nama &amp; No. WA Operator</strong>
                        </span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="sheetsPullMode"
                          checked={pullMode === 'replace' && !onlyOperatorContacts}
                          onChange={() => {
                            setPullMode('replace');
                            setOnlyOperatorContacts(false);
                          }}
                          className="accent-[#0D6EFD]"
                        />
                        <span>
                          <strong>Timpa Data Aplikasi</strong> (samakan persis dengan Sheet)
                        </span>
                      </label>
                    </div>

                    <button
                      type="button"
                      disabled={pulling}
                      onClick={() => void handlePreviewPull()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] disabled:opacity-60 rounded-lg whitespace-nowrap"
                    >
                      {pulling ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ArrowDownToLine className="w-3.5 h-3.5" />
                      )}
                      {pulling ? 'Membaca Data...' : 'Baca & Preview dari Sheets'}
                    </button>
                  </div>

                  {pullPreview && pullPreview.records.length > 0 && (
                    <div className="border border-emerald-200 bg-emerald-50/70 rounded-xl p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="text-xs text-emerald-950">
                          <p className="font-bold">
                            Siap Diterapkan: {formatNumber(pullPreview.summary.schools)} Satuan Pendidikan Terbaca
                          </p>
                          <p className="font-mono tabular-nums text-[11px] text-emerald-800 mt-0.5">
                            Total Siswa: {formatNumber(pullPreview.summary.siswa)}
                            {pullPreview.summary.siswaIndividuRows > 0
                              ? ` (${formatNumber(pullPreview.summary.siswaIndividuRows)} individu)`
                              : ''}{' '}
                            · Gedung terisi: {formatNumber(pullPreview.summary.gedung)} · Peralatan:{' '}
                            {formatNumber(pullPreview.summary.peralatan)} · Usulan:{' '}
                            {formatNumber(pullPreview.summary.usulan)} · Ekskul:{' '}
                            {formatNumber(pullPreview.summary.ekskul)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={applyingPull}
                          onClick={() => void handleApplyPull()}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
                        >
                          {applyingPull ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                          {applyingPull ? applyProgress || 'Menyimpan ke Cloud...' : 'Terapkan ke Database Cloud'}
                        </button>
                      </div>

                      {pullPreview.diagnostics.length > 0 && (
                        <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 space-y-1">
                          {pullPreview.diagnostics.map((d, idx) => (
                            <p key={idx}>{d}</p>
                          ))}
                        </div>
                      )}

                      <NpsnAuditPanel
                        audit={pullPreview.npsnAudit}
                        totalValidSchools={pullPreview.summary.schools}
                      />

                      <div className="bg-white border border-emerald-200 rounded-lg max-h-44 overflow-auto">
                        <table className="w-full text-xs border-collapse">
                          <thead className="sticky top-0 bg-[#1F4E78] text-white z-10">
                            <tr>
                              <th className="py-1.5 px-2.5 text-left">NPSN</th>
                              <th className="py-1.5 px-2.5 text-left">Nama Sekolah</th>
                              <th className="py-1.5 px-2.5 text-left">Satuan Pendidikan</th>
                              <th className="py-1.5 px-2.5 text-left">Kabupaten / Kota</th>
                              <th className="py-1.5 px-2.5 text-right">Siswa</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {pullPreview.records.slice(0, 30).map((r) => (
                              <tr key={r.npsn}>
                                <td className="py-1.5 px-2.5 font-mono text-[#1F4E78]">{r.npsn}</td>
                                <td className="py-1.5 px-2.5 font-medium">{r.identitas.namaSekolah}</td>
                                <td className="py-1.5 px-2.5">{r.identitas.jenjang}</td>
                                <td className="py-1.5 px-2.5">{r.identitas.kabupatenKota}</td>
                                <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                                  {formatNumber(r.rekapSiswa.totalSiswa)}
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

              {/* TAB B: TARIK DATABASE SATUAN PENDIDIKAN */}
              {activeTab === 'master' && (
                <div className="p-4 space-y-4">
                  <p className="text-xs text-slate-600">
                    Pilih tab Google Sheets yang berisi daftar referensi seluruh satuan pendidikan (berisi kolom <strong>NPSN</strong>, Nama Sekolah, Satuan Pendidikan, dan Kabupaten/Kota).
                  </p>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
                    <div className="flex-1">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Pilih Tab Daftar Satuan Pendidikan
                      </label>
                      <select
                        value={masterTabTitle}
                        onChange={(e) => setMasterTabTitle(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
                      >
                        {meta.sheets.map((s) => (
                          <option key={s.sheetId} value={s.title}>
                            {s.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <select
                      value={masterImportMode}
                      onChange={(e) => setMasterImportMode(e.target.value as 'replace' | 'merge')}
                      className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg outline-none"
                    >
                      <option value="replace">Timpa Daftar Satuan Pendidikan</option>
                      <option value="merge">Gabungkan per NPSN</option>
                    </select>
                    <button
                      type="button"
                      disabled={pullingMaster || !masterTabTitle}
                      onClick={() => void handlePreviewMaster()}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] disabled:opacity-60 rounded-lg whitespace-nowrap"
                    >
                      {pullingMaster ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Database className="w-3.5 h-3.5" />
                      )}
                      Baca Tab
                    </button>
                  </div>

                  {masterPreview && masterPreview.rows.length > 0 && (
                    <div className="border border-emerald-200 bg-emerald-50/70 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-emerald-950">
                        <p className="font-bold">
                          Terbaca {formatNumber(masterPreview.rows.length)} Satuan Pendidikan (NPSN valid)
                        </p>
                        <p className="text-[11px] text-emerald-800 font-mono mt-0.5">
                          SMA {formatNumber(masterPreview.rows.filter((r) => r.jenjang === 'SMA').length)} · SMK{' '}
                          {formatNumber(masterPreview.rows.filter((r) => r.jenjang === 'SMK').length)} · SLB{' '}
                          {formatNumber(masterPreview.rows.filter((r) => r.jenjang === 'SLB').length)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={applyingMaster}
                        onClick={() => void handleApplyMaster()}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
                      >
                        {applyingMaster ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        {applyingMaster ? 'Menyimpan ke Cloud...' : 'Terapkan sebagai Database Satuan Pendidikan'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* TAB C: KIRIM / SINKRONKAN DATA PORTAL -> GOOGLE SHEETS */}
              {activeTab === 'push' && (
                <div className="p-4 space-y-4">
                  <div className="text-xs text-slate-700 space-y-1.5">
                    <p>
                      Fitur ini akan menyinkronkan seluruh data laporan di aplikasi saat ini (
                      <strong>{formatNumber(schools.length)} sekolah melapor</strong>) ke file Google Sheets{' '}
                      <strong>&ldquo;{meta.title}&rdquo;</strong> pada 7 tab standar:
                    </p>
                    <p className="font-mono text-[11px] text-[#1F4E78] bg-slate-100 rounded-lg p-2.5">
                      {PORTAL_EXPORT_TAB_NAMES.join(' · ')}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Tab yang belum ada akan dibuat otomatis; setiap tab juga menyertakan stempel waktu (WITA) kapan data diinput atau diperbarui oleh operator.
                    </p>
                  </div>

                  {!confirmPushOpen ? (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setConfirmPushOpen(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#163A59] rounded-lg"
                      >
                        <ArrowUpFromLine className="w-3.5 h-3.5" />
                        Kirim Data ke Google Sheets...
                      </button>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-3">
                      <div className="flex items-start gap-2.5 text-xs text-amber-950">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold">Konfirmasi Penulisan ke Google Sheets</p>
                          <p className="mt-1 leading-relaxed">
                            Anda akan memperbarui dan menimpa isi pada{' '}
                            <strong>{PORTAL_EXPORT_TAB_NAMES.length} tab</strong> di spreadsheet{' '}
                            <strong>&ldquo;{meta.title}&rdquo;</strong> dengan data{' '}
                            <strong>{formatNumber(schools.length)} sekolah</strong> (
                            {formatNumber(schools.reduce((a, s) => a + s.siswa.length, 0))} siswa).
                            Apakah Anda yakin ingin melanjutkan?
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={pushing}
                          onClick={() => setConfirmPushOpen(false)}
                          className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={pushing}
                          onClick={() => void handleConfirmPush()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 disabled:opacity-60 rounded-lg"
                        >
                          {pushing ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          {pushing ? 'Menulis ke Google Sheets...' : 'Ya, Konfirmasi & Tulis ke Google Sheets'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
