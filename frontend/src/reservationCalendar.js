import { scheduleDay } from './scheduleDates.js';

const cancelledStatuses = new Set(['CANCELLED', 'EXPIRED']);

export function prepareCalendarRecords(reservations, rentals, today, actualAvailable = true) {
  const rentalsByReservation = new Map((actualAvailable ? rentals : []).map((rental) => [rental.reservationId, rental]));
  return reservations.map((reservation) => {
    const rental = rentalsByReservation.get(reservation.id) || null;
    const actualHandover = scheduleDay(rental?.handoverAt);
    const actualReturn = scheduleDay(rental?.actualReturnDate) || scheduleDay(rental?.returnedAt);
    return {
      reservation,
      rental,
      today,
      actualAvailable,
      plannedStart: scheduleDay(reservation.startDate),
      plannedEnd: scheduleDay(reservation.endDate),
      actualHandover,
      actualReturn,
      cancelled: cancelledStatuses.has(reservation.status),
      active: rental?.status === 'ACTIVE' && !actualReturn
    };
  });
}

export function calendarDayFacts(record, day) {
  if (!day) return { plannedHandover: false, plannedReturn: false, plannedPeriod: false, cancelledPeriod: false, actualHandover: false, actualReturn: false, actualPeriod: false, overdue: false };
  const plannedHandover = day === record.plannedStart;
  const plannedReturn = day === record.plannedEnd;
  const insidePlannedPeriod = Boolean(record.plannedStart && record.plannedEnd && day >= record.plannedStart && day <= record.plannedEnd);
  const plannedPeriod = !record.cancelled && insidePlannedPeriod;
  const cancelledPeriod = record.cancelled && insidePlannedPeriod;
  const actualHandover = Boolean(record.actualHandover && day === record.actualHandover && day <= record.today);
  const actualReturn = Boolean(record.actualReturn && day === record.actualReturn && day <= record.today);
  const actualEnd = record.actualReturn || (record.active ? record.today : '');
  const actualPeriod = !record.cancelled && Boolean(record.actualHandover && actualEnd && day >= record.actualHandover && day <= actualEnd && day <= record.today);
  const overdue = !record.cancelled && Boolean(record.plannedEnd && day > record.plannedEnd && day <= record.today &&
    ((record.actualHandover && actualEnd && day >= record.actualHandover && day <= actualEnd) ||
     (record.active && !record.actualHandover && day === record.today)));
  return { plannedHandover, plannedReturn, plannedPeriod, cancelledPeriod, actualHandover, actualReturn, actualPeriod, overdue };
}

export function matchesCalendarActivity(record, day, category = 'ALL') {
  if (!day) {
    if (category === 'ALL') return true;
    if (category === 'HANDOVER') return Boolean(record.plannedStart || record.actualHandover);
    if (category === 'RETURN') return Boolean(record.plannedEnd || record.actualReturn);
    if (category === 'RENTAL') return !record.cancelled && Boolean((record.plannedStart && record.plannedEnd) || record.actualHandover || record.active);
    return false;
  }
  const facts = calendarDayFacts(record, day);
  const handover = facts.plannedHandover || facts.actualHandover;
  const returned = facts.plannedReturn || facts.actualReturn;
  const rental = facts.plannedPeriod || facts.actualPeriod || facts.overdue;
  if (category === 'HANDOVER') return handover;
  if (category === 'RETURN') return returned;
  if (category === 'RENTAL') return rental;
  return handover || returned || rental || facts.cancelledPeriod;
}

