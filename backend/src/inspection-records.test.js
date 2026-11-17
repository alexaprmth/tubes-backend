import './testing-env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInspectionReader } from './inspection-records.js';

const image = 'data:image/png;base64,YQ==';
const customer = { id: 'customer-1', role: 'CUSTOMER' };
const staff = { id: 'staff-1', role: 'STAFF', companyId: 'company-1' };

test('pemeriksaan awal dan akhir dapat dibaca kembali hanya oleh pihak rental yang berhak', async () => {
  const state = {
    rentals: [{ id: 'rental-1', customerId: 'customer-1', companyId: 'company-1', status: 'COMPLETED' }],
    inspections: [
      { id: 'before', rentalId: 'rental-1', type: 'BEFORE', submittedAt: '2026-11-01T00:00:00Z', staffChecklist: ['Bodi'], staffPhotos: [image], notes: 'Kondisi awal' },
      { id: 'after', rentalId: 'rental-1', type: 'AFTER', submittedAt: '2026-11-03T00:00:00Z', staffChecklist: ['Ban'], customerPhotos: [image], notes: 'Kondisi akhir' }
    ],
    fines: [{ rentalId: 'rental-1', damageItems: [{ type: 'BODY', amount: 10000 }] }]
  };
  const read = createInspectionReader({ database: null, state, bucketName: 'private' });
  const records = await read(staff, 'rental-1');
  assert.equal(records.before.notes, 'Kondisi awal');
  assert.equal(records.after.notes, 'Kondisi akhir');
  assert.deepEqual(records.before.checklist, ['Bodi']);
  assert.deepEqual(records.after.customerPhotos, [image]);
  assert.deepEqual(records.damageItems, [{ type: 'BODY', amount: 10000 }]);
  assert.equal((await read(customer, 'rental-1')).before.id, 'before');
  assert.equal((await read({ role: 'CENTRAL_ADMIN' }, 'rental-1')).after.id, 'after');
  await assert.rejects(read({ id: 'other', role: 'CUSTOMER' }, 'rental-1'), { status: 403 });
  await assert.rejects(read({ role: 'STAFF', companyId: 'company-2' }, 'rental-1'), { status: 403 });
  await assert.rejects(read({ role: 'STAFF' }, 'rental-1'), { status: 403 });
  await assert.rejects(read(staff, 'missing'), { status: 404 });
});

function fakeDatabase() {
  const calls = [];
  const rows = {
    rentals: [{ id: 'rental-1', company_id: 'company-1', customer_id: 'customer-1' }],
    inspections: [
      { id: 'old', rental_id: 'rental-1', type: 'BEFORE', notes: 'Lama', submitted_at: '2026-01-01T00:00:00Z' },
      { id: 'before', rental_id: 'rental-1', type: 'BEFORE', notes: 'Awal', submitted_at: '2026-01-02T00:00:00Z', customer_signature_path: image },
      { id: 'after', rental_id: 'rental-1', type: 'AFTER', notes: 'Akhir', submitted_at: '2026-01-03T00:00:00Z' }
    ],
    inspection_items: [{ inspection_id: 'before', item_key: 'Lampu' }, { inspection_id: 'after', item_key: 'Ban' }],
    inspection_photos: [
      { inspection_id: 'before', source: 'STAFF', storage_path: 'inspections/attempt/staff-1.jpg' },
      { inspection_id: 'after', source: 'CUSTOMER', storage_path: 'identity/other-person.jpg' }
    ],
    fines: [{ rental_id: 'rental-1', damage_items: [{ type: 'TIRE', amount: 12000 }] }]
  };
  const database = {
    from(table) {
      calls.push(table);
      let matching = rows[table] || [];
      const query = {
        select() { return this; },
        eq(key, value) { matching = matching.filter((row) => row[key] === value); return this; },
        in(key, values) { matching = matching.filter((row) => values.includes(row[key])); return Promise.resolve({ data: matching }); },
        order() { return Promise.resolve({ data: matching }); },
        maybeSingle() { return Promise.resolve({ data: matching[0] || null }); },
        then(resolve, reject) { return Promise.resolve({ data: matching }).then(resolve, reject); }
      };
      return query;
    },
    storage: { from(bucket) { assert.equal(bucket, 'private'); return { createSignedUrl: async (path, seconds) => { calls.push(`signed:${path}`); assert.equal(seconds, 600); return { data: { signedUrl: `https://storage.example/${path}?signed` } }; } }; } }
  };
  return { database, calls };
}

test('database memeriksa kepemilikan sebelum membaca detail dan menandatangani foto privat', async () => {
  const { database, calls } = fakeDatabase();
  const read = createInspectionReader({ database, state: null, bucketName: 'private' });
  await assert.rejects(read({ role: 'RENTAL_ADMIN', companyId: 'company-2' }, 'rental-1'), { status: 403 });
  assert.deepEqual(calls, ['rentals']);
  calls.length = 0;
  const records = await read(customer, 'rental-1');
  assert.equal(records.before.id, 'before');
  assert.equal(records.after.id, 'after');
  assert.deepEqual(records.before.checklist, ['Lampu']);
  assert.deepEqual(records.before.staffPhotos, ['https://storage.example/inspections/attempt/staff-1.jpg?signed']);
  assert.deepEqual(records.after.customerPhotos, [null]);
  assert.equal(records.before.customerSignature, image);
  assert.equal(records.before.hasCustomerSignature, true);
  assert.equal(calls.filter((call) => call.startsWith('signed:')).length, 1);
  assert.deepEqual(records.damageItems, [{ type: 'TIRE', amount: 12000 }]);
});
