-- Alur akademik terpisah: tidak mengubah status MoU resmi atau izin GPS.
begin;
do $$ begin
 if not exists(select 1 from public.transrent_schema_versions where version='020') then raise exception 'Jalankan migrasi 020 terlebih dahulu'; end if;
 if exists(select 1 from public.transrent_schema_versions where version='021') then raise exception 'Migrasi 021 sudah diterapkan'; end if;
end $$;

create function public.transrent_mou_academic(p_actor uuid,p_id uuid,p_action text,p_receipt_id text)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare actor profiles%rowtype; agreement rental_company_agreements%rowtype; receipt jsonb; review jsonb;
begin
 select * into actor from profiles where id=p_actor;
 if not found then raise sqlstate 'PT403' using message='Akun tidak ditemukan.'; end if;
 select * into agreement from rental_company_agreements where id=p_id for update;
 if not found then raise sqlstate 'PT404' using message='MoU tidak ditemukan.'; end if;
 if p_action='SUBMIT' then
  if actor.role<>'RENTAL_ADMIN' or actor.company_id is distinct from agreement.company_id then raise sqlstate 'PT403' using message='Hanya pengelola perusahaan terkait dapat mengirim simulasi.'; end if;
 elsif p_action='APPROVE' then
  if actor.role<>'CENTRAL_ADMIN' then raise sqlstate 'PT403' using message='Hanya Admin Pusat dapat menyetujui simulasi.'; end if;
 else raise sqlstate 'PT400' using message='Tindakan simulasi tidak valid.'; end if;
 if agreement.status not in ('DRAFT','PENDING') or agreement.workflow_stage not in ('WAITING_OWNER','REVISION_REQUIRED','WAITING_REVIEW') then raise sqlstate 'PT409' using message='Simulasi hanya tersedia untuk permintaan MoU yang belum selesai.'; end if;
 receipt:=agreement.online_simulation;
 if receipt is null or nullif(p_receipt_id,'') is null or receipt->>'mode' is distinct from 'ACADEMIC_SIMULATION' or nullif(receipt->>'documentPath','') is null or nullif(receipt->>'sha256','') is null or receipt->>'receiptId' is distinct from p_receipt_id then raise sqlstate 'PT409' using message='Draf simulasi berubah atau belum tersedia. Muat ulang MoU.'; end if;
 review:=receipt->'academicReview';
 if p_action='SUBMIT' then
  if review->>'status' in ('SUBMITTED','APPROVED') then return review; end if;
  review:=jsonb_build_object('status','SUBMITTED','receiptId',p_receipt_id,'submittedBy',actor.id,'submittedAt',now());
 else
  if review->>'status'='APPROVED' then return review; end if;
  if review->>'status' is distinct from 'SUBMITTED' or review->>'receiptId' is distinct from p_receipt_id then raise sqlstate 'PT409' using message='Simulasi belum dikirim untuk diperiksa.'; end if;
  review:=review||jsonb_build_object('status','APPROVED','approvedBy',actor.id,'approvedAt',now());
 end if;
 update rental_company_agreements set online_simulation=jsonb_set(receipt,'{academicReview}',review,true),updated_at=now() where id=agreement.id;
 return review;
end $$;
revoke all on function public.transrent_mou_academic(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.transrent_mou_academic(uuid,uuid,text,text) to service_role;
insert into public.transrent_schema_versions(version) values('021');
notify pgrst,'reload schema';
commit;
