import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  FileCheck2,
  Moon,
  RefreshCw,
  Smartphone,
  Sun,
  Unlink,
  Upload,
  X,
} from 'lucide-react';
import type { ResolvedTheme, ThemePreference } from '../hooks/useTheme';
import {
  clearLinkedBackupConfig,
  getAllStoredEvents,
  getLinkedBackupConfig,
  importStoredEvents,
  type LinkedBackupConfig,
  saveLinkedBackupConfig,
} from '../storage/eventDb';
import type { PersonalEvent } from '../types/event';
import {
  type FilePickerWindow,
  type FileSystemFileHandleWithPermissions,
  parseBackupPayload,
  serializeBackupPayload,
  triggerFallbackJsonDownload,
} from '../utils/backupUtils';

interface SettingsModalProps {
  isOpen: boolean;
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  onSetTheme: (next: ThemePreference) => void;
  onEventsImported: (events: PersonalEvent[]) => void;
  onClose: () => void;
}

const dateTimeFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

export function SettingsModal({
  isOpen,
  theme,
  resolvedTheme,
  onSetTheme,
  onEventsImported,
  onClose,
}: SettingsModalProps) {
  const [linkedConfig, setLinkedConfig] = useState<LinkedBackupConfig | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    let active = true;
    (async () => {
      try {
        const config = await getLinkedBackupConfig();
        if (active) {
          setLinkedConfig(config);
        }
      } catch {
        // Ignore if settings store is empty/unavailable
      }
    })();
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isBusy, onClose]);

  if (!isOpen) return null;

  const writeToFileHandle = async (
    handle: FileSystemFileHandle,
    content: string
  ) => {
    const permHandle = handle as FileSystemFileHandleWithPermissions;
    if (typeof permHandle.queryPermission === 'function') {
      let permission = await permHandle.queryPermission({ mode: 'readwrite' });
      if (permission !== 'granted' && typeof permHandle.requestPermission === 'function') {
        permission = await permHandle.requestPermission({ mode: 'readwrite' });
      }
      if (permission !== 'granted') {
        throw new Error('لم يتم منح صلاحية الكتابة على الملف المرتبط.');
      }
    }

    const writable = await handle.createWritable();
    await writable.write(content);
    await writable.close();
  };

  const handleExportOrUpdate = async () => {
    setIsBusy(true);
    setFeedback(null);
    try {
      const latestEvents = await getAllStoredEvents();
      const content = serializeBackupPayload(latestEvents);

      if (linkedConfig) {
        await writeToFileHandle(linkedConfig.fileHandle, content);
        const updatedConfig: LinkedBackupConfig = {
          ...linkedConfig,
          lastUpdatedAt: Date.now(),
        };
        await saveLinkedBackupConfig(updatedConfig);
        setLinkedConfig(updatedConfig);
        setFeedback({
          type: 'success',
          text: `تم تحديث الملف «${linkedConfig.fileName}» بأحدث البيانات (${latestEvents.length} حدث).`,
        });
        return;
      }

      const pickerWin = window as FilePickerWindow;
      if (typeof pickerWin.showSaveFilePicker === 'function') {
        try {
          const handle = await pickerWin.showSaveFilePicker({
            suggestedName: 'mawaeidi-backup.json',
            types: [
              {
                description: 'ملف نسخة احتياطية JSON',
                accept: { 'application/json': ['.json'] },
              },
            ],
          });

          await writeToFileHandle(handle, content);
          const newConfig: LinkedBackupConfig = {
            fileHandle: handle,
            fileName: handle.name || 'mawaeidi-backup.json',
            lastUpdatedAt: Date.now(),
          };
          await saveLinkedBackupConfig(newConfig);
          setLinkedConfig(newConfig);
          setFeedback({
            type: 'success',
            text: `تم ربط الملف «${newConfig.fileName}» وتصدير النسخة الاحتياطية بنجاح.`,
          });
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
          // Fall back to standard download if SecurityError (e.g., inside iframe)
          if (!(err instanceof DOMException && err.name === 'SecurityError')) {
            throw err;
          }
        }
      }

      triggerFallbackJsonDownload(content);
      setFeedback({
        type: 'info',
        text: 'تم تنزيل النسخة الاحتياطية. ميزة ربط ملف واحد والكتابة فوقه مباشرة تتطلب متصفحًا داعمًا خارج الإطار المدمج.',
      });
    } catch (err) {
      let message = 'تعذر حفظ النسخة الاحتياطية، يرجى المحاولة مرة أخرى.';
      if (err instanceof DOMException) {
        if (err.name === 'NotFoundError') {
          message =
            'لم يتم العثور على الملف المرتبط في موضعه. يمكنك إلغاء الربط ثم تصدير ملف جديد.';
        } else if (err.name === 'NotAllowedError') {
          message = 'لم يتم منح صلاحية الكتابة على الملف المرتبط.';
        }
      } else if (err instanceof Error && err.message) {
        message = err.message;
      }
      setFeedback({
        type: 'error',
        text: message,
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleUnlinkFile = async () => {
    setIsBusy(true);
    setFeedback(null);
    try {
      await clearLinkedBackupConfig();
      setLinkedConfig(null);
      setFeedback({
        type: 'info',
        text: 'تم إلغاء ربط الملف. يمكنك ربط ملف جديد عند التصدير.',
      });
    } catch {
      setFeedback({
        type: 'error',
        text: 'تعذر إلغاء ربط الملف.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleImportFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsBusy(true);
    setFeedback(null);
    try {
      const text = await file.text();
      const importedEvents = parseBackupPayload(text);
      await importStoredEvents(importedEvents);
      const refreshedEvents = await getAllStoredEvents();
      onEventsImported(refreshedEvents);
      setFeedback({
        type: 'success',
        text: `تم استيراد ${importedEvents.length} حدث بنجاح.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'تعذر قراءة ملف النسخة الاحتياطية.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) {
          onClose();
        }
      }}
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131C2E] border-t sm:border border-slate-200/90 dark:border-slate-800 shadow-2xl animate-sheet-up sm:animate-modal-in max-h-[92vh] overflow-y-auto">
        <div className="sm:hidden pt-3 pb-1 flex justify-center" aria-hidden="true">
          <span className="h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        <div className="flex items-center justify-between px-5 pt-3 sm:pt-5 pb-3 border-b border-slate-100 dark:border-slate-800">
          <h2
            id="settings-modal-title"
            className="text-lg font-semibold text-slate-900 dark:text-slate-100"
          >
            الإعدادات
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="إغلاق الإعدادات"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 pb-safe space-y-6">
          {/* Theme Section */}
          <section aria-labelledby="settings-theme-heading">
            <h3
              id="settings-theme-heading"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2.5"
            >
              المظهر
            </h3>
            <div
              role="group"
              aria-labelledby="settings-theme-heading"
              className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-900/80"
            >
              <button
                type="button"
                aria-pressed={theme === 'system'}
                onClick={() => onSetTheme('system')}
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs sm:text-sm font-medium whitespace-nowrap ${
                  theme === 'system'
                    ? 'bg-white text-teal-700 shadow-xs dark:bg-[#1E293B] dark:text-teal-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>تلقائي</span>
              </button>
              <button
                type="button"
                aria-pressed={theme === 'light'}
                onClick={() => onSetTheme('light')}
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs sm:text-sm font-medium whitespace-nowrap ${
                  theme === 'light'
                    ? 'bg-white text-teal-700 shadow-xs dark:bg-[#1E293B] dark:text-teal-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>نهاري</span>
              </button>
              <button
                type="button"
                aria-pressed={theme === 'dark'}
                onClick={() => onSetTheme('dark')}
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs sm:text-sm font-medium whitespace-nowrap ${
                  theme === 'dark'
                    ? 'bg-white text-teal-700 shadow-xs dark:bg-[#1E293B] dark:text-teal-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>ليلي</span>
              </button>
            </div>
            {theme === 'system' && (
              <p
                data-testid="system-theme-status"
                className="mt-2 text-xs text-slate-500 dark:text-slate-400"
              >
                يتبع وضع الجهاز تلقائيًا (الوضع الحالي:{' '}
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {resolvedTheme === 'dark' ? 'ليلي' : 'نهاري'}
                </span>
                )
              </p>
            )}
          </section>

          {/* Local Backup & Restore Section */}
          <section
            aria-labelledby="settings-backup-heading"
            className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3"
          >
            <div>
              <h3
                id="settings-backup-heading"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                النسخ الاحتياطي المحلي
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {linkedConfig
                  ? 'يتم حفظ أحدث بياناتك بالكتابة مباشرة فوق الملف المرتبط دون إنشاء نسخ متكررة.'
                  : 'اربط ملفًا واحدًا عند التصدير لتحديثه مباشرة بأحدث بياناتك لاحقًا بضغطة واحدة.'}
              </p>
            </div>

            {linkedConfig && (
              <div
                data-testid="linked-backup-info"
                className="flex items-center justify-between gap-3 rounded-xl border border-teal-200/80 bg-teal-50/60 px-3.5 py-2.5 dark:border-teal-800/60 dark:bg-teal-950/25"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileCheck2
                    className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {linkedConfig.fileName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      آخر تحديث: {dateTimeFormatter.format(new Date(linkedConfig.lastUpdatedAt))}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleUnlinkFile}
                  disabled={isBusy}
                  aria-label="إلغاء ربط ملف النسخة الاحتياطية"
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-600 hover:bg-slate-900/5 hover:text-rose-600 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-rose-400"
                >
                  <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>إلغاء الربط</span>
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                data-testid="backup-export-btn"
                onClick={handleExportOrUpdate}
                disabled={isBusy}
                aria-label={
                  linkedConfig
                    ? 'تحديث النسخة الاحتياطية في الملف المرتبط'
                    : 'تصدير نسخة احتياطية وربط ملف'
                }
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-transform duration-150 hover:bg-teal-700 active:scale-[0.98] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
              >
                {linkedConfig ? (
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{linkedConfig ? 'تحديث' : 'تصدير'}</span>
              </button>

              <button
                type="button"
                data-testid="backup-import-btn"
                onClick={() => fileInputRef.current?.click()}
                disabled={isBusy}
                aria-label="استيراد نسخة احتياطية"
                className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>استيراد</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportFileChange}
                className="sr-only"
                aria-label="اختيار ملف نسخة احتياطية للاستيراد"
              />
            </div>

            {feedback && (
              <p
                role={feedback.type === 'error' ? 'alert' : 'status'}
                data-testid="backup-feedback"
                className={`rounded-xl px-3.5 py-2.5 text-xs font-medium leading-relaxed ${
                  feedback.type === 'success'
                    ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/40 dark:text-teal-200'
                    : feedback.type === 'error'
                      ? 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {feedback.text}
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
