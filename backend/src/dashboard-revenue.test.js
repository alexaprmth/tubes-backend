import { test } from 'node:test';
import assert from 'node:assert/strict';
import { centralRevenueSummary, rentalOrderCount } from './revenue-share.js';
import { demoState } from './data/demoData.js';

test('ringkasan pusat hanya mengembalikan total dan dibatasi berdasarkan peran', async () => {
  const result = await centralRevenueSummary({ role: 'CENTRAL_ADMIN' });
  assert.deepEqual(Object.keys(result), ['platformAmount']);
  assert.equal(typeof result.platformAmount, 'number');
  await assert.rejects(() => centralRevenueSummary({ role: 'RENTAL_ADMIN' }), { status: 403 });
  await assert.rejects(() => centralRevenueSummary({ role: 'STAFF' }), { status: 403 });
});

test('jumlah pesanan dibatasi ke perusahaan dan mencakup seluruh status', async () => {
  const companyId = demoState.companies[0].id;
  const expected = demoState.reservations.filter(item => item.companyId === companyId).length;
  assert.equal(await rentalOrderCount({ role: 'RENTAL_ADMIN', companyId }), expected);
  await assert.rejects(() => rentalOrderCount({ role: 'CENTRAL_ADMIN', companyId }), { status: 403 });
  await assert.rejects(() => rentalOrderCount({ role: 'STAFF', companyId }), { status: 403 });
});
