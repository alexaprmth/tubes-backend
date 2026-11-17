import './testing-env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import net from 'node:net';

test('hasil awal dan akhir tetap tersedia setelah pengembalian dan penutupan rental', async () => {
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: fileURLToPath(new URL('../', import.meta.url)), windowsHide: true,
    env: { ...process.env, PORT: String(port), SUPABASE_URL: '', SUPABASE_ANON_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '', SUPABASE_SECRET_KEY: '', PAYMENT_MODE: 'LEGACY_SIMULATION', PAYMENT_PROVIDER: 'SIMULATED_GATEWAY', ALLOW_DEMO_AUTH: 'true' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let logs = '';
  child.stdout.on('data', (chunk) => { logs += chunk; });
  child.stderr.on('data', (chunk) => { logs += chunk; });
  const request = async (path, token, body, expected = 200) => {
    const response = await fetch(`http://127.0.0.1:${port}/api${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const result = await response.json();
    assert.equal(response.status, expected, `${path}: ${JSON.stringify(result)}`);
    return result;
  };

  try {
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      try { await request('/health', null); ready = true; break; } catch { await new Promise((resolve) => setTimeout(resolve, 50)); }
    }
    assert.ok(ready, logs);
    const login = async (email) => (await request('/auth/demo-login', null, { email, password: 'demo123' })).accessToken;
    const customer = await login('customer@transrent.demo');
    const other = await login('pending@transrent.demo');
    const staff = await login('staff@balimove.demo');
    const admin = await login('admin@balimove.demo');
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const end = new Date(`${today}T00:00:00Z`); end.setUTCDate(end.getUTCDate() + 2);
    const reservation = (await request('/reservations', customer, { vehicleId: 'veh-avanza', startDate: today, endDate: end.toISOString().slice(0, 10) }, 201)).reservation;
    await request(`/reservations/${reservation.id}/payments/simulate`, customer, {});
    const image = 'data:image/png;base64,YQ==';
    const rental = (await request(`/reservations/${reservation.id}/handover`, staff, { staffChecklist: ['Bodi dan kaca'], staffPhotos: [image], notes: 'Kondisi sebelum dipakai' })).rental;
    const initial = await request(`/rentals/${rental.id}/inspections`, staff);
    assert.equal(initial.before.notes, 'Kondisi sebelum dipakai');
    assert.deepEqual(initial.before.staffPhotos, [image]);
    assert.equal(initial.after, null);
    await request(`/rentals/${rental.id}/inspections`, other, undefined, 403);
    await request(`/rentals/${rental.id}/inspections`, null, undefined, 401);

    await request(`/rentals/${rental.id}/return`, staff, { actualReturnDate: today, staffChecklist: ['Lampu'], customerPhotos: [image], notes: 'Bodi tergores', damageItems: [{ type: 'BODY', amount: 10000 }] });
    const comparison = await request(`/rentals/${rental.id}/inspections`, customer);
    assert.equal(comparison.before.notes, 'Kondisi sebelum dipakai');
    assert.equal(comparison.after.notes, 'Bodi tergores');
    assert.deepEqual(comparison.after.checklist, ['Lampu']);
    assert.deepEqual(comparison.after.customerPhotos, [image]);
    assert.equal(comparison.damageItems[0].type, 'BODY');

    await request(`/rentals/${rental.id}/refund/confirm`, admin, {});
    const afterClose = await request(`/rentals/${rental.id}/inspections`, staff);
    assert.equal(afterClose.before.id, comparison.before.id);
    assert.equal(afterClose.after.id, comparison.after.id);
  } finally {
    if (child.exitCode === null) { child.kill(); await once(child, 'exit'); }
  }
});
