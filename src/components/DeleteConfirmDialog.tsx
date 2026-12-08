import { useEffect } from 'react';
import type { PersonalEvent } from '../types/event';

interface DeleteConfirmDialogProps {
  event: PersonalEvent | null;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteConfirmDialog({
  event,
  isDeleting,
  onCancel,
  onConfirm,
}: DeleteConfirmDialogProps) {
  useEffect(() => {
    if (!event) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [event, isDeleting, onCancel]);

  if (!event) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="delete-dialog-title"
      aria-describedby="delete-dialog-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isDeleting) {
          onCancel();
        }
      }}
    >
      <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white p-6 pb-safe dark:bg-[#131C2E] border-t sm:border border-slate-200/90 dark:border-slate-800 shadow-2xl animate-sheet-up sm:animate-modal-in">
        <h3
          id="delete-dialog-title"
          className="text-base font-semibold text-slate-900 dark:text-slate-100"
        >
          تأكيد حذف الحدث
        </h3>
        <p
          id="delete-dialog-desc"
          className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300"
        >
          هل تريد حذف «<span className="font-medium text-slate-900 dark:text-slate-100">{event.title}</span>» نهائيًا؟
        </p>

        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="flex-1 min-h-[46px] rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
          >
            {isDeleting ? 'جاري الحذف...' : 'تأكيد الحذف'}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="flex-1 min-h-[46px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            إلغاء
          </button>
        </div>
      </div>
    </div>
  );
}
