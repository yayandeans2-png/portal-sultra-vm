import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Building2,
  Clock,
  Database,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  MessageSquare,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { BOOTSTRAPPED_ADMIN_EMAIL, isVerifiedAdminGoogleUser } from '../../firebase';
import { ClientAdminRole } from '../../services/portalApiClient';
import { AnnouncementTicker } from './AnnouncementTicker';
import { NormalizedMasterSchool } from '../../types/portal';
import {
  AdminAuthStatus,
  AnnouncementConfig,
  DataPullModeConfig,
  fetchAdminAuthStatus,
  loginWithAdminPassword,
  MaintenanceConfig,
  OperatorSession,
  setupInitialAdminCredentials,
  verifyOperatorLogin,
} from '../../services/portalDataService';

interface LoginOperatorPageProps {
  masterSchools: NormalizedMasterSchool[];
  maintenance: MaintenanceConfig;
  dataPullMode: DataPullModeConfig;
  announcement: AnnouncementConfig;
  onOperatorLoggedIn: (session: OperatorSession, isDefaultPassword: boolean) => void;
  onAdminLoggedIn: (role?: ClientAdminRole) => void;
  onSignInGoogle: () => Promise<User | null>;
  onNavigateDashboard: () => void;
  onOpenChat: () => void;
}

