import { supabase } from './db.js';
import { demoState } from './data/demoData.js';

// Akses hanya untuk pengelola perusahaan terkait. Admin Pusat tidak mengakses
// rincian transaksi operasional perusahaan rental.
export async function listRevenueShare(actor) {
  if (actor.role !== 'RENTAL_ADMIN' || !actor.companyId) {
    throw Object.assign(new Error('Hanya pengelola rental dapat melihat bagi hasil perusahaan.'), { status: 403 });
  }
  if (!supabase) {
    const entries = [];
    for (const snapshot of demoState.revenueSnapshots || []) {
      const reservation = demoState.reservations.find(item => item.id === snapshot.reservationId && item.companyId === actor.companyId);
      if (!reservation) continue;
      const payment = demoState.payments.find(item => item.reservationId === reservation.id && ['PAID', 'REFUNDED'].includes(item.status));
      if (!payment) continue;
      const add = (kind, amount, createdAt) => {
        const platform = Math.trunc(amount / 10);
        entries.push({ id: `${reservation.id}-${kind}`, reservationId: reservation.id, kind, baseAmount: amount, platformAmount: platform, rentalAmount: amount - platform, createdAt });
      };
      add('RENT', reservation.rentalAmount, payment.paidAt);
      if (reservation.status === 'CANCELLED') add('RENT_REVERSAL', -reservation.rentalAmount, reservation.cancellation?.cancelledAt || payment.paidAt);
      const rental = demoState.rentals.find(item => item.reservationId === reservation.id && item.status === 'COMPLETED');
      if (rental) add('FINE', demoState.fines.filter(item => item.rentalId === rental.id && item.status !== 'CANCELLED').reduce((sum, item) => sum + item.amount, 0), rental.completedAt || payment.paidAt);
    }
    return entries.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }
  let rows = [], offset = 0;
  while (true) {
    const { data, error } = await supabase.from('revenue_share_entries')
      .select('id,reservation_id,kind,base_amount,platform_amount,rental_amount,created_at')
      .eq('company_id', actor.companyId).order('id').range(offset, offset + 999);
    if (error) throw Object.assign(new Error('Pencatatan bagi hasil belum tersedia. Pastikan pembaruan database sudah diterapkan.'), { status: 503 });
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
    offset += 1000;
  }
  return rows.map(row => ({ id: row.id, reservationId: row.reservation_id, kind: row.kind,
    baseAmount: Number(row.base_amount), platformAmount: Number(row.platform_amount),
    rentalAmount: Number(row.rental_amount), createdAt: row.created_at })).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export async function rentalOrderCount(actor) {
  if (actor.role !== 'RENTAL_ADMIN' || !actor.companyId) throw Object.assign(new Error('Akses tidak diizinkan.'), { status: 403 });
  if (!supabase) return demoState.reservations.filter(item => item.companyId === actor.companyId).length;
  const { count, error } = await supabase.from('reservations').select('id', { count: 'exact', head: true }).eq('company_id', actor.companyId);
  if (error || count == null) throw Object.assign(new Error('Jumlah pesanan belum tersedia.'), { status: 503 });
  return count;
}

// Ringkasan pusat hanya memuat total, tanpa identitas perusahaan atau reservasi.
export async function centralRevenueSummary(actor) {
  if (actor.role !== 'CENTRAL_ADMIN') throw Object.assign(new Error('Akses tidak diizinkan.'), { status: 403 });
  if (!supabase) {
    let platform = 0;
    for (const company of demoState.companies || []) {
      const entries = await listRevenueShare({ role: 'RENTAL_ADMIN', companyId: company.id });
      platform += entries.reduce((sum, entry) => sum + entry.platformAmount, 0);
    }
    return { platformAmount: platform };
  }
  let platform = 0, offset = 0;
  const size = 1000;
  while (true) {
    const { data, error } = await supabase.from('revenue_share_entries').select('platform_amount').order('id').range(offset, offset + size - 1);
    if (error) throw Object.assign(new Error('Ringkasan bagi hasil belum tersedia.'), { status: 503 });
    for (const row of data || []) platform += Number(row.platform_amount);
    if (!data || data.length < size) break;
    offset += size;
  }
  return { platformAmount: platform };
}
