import './testing-env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { updateAcademicMou } from './mou-academic.js';
import { demoState } from './data/demoData.js';

test('simulasi dikirim dan disetujui tanpa mengubah MoU resmi, GPS atau MoU sebelumnya', async () => {
  const prior = { id:'academic-prior', companyId:'academic-company', status:'ACTIVE', gpsTrackingAllowed:true };
  const agreement = { id:'academic-new', companyId:'academic-company', status:'PENDING', workflowStage:'WAITING_OWNER', gpsTrackingAllowed:false, predecessorId:prior.id,
    onlineSimulation:{ receiptId:'receipt-1', mode:'ACADEMIC_SIMULATION', sha256:'test-hash', documentDataUrl:'data:application/pdf;base64,dGVzdA==' } };
  demoState.agreements.push(prior, agreement);
  const rental={id:'rental-admin',role:'RENTAL_ADMIN',companyId:'academic-company'}, other={...rental,companyId:'other-company'}, central={id:'central',role:'CENTRAL_ADMIN'};
  try {
    await assert.rejects(() => updateAcademicMou(other,agreement.id,'SUBMIT','receipt-1'), {status:403});
    await assert.rejects(() => updateAcademicMou(rental,agreement.id,'APPROVE','receipt-1'), {status:403});
    await assert.rejects(() => updateAcademicMou(central,agreement.id,'APPROVE','receipt-1'), {status:409});
    await assert.rejects(() => updateAcademicMou(rental,agreement.id,'SUBMIT','other-receipt'), {status:409});
    assert.equal((await updateAcademicMou(rental,agreement.id,'SUBMIT','receipt-1')).status,'SUBMITTED');
    assert.equal((await updateAcademicMou(rental,agreement.id,'SUBMIT','receipt-1')).status,'SUBMITTED');
    assert.equal((await updateAcademicMou(central,agreement.id,'APPROVE','receipt-1')).status,'APPROVED');
    assert.equal((await updateAcademicMou(central,agreement.id,'APPROVE','receipt-1')).status,'APPROVED');
    assert.equal(agreement.status,'PENDING');assert.equal(agreement.workflowStage,'WAITING_OWNER');assert.equal(agreement.gpsTrackingAllowed,false);
    assert.equal(prior.status,'ACTIVE');assert.equal(prior.gpsTrackingAllowed,true);
  } finally { demoState.agreements.splice(demoState.agreements.indexOf(agreement),1);demoState.agreements.splice(demoState.agreements.indexOf(prior),1); }
});
