import { supabase } from './db.js';
import { demoState } from './data/demoData.js';
import { storageInfo } from './storage.js';

const allowedRoles = new Set(['CUSTOMER', 'STAFF', 'RENTAL_ADMIN', 'CENTRAL_ADMIN']);
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };

const assertRentalAccess = (actor, rental) => {
  if (!actor || !allowedRoles.has(actor.role)) fail(403, 'Akun tidak dapat melihat pemeriksaan ini.');
  if (actor.role === 'CENTRAL_ADMIN') return;
  if (actor.role === 'CUSTOMER' && rental.customerId === actor.id) return;
  if (['STAFF', 'RENTAL_ADMIN'].includes(actor.role) && actor.companyId && rental.companyId === actor.companyId) return;
  fail(403, 'Akun tidak dapat melihat pemeriksaan rental ini.');
};

// Accept only image data produced by the inspection form or private inspection storage paths.
const embeddedImage = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i;
const inspectionPath = /^inspections\/[A-Za-z0-9_/-]+\.(?:png|jpe?g|webp)$/i;

export const createInspectionReader = ({ database, state, bucketName }) => {
  const imageUrl = async (value) => {
    if (typeof value !== 'string') return null;
    if (embeddedImage.test(value)) return value;
    if (!database || !inspectionPath.test(value)) return null;
    try {
      const { data, error } = await database.storage.from(bucketName).createSignedUrl(value, 600);
      return error ? null : data?.signedUrl || null;
    } catch {
      return null;
    }
  };

  const present = async (record) => ({
    id: record.id,
    type: record.type,
    submittedAt: record.submittedAt || null,
    notes: record.notes || '',
    checklist: record.checklist || [],
    staffPhotos: await Promise.all((record.staffPhotos || []).map(imageUrl)),
    customerPhotos: await Promise.all((record.customerPhotos || []).map(imageUrl)),
    customerSignature: await imageUrl(record.customerSignature),
    hasCustomerSignature: Boolean(record.customerSignature)
  });

  return async (actor, rentalId) => {
    if (!actor || !allowedRoles.has(actor.role)) fail(403, 'Akun tidak dapat melihat pemeriksaan ini.');
    let records;
    let damageItems;

    if (!database) {
      const rental = state.rentals.find((item) => item.id === rentalId);
      if (!rental) fail(404, 'Rental tidak ditemukan.');
      assertRentalAccess(actor, rental);
      records = state.inspections.filter((item) => item.rentalId === rentalId).map((item) => ({
        id: item.id, type: item.type, submittedAt: item.submittedAt, notes: item.notes,
        checklist: item.staffChecklist, staffPhotos: item.staffPhotos,
        customerPhotos: item.customerPhotos, customerSignature: item.customerSignature
      }));
      damageItems = state.fines.filter((fine) => fine.rentalId === rentalId).flatMap((fine) => fine.damageItems || []);
    } else {
      const rentalResult = await database.from('rentals').select('id,company_id,customer_id').eq('id', rentalId).maybeSingle();
      if (rentalResult.error) fail(502, 'Data rental tidak dapat dimuat. Coba lagi.');
      if (!rentalResult.data) fail(404, 'Rental tidak ditemukan.');
      assertRentalAccess(actor, { companyId: rentalResult.data.company_id, customerId: rentalResult.data.customer_id });

      const [inspectionResult, finesResult] = await Promise.all([
        database.from('inspections').select('id,rental_id,type,customer_signature_path,notes,submitted_at').eq('rental_id', rentalId).order('submitted_at', { ascending: false }),
        database.from('fines').select('damage_items').eq('rental_id', rentalId)
      ]);
      if (inspectionResult.error || finesResult.error) fail(502, 'Hasil pemeriksaan tidak dapat dimuat. Coba lagi.');

      const rows = inspectionResult.data || [];
      const ids = rows.map((item) => item.id);
      const [itemsResult, photosResult] = ids.length ? await Promise.all([
        database.from('inspection_items').select('inspection_id,item_key').in('inspection_id', ids),
        database.from('inspection_photos').select('inspection_id,source,storage_path').in('inspection_id', ids)
      ]) : [{ data: [] }, { data: [] }];
      if (itemsResult.error || photosResult.error) fail(502, 'Rincian pemeriksaan tidak dapat dimuat. Coba lagi.');

      records = rows.map((row) => ({
        id: row.id, type: row.type, submittedAt: row.submitted_at, notes: row.notes,
        checklist: (itemsResult.data || []).filter((item) => item.inspection_id === row.id).map((item) => item.item_key),
        staffPhotos: (photosResult.data || []).filter((photo) => photo.inspection_id === row.id && photo.source === 'STAFF').map((photo) => photo.storage_path),
        customerPhotos: (photosResult.data || []).filter((photo) => photo.inspection_id === row.id && photo.source === 'CUSTOMER').map((photo) => photo.storage_path),
        customerSignature: row.customer_signature_path
      }));
      damageItems = (finesResult.data || []).flatMap((fine) => Array.isArray(fine.damage_items) ? fine.damage_items : []);
    }

    records.sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0));
    const before = records.find((item) => item.type === 'BEFORE');
    const after = records.find((item) => item.type === 'AFTER');
    return {
      before: before ? await present(before) : null,
      after: after ? await present(after) : null,
      damageItems
    };
  };
};

export const getRentalInspections = createInspectionReader({ database: supabase, state: demoState, bucketName: storageInfo.bucket });
