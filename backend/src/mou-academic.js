import { supabase } from './db.js';
import { demoState } from './data/demoData.js';

const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };

// Catatan simulasi terpisah dari pengaktifan MoU resmi, GPS dan bagi hasil.
export async function updateAcademicMou(actor, agreementId, action, receiptId) {
  if (!['SUBMIT', 'APPROVE'].includes(action)) fail(400, 'Tindakan simulasi tidak valid.');
  if (action === 'SUBMIT' && actor.role !== 'RENTAL_ADMIN' || action === 'APPROVE' && actor.role !== 'CENTRAL_ADMIN') fail(403, 'Peran tidak dapat menjalankan tindakan ini.');
  if (typeof receiptId !== 'string' || !receiptId.trim()) fail(400, 'Pilih draf simulasi terlebih dahulu.');
  if (supabase) {
    const { data, error } = await supabase.rpc('transrent_mou_academic', { p_actor: actor.id, p_id: agreementId, p_action: action, p_receipt_id: receiptId });
    if (error?.code === 'PGRST202') fail(503, 'Pembaruan database simulasi MoU belum diterapkan.');
    if (error && /^PT\d{3}$/.test(error.code)) fail(Number(error.code.slice(2)), error.message);
    if (error) fail(502, 'Simulasi MoU belum dapat diproses.');
    return data;
  }
  const agreement = demoState.agreements.find(item => item.id === agreementId);
  if (!agreement) fail(404, 'MoU tidak ditemukan.');
  if (action === 'SUBMIT' && agreement.companyId !== actor.companyId) fail(403, 'Perusahaan tidak diizinkan.');
  if (!['DRAFT', 'PENDING'].includes(agreement.status) || !['WAITING_OWNER', 'WAITING_REVIEW', 'REVISION_REQUIRED'].includes(agreement.workflowStage || 'WAITING_OWNER')) fail(409, 'Simulasi hanya tersedia untuk permintaan MoU yang belum selesai.');
  const receipt = agreement.onlineSimulation;
  if (!receipt || receipt.mode !== 'ACADEMIC_SIMULATION' || !receipt.documentDataUrl || !receipt.sha256 || receipt.receiptId !== receiptId) fail(409, 'Draf simulasi berubah atau belum tersedia. Muat ulang MoU.');
  const current = receipt.academicReview;
  if (action === 'SUBMIT') {
    if (['SUBMITTED', 'APPROVED'].includes(current?.status)) return current;
    receipt.academicReview = { status: 'SUBMITTED', receiptId, submittedBy: actor.id, submittedAt: new Date().toISOString() };
  } else {
    if (current?.status === 'APPROVED') return current;
    if (current?.status !== 'SUBMITTED' || current.receiptId !== receiptId) fail(409, 'Simulasi belum dikirim untuk diperiksa.');
    receipt.academicReview = { ...current, status: 'APPROVED', approvedBy: actor.id, approvedAt: new Date().toISOString() };
  }
  agreement.updatedAt = new Date().toISOString();
  return receipt.academicReview;
}
