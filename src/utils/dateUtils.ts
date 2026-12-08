import type {
  DisplayEventItem,
  PersonalEvent,
  RecurrenceType,
} from '../types/event';

const MS_PER_DAY = 86_400_000;
const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function formatYMD(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
}

export function daysInMonth(year: number, month1Based: number): number {
  return new Date(year, month1Based, 0).getDate();
}

/**
 * Returns local calendar date as YYYY-MM-DD without UTC timezone shifts.
 */
export function getLocalTodayString(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = pad2(now.getMonth() + 1);
  const day = pad2(now.getDate());
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD string into local calendar components and validates overflow.
 */
export function parseLocalDateParts(
  dateStr: string
): { year: number; month: number; day: number } | null {
  const match = DATE_REGEX.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const probe = new Date(year, month - 1, day);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

/**
 * Creates a local Date object at midnight for a valid YYYY-MM-DD string.
 */
export function parseLocalDate(dateStr: string): Date | null {
  const parts = parseLocalDateParts(dateStr);
  if (!parts) return null;
  return new Date(parts.year, parts.month - 1, parts.day);
}

/**
 * Computes exact calendar day difference (toDateStr - fromDateStr)
 * immune to Daylight Saving Time transitions.
 */
export function diffCalendarDays(fromDateStr: string, toDateStr: string): number | null {
  const from = parseLocalDateParts(fromDateStr);
  const to = parseLocalDateParts(toDateStr);
  if (!from || !to) return null;

  const utcFrom = Date.UTC(from.year, from.month - 1, from.day);
  const utcTo = Date.UTC(to.year, to.month - 1, to.day);
  return Math.round((utcTo - utcFrom) / MS_PER_DAY);
}

/**
 * Adds a signed integer number of calendar days to a YYYY-MM-DD string.
 */
export function addDaysToDateString(dateStr: string, days: number): string {
  const parts = parseLocalDateParts(dateStr);
  if (!parts) return dateStr;
  const d = new Date(parts.year, parts.month - 1, parts.day + days);
  return getLocalTodayString(d);
}

/**
 * Normalizes optional HH:MM time strings.
 */
export function normalizeTimeString(timeStr?: string): string | undefined {
  if (!timeStr) return undefined;
  const trimmed = timeStr.trim();
  if (!trimmed) return undefined;
  return TIME_REGEX.test(trimmed) ? trimmed : undefined;
}

export function normalizeRecurrence(recurrence?: RecurrenceType): RecurrenceType {
  if (
    recurrence === 'daily' ||
    recurrence === 'weekly' ||
    recurrence === 'monthly' ||
    recurrence === 'yearly'
  ) {
    return recurrence;
  }
  return 'none';
}

function makeClampedMonthDate(
  anchorYear: number,
  anchorMonth: number,
  anchorDay: number,
  monthOffset: number
): string {
  const totalMonths = anchorYear * 12 + (anchorMonth - 1) + monthOffset;
  const year = Math.floor(totalMonths / 12);
  const month = (totalMonths % 12) + 1;
  const maxDay = daysInMonth(year, month);
  return formatYMD(year, month, Math.min(anchorDay, maxDay));
}

function makeClampedYearDate(
  targetYear: number,
  anchorMonth: number,
  anchorDay: number
): string {
  const maxDay = daysInMonth(targetYear, anchorMonth);
  return formatYMD(targetYear, anchorMonth, Math.min(anchorDay, maxDay));
}

/**
 * Computes all occurrence dates (YYYY-MM-DD) for an event that fall within
 * [todayStr, todayStr + windowDays].
 * For 'daily' recurrence, returns the nearest active/upcoming date in the window
 * so the list stays scannable instead of repeating 11 identical cards.
 */
export function getOccurrencesInWindow(
  event: PersonalEvent,
  todayStr: string,
  windowDays: number = 10
): string[] {
  const anchor = parseLocalDateParts(event.date);
  if (!anchor) return [];

  const recurrence = normalizeRecurrence(event.recurrence);
  const windowEnd = addDaysToDateString(todayStr, windowDays);

  if (recurrence === 'none') {
    const diff = diffCalendarDays(todayStr, event.date);
    return diff !== null && diff >= 0 && diff <= windowDays ? [event.date] : [];
  }

  if (recurrence === 'daily') {
    const firstDate = event.date >= todayStr ? event.date : todayStr;
    return firstDate <= windowEnd ? [firstDate] : [];
  }

  if (recurrence === 'weekly') {
    const results: string[] = [];
    let current = event.date;
    if (current < todayStr) {
      const diff = diffCalendarDays(current, todayStr) ?? 0;
      const jumps = Math.ceil(diff / 7);
      current = addDaysToDateString(current, jumps * 7);
    }
    while (current <= windowEnd) {
      if (current >= todayStr) {
        results.push(current);
      }
      current = addDaysToDateString(current, 7);
    }
    return results;
  }

  if (recurrence === 'monthly') {
    const todayParts = parseLocalDateParts(todayStr);
    if (!todayParts) return [];
    const results: string[] = [];
    const approxOffset =
      event.date < todayStr
        ? Math.max(
            0,
            (todayParts.year - anchor.year) * 12 + (todayParts.month - anchor.month) - 1
          )
        : 0;

    let offset = approxOffset;
    while (offset < approxOffset + 24) {
      const candidate = makeClampedMonthDate(anchor.year, anchor.month, anchor.day, offset);
      if (candidate > windowEnd) break;
      if (candidate >= todayStr) {
        results.push(candidate);
      }
      offset += 1;
    }
    return results;
  }

  // Yearly recurrence
  const todayParts = parseLocalDateParts(todayStr);
  if (!todayParts) return [];
  const results: string[] = [];
  const startYear =
    event.date < todayStr ? Math.max(anchor.year, todayParts.year - 1) : anchor.year;

  for (let year = startYear; year <= startYear + 3; year += 1) {
    const candidate = makeClampedYearDate(year, anchor.month, anchor.day);
    if (candidate > windowEnd) break;
    if (candidate >= todayStr) {
      results.push(candidate);
    }
  }
  return results;
}

/**
 * Returns the next occurrence date on or after `todayStr` for a recurring event.
 */
export function getNextOccurrenceDate(
  event: PersonalEvent,
  todayStr: string
): string | null {
  const anchor = parseLocalDateParts(event.date);
  if (!anchor) return null;

  const recurrence = normalizeRecurrence(event.recurrence);
  if (recurrence === 'none') {
    return event.date >= todayStr ? event.date : null;
  }
  if (recurrence === 'daily') {
    return event.date >= todayStr ? event.date : todayStr;
  }
  if (recurrence === 'weekly') {
    if (event.date >= todayStr) return event.date;
    const diff = diffCalendarDays(event.date, todayStr) ?? 0;
    return addDaysToDateString(event.date, Math.ceil(diff / 7) * 7);
  }
  if (recurrence === 'monthly') {
    if (event.date >= todayStr) return event.date;
    const todayParts = parseLocalDateParts(todayStr);
    if (!todayParts) return null;
    const startOffset = Math.max(
      0,
      (todayParts.year - anchor.year) * 12 + (todayParts.month - anchor.month) - 1
    );
    for (let offset = startOffset; offset <= startOffset + 24; offset += 1) {
      const candidate = makeClampedMonthDate(anchor.year, anchor.month, anchor.day, offset);
      if (candidate >= todayStr) return candidate;
    }
    return null;
  }

  // Yearly
  if (event.date >= todayStr) return event.date;
  const todayParts = parseLocalDateParts(todayStr);
  if (!todayParts) return null;
  for (let y = Math.max(anchor.year, todayParts.year - 1); y <= todayParts.year + 2; y += 1) {
    const candidate = makeClampedYearDate(y, anchor.month, anchor.day);
    if (candidate >= todayStr) return candidate;
  }
  return null;
}

/**
 * Sorts display event items by newest date first, breaking ties by newest registration first.
 */
export function sortDisplayItemsNewestFirst(
  items: DisplayEventItem[]
): DisplayEventItem[] {
  return [...items].sort((a, b) => {
    const dateCmp = b.displayDate.localeCompare(a.displayDate);
    if (dateCmp !== 0) return dateCmp;
    return b.event.createdAt - a.event.createdAt;
  });
}

/**
 * Sorts Today's event items by newest registration (createdAt descending) first.
 */
export function sortTodayItemsNewestRegisteredFirst(
  items: DisplayEventItem[]
): DisplayEventItem[] {
  return [...items].sort((a, b) => b.event.createdAt - a.event.createdAt);
}

/**
 * Partitions events into:
 * - todayItems: occurrences falling on todayStr (sorted by newest registration first)
 * - futureItems: occurrences falling in days 1..10 (sorted by newest date first)
 * - pastOnlyItems: past-dated events (< todayStr) not in the 10-day window (sorted by newest date first)
 */
export function partitionEventsForDisplay(
  events: PersonalEvent[],
  todayStr: string,
  windowDays: number = 10
): {
  todayItems: DisplayEventItem[];
  futureItems: DisplayEventItem[];
  pastOnlyItems: DisplayEventItem[];
} {
  const todayItems: DisplayEventItem[] = [];
  const futureItems: DisplayEventItem[] = [];
  const pastOnlyItems: DisplayEventItem[] = [];

  for (const event of events) {
    const occurrences = getOccurrencesInWindow(event, todayStr, windowDays);

    if (occurrences.length > 0) {
      for (const occDate of occurrences) {
        const item: DisplayEventItem = {
          event,
          displayDate: occDate,
          isRecurringOccurrence: occDate !== event.date,
        };
        if (occDate === todayStr) {
          todayItems.push(item);
        } else {
          futureItems.push(item);
        }
      }
    } else if (event.date < todayStr) {
      pastOnlyItems.push({
        event,
        displayDate: event.date,
        isRecurringOccurrence: false,
      });
    }
  }

  return {
    todayItems: sortTodayItemsNewestRegisteredFirst(todayItems),
    futureItems: sortDisplayItemsNewestFirst(futureItems),
    pastOnlyItems: sortDisplayItemsNewestFirst(pastOnlyItems),
  };
}

/**
 * Calculates exact calendar elapsed years, months, and days between a past date and todayStr.
 */
export function calculateElapsedParts(
  fromDateStr: string,
  toDateStr: string
): { years: number; months: number; days: number } | null {
  const from = parseLocalDateParts(fromDateStr);
  const to = parseLocalDateParts(toDateStr);
  if (!from || !to) return null;
  if (fromDateStr >= toDateStr) return null;

  let years = to.year - from.year;
  let months = to.month - from.month;
  let days = to.day - from.day;

  let cursorYear = to.year;
  let cursorMonth = to.month;

  while (days < 0) {
    cursorMonth -= 1;
    if (cursorMonth === 0) {
      cursorMonth = 12;
      cursorYear -= 1;
    }
    days += daysInMonth(cursorYear, cursorMonth);
    months -= 1;
  }

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  return { years, months, days };
}

function formatArabicUnit(
  value: number,
  singular: string,
  dual: string,
  plural3To10: string,
  plural11Plus: string
): string {
  if (value === 1) return singular;
  if (value === 2) return dual;
  if (value >= 3 && value <= 10) return `${value} ${plural3To10}`;
  return `${value} ${plural11Plus}`;
}

/**
 * Formats a human-readable Arabic elapsed duration string since `eventDateStr`
 * relative to `todayStr` (returns null if eventDateStr >= todayStr).
 */
export function formatElapsedSince(
  eventDateStr: string,
  todayStr: string
): string | null {
  const parts = calculateElapsedParts(eventDateStr, todayStr);
  if (!parts) return null;

  const segments: string[] = [];
  if (parts.years > 0) {
    segments.push(
      formatArabicUnit(parts.years, 'سنة', 'سنتان', 'سنوات', 'سنة')
    );
  }
  if (parts.months > 0) {
    segments.push(
      formatArabicUnit(parts.months, 'شهر', 'شهران', 'أشهر', 'شهرًا')
    );
  }
  if (segments.length === 0 && parts.days > 0) {
    segments.push(
      formatArabicUnit(parts.days, 'يوم', 'يومان', 'أيام', 'يومًا')
    );
  }

  if (segments.length === 0) return null;
  return `مضى ${segments.join(' و')}`;
}

export function getRecurrenceLabel(recurrence?: RecurrenceType): string | null {
  switch (normalizeRecurrence(recurrence)) {
    case 'daily':
      return 'يتكرر يوميًا';
    case 'weekly':
      return 'يتكرر أسبوعيًا';
    case 'monthly':
      return 'يتكرر شهريًا';
    case 'yearly':
      return 'يتكرر سنويًا';
    default:
      return null;
  }
}

const weekdayFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
  weekday: 'long',
});

const fullDateFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const shortDateFormatter = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
  day: 'numeric',
  month: 'long',
});

export function formatArabicHeaderDate(dateStr: string): {
  weekday: string;
  fullDate: string;
} {
  const date = parseLocalDate(dateStr) ?? new Date();
  return {
    weekday: weekdayFormatter.format(date),
    fullDate: fullDateFormatter.format(date),
  };
}

export function formatEventDateParts(dateStr: string): {
  weekday: string;
  shortDate: string;
  fullDate: string;
} {
  const date = parseLocalDate(dateStr);
  if (!date) {
    return { weekday: '', shortDate: dateStr, fullDate: dateStr };
  }
  return {
    weekday: weekdayFormatter.format(date),
    shortDate: shortDateFormatter.format(date),
    fullDate: fullDateFormatter.format(date),
  };
}

export function formatArabicTime(timeStr?: string): string | null {
  const normalized = normalizeTimeString(timeStr);
  if (!normalized) return null;

  const [hoursStr, minutesStr] = normalized.split(':');
  const hours24 = Number(hoursStr);
  const period = hours24 >= 12 ? 'م' : 'ص';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${minutesStr} ${period}`;
}

export function getRelativeDayLabel(diffDays: number): string {
  if (diffDays === 0) return 'اليوم';
  if (diffDays === 1) return 'غدًا';
  if (diffDays === 2) return 'بعد غد';
  if (diffDays >= 3 && diffDays <= 10) return `بعد ${diffDays} أيام`;
  if (diffDays > 10) return `بعد ${diffDays} يومًا`;
  return 'تاريخ سابق';
}

/**
 * Returns milliseconds remaining until 1 second past the next local midnight.
 */
export function msUntilNextLocalMidnight(now: Date = new Date()): number {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    1,
    0
  );
  return Math.max(1000, nextMidnight.getTime() - now.getTime());
}
