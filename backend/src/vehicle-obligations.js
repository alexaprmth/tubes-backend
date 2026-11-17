import { randomUUID } from 'node:crypto';
import { supabase } from './db.js';
import { demoState } from './data/demoData.js';

const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const checkRole = (actor) => { if (!['RENTAL_ADMIN','CENTRAL_ADMIN'].includes(actor.role)) fail(403, 'Akses ditolak.'); };
const scope = (actor, companyId) => { checkRole(actor); if (actor.role !== 'CENTRAL_ADMIN' && actor.companyId !== companyId) fail(403, 'Akses perusahaan lain ditolak.'); };
const dbError = (error) => { if (['42P01','PGRST205'].includes(error?.code)) fail(503, 'Jalankan migrasi database 019 terlebih dahulu.'); if (error) fail(502, 'Data kewajiban kendaraan belum dapat diproses.'); };
const validDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + 'T00:00:00Z')) && new Date(value + 'T00:00:00Z').toISOString().slice(0,10) === value;
const map = (row) => ({ id: row.id, companyId: row.company_id, vehicleId: row.vehicle_id, category: row.category, title: row.title, dueDate: row.due_date, amount: Number(row.amount), status: row.status, paidDate: row.paid_date, notes: row.notes, createdAt: row.created_at });
demoState.vehicleObligations ||= [];

export async function listObligations(actor) {
  checkRole(actor);
  if (!supabase) return demoState.vehicleObligations.filter((r) => actor.role === 'CENTRAL_ADMIN' || r.companyId === actor.companyId);
  let query = supabase.from('vehicle_obligations').select('*').order('due_date', { ascending: true });
  if (actor.role !== 'CENTRAL_ADMIN') query = query.eq('company_id', actor.companyId);
  const { data, error } = await query; dbError(error); return (data || []).map(map);
}

export async function createObligation(actor, payload = {}) {
  checkRole(actor);
  if (!['TAX','STNK','INSURANCE','OTHER'].includes(payload.category) || typeof payload.title !== 'string' || !payload.title.trim() || payload.title.trim().length > 200 || !validDate(payload.dueDate) || !Number.isSafeInteger(payload.amount) || payload.amount < 0 || typeof (payload.notes || '') !== 'string' || (payload.notes || '').length > 1000) fail(400, 'Isi jenis, nama, tanggal, dan nominal dengan benar.');
  let vehicle;
  if (supabase) {
    const result = await supabase.from('vehicles').select('id,company_id').eq('id', payload.vehicleId).maybeSingle(); dbError(result.error); vehicle = result.data && { id: result.data.id, companyId: result.data.company_id };
  } else vehicle = demoState.vehicles.find((item) => item.id === payload.vehicleId);
  if (!vehicle) fail(404, 'Kendaraan tidak ditemukan.');
  scope(actor, vehicle.companyId);
  const row = { id: randomUUID(), company_id: vehicle.companyId, vehicle_id: vehicle.id, category: payload.category, title: payload.title.trim(), due_date: payload.dueDate, amount: payload.amount, status: 'PENDING', notes: (payload.notes || '').trim(), created_at: new Date().toISOString() };
  if (!supabase) { const item = map(row); demoState.vehicleObligations.push(item); return item; }
  const result = await supabase.from('vehicle_obligations').insert(row).select('*').single(); dbError(result.error); return map(result.data);
}

export async function finishObligation(actor, id, payload = {}) {
  checkRole(actor);
  if (!['PAID','CANCELLED'].includes(payload.status) || (payload.status === 'PAID' && !validDate(payload.paidDate))) fail(400, 'Tanggal pembayaran atau status tidak valid.');
  let item;
  if (supabase) {
    let query = supabase.from('vehicle_obligations').select('*').eq('id', id);
    if (actor.role !== 'CENTRAL_ADMIN') query = query.eq('company_id', actor.companyId);
    const result = await query.maybeSingle(); dbError(result.error); item = result.data && map(result.data);
  } else item = demoState.vehicleObligations.find((r) => r.id === id);
  if (!item) fail(404, 'Catatan tidak ditemukan.');
  scope(actor, item.companyId);
  if (item.status !== 'PENDING') fail(409, 'Catatan sudah selesai atau dibatalkan.');
  if (!supabase) { item.status = payload.status; item.paidDate = payload.status === 'PAID' ? payload.paidDate : null; return item; }
  const result = await supabase.from('vehicle_obligations').update({ status: payload.status, paid_date: payload.status === 'PAID' ? payload.paidDate : null }).eq('id', id).eq('company_id', item.companyId).eq('status', 'PENDING').select('*').maybeSingle(); dbError(result.error);
  if (!result.data) fail(409, 'Catatan sudah berubah. Muat ulang halaman.');
  return map(result.data);
}
