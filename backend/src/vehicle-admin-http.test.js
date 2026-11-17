import './testing-env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import net from 'node:net';

test('armada, foto, penghapusan aman, dan jadwal perawatan melalui API', async () => {
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: fileURLToPath(new URL('../', import.meta.url)), windowsHide: true,
    env: { ...process.env, PORT: String(port), SUPABASE_URL: '', SUPABASE_ANON_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '', SUPABASE_SECRET_KEY: '', ALLOW_DEMO_AUTH: 'true' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let logs = '';
  child.stdout.on('data', (chunk) => { logs += chunk; });
  child.stderr.on('data', (chunk) => { logs += chunk; });
  const request = async (method, path, token, body, expected = 200) => {
    const response = await fetch(`http://127.0.0.1:${port}/api${path}`, {
      method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const data = await response.json();
    assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(data)}`);
    return data;
  };
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) {
      try { await request('GET', '/health'); ready = true; break; }
      catch { await new Promise((resolve) => setTimeout(resolve, 50)); }
    }
    assert.ok(ready, logs);
    const login = async (email) => (await request('POST', '/auth/demo-login', null, { email, password: 'demo123' })).accessToken;
    const admin = await login('admin@balimove.demo');
    const customer = await login('customer@transrent.demo');
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const tomorrow = new Date(`${today}T00:00:00Z`); tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    await request('POST', '/reservations', customer, { vehicleId: 'veh-vario', startDate: today, endDate: tomorrow.toISOString().slice(0, 10) }, 201);
    await request('DELETE', '/admin/vehicles/veh-vario', admin, undefined, 409);
    const payload = { name: 'Mobil pengujian', plateNumber: 'TEST 888', type: 'CAR', branchId: 'branch-kuta', gpsDeviceId: '', transmission: 'Automatic', seats: 4, year: 2024, pricePerDay: 100000, deposit: 200000, status: 'AVAILABLE' };
    const vehicle = (await request('POST', '/admin/master/vehicles', admin, payload, 201)).record;
    await request('PATCH', `/admin/master/vehicles/${vehicle.id}`, admin, { ...payload, name: 'Mobil diperbarui' });
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    await request('PUT', `/admin/vehicles/${vehicle.id}/photo`, admin, { image: 'data:image/png;base64,YQ==' }, 400);
    await request('PUT', `/admin/vehicles/${vehicle.id}/photo`, customer, { image: png }, 403);
    await request('PUT', '/admin/vehicles/veh-nmax/photo', admin, { image: png }, 403);
    await request('PUT', `/admin/vehicles/${vehicle.id}/photo`, admin, { image: png });
    let saved = (await request('GET', '/admin/fleet', admin)).fleet.find((item) => item.id === vehicle.id);
    assert.equal(saved.name, 'Mobil diperbarui');
    assert.equal(saved.image, png);
    const scheduledAt = '2030-06-20T01:00:00.000Z';
    const maintenance = (await request('POST', '/maintenance', admin, { vehicleId: vehicle.id, title: 'Servis terjadwal', type: 'SERVICE', scheduledAt }, 201)).maintenance;
    const listed = (await request('GET', '/maintenance', admin)).maintenance.find((item) => item.id === maintenance.id);
    assert.equal(listed.scheduledAt, scheduledAt);
    await request('DELETE', `/admin/vehicles/${vehicle.id}`, customer, undefined, 403);
    await request('DELETE', '/admin/vehicles/veh-nmax', admin, undefined, 403);
    await request('DELETE', `/admin/vehicles/${vehicle.id}`, admin, undefined, 409);
    await request('POST', `/maintenance/${maintenance.id}/cancel`, admin, {});
    await request('DELETE', `/admin/vehicles/${vehicle.id}`, admin);
    saved = (await request('GET', '/admin/fleet', admin)).fleet.find((item) => item.id === vehicle.id);
    assert.equal(saved.status, 'INACTIVE');
    assert.equal(saved.image, png);
    assert.ok((await request('GET', '/maintenance', admin)).maintenance.find((item) => item.id === maintenance.id));
    await request('PATCH', `/admin/master/vehicles/${vehicle.id}`, admin, { ...payload, name: 'Mobil diperbarui' });
    assert.equal((await request('GET', '/admin/fleet', admin)).fleet.find((item) => item.id === vehicle.id).status, 'AVAILABLE');
  } finally {
    if (child.exitCode === null) { child.kill(); await once(child, 'exit'); }
  }
});
