import test from 'node:test';
import assert from 'node:assert/strict';
import { scheduleDay, scheduleGroup } from './scheduleDates.js';

test('tanggal pemeriksaan mengikuti WITA sedangkan tanggal jadwal tidak bergeser', () => {
  assert.equal(scheduleDay('2026-11-16'), '2026-11-16');
  assert.equal(scheduleDay('2026-11-16T15:59:00Z'), '2026-11-16');
  assert.equal(scheduleDay('2026-11-16T16:01:00Z'), '2026-11-17');
  assert.equal(scheduleDay('bukan tanggal'), '');
});

test('jadwal dipisahkan berdasarkan hari ini, besok, terlewat, dan berikutnya', () => {
  const today = '2026-12-31';
  const tomorrow = '2027-01-01';
  assert.equal(scheduleGroup('2026-12-30', today, tomorrow), 'PAST');
  assert.equal(scheduleGroup(today, today, tomorrow), 'TODAY');
  assert.equal(scheduleGroup(tomorrow, today, tomorrow), 'TOMORROW');
  assert.equal(scheduleGroup('2027-01-02', today, tomorrow), 'LATER');
  assert.equal(scheduleGroup('', today, tomorrow), 'UNKNOWN');
});
