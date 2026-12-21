import {
  BarChart3,
  Clock,
  Database,
  Lock,
  LogOut,
  MessageSquare,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import {
  DataPullModeConfig,
  MaintenanceConfig,
  OperatorSession,
} from '../../services/portalDataService';

interface MaintenanceViewProps {
  config: MaintenanceConfig | DataPullModeConfig;
  variant?: 'maintenance' | 'data_pull';
  operatorSession?: OperatorSession | null;
  onNavigateDashboard: () => void;
  onOpenChat: () => void;
  onNavigateLogin: () => void;
  onLogoutOperator?: () => void;
}

export function MaintenanceView({
  config,
  variant = 'maintenance',
  operatorSession,
  onNavigateDashboard,
  onOpenChat,
  onNavigateLogin,
  onLogoutOperator,
}: MaintenanceViewProps) {
  const isDataPull = variant === 'data_pull';

  return (
    <div className="py-6 sm:py-10">
      <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {/* Header Navy Instansi */}
        <div className="bg-[#1F4E78] text-white px-6 py-6 sm:px-8 sm:py-7">
          <div className="flex items-start gap-4">
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border ${
                isDataPull
                  ? 'bg-indigo-500/25 border-indigo-300/45'
                  : 'bg-amber-500/20 border-amber-300/40'
              }`}
            >
              {isDataPull ? (
                <Database className="w-6 h-6 text-indigo-200" />
              ) : (
                <Wrench className="w-6 h-6 text-amber-300" />
              )}
            </div>
            <div className="min-w-0">
              <div
                className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide ${
                  isDataPull ? 'text-indigo-200' : 'text-amber-200'
                }`}
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isDataPull
                    ? 'Mode Penarikan Data Aktif · Pengisian Data Operator Ditutup'
                    : 'Mode Maintenance Aktif · Input Operator Ditutup Sementara'}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white mt-1.5 leading-snug">
                {config.title}
              </h2>
              <p className="text-xs text-blue-100/90 mt-1">
                Dinas Pendidikan dan Kebudayaan Provinsi Sulawesi Tenggara
              </p>
            </div>
          </div>
        </div>

        {/* Isi Pengumuman */}
        <div className="p-6 sm:p-8 space-y-6">
          <div
            className={`p-4 rounded-xl border text-sm leading-relaxed whitespace-pre-line ${
              isDataPull
                ? 'bg-indigo-50 border-indigo-200 text-indigo-950'
                : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            {config.message}
          </div>

          {config.estimatedUntil && (
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700">
              <Clock className="w-4 h-4 text-[#1F4E78] shrink-0" />
              <div>
                <span className="font-semibold text-slate-900">
                  Perkiraan Selesai / Dibuka Kembali:{' '}
                </span>
                <span>{config.estimatedUntil}</span>
              </div>
            </div>
          )}

          {operatorSession && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl bg-sky-50/70 border border-sky-200 text-xs text-slate-700">
              <div className="min-w-0">
                <span className="text-slate-500">Akun Operator terdeteksi: </span>
                <strong className="font-mono text-[#1F4E78]">{operatorSession.npsn}</strong>
                {operatorSession.namaSekolah ? (
                  <span className="text-slate-700"> &mdash; {operatorSession.namaSekolah}</span>
                ) : null}
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Seluruh data yang sebelumnya sudah Anda simpan tetap aman di database provinsi.
                </p>
              </div>
              {onLogoutOperator && (
                <button
                  type="button"
                  onClick={onLogoutOperator}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Keluar Operator
                </button>
              )}
            </div>
          )}

          {/* Tombol Aksi Utama */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onNavigateDashboard}
              className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#1F4E78] hover:bg-[#163A59] rounded-xl shadow-xs transition-colors"
            >
              <BarChart3 className="w-4 h-4 shrink-0" />
              Lihat Dashboard Rekap (Baca Saja)
            </button>
            <button
              type="button"
              onClick={onOpenChat}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[#1F4E78] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-xl transition-colors"
            >
              <MessageSquare className="w-4 h-4 shrink-0" />
              Chat Admin Dinas
            </button>
          </div>

          {/* Tautan Akses Khusus Admin */}
          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              {isDataPull
                ? 'Halaman ini otomatis terbuka kembali saat Admin menonaktifkan Mode Penarikan Data.'
                : 'Halaman ini otomatis terbuka kembali saat Admin menonaktifkan maintenance.'}
            </span>
            <button
              type="button"
              onClick={onNavigateLogin}
              className="inline-flex items-center gap-1.5 font-semibold text-[#1F4E78] hover:text-[#0D6EFD] hover:underline whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Masuk Admin Dinas
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
