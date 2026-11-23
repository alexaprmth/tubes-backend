import './testing-env.js';
import test from 'node:test';import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import {once} from 'node:events';import net from 'node:net';import {fileURLToPath} from 'node:url';

test('simulasi MoU dapat dikirim pemilik dan disetujui Admin Pusat tanpa mengubah MoU resmi', async()=>{
 const socket=net.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
 const child=spawn(process.execPath,['src/server.js'],{cwd:fileURLToPath(new URL('../',import.meta.url)),windowsHide:true,env:{...process.env,PORT:String(port),SUPABASE_URL:'',SUPABASE_ANON_KEY:'',SUPABASE_SERVICE_ROLE_KEY:'',SUPABASE_SECRET_KEY:'',ALLOW_DEMO_AUTH:'true'},stdio:['ignore','pipe','pipe']});
 let logs='';child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
 const api=async(method,route,token,body,status=200)=>{const response=await fetch(`http://127.0.0.1:${port}/api${route}`,{method,headers:{...(token?{Authorization:`Bearer ${token}`}:{ }),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});const data=await response.json();assert.equal(response.status,status,JSON.stringify(data));return data;};
 try{
  let ready=false;for(let i=0;i<100;i++){try{await api('GET','/health');ready=true;break;}catch{await new Promise(r=>setTimeout(r,50));}}assert.ok(ready,logs);
  const login=async email=>(await api('POST','/auth/demo-login',null,{email,password:'demo123'})).accessToken;
  const owner=await login('admin@balimove.demo'),central=await login('central@transrent.demo'),customer=await login('customer@transrent.demo');
  const before=(await api('GET','/rental/gps-agreements',owner)).agreements.find(a=>a.status==='ACTIVE');
  const agreement=(await api('POST',`/admin/companies/${before.companyId}/agreements`,central,{notes:'UJI SIMULASI'},201)).agreement;
  const terms=await api('GET','/mou/online-terms',owner);const expires=new Date();expires.setUTCFullYear(expires.getUTCFullYear()+1);
  const draft=await api('POST',`/rental/gps-agreements/${agreement.id}/online-simulation`,owner,{termsVersion:terms.version,termsHash:terms.termsHash,consents:Object.fromEntries(terms.checks.map(c=>[c.id,true])),includeSimulatedMeterai:true,expiresAt:expires.toISOString().slice(0,10)},201);
  const body={receiptId:draft.simulation.receiptId};
  await api('POST',`/rental/gps-agreements/${agreement.id}/academic-submit`,owner,undefined,400);
  await api('POST',`/admin/gps-agreements/${agreement.id}/academic-approve`,owner,body,403);
  await api('POST',`/rental/gps-agreements/${agreement.id}/academic-submit`,customer,body,403);
  await api('POST',`/admin/gps-agreements/${agreement.id}/academic-approve`,central,body,409);
  assert.equal((await api('POST',`/rental/gps-agreements/${agreement.id}/academic-submit`,owner,body)).review.status,'SUBMITTED');
  assert.equal((await api('POST',`/admin/gps-agreements/${agreement.id}/academic-approve`,central,body)).review.status,'APPROVED');
  const list=(await api('GET','/rental/gps-agreements',owner)).agreements;const result=list.find(a=>a.id===agreement.id);
  assert.equal(result.onlineSimulation.academicReview.status,'APPROVED');assert.equal(result.status,'PENDING');assert.equal(result.gpsTrackingAllowed,false);
  assert.equal(list.find(a=>a.id===before.id).status,'ACTIVE');
 }finally{child.kill();}
});
