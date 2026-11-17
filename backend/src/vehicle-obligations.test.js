import './testing-env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createObligation, finishObligation, listObligations } from './vehicle-obligations.js';

test('kewajiban dibatasi perusahaan, tercatat tanpa mengubah kendaraan, dan hanya dibayar sekali', async () => {
  const admin={role:'RENTAL_ADMIN',companyId:'company-balimove'};
  const other={role:'RENTAL_ADMIN',companyId:'company-islandmotion'};
  const payload={vehicleId:'veh-avanza',category:'TAX',title:'Pajak tahunan',dueDate:'2027-01-15',amount:150000,notes:''};
  await assert.rejects(createObligation(other,payload),{status:403});
  await assert.rejects(createObligation(admin,{...payload,dueDate:'2027-02-31'}),{status:400});
  const item=await createObligation(admin,payload);
  assert.equal(item.status,'PENDING');
  assert.equal((await listObligations(other)).length,0);
  await assert.rejects(finishObligation(other,item.id,{status:'PAID',paidDate:'2027-01-01'}),{status:403});
  await assert.rejects(finishObligation(admin,item.id,{status:'PAID',paidDate:'salah'}),{status:400});
  assert.equal((await finishObligation(admin,item.id,{status:'PAID',paidDate:'2027-01-01'})).status,'PAID');
  await assert.rejects(finishObligation(admin,item.id,{status:'PAID',paidDate:'2027-01-01'}),{status:409});
});
