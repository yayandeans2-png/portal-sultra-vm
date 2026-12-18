import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  Jenjang,
  JENJANG_LIST,
  NormalizedMasterSchool,
  PortalSchoolRecord,
} from '../../types/portal';
import {
  exportRowsToExcel,
  listOperatorAuthStatuses,
  OperatorAuthStatusRecord,
  resetOperatorAccountPasswordByAdmin,
  setAdminPinDirect,
  updateAdminPin,
} from '../../services/portalDataService';
import { BOOTSTRAPPED_ADMIN_EMAIL, isVerifiedAdminGoogleUser } from '../../firebase';
import { formatNumber } from '../../utils/exportUtils';

interface AdminPasswordModalProps {
  open: boolean;
  schools: PortalSchoolRecord[];
  masterSchools: NormalizedMasterSchool[];
  authUser: User | null;
  onSignInGoogle: () => Promise<User | null>;
  onClose: () => void;
  onPasswordChanged: (message: string) => Promise<void>;
}

type AccountPassStatus = 'default' | 'custom_operator' | 'reset_admin';

interface OperatorAccountRow {
  npsn: string;
  namaSekolah: string;
  jenjang: Jenjang;
  kabupatenKota: string;
  hasInputData: boolean;
  status: AccountPassStatus;
  updatedAt: string | null;
}

