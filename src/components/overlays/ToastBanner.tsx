import type { ToastState } from '../../types';

interface ToastBannerProps {
  toast: ToastState | null;
}

export function ToastBanner({ toast }: ToastBannerProps) {
  if (!toast) return null;

  const toneClass =
    toast.tone === 'emerald'
      ? 'border-emerald-400/40 text-emerald-300'
      : toast.tone === 'rose'
        ? 'border-rose-500/40 text-rose-300'
        : toast.tone === 'amber'
          ? 'border-amber-400/40 text-amber-300'
          : 'border-cyan-400/40 text-cyan-300';

  return (
    <div className="fixed top-14 right-5 z-50">
      <div
        className={`px-4 py-2.5 rounded-xl bg-[#0D0D12] border shadow-2xl flex items-center gap-2.5 text-xs font-medium ${toneClass}`}
      >
        <span className="w-2 h-2 rounded-full bg-current" />
        <span>{toast.message}</span>
      </div>
    </div>
  );
}