export function LoginOperatorPage({
  masterSchools,
  maintenance,
  dataPullMode,
  announcement,
  onOperatorLoggedIn,
  onAdminLoggedIn,
  onSignInGoogle,
  onNavigateDashboard,
  onOpenChat,
}: LoginOperatorPageProps) {
  const [mode, setMode] = useState<'operator' | 'admin'>('operator');

  // Form Login Operator
  const [npsnInput, setNpsnInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notRegisteredError, setNotRegisteredError] = useState(false);

  // Form Login Admin / Presentasi
  const [adminPinInput, setAdminPinInput] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminAuthStatus, setAdminAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [loadingAdminStatus, setLoadingAdminStatus] = useState(false);
  const [setupAdminPass, setSetupAdminPass] = useState('');
  const [setupAdminConfirm, setSetupAdminConfirm] = useState('');
  const [setupPresentationPass, setSetupPresentationPass] = useState('');

  useEffect(() => {
    if (mode !== 'admin') return;
    let cancelled = false;
    setLoadingAdminStatus(true);
    void fetchAdminAuthStatus()
      .then((status) => {
        if (!cancelled) setAdminAuthStatus(status);
      })
      .catch(() => {
        // Biarkan form login tetap bisa digunakan
      })
      .finally(() => {
        if (!cancelled) setLoadingAdminStatus(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode]);

  const matchedMaster = useMemo(() => {
    const clean = npsnInput.replace(/\D/g, '');
    if (clean.length !== 8) return null;
    return masterSchools.find((m) => m.npsn === clean) || null;
  }, [npsnInput, masterSchools]);

  const activeOperatorLock = dataPullMode.enabled
    ? ({ kind: 'data_pull', config: dataPullMode } as const)
    : maintenance.enabled
      ? ({ kind: 'maintenance', config: maintenance } as const)
      : null;

  const handleOperatorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (dataPullMode.enabled) {
      setErrorMsg(
        'Portal sedang dalam Mode Penarikan Data oleh Dinas Pendidikan. Pengisian data oleh operator ditutup sementara.'
      );
      return;
    }
    if (maintenance.enabled) {
      setErrorMsg(
        'Sistem sedang dalam mode maintenance. Penginputan oleh operator ditutup sementara oleh Admin Dinas.'
      );
      return;
    }
    setErrorMsg(null);
    setNotRegisteredError(false);
    setLoginBusy(true);
    try {
      const res = await verifyOperatorLogin(npsnInput, passwordInput, masterSchools);
      if (!res.ok || !res.session) {
        setNotRegisteredError(Boolean(res.notRegistered));
        setErrorMsg(res.error || 'Gagal masuk. Periksa kembali NPSN dan password Anda.');
        return;
      }
      onOperatorLoggedIn(res.session, Boolean(res.isDefaultPassword));
    } finally {
      setLoginBusy(false);
    }
  };

  const handleAdminGoogleLogin = async () => {
    setAdminError(null);
    setAdminBusy(true);
    try {
      const signed = await onSignInGoogle();
      if (isVerifiedAdminGoogleUser(signed)) {
        onAdminLoggedIn('admin');
      } else {
        setAdminError(
          `Akun Google yang dipilih bukan akun Admin Dinas (${BOOTSTRAPPED_ADMIN_EMAIL}).`
        );
      }
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'Gagal masuk dengan akun Google Admin.'
      );
    } finally {
      setAdminBusy(false);
    }
  };

  const handleAdminPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    if (!adminPinInput.trim()) {
      setAdminError('Masukkan Sandi Admin atau Sandi Presentasi terlebih dahulu.');
      return;
    }
    setAdminBusy(true);
    try {
      const res = await loginWithAdminPassword(adminPinInput, 'auto');
      if (res.ok && res.role) {
        setAdminPinInput('');
        onAdminLoggedIn(res.role);
      } else {
        if (res.code === 'ADMIN_PASSWORD_NOT_CONFIGURED') {
          const fresh = await fetchAdminAuthStatus().catch(() => null);
          if (fresh) setAdminAuthStatus(fresh);
        }
        setAdminError(res.error || 'Sandi Admin / Presentasi tidak sesuai.');
      }
    } finally {
      setAdminBusy(false);
    }
  };

  const handleInitialAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    const cleanAdmin = setupAdminPass.trim();
    const cleanPres = setupPresentationPass.trim();
    if (cleanAdmin.length < 6) {
      setAdminError('Sandi Admin Penuh minimal 6 karakter.');
      return;
    }
    if (cleanAdmin !== setupAdminConfirm.trim()) {
      setAdminError('Konfirmasi Sandi Admin Penuh tidak cocok.');
      return;
    }
    if (cleanPres && cleanPres.length < 6) {
      setAdminError('Sandi Presentasi minimal 6 karakter (atau kosongkan jika belum diperlukan).');
      return;
    }
    if (cleanPres && cleanPres === cleanAdmin) {
      setAdminError('Sandi Presentasi harus berbeda dengan Sandi Admin Penuh.');
      return;
    }

    setAdminBusy(true);
    try {
      const res = await setupInitialAdminCredentials({
        adminPassword: cleanAdmin,
        presentationPassword: cleanPres || undefined,
      });
      if (res.ok) {
        setSetupAdminPass('');
        setSetupAdminConfirm('');
        setSetupPresentationPass('');
        onAdminLoggedIn('admin');
      } else {
        setAdminError(res.error || 'Gagal menyimpan pengaturan sandi awal.');
      }
    } finally {
      setAdminBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FA] flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl w-full mx-auto space-y-4">
        <AnnouncementTicker config={announcement} />

        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Kolom Kiri: Identitas Instansi & Panduan Login */}
          <div className="lg:col-span-6 bg-[#1F4E78] text-white p-7 sm:p-9 flex flex-col justify-between gap-8">
            <div className="space-y-6">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-[#0D6EFD] flex items-center justify-center shadow-sm shrink-0">
                  <GraduationCap className="w-6 h-6 text-white" />
                </div>
                <div>
                  <p className="text-xs font-medium text-blue-200">
                    Dinas Pendidikan dan Kebudayaan Provinsi Sulawesi Tenggara
                  </p>
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white leading-tight mt-0.5">
                    Portal Pendataan Pendidikan
                  </h1>
                </div>
              </div>

              <p className="text-sm text-blue-100/90 leading-relaxed">
                Sistem pendataan kondisi satuan pendidikan SMA, SMK, dan SLB se-Provinsi
                Sulawesi Tenggara (17 Kabupaten / Kota).
              </p>

              {/* CTA Utama: Kunjungi Dashboard (besar, kontras tinggi & langsung terlihat di atas) */}
              <button
                type="button"
                onClick={onNavigateDashboard}
                className="group w-full flex items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-white hover:bg-sky-50 text-left text-[#1F4E78] shadow-lg hover:shadow-xl ring-2 ring-sky-200/75 hover:-translate-y-0.5 transition-all cursor-pointer"
              >
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#0D6EFD] via-[#1D4ED8] to-[#1E3A8A] text-white flex items-center justify-center shrink-0 shadow-md ring-1 ring-white/25 group-hover:scale-105 transition-transform">
                    <svg
                      viewBox="0 0 36 36"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-8 h-8"
                      aria-hidden="true"
                    >
                      <rect x="4" y="6" width="28" height="24" rx="4" fill="white" fillOpacity="0.14" stroke="white" strokeOpacity="0.35" strokeWidth="1.5" />
                      <rect x="8.5" y="19" width="4" height="7" rx="1.2" fill="#38BDF8" />
                      <rect x="14.5" y="15" width="4" height="11" rx="1.2" fill="#FBBF24" />
                      <rect x="20.5" y="11" width="4" height="15" rx="1.2" fill="#34D399" />
                      <path
                        d="M9 14.5L15 10.5L21 12.5L27.5 8.5"
                        stroke="white"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle cx="27.5" cy="8.5" r="2.2" fill="#FDE047" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <div className="text-base sm:text-lg font-extrabold tracking-tight text-[#1F4E78] leading-tight">
                      Kunjungi Dashboard
                    </div>
                    <div className="text-xs sm:text-[13px] text-slate-600 mt-1 leading-snug">
                      Pantau rekap provinsi &amp; 17 Kab/Kota secara langsung tanpa login
                    </div>
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-sky-100 group-hover:bg-[#0D6EFD] text-[#1F4E78] group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                  <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>

              <div className="border-t border-white/15 pt-5 space-y-3.5 text-xs sm:text-sm text-blue-50/95">
                <div className="flex items-start gap-3">
                  <span className="font-mono font-bold text-sky-300 shrink-0">01.</span>
                  <p>
                    <strong className="text-white">Username &amp; Password Awal:</strong> Gunakan{' '}
                    <span className="font-mono font-semibold text-white">8 digit NPSN</span> sekolah
                    Anda sebagai username sekaligus password awal.
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <span className="font-mono font-bold text-sky-300 shrink-0">02.</span>
                  <p>
                    <strong className="text-white">Identitas Otomatis Terisi:</strong> Untuk
                    sekolah terdaftar, NPSN, Nama Sekolah, Satuan Pendidikan, Status, dan
                    Kabupaten/Kota langsung terbaca otomatis di formulir.
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <span className="font-mono font-bold text-sky-300 shrink-0">03.</span>
                  <p>
                    <strong className="text-white">Keamanan Akun:</strong> Operator dapat mengganti
                    password sendiri setelah masuk. Jika lupa sandi, Admin Dinas dapat meresetnya.
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <span className="font-mono font-bold text-sky-300 shrink-0">04.</span>
                  <p>
                    <strong className="text-white">NPSN Belum Terdaftar? Chat Admin:</strong> Jika
                    NPSN sekolah Anda belum terdaftar di database, hubungi Admin Dinas melalui
                    tombol <strong className="text-white">Chat Admin</strong> dengan menyebutkan
                    NPSN, Nama Sekolah, Satuan Pendidikan (SMA/SMK/SLB), dan Kabupaten/Kota agar
                    segera didaftarkan.
                  </p>
                </div>
              </div>
            </div>

            <div className="border-t border-white/15 pt-5 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-blue-100/90">
                Butuh bantuan akun atau pendaftaran NPSN?
              </span>
              <button
                type="button"
                onClick={onOpenChat}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                Chat Admin
              </button>
            </div>
          </div>

          {/* Kolom Kanan: Form Login Operator / Admin */}
          <div className="lg:col-span-6 p-7 sm:p-9 flex flex-col justify-center">
            {/* Switcher Tab Operator / Admin */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('operator');
                  setErrorMsg(null);
                  setNotRegisteredError(false);
                }}
                className={`py-2.5 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-all whitespace-nowrap ${
                  mode === 'operator'
                    ? 'bg-white text-[#1F4E78] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Login Operator Sekolah
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('admin');
                  setAdminError(null);
                }}
                className={`py-2.5 px-3 text-xs sm:text-sm font-semibold rounded-lg transition-all whitespace-nowrap ${
                  mode === 'admin'
                    ? 'bg-white text-[#1F4E78] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Login Admin Dinas
              </button>
            </div>

            {mode === 'operator' ? (
              activeOperatorLock ? (
                <div className="space-y-5">
                  <div
                    className={`p-5 rounded-2xl border space-y-3.5 ${
                      activeOperatorLock.kind === 'data_pull'
                        ? 'bg-indigo-50 border-indigo-200'
                        : 'bg-amber-50 border-amber-200'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                          activeOperatorLock.kind === 'data_pull'
                            ? 'bg-indigo-500/15 border-indigo-300'
                            : 'bg-amber-500/15 border-amber-300'
                        }`}
                      >
                        {activeOperatorLock.kind === 'data_pull' ? (
                          <Database className="w-5 h-5 text-indigo-800" />
                        ) : (
                          <Wrench className="w-5 h-5 text-amber-800" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div
                          className={`inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide ${
                            activeOperatorLock.kind === 'data_pull'
                              ? 'text-indigo-800'
                              : 'text-amber-800'
                          }`}
                        >
                          <Lock className="w-3 h-3" />
                          <span>
                            {activeOperatorLock.kind === 'data_pull'
                              ? 'Mode Penarikan Data · Pengisian Data Ditutup'
                              : 'Input Operator Ditutup Sementara'}
                          </span>
                        </div>
                        <h2 className="text-lg font-bold text-slate-900 mt-0.5 leading-snug">
                          {activeOperatorLock.config.title}
                        </h2>
                      </div>
                    </div>

                    <p
                      className={`text-xs sm:text-sm leading-relaxed whitespace-pre-line ${
                        activeOperatorLock.kind === 'data_pull'
                          ? 'text-indigo-950'
                          : 'text-amber-950'
                      }`}
                    >
                      {activeOperatorLock.config.message}
                    </p>

                    {activeOperatorLock.config.estimatedUntil && (
                      <div
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg bg-white/80 border text-xs text-slate-700 ${
                          activeOperatorLock.kind === 'data_pull'
                            ? 'border-indigo-200'
                            : 'border-amber-200'
                        }`}
                      >
                        <Clock className="w-4 h-4 text-[#1F4E78] shrink-0" />
                        <span>
                          <strong>Perkiraan Dibuka Kembali:</strong>{' '}
                          {activeOperatorLock.config.estimatedUntil}
                        </span>
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    Seluruh data yang sebelumnya sudah Anda kirim tetap aman tersimpan di database
                    provinsi. Anda masih dapat melihat rekapitulasi secara baca-saja melalui
                    Dashboard Rekap.
                  </p>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onNavigateDashboard}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1F4E78] hover:bg-[#163A59] rounded-xl shadow-xs transition-colors"
                    >
                      <BarChart3 className="w-4 h-4 shrink-0" />
                      Kunjungi Dashboard
                    </button>
                    <button
                      type="button"
                      onClick={onOpenChat}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#1F4E78] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-xl transition-colors"
                    >
                      <MessageSquare className="w-4 h-4 shrink-0" />
                      Chat Admin
                    </button>
                  </div>

                  <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                    Admin Dinas tetap dapat masuk melalui tab{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('admin');
                        setAdminError(null);
                      }}
                      className="font-semibold text-[#1F4E78] hover:underline"
                    >
                      Login Admin Dinas
                    </button>{' '}
                    di atas.
                  </div>
                </div>
              ) : (
                <form onSubmit={(e) => void handleOperatorSubmit(e)} className="space-y-5">
                  {/* Pengumuman Pembaruan Sistem Keamanan */}
                  <div className="p-4 rounded-xl bg-[#F0F6FF] border border-[#B6D4FE] text-xs text-slate-700 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-[#1F4E78] shrink-0 mt-0.5" />
                    <div className="space-y-1.5 min-w-0">
                      <p className="font-bold text-[#1F4E78] text-xs sm:text-[13px]">
                        Pembaruan Sistem Keamanan Portal Pendataan
                      </p>
                      <p className="leading-relaxed text-slate-700">
                        Demi menjaga keamanan dan keakuratan data agar tidak terubah oleh pihak
                        lain, kini setiap satuan pendidikan menggunakan akses login masing-masing.{' '}
                        <strong className="text-slate-900">
                          Seluruh data yang telah Anda input sebelumnya tetap aman tersimpan di
                          sistem.
                        </strong>
                      </p>
                    </div>
                  </div>

                  <div className="pl-6 space-y-1 text-[11px] sm:text-xs text-slate-700">
                    <p className="font-semibold text-[#1F4E78]">Cara Masuk (Login Operator):</p>
                    <ol className="list-decimal list-inside space-y-0.5 leading-relaxed">
                      <li>
                        Masukkan <strong>8 digit NPSN</strong> sekolah Anda.
                      </li>
                      <li>
                        Untuk login pertama kali, masukkan{' '}
                        <strong>Password awal sama dengan NPSN</strong> sekolah Anda.
                      </li>
                      <li>
                        Setelah masuk, segera klik <strong>Ganti Password</strong> demi keamanan
                        akun sekolah Anda.
                      </li>
                    </ol>
                  </div>

                  <p className="pl-6 text-[11px] text-slate-600 leading-relaxed">
                    Jika mengalami kendala atau lupa password, silakan hubungi Admin melalui tombol{' '}
                    <button
                      type="button"
                      onClick={onOpenChat}
                      className="font-semibold text-[#1F4E78] hover:text-[#0D6EFD] underline"
                    >
                      Chat Admin
                    </button>{' '}
                    di pojok kanan bawah.
                  </p>
                </div>

                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                    Masuk Operator Sekolah
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    Masukkan NPSN dan Password sekolah Anda untuk mulai menginput data.
                  </p>
                </div>

                {errorMsg && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="space-y-2 min-w-0">
                      <p className="leading-relaxed">{errorMsg}</p>
                      {notRegisteredError && (
                        <button
                          type="button"
                          onClick={onOpenChat}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1F4E78] hover:bg-[#163A59] text-white text-[11px] font-semibold transition-colors"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Chat Admin untuk Daftar NPSN
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-npsn"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Username (NPSN 8 Digit)
                    </label>
                    <input
                      id="login-npsn"
                      type="text"
                      inputMode="numeric"
                      required
                      autoComplete="username"
                      value={npsnInput}
                      onChange={(e) => {
                        setNpsnInput(e.target.value.replace(/\D/g, '').slice(0, 8));
                        setErrorMsg(null);
                        setNotRegisteredError(false);
                      }}
                      onPaste={(e) => {
                        e.preventDefault();
                        const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 8);
                        if (pasted) {
                          setNpsnInput(pasted);
                          setErrorMsg(null);
                          setNotRegisteredError(false);
                        }
                      }}
                      placeholder="Contoh: 40402615"
                      className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                    />

                    {matchedMaster ? (
                      <div className="mt-2 px-3 py-2 rounded-lg bg-sky-50 border border-sky-200 flex items-start gap-2 text-xs text-[#1F4E78]">
                        <Building2 className="w-4 h-4 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="font-bold truncate">{matchedMaster.namaSekolah}</p>
                          <p className="text-[11px] text-slate-600">
                            {matchedMaster.jenjang} · {matchedMaster.statusSekolah} ·{' '}
                            {matchedMaster.kabupatenKota}
                          </p>
                        </div>
                      </div>
                    ) : (
                      npsnInput.length === 8 && (
                        <div className="mt-2 px-3 py-2.5 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-2 text-xs text-amber-950">
                          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                          <div className="min-w-0 leading-snug space-y-2">
                            <div>
                              <p className="font-semibold">NPSN Belum Terdaftar di Database</p>
                              <p className="text-[11px] text-amber-900 mt-0.5">
                                NPSN <span className="font-mono font-semibold">{npsnInput}</span>{' '}
                                belum ditemukan di daftar satuan pendidikan. Silakan hubungi Admin
                                Dinas melalui Chat Admin dengan menyebutkan NPSN, Nama Sekolah,
                                Satuan Pendidikan (SMA/SMK/SLB), dan Kabupaten/Kota agar
                                didaftarkan terlebih dahulu.
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={onOpenChat}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1F4E78] hover:bg-[#163A59] text-white text-[11px] font-semibold transition-colors"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              Chat Admin untuk Daftar NPSN
                            </button>
                          </div>
                        </div>
                      )
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      PIN / Password
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPass ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={passwordInput}
                        onChange={(e) => {
                          setPasswordInput(e.target.value);
                          setErrorMsg(null);
                          setNotRegisteredError(false);
                        }}
                        placeholder="Masukkan PIN / Password (awal = 8 digit NPSN)"
                        className="w-full pl-3.5 pr-11 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                        aria-label={showPass ? 'Sembunyikan password' : 'Tampilkan password'}
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      Password default pertama kali adalah 8 digit NPSN Anda. Password dapat diganti
                      di halaman input operator.
                    </p>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loginBusy}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#0D6EFD] hover:bg-[#0B5ED7] disabled:opacity-60 rounded-xl shadow-sm transition-colors"
                >
                  {loginBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogIn className="w-4 h-4" />
                  )}
                  {loginBusy ? 'Memverifikasi NPSN...' : 'Masuk ke Formulir Input Sekolah'}
                </button>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">Lupa sandi atau NPSN belum terdaftar?</span>
                  <button
                    type="button"
                    onClick={onOpenChat}
                    className="font-semibold text-[#1F4E78] hover:text-[#0D6EFD] hover:underline whitespace-nowrap"
                  >
                    Chat Admin Dinas
                  </button>
                </div>
              </form>
              )
            ) : (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                    Masuk Admin &amp; Mode Presentasi
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    Masuk tanpa akun Google menggunakan <strong>Sandi Admin Penuh</strong> (kelola
                    data &amp; operator) atau <strong>Sandi Presentasi</strong> (baca saja, aman di
                    laptop pimpinan).
                  </p>
                </div>

                {dataPullMode.enabled && (
                  <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-900 flex items-start gap-2">
                    <Database className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
                    <span>
                      <strong>Mode Penarikan Data sedang aktif.</strong> Pengisian data operator
                      ditutup sementara; Login Admin tetap terbuka penuh.
                    </span>
                  </div>
                )}

                {maintenance.enabled && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                    <Wrench className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      <strong>Mode Maintenance sedang aktif.</strong> Login Admin tetap terbuka
                      untuk mengelola data atau menonaktifkan maintenance.
                    </span>
                  </div>
                )}

                {adminError && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{adminError}</span>
                  </div>
                )}

                {loadingAdminStatus ? (
                  <div className="py-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-[#1F4E78]" />
                    Memeriksa konfigurasi keamanan server...
                  </div>
                ) : adminAuthStatus?.requiresInitialSetup ? (
                  <form onSubmit={(e) => void handleInitialAdminSetup(e)} className="space-y-3">
                    <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-[#1F4E78] leading-relaxed">
                      <strong>Pengaturan Sandi Pertama Kali:</strong> Buat Sandi Admin Penuh dan
                      (opsional) Sandi Presentasi. Sandi akan dienkripsi aman di server.
                    </div>
                    <div>
                      <label
                        htmlFor="setup-admin-pass-page"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Sandi Admin Penuh (Min. 6 Karakter)
                      </label>
                      <input
                        id="setup-admin-pass-page"
                        type={showAdminPass ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={setupAdminPass}
                        onChange={(e) => {
                          setSetupAdminPass(e.target.value);
                          setAdminError(null);
                        }}
                        placeholder="Buat sandi admin penuh..."
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="setup-admin-confirm-page"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Ulangi Sandi Admin Penuh
                      </label>
                      <input
                        id="setup-admin-confirm-page"
                        type={showAdminPass ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={setupAdminConfirm}
                        onChange={(e) => {
                          setSetupAdminConfirm(e.target.value);
                          setAdminError(null);
                        }}
                        placeholder="Ketik ulang sandi admin penuh..."
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="setup-presentation-pass-page"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Sandi Presentasi / Pimpinan — Baca Saja (Opsional)
                      </label>
                      <input
                        id="setup-presentation-pass-page"
                        type={showAdminPass ? 'text' : 'password'}
                        value={setupPresentationPass}
                        onChange={(e) => {
                          setSetupPresentationPass(e.target.value);
                          setAdminError(null);
                        }}
                        placeholder="Buat sandi khusus presentasi (berbeda dari admin)..."
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                      />
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={showAdminPass}
                        onChange={(e) => setShowAdminPass(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      Tampilkan sandi
                    </label>
                    <button
                      type="submit"
                      disabled={adminBusy}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#1F4E78] hover:bg-[#163A59] disabled:opacity-60 rounded-xl shadow-sm transition-colors"
                    >
                      {adminBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <KeyRound className="w-4 h-4" />
                      )}
                      {adminBusy ? 'Menyimpan...' : 'Simpan Sandi & Masuk Admin'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={(e) => void handleAdminPinSubmit(e)} className="space-y-3.5">
                    <div>
                      <label
                        htmlFor="login-admin-pin"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Sandi Admin Penuh / Sandi Presentasi
                      </label>
                      <div className="relative">
                        <input
                          id="login-admin-pin"
                          type={showAdminPass ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={adminPinInput}
                          onChange={(e) => {
                            setAdminPinInput(e.target.value);
                            setAdminError(null);
                          }}
                          placeholder="Masukkan Sandi Admin atau Sandi Presentasi..."
                          className="w-full pl-3.5 pr-11 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0D6EFD]/30 focus:border-[#0D6EFD]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowAdminPass((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                          aria-label={showAdminPass ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                        >
                          {showAdminPass ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                        Sistem otomatis mengenali apakah sandi yang dimasukkan adalah{' '}
                        <strong>Admin Penuh</strong> atau <strong>Mode Presentasi (Baca Saja)</strong>.
                        Sesi sandi otomatis berakhir saat tab browser ditutup.
                      </p>
                    </div>
                    <button
                      type="submit"
                      disabled={adminBusy}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#1F4E78] hover:bg-[#163A59] disabled:opacity-60 rounded-xl shadow-sm transition-colors"
                    >
                      {adminBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <KeyRound className="w-4 h-4" />
                      )}
                      {adminBusy ? 'Memverifikasi Sandi...' : 'Masuk dengan Sandi'}
                    </button>
                  </form>
                )}

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-slate-200" />
                  <span className="px-3 text-[11px] font-medium text-slate-400">
                    opsi alternatif (untuk Sync Google Sheets)
                  </span>
                  <div className="flex-grow border-t border-slate-200" />
                </div>

                <button
                  type="button"
                  disabled={adminBusy}
                  onClick={() => void handleAdminGoogleLogin()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#1F4E78] bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-xl transition-colors"
                >
                  {adminBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  {adminBusy ? 'Menghubungkan Google Admin...' : 'Masuk dengan Akun Google Admin'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