export function AdminPasswordModal({
  open,
  schools,
  masterSchools,
  authUser,
  onSignInGoogle,
  onClose,
  onPasswordChanged,
}: AdminPasswordModalProps) {
  const [activeTab, setActiveTab] = useState<'operator' | 'admin'>('operator');

  // Status akun operator dari Firestore (/portalOperatorAuth)
  const [authStatusMap, setAuthStatusMap] = useState<Map<string, OperatorAuthStatusRecord>>(
    () => new Map()
  );
  const [loadingStatuses, setLoadingStatuses] = useState(false);

  // Filter & seleksi Tab 1
  const [search, setSearch] = useState('');
  const [filterJenjang, setFilterJenjang] = useState<'Semua' | Jenjang>('Semua');
  const [filterStatus, setFilterStatus] = useState<'Semua' | AccountPassStatus>('Semua');
  const [showAllRows, setShowAllRows] = useState(false);

  const [selectedAccount, setSelectedAccount] = useState<OperatorAccountRow | null>(null);
  const [manualNpsn, setManualNpsn] = useState('');
  const [newOperatorPass, setNewOperatorPass] = useState('');
  const [lastIssuedPass, setLastIssuedPass] = useState<{ npsn: string; password: string } | null>(
    null
  );
  const [copiedNpsn, setCopiedNpsn] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [opFeedback, setOpFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Tab 2: Ganti Sandi / PIN Admin
  const [oldAdminPin, setOldAdminPin] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [confirmAdminPin, setConfirmAdminPin] = useState('');
  const [adminFeedback, setAdminFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const isVerifiedAdminGoogle = isVerifiedAdminGoogleUser(authUser);

  const loadStatusesFromCloud = async () => {
    if (!isVerifiedAdminGoogle) return;
    setLoadingStatuses(true);
    try {
      const map = await listOperatorAuthStatuses();
      setAuthStatusMap(map);
    } finally {
      setLoadingStatuses(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    if (isVerifiedAdminGoogle) {
      void loadStatusesFromCloud();
    }
  }, [open, isVerifiedAdminGoogle]);

  // Gabungkan semua sekolah dari Database Satuan Pendidikan + sekolah yang sudah input
  const allAccounts = useMemo<OperatorAccountRow[]>(() => {
    const reportedMap = new Map<string, PortalSchoolRecord>();
    for (const s of schools) {
      reportedMap.set(s.npsn, s);
    }

    const merged = new Map<string, OperatorAccountRow>();

    for (const m of masterSchools) {
      const rep = reportedMap.get(m.npsn);
      const authRec = authStatusMap.get(m.npsn);
      let status: AccountPassStatus = 'default';
      if (authRec) {
        if (authRec.resetByAdmin) {
          status = 'reset_admin';
        } else if (authRec.isCustomPassword) {
          status = 'custom_operator';
        }
      } else if (rep?.passwordEnabled) {
        status = 'custom_operator';
      }

      merged.set(m.npsn, {
        npsn: m.npsn,
        namaSekolah: rep?.identitas.namaSekolah || m.namaSekolah,
        jenjang: rep?.identitas.jenjang || m.jenjang,
        kabupatenKota: rep?.identitas.kabupatenKota || m.kabupatenKota,
        hasInputData: Boolean(rep),
        status,
        updatedAt: authRec?.updatedAt || null,
      });
    }

    for (const s of schools) {
      if (merged.has(s.npsn)) continue;
      const authRec = authStatusMap.get(s.npsn);
      let status: AccountPassStatus = 'default';
      if (authRec) {
        if (authRec.resetByAdmin) status = 'reset_admin';
        else if (authRec.isCustomPassword) status = 'custom_operator';
      } else if (s.passwordEnabled) {
        status = 'custom_operator';
      }
      merged.set(s.npsn, {
        npsn: s.npsn,
        namaSekolah: s.identitas.namaSekolah,
        jenjang: s.identitas.jenjang,
        kabupatenKota: s.identitas.kabupatenKota,
        hasInputData: true,
        status,
        updatedAt: authRec?.updatedAt || null,
      });
    }

    for (const [npsn, authRec] of authStatusMap.entries()) {
      if (merged.has(npsn)) continue;
      merged.set(npsn, {
        npsn,
        namaSekolah: `Sekolah Baru (NPSN ${npsn})`,
        jenjang: 'SMA',
        kabupatenKota: 'Belum Diisi',
        hasInputData: false,
        status: authRec.resetByAdmin
          ? 'reset_admin'
          : authRec.isCustomPassword
            ? 'custom_operator'
            : 'default',
        updatedAt: authRec.updatedAt || null,
      });
    }

    return Array.from(merged.values()).sort(
      (a, b) =>
        a.kabupatenKota.localeCompare(b.kabupatenKota, 'id') ||
        a.jenjang.localeCompare(b.jenjang, 'id') ||
        a.namaSekolah.localeCompare(b.namaSekolah, 'id')
    );
  }, [masterSchools, schools, authStatusMap]);

  const counts = useMemo(() => {
    let defaultCount = 0;
    let customCount = 0;
    let resetAdminCount = 0;
    for (const acc of allAccounts) {
      if (acc.status === 'default') defaultCount += 1;
      else if (acc.status === 'custom_operator') customCount += 1;
      else resetAdminCount += 1;
    }
    return {
      total: allAccounts.length,
      defaultCount,
      customCount,
      resetAdminCount,
    };
  }, [allAccounts]);

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allAccounts.filter((acc) => {
      if (filterJenjang !== 'Semua' && acc.jenjang !== filterJenjang) return false;
      if (filterStatus !== 'Semua' && acc.status !== filterStatus) return false;
      if (!q) return true;
      return (
        acc.npsn.includes(q) ||
        acc.namaSekolah.toLowerCase().includes(q) ||
        acc.kabupatenKota.toLowerCase().includes(q)
      );
    });
  }, [allAccounts, search, filterJenjang, filterStatus]);

  if (!open) return null;

  const ensureGoogleAdmin = async (): Promise<boolean> => {
    if (isVerifiedAdminGoogle) return true;
    try {
      const u = await onSignInGoogle();
      if (isVerifiedAdminGoogleUser(u)) {
        const map = await listOperatorAuthStatuses();
        setAuthStatusMap(map);
        return true;
      }
      setOpFeedback({
        type: 'error',
        text: u?.email
          ? `Akun Google ${u.email} bukan akun Admin Dinas. Silakan pilih akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) untuk mereset sandi operator.`
          : `Silakan masuk dengan akun Google Admin (${BOOTSTRAPPED_ADMIN_EMAIL}) terlebih dahulu untuk mereset sandi operator di database cloud.`,
      });
      return false;
    } catch {
      setOpFeedback({
        type: 'error',
        text: 'Gagal menghubungkan akun Google Admin. Silakan coba lagi.',
      });
      return false;
    }
  };

  const handleResetOperator = async (mode: 'reset_default' | 'set_custom', targetOverride?: string) => {
    setOpFeedback(null);
    const targetNpsn = (targetOverride || selectedAccount?.npsn || manualNpsn).replace(/\D/g, '');
    if (!/^[0-9]{8}$/.test(targetNpsn)) {
      setOpFeedback({
        type: 'error',
        text: 'Pilih sekolah dari daftar atau ketik 8 digit NPSN yang valid.',
      });
      return;
    }

    if (mode === 'set_custom' && newOperatorPass.trim().length < 4) {
      setOpFeedback({
        type: 'error',
        text: 'Password sementara baru minimal 4 karakter.',
      });
      return;
    }

    setResetBusy(true);
    try {
      if (!(await ensureGoogleAdmin())) return;
      const customVal = mode === 'set_custom' ? newOperatorPass.trim() : undefined;
      const res = await resetOperatorAccountPasswordByAdmin(targetNpsn, customVal);
      if (!res.ok) {
        setOpFeedback({ type: 'error', text: res.message });
        return;
      }

      const issuedPassword = res.passwordInfo || (mode === 'set_custom' ? customVal || targetNpsn : targetNpsn);
      setLastIssuedPass({ npsn: targetNpsn, password: issuedPassword });
      setNewOperatorPass('');
      setOpFeedback({ type: 'success', text: res.message });

      const updatedMap = await listOperatorAuthStatuses();
      setAuthStatusMap(updatedMap);
      await onPasswordChanged(res.message);

      const refreshedRow = allAccounts.find((a) => a.npsn === targetNpsn);
      if (refreshedRow) {
        setSelectedAccount({
          ...refreshedRow,
          status: mode === 'reset_default' ? 'default' : 'reset_admin',
        });
      }
    } catch (err) {
      setOpFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mereset sandi operator sekolah.',
      });
    } finally {
      setResetBusy(false);
    }
  };

  const handleCopyCredentials = async (npsn: string, namaSekolah: string, passValue: string) => {
    const text = `Akun Portal Pendataan Pendidikan Sultra\nSekolah: ${namaSekolah}\nUsername (NPSN): ${npsn}\nPassword: ${passValue}`;
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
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
      setCopiedNpsn(npsn);
      window.setTimeout(() => {
        setCopiedNpsn((prev) => (prev === npsn ? null : prev));
      }, 2200);
    } else {
      setOpFeedback({
        type: 'success',
        text: `Info Login — Username: ${npsn} | Password: ${passValue}`,
      });
    }
  };

  const handleExportAccountsExcel = () => {
    const headers = [
      'No',
      'Username (NPSN)',
      'Password / Status Sandi',
      'Nama Sekolah',
      'Satuan Pendidikan',
      'Kabupaten / Kota',
      'Status Input Data',
    ];
    const rows = filteredAccounts.map((acc, idx) => [
      idx + 1,
      acc.npsn,
      acc.status === 'default'
        ? acc.npsn
        : acc.status === 'reset_admin'
          ? 'Sandi Sementara (Direset Admin)'
          : 'Sudah Diganti Operator (Bisa Direset ke NPSN)',
      acc.namaSekolah,
      acc.jenjang,
      acc.kabupatenKota,
      acc.hasInputData ? 'Sudah Input' : 'Belum Input',
    ]);
    exportRowsToExcel(
      'Daftar_Akun_Operator_Portal_Pendidikan_Sultra.xlsx',
      'Akun_Operator',
      headers,
      rows
    );
  };

  const handleChangeAdminPinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAdminFeedback(null);
    if (newAdminPin.trim().length < 4) {
      setAdminFeedback({ type: 'error', text: 'Sandi / PIN Admin baru minimal 4 karakter.' });
      return;
    }
    if (newAdminPin.trim() !== confirmAdminPin.trim()) {
      setAdminFeedback({ type: 'error', text: 'Konfirmasi Sandi / PIN Admin baru tidak cocok.' });
      return;
    }

    const res =
      isVerifiedAdminGoogle && !oldAdminPin.trim()
        ? setAdminPinDirect(newAdminPin)
        : updateAdminPin(oldAdminPin, newAdminPin);

    if (!res.ok) {
      setAdminFeedback({ type: 'error', text: res.message });
      return;
    }

    setOldAdminPin('');
    setNewAdminPin('');
    setConfirmAdminPin('');
    setAdminFeedback({ type: 'success', text: res.message });
  };

  const displayedAccounts = showAllRows ? filteredAccounts : filteredAccounts.slice(0, 150);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#1F4E78] text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Users className="w-5 h-5 text-sky-200 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-base font-bold truncate">
                Daftar Akun Operator &amp; Pengelolaan Sandi
              </h3>
              <p className="text-xs text-blue-100/90 truncate">
                Daftar seluruh akun login sekolah (Username = NPSN, Password awal = NPSN) serta reset sandi jika operator lupa
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/80 hover:text-white p-1 rounded-lg"
            aria-label="Tutup modal daftar akun dan sandi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-Tab Bar */}
        <div className="px-5 pt-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab('operator');
                setOpFeedback(null);
              }}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'operator'
                  ? 'border-[#0D6EFD] text-[#1F4E78] bg-white rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Daftar Akun &amp; Sandi Operator ({formatNumber(counts.total)})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('admin');
                setAdminFeedback(null);
              }}
              className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'admin'
                  ? 'border-[#0D6EFD] text-[#1F4E78] bg-white rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Ganti Sandi / PIN Admin
            </button>
          </div>

          {activeTab === 'operator' && (
            <div className="pb-2 flex items-center gap-2">
              {isVerifiedAdminGoogle ? (
                <button
                  type="button"
                  disabled={loadingStatuses}
                  onClick={() => void loadStatusesFromCloud()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-[#1F4E78] bg-white border border-slate-300 hover:bg-slate-100 rounded-lg whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingStatuses ? 'animate-spin' : ''}`} />
                  Muat Status Sandi Cloud
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void ensureGoogleAdmin()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#1F4E78] hover:bg-[#163A59] rounded-lg whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {authUser?.email ? 'Ganti ke Google Admin' : 'Hubungkan Google Admin untuk Reset'}
                </button>
              )}
              <button
                type="button"
                onClick={handleExportAccountsExcel}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Export Excel Akun
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'operator' ? (
            <div className="space-y-4">
              {/* Ringkasan Statistik Akun */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <p className="text-[11px] font-medium text-slate-500">Total Akun Sekolah</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-[#1F4E78] mt-0.5">
                    {formatNumber(counts.total)}
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <p className="text-[11px] font-medium text-slate-500">Password Default (= NPSN)</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                    {formatNumber(counts.defaultCount)}
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <p className="text-[11px] font-medium text-slate-500">Sudah Diganti Operator</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-0.5">
                    {formatNumber(counts.customCount)}
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <p className="text-[11px] font-medium text-slate-500">Sandi Sementara Admin</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-[#0D6EFD] mt-0.5">
                    {formatNumber(counts.resetAdminCount)}
                  </p>
                </div>
              </div>

              {opFeedback && (
                <div
                  className={`p-3.5 rounded-xl border text-xs flex items-start justify-between gap-3 ${
                    opFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {opFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{opFeedback.text}</span>
                  </div>
                  {opFeedback.type === 'success' && lastIssuedPass && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyCredentials(
                          lastIssuedPass.npsn,
                          selectedAccount?.namaSekolah || `NPSN ${lastIssuedPass.npsn}`,
                          lastIssuedPass.password
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-100 rounded-md whitespace-nowrap shrink-0"
                    >
                      {copiedNpsn === lastIssuedPass.npsn ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Disalin
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Salin Info Login
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}

              {/* Panel Aksi Reset Sandi Operator */}
              <div className="bg-[#F4F7FA] border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-[#1F4E78]">
                      Reset Password Operator Sekolah (Lupa Sandi)
                    </h4>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Klik baris sekolah di tabel di bawah atau ketik 8 digit NPSN, lalu klik{' '}
                      <strong>Reset ke Default (= NPSN)</strong> atau setel sandi sementara baru.
                    </p>
                  </div>
                  {selectedAccount && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAccount(null);
                        setManualNpsn('');
                        setNewOperatorPass('');
                      }}
                      className="text-xs font-medium text-slate-500 hover:text-slate-800 self-start sm:self-auto"
                    >
                      Batal Pilih
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Akun Sekolah Target (Username = NPSN)
                    </label>
                    {selectedAccount ? (
                      <div className="px-3 py-2 bg-white border border-[#0D6EFD]/40 rounded-lg text-xs">
                        <div className="font-bold text-slate-900">
                          {selectedAccount.namaSekolah}
                        </div>
                        <div className="text-[11px] text-slate-600 font-mono mt-0.5">
                          Username: <strong>{selectedAccount.npsn}</strong> · {selectedAccount.jenjang} ·{' '}
                          {selectedAccount.kabupatenKota}
                        </div>
                      </div>
                    ) : (
                      <input
                        type="text"
                        inputMode="numeric"
                        value={manualNpsn}
                        onChange={(e) => setManualNpsn(e.target.value.replace(/\D/g, '').slice(0, 8))}
                        onPaste={(e) => {
                          e.preventDefault();
                          const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 8);
                          if (pasted) setManualNpsn(pasted);
                        }}
                        placeholder="Ketik 8 digit NPSN atau pilih sekolah di tabel..."
                        className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:border-[#0D6EFD] outline-none"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Password Sementara Baru (Opsional, jika tidak ingin reset ke NPSN)
                    </label>
                    <input
                      type="text"
                      value={newOperatorPass}
                      onChange={(e) => setNewOperatorPass(e.target.value)}
                      placeholder="Kosongkan untuk reset ke NPSN, atau ketik sandi baru..."
                      className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:border-[#0D6EFD] outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={resetBusy}
                    onClick={() => void handleResetOperator('reset_default')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1F4E78] hover:bg-[#163A59] disabled:opacity-60 rounded-lg whitespace-nowrap"
                  >
                    {resetBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="w-3.5 h-3.5" />
                    )}
                    Reset ke Default (= NPSN)
                  </button>
                  <button
                    type="button"
                    disabled={resetBusy || newOperatorPass.trim().length < 4}
                    onClick={() => void handleResetOperator('set_custom')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] disabled:opacity-50 rounded-lg whitespace-nowrap"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Setel Sandi Sementara Baru
                  </button>
                </div>
              </div>

              {/* Filter & Tabel Daftar Akun Operator */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cari NPSN, nama sekolah, atau kabupaten/kota..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:border-[#0D6EFD] outline-none"
                    />
                  </div>

                  <select
                    value={filterJenjang}
                    onChange={(e) => setFilterJenjang(e.target.value as 'Semua' | Jenjang)}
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
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value as 'Semua' | AccountPassStatus)}
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-[#0D6EFD]"
                  >
                    <option value="Semua">Semua Status Sandi</option>
                    <option value="default">Password Default (= NPSN)</option>
                    <option value="custom_operator">Sudah Diganti Operator</option>
                    <option value="reset_admin">Sandi Sementara Admin</option>
                  </select>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="max-h-72 overflow-y-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead className="sticky top-0 bg-[#1F4E78] text-white z-10">
                        <tr>
                          <th className="py-2 px-3 text-left font-semibold">Username (NPSN)</th>
                          <th className="py-2 px-3 text-left font-semibold">Nama Sekolah &amp; Wilayah</th>
                          <th className="py-2 px-3 text-left font-semibold">Status Input</th>
                          <th className="py-2 px-3 text-left font-semibold">Info Password</th>
                          <th className="py-2 px-3 text-right font-semibold">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {displayedAccounts.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-slate-500">
                              Tidak ada akun sekolah yang cocok dengan filter ini.
                            </td>
                          </tr>
                        ) : (
                          displayedAccounts.map((acc) => {
                            const isSelected = selectedAccount?.npsn === acc.npsn;
                            return (
                              <tr
                                key={acc.npsn}
                                onClick={() => {
                                  setSelectedAccount(acc);
                                  setManualNpsn(acc.npsn);
                                  setOpFeedback(null);
                                }}
                                className={`cursor-pointer transition-colors ${
                                  isSelected ? 'bg-sky-50' : 'hover:bg-slate-50'
                                }`}
                              >
                                <td className="py-2 px-3 font-mono font-semibold text-[#1F4E78] whitespace-nowrap">
                                  {acc.npsn}
                                </td>
                                <td className="py-2 px-3">
                                  <div className="font-medium text-slate-900">
                                    {acc.namaSekolah}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {acc.jenjang} · {acc.kabupatenKota}
                                  </div>
                                </td>
                                <td className="py-2 px-3 whitespace-nowrap">
                                  {acc.hasInputData ? (
                                    <span className="text-[11px] font-semibold text-emerald-700">
                                      Sudah Input
                                    </span>
                                  ) : (
                                    <span className="text-[11px] text-slate-400">Belum Input</span>
                                  )}
                                </td>
                                <td className="py-2 px-3">
                                  {acc.status === 'default' ? (
                                    <div className="text-[11px] font-mono text-emerald-700">
                                      Default: <strong>{acc.npsn}</strong>
                                    </div>
                                  ) : acc.status === 'reset_admin' ? (
                                    <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D6EFD]">
                                      <KeyRound className="w-3 h-3 shrink-0" />
                                      Sandi Sementara (Admin)
                                    </div>
                                  ) : (
                                    <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                                      <Lock className="w-3 h-3 shrink-0" />
                                      Diganti Operator
                                    </div>
                                  )}
                                </td>
                                <td
                                  className="py-2 px-3 text-right whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="inline-flex items-center gap-1">
                                    {acc.status === 'default' ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleCopyCredentials(acc.npsn, acc.namaSekolah, acc.npsn)
                                        }
                                        className="px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 rounded-md"
                                      >
                                        {copiedNpsn === acc.npsn ? 'Disalin' : 'Salin'}
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={resetBusy}
                                        onClick={() => {
                                          setSelectedAccount(acc);
                                          setManualNpsn(acc.npsn);
                                          void handleResetOperator('reset_default', acc.npsn);
                                        }}
                                        className="px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 rounded-md"
                                      >
                                        Reset NPSN
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedAccount(acc);
                                        setManualNpsn(acc.npsn);
                                        setOpFeedback(null);
                                      }}
                                      className="px-2 py-1 text-[11px] font-semibold text-[#0D6EFD] hover:bg-blue-50 rounded-md"
                                    >
                                      {isSelected ? 'Dipilih' : 'Pilih'}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {filteredAccounts.length > 150 && (
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      Menampilkan {formatNumber(displayedAccounts.length)} dari{' '}
                      {formatNumber(filteredAccounts.length)} akun sekolah.
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAllRows((v) => !v)}
                      className="font-semibold text-[#0D6EFD] hover:underline"
                    >
                      {showAllRows ? 'Ringkas (150 baris)' : `Tampilkan Semua (${formatNumber(filteredAccounts.length)})`}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="max-w-lg space-y-4">
              <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-[#1F4E78] flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <strong>Catatan Keamanan Admin:</strong> Akses utama database cloud tetap
                  terlindungi oleh akun <strong>Google Admin</strong> Anda. Form di bawah ini
                  mengubah <strong>Sandi / PIN Admin lokal</strong> untuk membuka Mode Admin di
                  perangkat ini.
                </div>
              </div>

              {adminFeedback && (
                <div
                  className={`p-3.5 rounded-xl border text-xs flex items-start gap-2 ${
                    adminFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  {adminFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{adminFeedback.text}</span>
                </div>
              )}

              <form onSubmit={handleChangeAdminPinSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Sandi / PIN Admin Lama{' '}
                    {isVerifiedAdminGoogle && (
                      <span className="font-normal text-slate-400">
                        (boleh dikosongkan karena Anda sudah login Google Admin)
                      </span>
                    )}
                  </label>
                  <input
                    type="password"
                    required={!isVerifiedAdminGoogle}
                    value={oldAdminPin}
                    onChange={(e) => setOldAdminPin(e.target.value)}
                    placeholder="Masukkan sandi/PIN lama..."
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Sandi / PIN Admin Baru (minimal 4 karakter)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={newAdminPin}
                    onChange={(e) => setNewAdminPin(e.target.value)}
                    placeholder="Masukkan sandi/PIN baru..."
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Konfirmasi Sandi / PIN Admin Baru
                  </label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={confirmAdminPin}
                    onChange={(e) => setConfirmAdminPin(e.target.value)}
                    placeholder="Ulangi sandi/PIN baru..."
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD] outline-none"
                  />
                </div>

                <div className="pt-1">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] rounded-lg shadow-xs"
                  >
                    <KeyRound className="w-4 h-4" />
                    Simpan Sandi / PIN Admin Baru
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
