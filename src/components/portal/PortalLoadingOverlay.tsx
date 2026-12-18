import { Loader2 } from 'lucide-react';

interface PortalLoadingOverlayProps {
  visible: boolean;
  message?: string;
}

export function PortalLoadingOverlay({
  visible,
  message = 'Memproses data...',
}: PortalLoadingOverlayProps) {
  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="status"
      aria-live="polite"
    >
      <div className="bg-white border border-slate-200 rounded-xl shadow-lg px-6 py-5 flex items-center gap-3.5 max-w-sm w-full">
        <Loader2 className="w-6 h-6 text-[#0D6EFD] animate-spin shrink-0" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#1F4E78]">Mohon Tunggu</p>
          <p className="text-xs text-slate-600 mt-0.5 truncate">{message}</p>
        </div>
      </div>
    </div>
  );
}