export function calendarDayLabels(record, day, category = 'ALL') {
  const facts = calendarDayFacts(record, day);
  const labels = [];
  const show = (type) => category === 'ALL' || category === type;
  if (show('HANDOVER') && facts.plannedHandover) labels.push({ kind: 'planned', text: 'Jadwal serah terima' });
  if (show('HANDOVER') && facts.actualHandover) labels.push({ kind: 'actual', text: 'Serah terima tercatat' });
  if (category === 'ALL' && facts.cancelledPeriod && !facts.plannedHandover && !facts.plannedReturn) labels.push({ kind: 'planned', text: record.reservation.status === 'EXPIRED' ? 'Jadwal kedaluwarsa' : 'Jadwal dibatalkan' });
  if (show('RENTAL') && facts.plannedPeriod) labels.push({ kind: 'planned', text: 'Masa sewa · jadwal' });
  if (show('RENTAL') && facts.actualPeriod && !facts.actualReturn && !facts.overdue) labels.push({ kind: 'actual', text: 'Kendaraan dalam masa sewa' });
  if (show('RETURN') && facts.plannedReturn) labels.push({ kind: 'planned', text: 'Jadwal pengembalian' });
  if (show('RETURN') && facts.actualReturn) labels.push({ kind: 'actual', text: 'Pengembalian tercatat' });
  if ((show('RENTAL') || show('RETURN')) && facts.overdue) labels.push({ kind: 'warning', text: 'Terlambat dari jadwal' });
  return labels;
}

export function calendarActualSummary(record, formatDay) {
  if (record.cancelled) return record.reservation.status === 'EXPIRED' ? 'Reservasi kedaluwarsa; kendaraan tidak dihitung sedang disewa.' : 'Reservasi dibatalkan; kendaraan tidak dihitung sedang disewa.';
  if (!record.actualAvailable) return 'Kondisi sebenarnya belum dapat dimuat.';
  if (!record.rental) {
    return ['RENTED', 'COMPLETED'].includes(record.reservation.status)
      ? 'Catatan rental belum tersedia.'
      : 'Belum ada catatan serah terima.';
  }
  const parts = [];
  if (record.actualHandover) parts.push(`Diserahkan ${formatDay(record.actualHandover)}`);
  else if (record.active) parts.push('Sedang disewa; tanggal serah terima belum tersedia');
  else parts.push('Tanggal serah terima belum tersedia');
  if (record.actualReturn) parts.push(`dikembalikan ${formatDay(record.actualReturn)}`);
  else if (record.active) parts.push(record.plannedEnd && record.today > record.plannedEnd ? 'belum dikembalikan · terlambat' : 'belum dikembalikan');
  else if (['RETURN_PENDING_REVIEW', 'COMPLETED'].includes(record.rental.status)) parts.push('tanggal pengembalian belum tersedia');
  return parts.join(' · ') + '.';
}

export function calendarReservationStatus(record) {
  const status = record.reservation.status;
  if (['RENTED', 'ACTIVE', 'RETURN_PENDING_REVIEW'].includes(status)) {
    if (!record.actualAvailable || !record.rental) return { key: 'UNKNOWN', value: 'PENDING', label: 'Kondisi belum tersedia' };
    if (record.rental.status === 'COMPLETED') return { key: 'COMPLETED', value: 'COMPLETED', label: 'Selesai' };
    if (record.actualReturn || record.rental.status === 'RETURN_PENDING_REVIEW') return { key: 'RETURN_PENDING', value: 'RETURN_PENDING_REVIEW', label: 'Menunggu penyelesaian' };
    if (record.rental.status === 'ACTIVE') return { key: 'RENTED', value: 'RENTED', label: 'Sedang disewa' };
    return { key: 'UNKNOWN', value: 'PENDING', label: 'Kondisi belum tersedia' };
  }
  if (['CANCELLED', 'EXPIRED'].includes(status)) return { key: 'CANCELLED', value: status };
  if (status === 'PENDING_PAYMENT') return { key: 'PAYMENT', value: status };
  return { key: status, value: status };
}

export function buildCalendarEntries(records, month, category) {
  if (!/^\d{4}-\d{2}$/.test(month)) return [];
  const [year, monthIndex] = month.split('-').map(Number);
  const totalDays = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();
  const entries = [];
  for (let date = 1; date <= totalDays; date++) {
    const day = `${month}-${String(date).padStart(2, '0')}`;
    for (const record of records) if (matchesCalendarActivity(record, day, category)) entries.push({ day });
  }
  return entries;
}
