import { useState } from 'react';
import { Building2, ShieldCheck } from 'lucide-react';

interface LoginViewProps {
  onSignIn: () => Promise<void>;
  loading: boolean;
  error: string | null;
}

const COVER_IMAGE_PATH = '/src/assets/images/sultra_education_campus_1796990972523.jpg';

const MODULES = [
  '01. Identitas Pokok Sekolah, Listrik & Internet',
  '02. Data Siswa per Kelas, KIP, PIP & Belum Menerima',
  '03. Inventaris Gedung & Ruang (Baik / Rusak Ringan / Berat)',
  '04. Inventaris Peralatan per Gedung & Rincian Kondisi',
  '05. Usulan Kebutuhan Gedung dan Peralatan',
  '06. Data Kegiatan & Peserta Ekstrakurikuler',
];

export function LoginView({ onSignIn, loading, error }: LoginViewProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <header className="w-full bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <span className="font-bold text-base sm:text-lg tracking-tight text-[#0C2340] truncate">
            Pendataan Pendidikan Sulawesi Tenggara
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <span className="whitespace-nowrap shrink-0">SMA</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="whitespace-nowrap shrink-0">SMK</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="whitespace-nowrap shrink-0">SLB</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="whitespace-nowrap shrink-0">17 Kabupaten / Kota</span>
          </nav>
          <button
            type="button"
            onClick={onSignIn}
            disabled={loading}
            className="px-4 py-2 text-sm font-medium text-white bg-[#0F4C81] hover:bg-[#0B3B66] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {loading ? 'Memproses...' : 'Masuk Operator'}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        <section className="lg:col-span-6 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-8 lg:p-10">
          <div>
            <p className="text-xs font-semibold text-[#0F4C81] mb-3">
              Dinas Pendidikan dan Kebudayaan Provinsi Sulawesi Tenggara
            </p>
            <h1 className="text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 leading-tight mb-4">
              Portal Pendataan Pendidikan SMA, SMK, dan SLB
            </h1>
            <p className="text-base text-slate-600 leading-relaxed mb-8">
              Platform terpadu bagi operator sekolah di seluruh Sulawesi Tenggara untuk melaporkan
              kondisi riil peserta didik, penerima bantuan KIP/PIP, sarana prasarana gedung dan
              peralatan, hingga usulan kebutuhan sekolah secara akurat.
            </p>

            <div className="border-t border-slate-200 pt-6 mb-8">
              <h2 className="text-sm font-semibold text-slate-900 mb-3">
                Enam Modul Pendataan Utama
              </h2>
              <ul className="space-y-2.5 text-sm text-slate-700">
                {MODULES.map((item) => (
                  <li key={item} className="leading-snug">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div>
            {error && (
              <div className="mb-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-[#B91C1C]">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={onSignIn}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-3 px-5 py-3 text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shadow-xs"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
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
              {loading ? 'Menghubungkan ke Akun Google...' : 'Masuk dengan Akun Google'}
            </button>

            <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" />
              <span>
                Setiap data sekolah terisolasi aman per akun operator dan tersinkronisasi ke
                database cloud.
              </span>
            </div>
          </div>
        </section>

        <section className="lg:col-span-6 relative rounded-xl overflow-hidden border border-slate-200 min-h-[340px] lg:min-h-full bg-[#0C2340]">
          {!imgFailed ? (
            <img
              src={COVER_IMAGE_PATH}
              alt="Lingkungan sekolah menengah atas modern di Sulawesi Tenggara"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-10 text-center bg-gradient-to-br from-[#0C2340] to-[#163A5F] text-white">
              <Building2 className="w-12 h-12 mb-4 opacity-80" />
              <p className="text-lg font-semibold">Pendataan Pendidikan Sulawesi Tenggara</p>
              <p className="text-sm text-slate-300 mt-1">
                Cakupan 17 Kabupaten dan Kota — SMA, SMK &amp; SLB
              </p>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#081526]/90 via-[#081526]/30 to-transparent flex flex-col justify-end p-8">
            <p className="text-xs font-medium text-slate-200 mb-1.5">
              Cakupan Wilayah Pendataan
            </p>
            <p className="text-xl font-bold text-white leading-snug max-w-md">
              17 Kabupaten &amp; Kota di Provinsi Sulawesi Tenggara
            </p>
            <p className="text-sm text-slate-200 mt-2 max-w-lg">
              Kendari · Baubau · Konawe · Konawe Selatan · Konawe Utara · Konawe Kepulauan ·
              Kolaka · Kolaka Utara · Kolaka Timur · Bombana · Muna · Muna Barat · Buton · Buton
              Selatan · Buton Tengah · Buton Utara · Wakatobi
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
