import { WifiOff, X } from 'lucide-react';

interface OfflineIndicatorProps {
  isVisible: boolean;
  onDismiss: () => void;
}

export function OfflineIndicator({ isVisible, onDismiss }: OfflineIndicatorProps) {
  if (!isVisible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-banner"
      className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-3 rounded-2xl border border-amber-300/90 bg-amber-50/95 px-3.5 py-2.5 text-xs font-medium text-amber-900 shadow-lg shadow-amber-950/10 dark:border-amber-800/80 dark:bg-[#1E1912]/95 dark:text-amber-200 dark:shadow-black/40"
    >
      <div className="flex items-center gap-2 min-w-0">
        <WifiOff
          className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
          aria-hidden="true"
        />
        <span className="leading-snug">
          أنت تعمل الآن بدون اتصال بالإنترنت — جميع مواعيدك متاحة محليًا.
        </span>
      </div>
      <button
        type="button"
        data-testid="offline-banner-close"
        onClick={onDismiss}
        aria-label="إغلاق رسالة عدم الاتصال"
        className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-xl text-amber-700 hover:bg-amber-200/60 hover:text-amber-950 dark:text-amber-300 dark:hover:bg-amber-900/50 dark:hover:text-amber-100"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
