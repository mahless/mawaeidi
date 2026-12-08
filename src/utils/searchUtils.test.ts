import test from 'node:test';
import assert from 'node:assert/strict';
import type { PersonalEvent } from '../types/event';
import { normalizeArabicText, searchAllEvents } from './searchUtils';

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

test('normalizeArabicText normalizes alef, taa marbuta, alef maksura, tashkeel, and numerals', () => {
  assert.equal(normalizeArabicText('أَحْمَد إِبْرَاهِيم آدَم'), 'احمد ابراهيم ادم');
  assert.equal(normalizeArabicText('سيارة جديدة'), normalizeArabicText('سياره جديده'));
  assert.equal(normalizeArabicText('مستشفى مصطفى'), normalizeArabicText('مستشفي مصطفي'));
  assert.equal(normalizeArabicText('١٤:٣٠'), '14:30');
});

test('searchAllEvents matches Arabic orthographic variants across past, 10-day, and far-future events', () => {
  const today = '2026-12-08';
  const events: PersonalEvent[] = [
    makeEvent({
      id: 'past-car',
      title: 'صيانة السيارة الأولى',
      date: '2025-10-01',
      notes: 'في ورشة المدينة',
      createdAt: 100,
    }),
    makeEvent({
      id: 'far-hospital',
      title: 'مراجعة مستشفى الأمل',
      date: '2027-03-15',
      createdAt: 200,
    }),
    makeEvent({
      id: 'today-dentist',
      title: 'موعد طبيب الأسنان',
      date: '2026-12-08',
      createdAt: 300,
    }),
  ];

  // Search using ه instead of ة and ا instead of أ/إ
  const carResults = searchAllEvents(events, 'صيانه السياره الاولي', today);
  assert.deepEqual(carResults.map((r) => r.event.id), ['past-car']);

  // Search using ي instead of ى and ا instead of أ across far future events (>10 days)
  const hospitalResults = searchAllEvents(events, 'مستشفي الامل', today);
  assert.deepEqual(hospitalResults.map((r) => r.event.id), ['far-hospital']);

  // Multi-token search across title + notes
  const noteResults = searchAllEvents(events, 'صيانه المدينه', today);
  assert.deepEqual(noteResults.map((r) => r.event.id), ['past-car']);

  // Search matching all alef variants orders newest date first
  const allMatches = searchAllEvents(events, 'ال', today);
  assert.deepEqual(
    allMatches.map((r) => r.event.id),
    ['far-hospital', 'today-dentist', 'past-car']
  );
});
