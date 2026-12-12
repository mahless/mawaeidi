import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  isIOSGuideOpen: boolean;
  onOpenIOSGuide: () => void;
  onCloseIOSGuide: () => void;
}

export function PWAInstallButton({
  isIOSGuideOpen,
  onOpenIOSGuide,
  onCloseIOSGuide,
}: PWAInstallButtonProps) {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isPreparingOffline,
    prepareOfflineForInstall,
    install,
  } = usePWAInstall();
  const [isDismissed, setIsDismissed] = useState(false);

  if (isInstalled) {
    return null;
  }

  const canShowFloatingBanner = !isDismissed && (isInstallable || isIOS);

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    if (isIOS) {
      onOpenIOSGuide();
      await prepareOfflineForInstall();
    }
  };

  return (
    <>
      {canShowFloatingBanner && (
        <aside
          data-testid="pwa-install-banner"
          aria-label="تثبيت التطبيق"
          className="pointer-events-auto w-full max-w-lg rounded-2xl border border-teal-200/90 bg-white/95 p-3 shadow-xl shadow-slate-900/10 dark:border-teal-800/70 dark:bg-[#131C2E]/95 dark:shadow-black/40"
        >
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/icon.svg"
                alt=""
                aria-hidden="true"
                width={36}
                height={36}
                className="h-9 w-9 rounded-xl shrink-0 shadow-xs"
              />
              <p className="text-xs sm:text-sm font-medium leading-snug text-slate-800 dark:text-slate-100">
                تثبيت تطبيق &quot;مواعيدي&quot; على الهاتف لاستخدامه بدون إنترنت
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-testid="pwa-install-btn"
                onClick={handleInstallClick}
                disabled={isPreparingOffline}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-transform duration-150 hover:bg-teal-700 active:scale-[0.98] disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isPreparingOffline ? 'جاري التجهيز...' : 'تثبيت'}</span>
              </button>
              <button
                type="button"
                data-testid="pwa-install-dismiss"
                onClick={() => setIsDismissed(true)}
                aria-label="إغلاق نافذة التثبيت"
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </aside>
      )}

      {isIOSGuideOpen && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              onCloseIOSGuide();
            }
          }}
        >
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white p-6 shadow-xl dark:bg-[#131C2E] border border-slate-200/80 dark:border-slate-800 animate-sheet-up">
            <div className="flex items-center justify-between">
              <h3
                id="ios-install-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                تثبيت التطبيق على iPhone / iPad
              </h3>
              <button
                type="button"
                onClick={onCloseIOSGuide}
                aria-label="إغلاق نافذة التثبيت"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <ol className="mt-4 space-y-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              <li className="flex items-start gap-2.5">
                <span className="font-semibold text-teal-600 dark:text-teal-400 tabular-nums">1.</span>
                <span>
                  اضغط على زر المشاركة{' '}
                  <Share className="inline h-4 w-4 align-text-bottom text-teal-600 dark:text-teal-400" aria-hidden="true" />{' '}
                  في شريط متصفح Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-semibold text-teal-600 dark:text-teal-400 tabular-nums">2.</span>
                <span>
                  اختر <strong>إضافة إلى الصفحة الرئيسية</strong> (Add to Home Screen).
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={onCloseIOSGuide}
              className="mt-6 w-full min-h-[44px] rounded-xl bg-slate-900 py-2.5 text-sm font-medium text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              حسنًا
            </button>
          </div>
        </div>
      )}
    </>
  );
}
