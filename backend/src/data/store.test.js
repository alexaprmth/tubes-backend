import '../testing-env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { constants, haversineKm, rentalDays, searchVehicles, getCompanies } from './store.js';

test('haversineKm menghitung jarak koordinat dengan satuan kilometer', () => {
  const distance = haversineKm(0, 0, 0, 1);
  assert.ok(distance > 111 && distance < 112);
});

test('rentalDays menghitung durasi minimum satu hari', () => {
  assert.equal(rentalDays('2026-10-01', '2026-10-01'), 1);
  assert.equal(rentalDays('2026-10-01', '2026-10-04'), 3);
});

test('radius delivery TransRent maksimal 15 km', () => {
  assert.equal(constants.DELIVERY_RADIUS_KM, 15);
});

test('pencarian publik tetap dapat digunakan tanpa membuka nomor polisi dan ID GPS', async () => {
  const results = await searchVehicles({latitude:-8.68,longitude:115.21,startDate:'2098-01-01',endDate:'2098-01-03',type:'ALL'});
  assert.ok(results.length > 0);
  for (const vehicle of results) {
    assert.ok(vehicle.id && vehicle.name && vehicle.company && vehicle.branch);
    assert.equal('plateNumber' in vehicle, false);
    assert.equal('gpsDeviceId' in vehicle, false);
    assert.equal('gpsTrackingAllowed' in vehicle.company, false);
    assert.equal('gpsAgreementStatus' in vehicle.company, false);
  }
});

test('daftar perusahaan publik mencakup kontak dan cabang tanpa status MoU GPS', async () => {
  const companies = await getCompanies();
  assert.ok(companies.length > 0);
  for (const company of companies) {
    assert.ok(company.name && Array.isArray(company.branches));
    for (const field of ['gpsTrackingAllowed','gpsAgreementStatus','gpsAgreementExpiresAt','gpsAgreementNumber']) assert.equal(field in company, false);
  }
});

