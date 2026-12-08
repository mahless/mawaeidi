import test from 'node:test';
import assert from 'node:assert/strict';
import type { PersonalEvent } from '../types/event';
import {
  addDaysToDateString,
  calculateElapsedParts,
  diffCalendarDays,
  formatArabicTime,
  formatElapsedSince,
  getLocalTodayString,
  getNextOccurrenceDate,
  getOccurrencesInWindow,
  getRelativeDayLabel,
  msUntilNextLocalMidnight,
  normalizeRecurrence,
  normalizeTimeString,
  parseLocalDateParts,
  partitionEventsForDisplay,
} from './dateUtils';

function makeEvent(
  overrides: Partial<PersonalEvent> & { id: string; title: string; date: string }
): PersonalEvent {
  return {
    recurrence: 'none',
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

test('getLocalTodayString uses local calendar components without UTC shift', () => {
  const lateEvening = new Date(2026, 11, 8, 23, 55, 0);
  assert.equal(getLocalTodayString(lateEvening), '2026-12-08');
});

test('parseLocalDateParts validates calendar overflow', () => {
  assert.deepEqual(parseLocalDateParts('2026-02-28'), { year: 2026, month: 2, day: 28 });
  assert.equal(parseLocalDateParts('2026-02-30'), null);
  assert.deepEqual(parseLocalDateParts('2024-02-29'), { year: 2024, month: 2, day: 29 });
  assert.equal(parseLocalDateParts('invalid'), null);
});

test('diffCalendarDays and addDaysToDateString handle month and year rollovers', () => {
  assert.equal(diffCalendarDays('2026-12-28', '2027-01-02'), 5);
  assert.equal(diffCalendarDays('2026-12-08', '2026-12-07'), -1);
  assert.equal(addDaysToDateString('2026-12-28', 5), '2027-01-02');
});

test('normalizeRecurrence defaults omitted or unknown values to none', () => {
  assert.equal(normalizeRecurrence(undefined), 'none');
  assert.equal(normalizeRecurrence('monthly'), 'monthly');
});

test('getOccurrencesInWindow handles daily, weekly, monthly, and yearly recurrence from past anchor dates', () => {
  const today = '2026-12-08';

  const daily = makeEvent({ id: 'd', title: 'دواء', date: '2026-11-01', recurrence: 'daily' });
  assert.deepEqual(getOccurrencesInWindow(daily, today), ['2026-12-08']);

  const weekly = makeEvent({ id: 'w', title: 'اجتماع', date: '2026-11-10', recurrence: 'weekly' });
  assert.deepEqual(getOccurrencesInWindow(weekly, today), ['2026-12-08', '2026-12-15']);

  const monthly = makeEvent({ id: 'm', title: 'قسط', date: '2026-06-12', recurrence: 'monthly' });
  assert.deepEqual(getOccurrencesInWindow(monthly, today), ['2026-12-12']);

  const yearly = makeEvent({ id: 'y', title: 'عيد ميلاد', date: '1995-12-15', recurrence: 'yearly' });
  assert.deepEqual(getOccurrencesInWindow(yearly, today), ['2026-12-15']);
});

test('monthly and yearly recurrence clamp end-of-month and leap-day dates cleanly', () => {
  const monthly31 = makeEvent({ id: 'm31', title: 'إيجار', date: '2026-01-31', recurrence: 'monthly' });
  assert.deepEqual(getOccurrencesInWindow(monthly31, '2026-02-25', 10), ['2026-02-28']);

  const leapBirthday = makeEvent({ id: 'leap', title: 'ذكرى', date: '2024-02-29', recurrence: 'yearly' });
  assert.deepEqual(getOccurrencesInWindow(leapBirthday, '2026-02-25', 10), ['2026-02-28']);
});

test('partitionEventsForDisplay orders today by newest registration and future/past by newest date first', () => {
  const today = '2026-12-08';
  const events: PersonalEvent[] = [
    makeEvent({ id: 'today-older-reg', title: 'صباحي', date: '2026-12-08', time: '08:00', createdAt: 100 }),
    makeEvent({ id: 'today-newer-reg', title: 'مسجل حديثا', date: '2026-12-08', time: '18:00', createdAt: 300 }),
    makeEvent({ id: 'today-mid-reg', title: 'أوسط', date: '2026-12-08', time: '07:00', createdAt: 200 }),
    makeEvent({ id: 'future-earlier', title: 'قريب', date: '2026-12-10', createdAt: 400 }),
    makeEvent({ id: 'future-later', title: 'أحدث تاريخ', date: '2026-12-15', createdAt: 150 }),
    makeEvent({ id: 'past-older', title: 'ماضي أقدم', date: '2025-10-01', createdAt: 500 }),
    makeEvent({ id: 'past-newer', title: 'ماضي أحدث', date: '2026-11-20', createdAt: 100 }),
  ];

  const { todayItems, futureItems, pastOnlyItems } = partitionEventsForDisplay(events, today);
  assert.deepEqual(
    todayItems.map((i) => i.event.id),
    ['today-newer-reg', 'today-mid-reg', 'today-older-reg']
  );
  assert.deepEqual(
    futureItems.map((i) => i.event.id),
    ['future-later', 'future-earlier']
  );
  assert.deepEqual(
    pastOnlyItems.map((i) => i.event.id),
    ['past-newer', 'past-older']
  );
});

test('getNextOccurrenceDate finds future occurrence for far recurring past events', () => {
  const event = makeEvent({ id: 'far', title: 'عيد زواج', date: '2020-04-10', recurrence: 'yearly' });
  assert.equal(getNextOccurrenceDate(event, '2026-12-08'), '2027-04-10');
});

test('calculateElapsedParts and formatElapsedSince compute exact calendar duration', () => {
  assert.equal(formatElapsedSince('2026-12-08', '2026-12-08'), null);
  assert.equal(formatElapsedSince('2026-12-10', '2026-12-08'), null);

  assert.deepEqual(calculateElapsedParts('2025-10-01', '2026-12-08'), {
    years: 1,
    months: 2,
    days: 7,
  });
  assert.equal(formatElapsedSince('1988-10-01', '2026-12-08'), 'مضى 38 سنة وشهران');
  assert.equal(formatElapsedSince('2025-10-01', '2026-12-08'), 'مضى سنة وشهران');
  assert.equal(formatElapsedSince('2024-12-01', '2026-12-08'), 'مضى سنتان');
  assert.equal(formatElapsedSince('2026-12-07', '2026-12-08'), 'مضى يوم');
  assert.equal(formatElapsedSince('2026-11-08', '2026-12-08'), 'مضى شهر');
  assert.equal(formatElapsedSince('2026-01-31', '2026-03-01'), 'مضى 29 يومًا');
});

test('formatArabicTime and getRelativeDayLabel format human-friendly Arabic strings', () => {
  assert.equal(normalizeTimeString('09:05'), '09:05');
  assert.equal(normalizeTimeString('25:00'), undefined);
  assert.equal(formatArabicTime('00:30'), '12:30 ص');
  assert.equal(formatArabicTime('14:05'), '2:05 م');
  assert.equal(formatArabicTime(''), null);

  assert.equal(getRelativeDayLabel(0), 'اليوم');
  assert.equal(getRelativeDayLabel(1), 'غدًا');
  assert.equal(getRelativeDayLabel(2), 'بعد غد');
  assert.equal(getRelativeDayLabel(5), 'بعد 5 أيام');
  assert.equal(getRelativeDayLabel(-3), 'تاريخ سابق');
});

test('msUntilNextLocalMidnight returns positive delay to next local midnight', () => {
  const sample = new Date(2026, 11, 8, 23, 59, 0, 0);
  assert.equal(msUntilNextLocalMidnight(sample), 61_000);
});
