import './testing-env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import net from 'node:net';
import {fileURLToPath} from 'node:url';

test('hak akses antar peran dan perusahaan dibatasi pada seluruh fitur utama',async()=>{
 const socket=net.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
 const child=spawn(process.execPath,['--import','./src/security-audit-fixture.js','src/server.js'],{cwd:fileURLToPath(new URL('../',import.meta.url)),windowsHide:true,env:{...process.env,PORT:String(port),SUPABASE_URL:'',SUPABASE_ANON_KEY:'',SUPABASE_SERVICE_ROLE_KEY:'',SUPABASE_SECRET_KEY:'',ALLOW_DEMO_AUTH:'true',PAYMENT_MODE:'LEGACY_SIMULATION',GPS_INGEST_TOKEN:'synthetic-gps-test-token-at-least-32-characters'},stdio:['ignore','pipe','pipe']});
 let logs='';child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
 const base=`http://127.0.0.1:${port}/api`;
 async function request(path,token,method='GET',body){const r=await fetch(base+path,{method,headers:{...(token?{Authorization:`Bearer ${token}`} :{}),'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});const ct=r.headers.get('content-type')||'';return {status:r.status,body:ct.includes('json')?await r.json():null}}
 try{
  let ready=false;for(let i=0;i<100;i++){try{if((await request('/health')).status===200){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,50))}assert.ok(ready,logs);
  async function login(email){const r=await request('/auth/demo-login',null,'POST',{email,password:'demo123'});assert.equal(r.status,200);return r.body.accessToken}
  const tokens={central:await login('central@transrent.demo'),adminA:await login('admin@balimove.demo'),staffA:await login('staff@balimove.demo'),customerA:await login('customer@transrent.demo'),customerB:await login('pending@transrent.demo'),adminB:await login('rental_admin@audit.example'),staffB:await login('staff@audit.example')};
  assert.equal((await request('/auth/me',null)).status,401);
  for(const role of ['central','adminA','staffA','customerA'])assert.equal((await request('/auth/me',tokens[role])).status,200);
  // Check the role middleware on every protected business route using fake IDs.
  // Only denied actors are exercised here, so no business action can be triggered.
  const protectedRoutes=[
   ['GET','/admin/invitations',['central']],['GET','/payment-orders',['customerA','adminA']],
   ['POST','/reservations/missing/checkout',['customerA']],['POST','/rentals/missing/fine-checkout',['customerA']],
   ['POST','/payment-orders/missing/checkout',['customerA']],['POST','/payment-orders/missing/sync',['customerA','adminA']],
   ['POST','/payment-orders/missing/declare',['customerA']],['POST','/payment-orders/missing/approve',['adminA']],
   ['POST','/payment-orders/missing/reject',['adminA']],['POST','/payment-orders/missing/refund',['adminA']],
   ['POST','/rentals/missing/refund/paid',['adminA']],['GET','/admin/master',['adminA']],
   ['POST','/admin/master/branches',['adminA']],['PATCH','/admin/master/branches/missing',['adminA']],
   ['DELETE','/admin/vehicles/missing',['adminA']],['PUT','/admin/vehicles/missing/photo',['adminA']],
   ['GET','/admin/companies',['central']],['POST','/admin/companies',['central']],['PATCH','/admin/companies/missing',['central']],
   ['POST','/admin/companies/missing/admin-invite',['central']],['GET','/mou/online-terms',['adminA','central']],
   ['POST','/rental/gps-agreements/missing/online-simulation',['adminA']],['GET','/gps-agreements/missing/online-simulation/document',['adminA','central']],
   ['GET','/rental/gps-agreements',['adminA']],['POST','/rental/gps-agreements/missing/document',['adminA']],
   ['GET','/gps-agreements/missing/document',['adminA','central']],['GET','/mou/templates/mou-transrent-fisik.pdf',['adminA','central']],
   ['GET','/reservations',['customerA','staffA','adminA']],['POST','/reservations',['customerA']],
   ['POST','/reservations/missing/payments/simulate',['customerA']],['POST','/reservations/missing/cancel',['customerA','adminA']],
   ['POST','/disputes/missing/resolve',['adminA']],['POST','/rentals/missing/fine-payments/simulate',['customerA']],
   ['POST','/reservations/missing/handover',['staffA','adminA']],['GET','/rentals',['customerA','staffA','adminA']],
   ['GET','/rentals/missing/inspections',['customerA','staffA','adminA']],['POST','/rentals/missing/return',['staffA','adminA']],
   ['POST','/rentals/missing/refund/confirm',['adminA']],['POST','/fines/missing/disputes',['customerA']],
   ['GET','/tracking/vehicles',['customerA','staffA','adminA']],['GET','/vehicles/missing/locations',['customerA','staffA','adminA']],
   ['GET','/admin/summary',['adminA']],['GET','/admin/customers',['central']],['PATCH','/admin/customers/missing/verification',['central']],
   ['GET','/maintenance',['adminA']],['GET','/vehicle-obligations',['adminA']],['POST','/vehicle-obligations',['adminA']],
   ['PATCH','/vehicle-obligations/missing',['adminA']],['GET','/admin/fleet',['adminA']],['GET','/admin/gps/diagnostics',['adminA']],
   ['GET','/admin/gps-agreements',['central']],['POST','/admin/companies/missing/agreements',['central']],['PATCH','/admin/gps-agreements/missing',['central']],
   ['POST','/maintenance',['adminA']],['POST','/maintenance/missing/start',['adminA']],['POST','/maintenance/missing/complete',['adminA']],['POST','/maintenance/missing/cancel',['adminA']]
  ];
  for(const [method,path,allowed] of protectedRoutes){
   const body=['POST','PATCH','PUT'].includes(method)?{}:undefined;
   assert.equal((await request(path,null,method,body)).status,401,`${method} ${path}: anonymous`);
   for(const role of ['central','adminA','staffA','customerA'].filter(role=>!allowed.includes(role)))assert.equal((await request(path,tokens[role],method,body)).status,403,`${method} ${path}: ${role}`);
  }
  assert.equal((await request('/tracking/location',null,'POST',{})).status,401);
  for(const path of ['/admin/customers','/admin/companies','/admin/invitations','/admin/gps-agreements']){
   assert.equal((await request(path,tokens.central)).status,200,path);
   for(const role of ['adminA','staffA','customerA'])assert.equal((await request(path,tokens[role])).status,403,`${role} ${path}`);
  }
  for(const path of ['/reservations','/rentals','/payment-orders','/admin/fleet','/maintenance','/vehicle-obligations','/admin/master','/tracking/vehicles'])assert.equal((await request(path,tokens.central)).status,403,path);
  for(const [role,suffix] of [['customerA','a'],['customerB','b'],['adminA','a'],['staffA','a'],['adminB','b'],['staffB','b']]){
   for(const [path,key] of [['/reservations','reservations'],['/rentals','rentals']]){
    const r=await request(path,tokens[role]);assert.equal(r.status,200,`${role} ${path}`);
    assert.ok(r.body[key].some(x=>x.id.endsWith(`-${suffix}`)),`${role} tidak melihat miliknya`);
    assert.ok(!r.body[key].some(x=>x.id.endsWith(suffix==='a'?'-b':'-a')),`${role} melihat data lain`);
   }
  }
  for(const role of ['staffA','staffB']){
   const reservations=(await request('/reservations',tokens[role])).body.reservations;
   const rentals=(await request('/rentals',tokens[role])).body.rentals;
   const tracking=(await request('/tracking/vehicles',tokens[role])).body.vehicles;
   for(const row of [...reservations,...rentals,...tracking]){
    assert.ok(row.vehicle?.plateNumber,`${role} perlu nomor polisi`);
    for(const field of ['pricePerDay','deposit','depositAmount','gpsDeviceId'])assert.equal(field in row.vehicle,false,`${role} vehicle.${field}`);
   }
   for(const row of reservations)for(const field of ['rentalAmount','depositAmount','totalAmount','cancellation'])assert.equal(field in row,false,`${role} reservation.${field}`);
   for(const row of rentals){assert.equal('settlement' in row,false);assert.equal('refund' in row,false);if(row.reservation)assert.equal('depositAmount' in row.reservation,false);}
  }
  for(const [role,suffix] of [['customerA','a'],['customerB','b'],['adminA','a'],['adminB','b']]){
   const r=await request('/payment-orders',tokens[role]);assert.equal(r.status,200);assert.deepEqual(r.body.orders.map(o=>o.id),[`audit-order-${suffix}`]);
  }
  for(const [role,company] of [['adminA','company-balimove'],['adminB','company-islandmotion']]){
   const fleet=await request('/admin/fleet',tokens[role]);assert.equal(fleet.status,200);assert.ok(fleet.body.fleet.length>0&&fleet.body.fleet.every(v=>v.companyId===company),role+' armada lintas perusahaan');
   const maintenance=await request('/maintenance',tokens[role]);assert.equal(maintenance.status,200);assert.ok(maintenance.body.maintenance.every(m=>m.vehicle?.companyId===company),role+' perawatan lintas perusahaan');
  }
  for(const role of ['staffA','staffB'])for(const path of ['/admin/fleet','/admin/gps/diagnostics','/maintenance'])assert.equal((await request(path,tokens[role])).status,403,`${role} ${path}`);
  assert.equal((await request('/admin/gps/diagnostics',tokens.adminA)).status,200);
  for(const [role,suffix,company] of [['adminA','a','company-balimove'],['adminB','b','company-islandmotion']]){
   const obligations=await request('/vehicle-obligations',tokens[role]);assert.equal(obligations.status,200);assert.deepEqual(obligations.body.obligations.map(o=>o.id),[`audit-obligation-${suffix}`]);
   const agreements=await request('/rental/gps-agreements',tokens[role]);assert.equal(agreements.status,200);assert.ok(agreements.body.agreements.length>0&&agreements.body.agreements.every(a=>a.companyId===company),role+' MoU lintas perusahaan');
  }
  assert.equal((await request('/payment-orders',tokens.staffA)).status,403);
  for(const [role,status] of [['customerA',200],['staffA',200],['adminA',200],['customerB',403],['staffB',403],['adminB',403],['central',403]])assert.equal((await request('/rentals/audit-rental-a/inspections',tokens[role])).status,status,role+' inspeksi');
  for(const [role,status] of [['central',200],['adminA',200],['adminB',403],['staffA',403],['customerA',403]])assert.equal((await request('/gps-agreements/agr-balimove/document',tokens[role])).status,status,role+' MoU');
  for(const [role,status] of [['customerA',200],['staffA',200],['adminA',200],['customerB',403],['staffB',403],['adminB',403],['central',403]])assert.equal((await request('/vehicles/veh-avanza/locations',tokens[role])).status,status,role+' lokasi');
  for(const [path,role,body] of [['/reservations/audit-res-b/handover','staffA',{}],['/rentals/audit-rental-b/return','staffA',{}],['/reservations/audit-res-b/cancel','adminA',{reason:'uji'}],['/payment-orders/audit-order-b/approve','adminA',{notes:'uji'}],['/payment-orders/audit-order-b/declare','customerA',{reference:'uji'}]]){
   const r=await request(path,tokens[role],'POST',body);assert.ok([403,404].includes(r.status),`${role} ${path}: ${r.status}`);
  }
  assert.equal((await request('/admin/master/vehicles/veh-nmax',tokens.adminA,'PATCH',{})).status,403);
  assert.equal((await request('/admin/customers',null)).status,401);
 }finally{child.kill();await once(child,'exit')}
});
