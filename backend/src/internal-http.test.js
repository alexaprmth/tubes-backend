import './testing-env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import net from 'node:net';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';

test('internal HTTP checkout, approval/refunds, placeholder inspections, GPS gates, master data and onboarding',async()=>{
 const socket=net.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');const port=socket.address().port;await new Promise(r=>socket.close(r));
 const gpsToken='synthetic-test-token-with-at-least-32-characters';
 const child=spawn(process.execPath,['src/server.js'],{cwd:fileURLToPath(new URL('../',import.meta.url)),windowsHide:true,env:{...process.env,PORT:String(port),PAYMENT_MODE:'INTERNAL_MANUAL',GPS_INGEST_TOKEN:gpsToken,SUPABASE_URL:'',SUPABASE_ANON_KEY:'',SUPABASE_SERVICE_ROLE_KEY:'',SUPABASE_SECRET_KEY:''},stdio:['ignore','pipe','pipe']});
 let logs='';child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
 const req=async(path,token,body,status=200,extra={})=>{const r=await fetch(`http://127.0.0.1:${port}/api`+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{}) ,...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});const data=await r.json();assert.equal(r.status,status,`${path}: ${JSON.stringify(data)}`);return data;};
 try{
  let ready=false;for(let n=0;n<100;n++){try{await req('/health');ready=true;break;}catch{}await new Promise(r=>setTimeout(r,50));}assert.ok(ready,logs);
  const login=async email=>(await req('/auth/demo-login',null,{email,password:'demo123'})).accessToken;
  const customer=await login('customer@transrent.demo'),admin=await login('admin@balimove.demo'),central=await login('central@transrent.demo');
  // Central administration has no access to the rental's operational records or actions.
  for (const [method,path] of [
    ['GET','/reservations'],['GET','/rentals'],['GET','/rentals/example/inspections'],
    ['GET','/payment-orders'],['GET','/rental/revenue-share'],['GET','/admin/summary'],['GET','/admin/master'],
    ['GET','/admin/fleet'],['GET','/admin/gps/diagnostics'],['GET','/maintenance'],
    ['GET','/vehicle-obligations'],['GET','/tracking/vehicles'],['GET','/vehicles/example/locations'],
    ['POST','/reservations'],['POST','/reservations/example/payments/simulate'],
    ['POST','/reservations/example/cancel'],['POST','/reservations/example/handover'],
    ['POST','/disputes/example/resolve'],['POST','/rentals/example/return'],
    ['POST','/rentals/example/refund/confirm'],['POST','/rentals/example/refund/paid'],
    ['POST','/payment-orders/example/sync'],['POST','/payment-orders/example/approve'],
    ['POST','/payment-orders/example/reject'],['POST','/payment-orders/example/refund'],
    ['POST','/admin/master/branches'],['PATCH','/admin/master/branches/example'],
    ['DELETE','/admin/vehicles/example'],['PUT','/admin/vehicles/example/photo'],
    ['POST','/maintenance'],['POST','/maintenance/example/start'],
    ['POST','/maintenance/example/complete'],['POST','/maintenance/example/cancel'],
    ['POST','/vehicle-obligations'],['PATCH','/vehicle-obligations/example']
  ]) {
    const response=await fetch(`http://127.0.0.1:${port}/api${path}`,{method,headers:{Authorization:`Bearer ${central}`,'Content-Type':'application/json'},...(method==='GET'||method==='DELETE'?{}:{body:'{}'})});
    assert.equal(response.status,403,`${method} ${path}`);
  }
  await req('/admin/companies',central);
  await req('/admin/customers',central);
  await req('/admin/gps-agreements',central);
  await req('/admin/invitations',central);
  await req('/reservations',admin);
  await req('/rentals',admin);
  await req('/payment-orders',admin);
  await req('/maintenance',admin);
  assert.equal((await req('/health')).paymentProvider,'INTERNAL_MANUAL');
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Makassar',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());const date=d=>{const t=new Date(today+'T12:00:00+08:00');t.setUTCDate(t.getUTCDate()+d);return t.toISOString().slice(0,10);};
  const reserve=async()=>(await req('/reservations',customer,{vehicleId:'veh-avanza',startDate:today,endDate:date(3)},201)).reservation;
  await req('/reservations',customer,{vehicleId:'veh-avanza',startDate:'2020-01-01',endDate:'2020-01-04'},400);
  const paid=async s=>{
   await req(`/reservations/${s.id}/payments/simulate`,customer,{},501);
   const o=(await req(`/reservations/${s.id}/checkout`,customer,{})).order;
   await req(`/payment-orders/${o.id}/approve`,customer,{notes:'Not authorized'},403);
   await req(`/payment-orders/${o.id}/declare`,customer,{reference:'INTERNAL-TEST'});
   assert.equal((await req('/reservations',customer)).reservations.find(r=>r.id===s.id).status,'PENDING_PAYMENT');
   await req(`/payment-orders/${o.id}/approve`,admin,{notes:'Internal ledger checked'});
   assert.equal((await req(`/payment-orders/${o.id}/approve`,admin,{notes:'Retry'})).order.id,o.id);return o;
  };
  const first=await reserve(),order=await paid(first);
  assert.equal((await req(`/reservations/${first.id}/cancel`,customer,{reason:'Cancel before handover'})).reservation.cancellation.refundStatus,'REFUND_PENDING');
  await req(`/payment-orders/${order.id}/refund`,admin,{reference:'REFUND-001'});
  assert.equal((await req('/reservations',customer)).reservations.find(s=>s.id===first.id).cancellation.refundStatus,'REFUNDED_INTERNAL');
  const second=await reserve();await paid(second);const rental=(await req(`/reservations/${second.id}/handover`,admin,{})).rental;
  const fleet=(await req('/admin/fleet',admin)).fleet,device=fleet.find(v=>v.id==='veh-avanza').gpsDeviceId;
  await req('/tracking/location',null,{deviceId:device,latitude:-8.68,longitude:115.21},401);
  await req('/tracking/location',null,{deviceId:device,latitude:-8.68,longitude:115.21},201,{'x-gps-token':gpsToken});
  const agreement=(await req('/admin/gps-agreements',central)).agreements.find(a=>a.companyId===rental.companyId&&a.status==='ACTIVE');
  const patch=async(path,body,status=200)=>{const r=await fetch(`http://127.0.0.1:${port}/api`+path,{method:'PATCH',headers:{Authorization:`Bearer ${central}`,'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return d;};
  await patch(`/admin/gps-agreements/${agreement.id}`,{status:'REVOKED',reason:'Consent revoked'});
  await req('/tracking/location',null,{deviceId:device,latitude:-8.68,longitude:115.21},403,{'x-gps-token':gpsToken});
  assert.equal((await req('/tracking/vehicles',customer)).vehicles.length,0);assert.equal((await req('/rentals',customer)).rentals.find(r=>r.id===rental.id).latestLocation,null);
  const request=(await req(`/admin/companies/${rental.companyId}/agreements`,central,{notes:'Renewal'},201)).agreement;
  assert.equal((await req(`/admin/companies/${rental.companyId}/agreements`,central,{notes:'Retry'},201)).agreement.id,request.id);
  const pdf='data:application/pdf;base64,'+Buffer.from('%PDF-1.4\nsynthetic test\n%%EOF').toString('base64');
  const upload={documentDataUrl:pdf,stampType:'PHYSICAL',bothPartiesSigned:true,signedAt:today,expiresAt:'2099-01-01'};
  await req(`/rental/gps-agreements/${request.id}/document`,admin,upload,400);
  const uploaded=await req(`/rental/gps-agreements/${request.id}/document`,admin,{...upload,shareTermsConfirmed:true});
  await patch(`/admin/gps-agreements/${request.id}`,{status:'ACTIVE',reviewed:true,reviewedSha256:uploaded.documentMetadata.sha256},409);
  await patch(`/admin/gps-agreements/${request.id}`,{status:'ACTIVE',reviewed:true,shareTermsReviewed:true,reviewedSha256:uploaded.documentMetadata.sha256});
  await req(`/rentals/${rental.id}/return`,admin,{actualReturnDate:today,damageItems:[{type:'Placeholder assessment',amount:second.depositAmount+300000}]});
  const returned=(await req('/rentals',customer)).rentals.find(r=>r.id===rental.id);
  const dispute=(await req(`/fines/${returned.fine.id}/disputes`,customer,{reason:'Review amount'},201)).dispute;
  await req(`/disputes/${dispute.id}/resolve`,admin,{decision:'ADJUSTED',notes:'Amount checked',amount:second.depositAmount+100000});
  const fine=(await req(`/rentals/${rental.id}/fine-checkout`,customer,{})).order;assert.equal(fine.amount,100000);
  await req(`/payment-orders/${fine.id}/declare`,customer,{reference:'FINE-TEST'});await req(`/rentals/${rental.id}/refund/confirm`,admin,{},409);await req(`/payment-orders/${fine.id}/approve`,admin,{notes:'Fine ledger checked'});
  await req(`/rentals/${rental.id}/refund/confirm`,admin,{});assert.equal((await req('/rentals',customer)).rentals.find(r=>r.id===rental.id).status,'COMPLETED');
  const maintenance=(await req('/maintenance',admin,{vehicleId:'veh-avanza',type:'REPAIR'},201)).maintenance;await req(`/maintenance/${maintenance.id}/complete`,admin,{});
  const clean=await reserve();await paid(clean);const cleanRental=(await req(`/reservations/${clean.id}/handover`,admin,{})).rental;await req(`/rentals/${cleanRental.id}/return`,admin,{});
  const shares=(await req('/rental/revenue-share',admin)).entries;
  const rentShare=shares.find(item=>item.reservationId===clean.id&&item.kind==='RENT');
  assert.equal(rentShare.baseAmount,clean.rentalAmount);assert.equal(rentShare.platformAmount,Math.trunc(clean.rentalAmount/10));
  await req('/rental/revenue-share',customer,undefined,403);
  const approved=await req(`/rentals/${cleanRental.id}/refund/confirm`,admin,{});assert.equal(approved.rental.status,'RETURN_PENDING_REVIEW');
  await req(`/rentals/${cleanRental.id}/refund/paid`,admin,{reference:'DEPOSIT-TEST'});assert.equal((await req('/rentals',customer)).rentals.find(r=>r.id===cleanRental.id).status,'COMPLETED');
  const branch=(await req('/admin/master/branches',admin,{name:'Synthetic Branch',address:'Placeholder address',latitude:-8.68,longitude:115.21},201)).record;
  const gps=(await req('/admin/master/devices',admin,{deviceCode:'HTTP-QA-GPS',status:'READY'},201)).record;
  const vehicle=(await req('/admin/master/vehicles',admin,{name:'New QA Vehicle',plateNumber:'QA-HTTP',type:'CAR',branchId:branch.id,gpsDeviceId:gps.id,pricePerDay:100000,deposit:500000,status:'AVAILABLE'},201)).record;assert.ok(vehicle.id);
  await req('/admin/master',customer,undefined,403);
  const key=randomUUID(),company=(await req('/admin/companies',central,{name:'Retry Company',creationKey:key},201)).company;
  assert.equal((await req('/admin/companies',central,{name:'Retry Company',creationKey:key},201)).company.id,company.id);
  await req(`/admin/companies/${company.id}/admin-invite`,central,{name:'Synthetic PIC',email:'invite@example.invalid'},201);await req(`/admin/companies/${company.id}/admin-invite`,central,{name:'Synthetic PIC',email:'invite@example.invalid',resend:true},201);assert.equal((await req('/admin/invitations',central)).invitations.length,1);
  const summary=(await req('/admin/summary',admin)).summary;assert.equal(summary.branches,(await req('/admin/master',admin)).branches.length);
 }finally{child.kill();await once(child,'exit');}
});
