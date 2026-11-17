import { randomUUID } from 'node:crypto';
import { supabase } from './db.js';
import { demoState } from './data/demoData.js';
import { storageInfo, uploadDataUrl } from './storage.js';
import { rpc } from './operations.js';
import { storedVehiclePhoto, vehiclePhotoUrl } from './vehicle-photo-url.js';

const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const allowed = (actor, companyId) => {
  if (!['RENTAL_ADMIN', 'CENTRAL_ADMIN'].includes(actor.role) ||
      (actor.role !== 'CENTRAL_ADMIN' && actor.companyId !== companyId)) {
    fail(403, 'Anda tidak dapat mengelola kendaraan perusahaan ini.');
  }
};
export function validateVehiclePhoto(value) {
  if (typeof value !== 'string') fail(400, 'Pilih foto JPG, PNG, atau WebP.');
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) fail(400, 'Pilih foto JPG, PNG, atau WebP.');
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > 2 * 1024 * 1024) fail(400, 'Ukuran foto maksimal 2 MB.');
  const signatures = {
    jpeg: bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
    png: bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])),
    webp: bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP'
  };
  if (!signatures[match[1]]) fail(400, 'Isi foto tidak sesuai dengan jenis file.');
  return value;
}

export async function saveVehiclePhoto(actor, id, value) {
  validateVehiclePhoto(value);
  if (!supabase) {
    const vehicle = demoState.vehicles.find((item) => item.id === id);
    if (!vehicle) fail(404, 'Kendaraan tidak ditemukan.');
    allowed(actor, vehicle.companyId);
    vehicle.image = value;
    return vehiclePhotoUrl(id, value);
  }
  const found = await supabase.from('vehicles').select('id,company_id').eq('id', id).maybeSingle();
  if (found.error) fail(502, 'Data kendaraan tidak dapat dibaca.');
  if (!found.data) fail(404, 'Kendaraan tidak ditemukan.');
  allowed(actor, found.data.company_id);
  const image = await uploadDataUrl(value, { folder: 'vehicles', ownerId: `${id}-${randomUUID()}`, fileName: 'photo' });
  const result = await supabase.from('vehicles').update({ image_url: image }).eq('id', id).eq('company_id', found.data.company_id).select('id').maybeSingle();
  if (result.error || !result.data) fail(502, 'Foto belum dapat disimpan. Silakan coba lagi.');
  return vehiclePhotoUrl(id, image);
}

export async function loadVehiclePhoto(id) {
  if (!supabase) fail(404, 'Foto tidak ditemukan.');
  const row = await supabase.from('vehicles').select('image_url').eq('id', id).maybeSingle();
  const image = row.data?.image_url;
  if (row.error || !storedVehiclePhoto.test(image || '')) fail(404, 'Foto tidak ditemukan.');
  const result = await supabase.storage.from(storageInfo.bucket).download(image);
  if (result.error || !result.data) fail(404, 'Foto tidak ditemukan.');
  const extension = image.split('.').pop();
  return { data: Buffer.from(await result.data.arrayBuffer()), contentType: extension === 'jpg' ? 'image/jpeg' : `image/${extension}` };
}

export async function archiveVehicle(actor, id) {
  if (supabase) {
    try { return await rpc('transrent_archive_vehicle', { p_actor: actor.id, p_vehicle: id }); }
    catch (error) {
      if (error.status === 503) fail(503, 'Penghapusan armada belum siap. Jalankan migrasi database 018.');
      throw error;
    }
  }
  const vehicle = demoState.vehicles.find((item) => item.id === id);
  if (!vehicle) fail(404, 'Kendaraan tidak ditemukan.');
  allowed(actor, vehicle.companyId);
  if (demoState.rentals.some((r) => r.vehicleId === id && ['SCHEDULED','ACTIVE','RETURN_PENDING_REVIEW'].includes(r.status)) ||
      demoState.reservations.some((r) => r.vehicleId === id && (r.status === 'CONFIRMED' || (r.status === 'PENDING_PAYMENT' && (!r.expiresAt || new Date(r.expiresAt) > new Date()))))) {
    fail(409, 'Selesaikan reservasi dan rental kendaraan sebelum menghapusnya.');
  }
  if (demoState.maintenances.some((m) => m.vehicleId === id && ['SCHEDULED','IN_PROGRESS'].includes(m.status))) {
    fail(409, 'Selesaikan atau batalkan perawatan sebelum menghapus kendaraan.');
  }
  vehicle.status = 'INACTIVE';
  return { id, status: 'INACTIVE' };
}
