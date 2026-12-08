import test from 'node:test';
import assert from 'node:assert/strict';
import type { PersonalEvent } from '../types/event';
import { parseBackupPayload, serializeBackupPayload } from './backupUtils';

test('serializeBackupPayload and parseBackupPayload round-trip events accurately', () => {
  const events: PersonalEvent[] = [
    {
      id: 'evt-1',
      title: 'قسط شهري',
      date: '2026-06-12',
      time: '10:30',
      notes: 'تحويل بنكي',
      recurrence: 'monthly',
      createdAt: 1000,
      updatedAt: 2000,
    },
    {
      id: 'evt-2',
      title: 'حدث بدون وقت',
      date: '2026-12-08',
      recurrence: 'none',
      createdAt: 3000,
      updatedAt: 3000,
    },
  ];

  const json = serializeBackupPayload(events, new Date('2026-12-08T12:00:00Z'));
  const parsed = parseBackupPayload(json);

  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], events[0]);
  assert.equal(parsed[1].time, undefined);
  assert.equal(parsed[1].recurrence, 'none');
});

test('parseBackupPayload rejects malformed JSON and invalid structures', () => {
  assert.throws(() => parseBackupPayload('{bad json'));
  assert.throws(() => parseBackupPayload('{"foo": "bar"}'));
  assert.throws(() =>
    parseBackupPayload(JSON.stringify({ events: [{ id: '', title: '', date: 'bad-date' }] }))
  );
});

test('parseBackupPayload sanitizes invalid optional fields while preserving valid events', () => {
  const raw = JSON.stringify({
    app: 'mawaeidi',
    version: 1,
    events: [
      {
        id: 'ok-1',
        title: '  موعد طبيب  ',
        date: '2026-12-10',
        time: '99:99',
        recurrence: 'unknown-type',
      },
      {
        id: 'bad-date',
        title: 'تاريخ خطأ',
        date: '2026-02-30',
      },
    ],
  });

  const parsed = parseBackupPayload(raw);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, 'ok-1');
  assert.equal(parsed[0].title, 'موعد طبيب');
  assert.equal(parsed[0].time, undefined);
  assert.equal(parsed[0].recurrence, 'none');
});
