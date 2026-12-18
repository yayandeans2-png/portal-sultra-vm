import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isQuotaError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    const raw = error?.message || 'Terjadi kesalahan tidak terduga.';
    const isQuotaError = raw.toLowerCase().includes('quota exceeded');
    let friendly = raw;
    try {
      const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
      if (parsed && parsed.error) {
        friendly = `Operasi ${parsed.operationType || 'database'} pada ${parsed.path || 'data'} gagal: ${parsed.error}`;
      }
    } catch {
      // Keep original message
    }
    return { hasError: true, message: friendly, isQuotaError };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught error:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-center gap-3 text-[#B91C1C] mb-4">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <h1 className="text-xl font-bold text-slate-900">Terjadi Kendala Koneksi Data</h1>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed mb-4">
            {this.state.isQuotaError
              ? 'Kuota harian gratis Firestore telah tercapai. Kuota akan otomatis direset pada hari berikutnya.'
              : 'Aplikasi mendeteksi kendala saat mengakses atau menyimpan data ke server.'}
          </p>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs font-mono text-slate-700 break-words mb-6">
            {this.state.message}
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0F4C81] hover:bg-[#0B3B66] rounded-lg transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            Muat Ulang Aplikasi
          </button>
        </div>
      </div>
    );
  }
}
