import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { EventFormValues, PersonalEvent, RecurrenceType } from '../types/event';
import { normalizeRecurrence } from '../utils/dateUtils';

interface EventModalProps {
  isOpen: boolean;
  editingEvent: PersonalEvent | null;
  defaultDate: string;
  isSaving: boolean;
  onClose: () => void;
  onSave: (values: EventFormValues) => Promise<void> | void;
}

const RECURRENCE_OPTIONS: { value: RecurrenceType; label: string }[] = [
  { value: 'none', label: 'غير مكرر' },
  { value: 'daily', label: 'يومي' },
  { value: 'weekly', label: 'أسبوعي' },
  { value: 'monthly', label: 'شهري' },
  { value: 'yearly', label: 'سنوي' },
];

export function EventModal({
  isOpen,
  editingEvent,
  defaultDate,
  isSaving,
  onClose,
  onSave,
}: EventModalProps) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState('');
  const [notes, setNotes] = useState('');
  const [recurrence, setRecurrence] = useState<RecurrenceType>('none');
  const [titleError, setTitleError] = useState('');
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingEvent) {
      setTitle(editingEvent.title);
      setDate(editingEvent.date);
      setTime(editingEvent.time ?? '');
      setNotes(editingEvent.notes ?? '');
      setRecurrence(normalizeRecurrence(editingEvent.recurrence));
    } else {
      setTitle('');
      setDate(defaultDate);
      setTime('');
      setNotes('');
      setRecurrence('none');
    }
    setTitleError('');

    const timer = window.setTimeout(() => {
      titleInputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [isOpen, editingEvent, defaultDate]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setTitleError('يرجى إدخال اسم الحدث أو الموعد');
      titleInputRef.current?.focus();
      return;
    }

    await onSave({
      title: trimmedTitle,
      date: date || defaultDate,
      time: time.trim(),
      notes: notes.trim(),
      recurrence,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) {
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
            id="event-modal-title"
            className="text-lg font-semibold text-slate-900 dark:text-slate-100"
          >
            {editingEvent ? 'تعديل الحدث' : 'حدث جديد'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="إغلاق"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-5 pb-safe space-y-4">
          <div>
            <label
              htmlFor="event-title"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
            >
              اسم الحدث
            </label>
            <input
              ref={titleInputRef}
              id="event-title"
              name="title"
              type="text"
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (titleError) setTitleError('');
              }}
              placeholder="مثال: موعد قسط شهري أو عيد ميلاد"
              aria-invalid={titleError ? 'true' : 'false'}
              aria-describedby={titleError ? 'event-title-error' : undefined}
              className={`w-full min-h-[46px] rounded-xl border bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 dark:bg-slate-900/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900 ${
                titleError
                  ? 'border-rose-500 focus:ring-rose-500/20'
                  : 'border-slate-200 focus:border-teal-600 focus:ring-teal-600/20 dark:border-slate-700 dark:focus:border-teal-500'
              }`}
            />
            {titleError && (
              <p
                id="event-title-error"
                role="alert"
                className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
              >
                {titleError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <label
                htmlFor="event-date"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5 whitespace-nowrap"
              >
                التاريخ
              </label>
              <input
                id="event-date"
                name="date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-w-0 min-h-[46px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 sm:px-3.5 py-2.5 text-sm tabular-nums text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-100 dark:focus:border-teal-500 dark:focus:bg-slate-900"
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <label
                  htmlFor="event-time"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap truncate"
                >
                  الوقت <span className="text-xs font-normal text-slate-500 dark:text-slate-400">(اختياري)</span>
                </label>
                {time && (
                  <button
                    type="button"
                    onClick={() => setTime('')}
                    className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 shrink-0"
                  >
                    مسح
                  </button>
                )}
              </div>
              <input
                id="event-time"
                name="time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full min-w-0 min-h-[46px] rounded-xl border border-slate-200 bg-slate-50 px-2.5 sm:px-3.5 py-2.5 text-sm tabular-nums text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-100 dark:focus:border-teal-500 dark:focus:bg-slate-900"
              />
            </div>
          </div>

          <div>
            <span
              id="event-recurrence-label"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
            >
              التكرار <span className="text-xs font-normal text-slate-500 dark:text-slate-400">(اختياري)</span>
            </span>
            <div
              role="group"
              aria-labelledby="event-recurrence-label"
              className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-900/80"
            >
              {RECURRENCE_OPTIONS.map((option) => {
                const isSelected = recurrence === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setRecurrence(option.value)}
                    className={`flex-1 min-w-fit min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      isSelected
                        ? 'bg-white text-teal-700 shadow-xs dark:bg-[#1E293B] dark:text-teal-300'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="event-notes"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
            >
              ملاحظات إضافية{' '}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">(اختياري)</span>
            </label>
            <textarea
              id="event-notes"
              name="notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="أي تفاصيل سريعة تود تذكرها..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500 dark:focus:bg-slate-900 resize-none"
            />
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={isSaving}
              className="flex-1 min-h-[48px] rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-transform duration-150 hover:bg-teal-700 active:scale-[0.98] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
            >
              {isSaving
                ? 'جاري الحفظ...'
                : editingEvent
                  ? 'حفظ التعديلات'
                  : 'حفظ الحدث'}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="min-h-[48px] rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
