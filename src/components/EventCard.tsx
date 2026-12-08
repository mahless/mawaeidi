import React from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import type { PersonalEvent } from '../types/event';
import {
  diffCalendarDays,
  formatArabicTime,
  formatElapsedSince,
  formatEventDateParts,
  getRecurrenceLabel,
  getRelativeDayLabel,
} from '../utils/dateUtils';

interface EventCardProps {
  event: PersonalEvent;
  displayDate: string;
  todayStr: string;
  onEdit: (event: PersonalEvent) => void;
  onRequestDelete: (event: PersonalEvent) => void;
}

export const EventCard = React.memo(function EventCard({
  event,
  displayDate,
  todayStr,
  onEdit,
  onRequestDelete,
}: EventCardProps) {
  const diffDays = diffCalendarDays(todayStr, displayDate) ?? 0;
  const isToday = diffDays === 0;
  const isUpcoming = diffDays > 0;
  const isPastSectionCard = diffDays < 0;

  const { weekday, shortDate, fullDate } = formatEventDateParts(displayDate);
  const formattedTime = formatArabicTime(event.time);
  const relativeLabel = getRelativeDayLabel(diffDays);
  const recurrenceLabel = getRecurrenceLabel(event.recurrence);
  const elapsedText = formatElapsedSince(event.date, todayStr);

  const showFullYear =
    isPastSectionCard || displayDate.slice(0, 4) !== todayStr.slice(0, 4);

  return (
    <article
      data-testid="event-card"
      data-today={isToday ? 'true' : 'false'}
      data-upcoming={isUpcoming ? 'true' : 'false'}
      data-past={isPastSectionCard ? 'true' : 'false'}
      className={`group rounded-2xl border p-4 sm:p-5 ${
        isToday
          ? 'border-teal-200 bg-teal-50/70 dark:border-teal-800/60 dark:bg-teal-950/25'
          : isUpcoming
            ? 'border-blue-200 bg-blue-50/70 dark:border-blue-800/60 dark:bg-blue-950/25'
            : 'border-slate-200/90 bg-white dark:border-slate-800 dark:bg-[#131C2E]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums">
            {!isPastSectionCard && (
              <>
                <span
                  className={
                    isToday
                      ? 'font-semibold text-teal-700 dark:text-teal-300'
                      : isUpcoming
                        ? 'font-semibold text-blue-700 dark:text-blue-300'
                        : 'font-medium text-slate-600 dark:text-slate-300'
                  }
                >
                  {relativeLabel}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                  ·
                </span>
              </>
            )}

            <span className="text-slate-600 dark:text-slate-300">
              {weekday}، {showFullYear ? fullDate : shortDate}
            </span>

            {formattedTime && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                  ·
                </span>
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {formattedTime}
                </span>
              </>
            )}

            {recurrenceLabel && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                  ·
                </span>
                <span
                  className={`font-medium ${
                    isUpcoming
                      ? 'text-blue-700 dark:text-blue-400'
                      : 'text-teal-700 dark:text-teal-400'
                  }`}
                >
                  {recurrenceLabel}
                </span>
              </>
            )}
          </div>

          <h3 className="text-base font-semibold leading-snug text-slate-900 dark:text-slate-100 dark:tracking-wide break-words">
            {event.title}
          </h3>

          {elapsedText && (
            <p
              data-testid="elapsed-duration"
              className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums"
            >
              {elapsedText}
            </p>
          )}

          {event.notes && (
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400 break-words whitespace-pre-line">
              {event.notes}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1 -me-1.5 -mt-1.5">
          <button
            type="button"
            onClick={() => onEdit(event)}
            aria-label={`تعديل ${event.title}`}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-900/5 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100"
          >
            <Pencil className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onRequestDelete(event)}
            aria-label={`حذف ${event.title}`}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-rose-500/10 hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 dark:text-slate-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
          >
            <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
});
