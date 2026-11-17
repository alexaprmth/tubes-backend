import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCalendarEntries, calendarActualSummary, calendarDayFacts, calendarDayLabels, calendarReservationStatus, matchesCalendarActivity, prepareCalendarRecords } from './reservationCalendar.js';

const reservation = (overrides = {}) => ({ id: 'r1', status: 'CONFIRMED', startDate: '2026-11-20', endDate: '2026-11-23', ...overrides });
const record = (item, rental = null, today = '2026-11-26', actualAvailable = true) =>
  prepareCalendarRecords([item], rental ? [rental] : [], today, actualAvailable)[0];
const format = (day) => day;

test('jadwal serah terima, masa sewa, dan pengembalian dapat dipilih tanpa menganggapnya kejadian aktual', () => {
  const item = record(reservation());
  assert.equal(matchesCalendarActivity(item, '2026-11-20', 'HANDOVER'), true);
  assert.equal(matchesCalendarActivity(item, '2026-11-21', 'RENTAL'), true);
  assert.equal(matchesCalendarActivity(item, '2026-11-23', 'RETURN'), true);
  assert.equal(matchesCalendarActivity(item, '2026-11-24', 'ALL'), false);
  assert.equal(calendarDayFacts(item, '2026-11-21').actualPeriod, false);
  assert.match(calendarActualSummary(item, format), /Belum ada catatan serah terima/);
});

test('serah terima berbeda dari jadwal dan pengembalian terlambat tetap muncul pada tanggal sebenarnya', () => {
  const item = record(reservation({ status: 'COMPLETED' }), {
    reservationId: 'r1', status: 'COMPLETED', handoverAt: '2026-11-20T18:00:00Z', actualReturnDate: '2026-11-25', returnedAt: '2026-11-25T04:00:00Z'
  });
  assert.equal(item.actualHandover, '2026-11-21');
  assert.equal(matchesCalendarActivity(item, '2026-11-21', 'HANDOVER'), true);
  assert.equal(calendarDayFacts(item, '2026-11-24').overdue, true);
  assert.equal(matchesCalendarActivity(item, '2026-11-24', 'RENTAL'), true);
  assert.equal(matchesCalendarActivity(item, '2026-11-25', 'RETURN'), true);
  assert.equal(calendarDayFacts(item, '2026-11-25').overdue, true);
  assert.equal(matchesCalendarActivity(item, '2026-11-26', 'ALL'), false);
  assert.match(calendarActualSummary(item, format), /Diserahkan 2026-11-21 · dikembalikan 2026-11-25/);
});

test('pengembalian lebih awal tidak ditampilkan sebagai kendaraan yang masih disewa', () => {
  const item = record(reservation({ status: 'RENTED' }), {
    reservationId: 'r1', status: 'RETURN_PENDING_REVIEW', handoverAt: '2026-11-20T01:00:00Z', actualReturnDate: '2026-11-22', returnedAt: '2026-11-22T02:00:00Z'
  });
  const due = calendarDayFacts(item, '2026-11-23');
  assert.equal(due.plannedReturn, true);
  assert.equal(due.actualPeriod, false);
  assert.equal(due.overdue, false);
  assert.match(calendarActualSummary(item, format), /dikembalikan 2026-11-22/);
  assert.equal(calendarReservationStatus(item).key, 'RETURN_PENDING');
  assert.ok(calendarDayLabels(item, '2026-11-22').some((label) => label.text === 'Pengembalian tercatat'));
});

test('rental aktif yang melewati jadwal ditandai terlambat sampai hari ini, bukan diproyeksikan ke masa depan', () => {
  const item = record(reservation({ status: 'RENTED' }), {
    reservationId: 'r1', status: 'ACTIVE', handoverAt: '2026-11-20T01:00:00Z'
  }, '2026-11-24');
  assert.equal(calendarDayFacts(item, '2026-11-24').overdue, true);
  assert.match(calendarActualSummary(item, format), /belum dikembalikan · terlambat/);
  assert.equal(matchesCalendarActivity(item, '2026-11-25', 'ALL'), false);
});

test('reservasi dibatalkan atau kedaluwarsa hanya muncul sebagai riwayat jadwal, bukan masa sewa aktif', () => {
  for (const status of ['CANCELLED', 'EXPIRED']) {
    const item = record(reservation({ status }));
    assert.equal(matchesCalendarActivity(item, '2026-11-20', 'HANDOVER'), true);
    assert.equal(matchesCalendarActivity(item, '2026-11-21', 'RENTAL'), false);
    assert.equal(matchesCalendarActivity(item, '2026-11-21', 'ALL'), true);
    assert.ok(calendarDayLabels(item, '2026-11-21').some((label) => label.text === (status === 'EXPIRED' ? 'Jadwal kedaluwarsa' : 'Jadwal dibatalkan')));
    assert.equal(matchesCalendarActivity(item, '2026-11-23', 'RETURN'), true);
    assert.match(calendarActualSummary(item, format), /tidak dihitung sedang disewa/);
  }
});

test('angka kalender menghitung setiap reservasi satu kali pada satu tanggal dan mengikuti kategori', () => {
  const item = record(reservation({ status: 'RENTED' }), {
    reservationId: 'r1', status: 'ACTIVE', handoverAt: '2026-11-20T01:00:00Z'
  }, '2026-11-22');
  const all = buildCalendarEntries([item], '2026-11', 'ALL');
  assert.equal(all.filter((entry) => entry.day === '2026-11-20').length, 1);
  assert.equal(buildCalendarEntries([item], '2026-11', 'HANDOVER').filter((entry) => entry.day === '2026-11-20').length, 1);
  assert.equal(buildCalendarEntries([item], '2026-11', 'RETURN').filter((entry) => entry.day === '2026-11-23').length, 1);
});

test('tanggal pengembalian memakai tanggal aktual, dengan waktu pencatatan WITA sebagai cadangan', () => {
  const withDate = record(reservation({ status: 'COMPLETED' }), { reservationId: 'r1', status: 'COMPLETED', actualReturnDate: '2026-11-22', returnedAt: '2026-11-23T16:01:00Z' });
  const fallback = record(reservation({ status: 'COMPLETED' }), { reservationId: 'r1', status: 'COMPLETED', returnedAt: '2026-11-23T16:01:00Z' });
  assert.equal(withDate.actualReturn, '2026-11-22');
  assert.equal(fallback.actualReturn, '2026-11-24');
});

test('data rental gagal dimuat tidak dianggap belum diserahkan atau masih terlambat', () => {
  const item = record(reservation({ status: 'RENTED' }), { reservationId: 'r1', status: 'ACTIVE', handoverAt: '2026-11-20T01:00:00Z' }, '2026-11-26', false);
  assert.equal(calendarActualSummary(item, format), 'Kondisi sebenarnya belum dapat dimuat.');
  assert.equal(calendarReservationStatus(item).key, 'UNKNOWN');
  assert.equal(matchesCalendarActivity(item, '2026-11-24', 'ALL'), false);
  assert.equal(calendarDayFacts(item, '2026-11-21').actualPeriod, false);
});
