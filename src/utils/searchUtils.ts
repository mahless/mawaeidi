import type { DisplayEventItem, PersonalEvent } from '../types/event';
import {
  formatArabicTime,
  formatElapsedSince,
  formatEventDateParts,
  getNextOccurrenceDate,
  getRecurrenceLabel,
  sortDisplayItemsNewestFirst,
} from './dateUtils';

const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

/**
 * Normalizes Arabic text for forgiving, accurate search across orthographic variations:
 * - Strips diacritics (tashkeel) and tatweel
 * - Normalizes أ / إ / آ / ٱ -> ا
 * - Normalizes ة -> ه
 * - Normalizes ى / ئ -> ي and ؤ -> و
 * - Normalizes Eastern Arabic / Persian numerals to Western digits
 */
export function normalizeArabicText(input: string): string {
  if (!input) return '';

  let result = input
    .replace(ARABIC_DIACRITICS_REGEX, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ؤ/g, 'و');

  let digitsNormalized = '';
  for (let i = 0; i < result.length; i += 1) {
    const ch = result[i];
    const arIdx = ARABIC_INDIC_DIGITS.indexOf(ch);
    if (arIdx !== -1) {
      digitsNormalized += String(arIdx);
      continue;
    }
    const faIdx = PERSIAN_DIGITS.indexOf(ch);
    if (faIdx !== -1) {
      digitsNormalized += String(faIdx);
      continue;
    }
    digitsNormalized += ch;
  }

  return digitsNormalized.toLowerCase().replace(/\s+/g, ' ').trim();
}

function buildEventSearchHaystack(
  event: PersonalEvent,
  displayDate: string,
  todayStr: string
): string {
  const anchorParts = formatEventDateParts(event.date);
  const displayParts =
    displayDate !== event.date ? formatEventDateParts(displayDate) : null;
  const formattedTime = formatArabicTime(event.time) ?? '';
  const recurrenceLabel = getRecurrenceLabel(event.recurrence) ?? '';
  const elapsedText = formatElapsedSince(event.date, todayStr) ?? '';

  const fields = [
    event.title,
    event.notes ?? '',
    event.date,
    displayDate,
    anchorParts.weekday,
    anchorParts.fullDate,
    displayParts?.weekday ?? '',
    displayParts?.fullDate ?? '',
    event.time ?? '',
    formattedTime,
    recurrenceLabel,
    elapsedText,
  ];

  return normalizeArabicText(fields.join(' '));
}

/**
 * Searches across ALL stored events in the app regardless of date window.
 * Returns matching DisplayEventItems ordered by newest date first, then newest registration.
 */
export function searchAllEvents(
  events: PersonalEvent[],
  query: string,
  todayStr: string
): DisplayEventItem[] {
  const normalizedQuery = normalizeArabicText(query);
  if (!normalizedQuery) return [];

  const tokens = normalizedQuery.split(' ').filter(Boolean);
  const matches: DisplayEventItem[] = [];

  for (const event of events) {
    const nextOcc = getNextOccurrenceDate(event, todayStr);
    const displayDate = nextOcc ?? event.date;
    const haystack = buildEventSearchHaystack(event, displayDate, todayStr);

    const allTokensMatch = tokens.every((token) => haystack.includes(token));
    if (allTokensMatch) {
      matches.push({
        event,
        displayDate,
        isRecurringOccurrence: displayDate !== event.date,
      });
    }
  }

  return sortDisplayItemsNewestFirst(matches);
}
