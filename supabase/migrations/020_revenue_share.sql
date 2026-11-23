-- Pencatatan internal; tidak mengirim uang. MoU dan reservasi lama tidak diubah.
begin;
do $$ begin
 if not exists(select 1 from public.transrent_schema_versions where version='017') then raise exception 'Apply migration 017 before 020'; end if;
 if exists(select 1 from public.transrent_schema_versions where version='020') then raise exception 'Migration 020 already applied'; end if;
end $$;
alter table public.rental_company_agreements add column revenue_share_proposed boolean not null default false;
alter table public.rental_company_agreements alter column revenue_share_proposed set default true;

create table public.revenue_share_snapshots (
 reservation_id uuid primary key references public.reservations(id) on delete restrict,
 agreement_id uuid not null references public.rental_company_agreements(id) on delete restrict,
 company_id uuid not null references public.rental_companies(id) on delete restrict,
 platform_bps integer not null check(platform_bps=1000), created_at timestamptz not null default now()
);
create table public.revenue_share_entries (
 id uuid primary key default gen_random_uuid(),
 reservation_id uuid not null references public.revenue_share_snapshots(reservation_id) on delete restrict,
 company_id uuid not null references public.rental_companies(id) on delete restrict,
 kind text not null check(kind in ('RENT','RENT_REVERSAL','FINE')),
 base_amount bigint not null, platform_amount bigint not null, rental_amount bigint not null,
 created_at timestamptz not null default now(),
 check(base_amount=platform_amount+rental_amount), unique(reservation_id,kind)
);
create index revenue_share_entries_company_idx on public.revenue_share_entries(company_id,created_at desc);
alter table public.revenue_share_snapshots enable row level security;
alter table public.revenue_share_entries enable row level security;
revoke all on public.revenue_share_snapshots,public.revenue_share_entries from public,anon,authenticated;
grant select,insert on public.revenue_share_snapshots,public.revenue_share_entries to service_role;

create function public.transrent_share_snapshot() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare agreement rental_company_agreements%rowtype;
begin
 select * into agreement from rental_company_agreements
 where company_id=new.company_id and status='ACTIVE' and revenue_share_proposed
   and document_metadata->>'shareTermsReviewed'='true' and (expires_at is null or expires_at>now())
 order by signed_at desc nulls last,created_at desc limit 1;
 if found then insert into revenue_share_snapshots(reservation_id,agreement_id,company_id,platform_bps) values(new.id,agreement.id,new.company_id,1000); end if;
 return new;
end $$;
create trigger revenue_share_reservation_snapshot after insert on public.reservations for each row execute function public.transrent_share_snapshot();

create function public.transrent_share_payment() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare snap revenue_share_snapshots%rowtype; amount bigint;
begin
 if new.status<>'PAID' then return new; end if;
 select * into snap from revenue_share_snapshots where reservation_id=new.reservation_id;
 if not found then return new; end if;
 select rental_amount::bigint into amount from reservations where id=new.reservation_id and total_amount=new.amount and rental_amount=trunc(rental_amount);
 if not found then raise exception 'Pembayaran sewa tidak sesuai; pencatatan bagi hasil dibatalkan'; end if;
 insert into revenue_share_entries(reservation_id,company_id,kind,base_amount,platform_amount,rental_amount)
 values(snap.reservation_id,snap.company_id,'RENT',amount,amount/10,amount-amount/10) on conflict(reservation_id,kind) do nothing;
 return new;
end $$;
create trigger revenue_share_paid after insert or update of status on public.payments for each row execute function public.transrent_share_payment();

create function public.transrent_share_cancel() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if new.status='CANCELLED' and old.status is distinct from new.status then
  insert into revenue_share_entries(reservation_id,company_id,kind,base_amount,platform_amount,rental_amount)
  select reservation_id,company_id,'RENT_REVERSAL',-base_amount,-platform_amount,-rental_amount from revenue_share_entries where reservation_id=new.id and kind='RENT'
  on conflict(reservation_id,kind) do nothing;
 end if;
 return new;
end $$;
create trigger revenue_share_cancel after update of status on public.reservations for each row execute function public.transrent_share_cancel();

create function public.transrent_share_final_fine() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare snap revenue_share_snapshots%rowtype; amount numeric; deposit numeric; paid_extra numeric;
begin
 if new.status<>'COMPLETED' or old.status='COMPLETED' then return new; end if;
 select * into snap from revenue_share_snapshots where reservation_id=new.reservation_id;
 if not found then return new; end if;
 if exists(select 1 from fines where rental_id=new.id and status='DISPUTED') or exists(select 1 from fine_disputes d join fines f on f.id=d.fine_id where f.rental_id=new.id and d.status='OPEN') then raise exception 'Sengketa denda belum selesai'; end if;
 select coalesce(sum(f.amount),0) into amount from fines f where f.rental_id=new.id and f.status<>'CANCELLED';
 select deposit_amount into deposit from reservations where id=new.reservation_id;
 paid_extra:=case when new.fine_payment->>'status'='PAID' then coalesce((new.fine_payment->>'amount')::numeric,0) else 0 end;
 if not exists(select 1 from revenue_share_entries where reservation_id=snap.reservation_id and kind='RENT') then raise exception 'Pembayaran sewa belum tercatat'; end if;
 if amount<>trunc(amount) or amount<0 or greatest(0,amount-deposit-paid_extra)>0 then raise exception 'Denda belum lunas atau tidak valid'; end if;
 insert into revenue_share_entries(reservation_id,company_id,kind,base_amount,platform_amount,rental_amount)
 values(snap.reservation_id,snap.company_id,'FINE',amount::bigint,amount::bigint/10,amount::bigint-amount::bigint/10) on conflict(reservation_id,kind) do nothing;
 return new;
end $$;
create trigger revenue_share_fine after update of status on public.rentals for each row execute function public.transrent_share_final_fine();

revoke all on function public.transrent_share_snapshot(),public.transrent_share_payment(),public.transrent_share_cancel(),public.transrent_share_final_fine() from public,anon,authenticated;

create or replace function public.transrent_mou(p_actor uuid,p_id uuid,p_action text,p_payload jsonb)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare a profiles%rowtype;m rental_company_agreements%rowtype;c uuid;next_status text;reason text;signed_value timestamptz;expires_value timestamptz;
begin
 select * into a from profiles where id=p_actor;
 if not found then raise sqlstate 'PT403' using message='Akun tidak ditemukan.'; end if;
 if p_action='REQUEST' then c:=p_id; else select company_id into c from rental_company_agreements where id=p_id; end if;
 perform id from rental_companies where id=c for update;
 if not found then raise sqlstate 'PT404' using message='Perusahaan/MoU tidak ditemukan.'; end if;
 if p_action='REQUEST' then
  if a.role<>'CENTRAL_ADMIN' then raise sqlstate 'PT403' using message='Hanya Admin Pusat mengirim permintaan.'; end if;
  select * into m from rental_company_agreements where company_id=c and workflow_stage in ('WAITING_OWNER','WAITING_REVIEW','REVISION_REQUIRED') for update;
  if found then return to_jsonb(m); end if;
  insert into rental_company_agreements(company_id,status,gps_tracking_allowed,workflow_stage,notes,predecessor_id)
  values(c,'PENDING',false,'WAITING_OWNER',p_payload->>'notes',(select id from rental_company_agreements where company_id=c and status='ACTIVE' order by created_at desc limit 1)) returning * into m;
  return to_jsonb(m);
 end if;
 select * into m from rental_company_agreements where id=p_id for update;
 if p_action='UPLOAD' then
  if a.role<>'RENTAL_ADMIN' or a.company_id is distinct from c then raise sqlstate 'PT403' using message='Hanya pemilik perusahaan ini mengunggah.'; end if;
  if m.status not in ('DRAFT','PENDING') or m.workflow_stage not in ('WAITING_OWNER','REVISION_REQUIRED') then raise sqlstate 'PT409' using message='Dokumen sedang direview atau sudah final; minta revisi terlebih dahulu.'; end if;
  signed_value:=case when p_payload->>'signedAt' ~ '^\d{4}-\d{2}-\d{2}$' then (p_payload->>'signedAt')::date::timestamp at time zone 'Asia/Makassar' else (p_payload->>'signedAt')::timestamptz end;
  expires_value:=case when p_payload->>'expiresAt' ~ '^\d{4}-\d{2}-\d{2}$' then (((p_payload->>'expiresAt')::date+1)::timestamp at time zone 'Asia/Makassar')-interval '1 millisecond' else (p_payload->>'expiresAt')::timestamptz end;
  if nullif(p_payload->>'path','') is null or nullif(p_payload->'metadata'->>'sha256','') is null or nullif(p_payload->>'signedAt','') is null or nullif(p_payload->>'expiresAt','') is null
   or signed_value>now() or expires_value<=now() or expires_value<=signed_value then raise sqlstate 'PT400' using message='PDF dan tanggal MoU tidak lengkap/valid.'; end if;
  update rental_company_agreements set revenue_share_proposed=revenue_share_proposed or coalesce(p_payload->>'shareTermsConfirmed'='true',false), document_versions=document_versions||case when document_path is not null then jsonb_build_array(jsonb_build_object('path',document_path,'metadata',document_metadata,'signedAt',signed_at,'expiresAt',expires_at,'archivedAt',now())) else '[]'::jsonb end,
   document_path=p_payload->>'path',document_metadata=p_payload->'metadata',status='PENDING',workflow_stage='WAITING_REVIEW',gps_tracking_allowed=false,
   signed_at=signed_value,expires_at=expires_value,updated_at=now() where id=m.id returning * into m;
 elsif p_action='REVIEW' then
  if a.role<>'CENTRAL_ADMIN' then raise sqlstate 'PT403' using message='Hanya Admin Pusat mereview.'; end if;
  if m.workflow_stage in ('ACTIVE','EXPIRED','REVOKED','ARCHIVED') then
   if m.status='ACTIVE' and p_payload->>'status' in ('REVOKED','EXPIRED') then
    reason:=trim(p_payload->>'reason');if reason is null or length(reason) not between 1 and 2000 then raise sqlstate 'PT400' using message='Alasan penonaktifan wajib diisi.'; end if;
   else raise sqlstate 'PT409' using message='MoU final tidak dapat dibuka/diganti; buat permintaan perpanjangan baru.'; end if;
  elsif p_payload->>'decision'='REVISION_REQUIRED' then
   reason:=trim(p_payload->>'reason');
   if m.workflow_stage<>'WAITING_REVIEW' or reason is null or length(reason) not between 1 and 2000 then raise sqlstate 'PT400' using message='Revisi memerlukan dokumen untuk direview dan alasan.'; end if;
   update rental_company_agreements set workflow_stage='REVISION_REQUIRED',revision_reason=reason,updated_at=now() where id=m.id returning * into m;
   return to_jsonb(m);
  end if;
  next_status:=p_payload->>'status';
  if next_status is null or next_status not in ('ACTIVE','EXPIRED','REVOKED') then raise sqlstate 'PT400' using message='Gunakan aktivasi, permintaan revisi, atau penonaktifan.'; end if;
  if next_status='ACTIVE' then
   if m.revenue_share_proposed and p_payload->>'shareTermsReviewed' is distinct from 'true' then raise sqlstate 'PT409' using message='Pastikan PDF final memuat bagi hasil 90:10 atas sewa dan denda serta deposit tidak dipotong.'; end if;
   if m.workflow_stage<>'WAITING_REVIEW' or m.document_path is null or m.document_metadata->>'sha256' is null or p_payload->>'reviewedSha256' is distinct from m.document_metadata->>'sha256' or p_payload->>'reviewed' is distinct from 'true'
    or m.signed_at is null or m.signed_at>now() or m.expires_at is null or m.expires_at<=now() then raise sqlstate 'PT409' using message='Periksa PDF final dan masa berlaku sebelum aktivasi.'; end if;
   if not exists(select 1 from rental_companies where id=c and status='ACTIVE') then raise sqlstate 'PT409' using message='Perusahaan harus aktif.'; end if;
   update rental_company_agreements set status='REVOKED',workflow_stage='REVOKED',gps_tracking_allowed=false,revision_reason='Superseded by approved renewal '||m.agreement_number,updated_at=now() where id=m.predecessor_id and status='ACTIVE';
  end if;
  update rental_company_agreements set status=next_status,workflow_stage=next_status,gps_tracking_allowed=next_status='ACTIVE' and coalesce((p_payload->>'gpsTrackingAllowed')::boolean,true),
   revision_reason=case when next_status='ACTIVE' then null else coalesce(reason,p_payload->>'reason') end,
   document_metadata=case when next_status='ACTIVE' then document_metadata||jsonb_build_object('reviewed',true,'reviewedBy',a.id,'reviewedAt',now(),'shareTermsReviewed',m.revenue_share_proposed and p_payload->>'shareTermsReviewed'='true') else document_metadata end,updated_at=now() where id=m.id returning * into m;
 else raise sqlstate 'PT400' using message='Operasi MoU tidak valid.';
 end if;
 return to_jsonb(m);
exception when invalid_text_representation or datetime_field_overflow then raise sqlstate 'PT400' using message='Format MoU tidak valid.';
end $$;
revoke all on function public.transrent_mou(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.transrent_mou(uuid,uuid,text,jsonb) to service_role;

create or replace function public.transrent_mou_simulation(p_actor uuid,p_id uuid,p_receipt jsonb)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare a profiles%rowtype; m rental_company_agreements%rowtype;
begin
 select * into a from profiles where id=p_actor;
 if not found or a.role<>'RENTAL_ADMIN' then raise sqlstate 'PT403' using message='Hanya pemilik rental dapat menyetujui.'; end if;
 select * into m from rental_company_agreements where id=p_id for update;
 if not found then raise sqlstate 'PT404' using message='MoU tidak ditemukan.'; end if;
 if a.company_id is distinct from m.company_id then raise sqlstate 'PT403' using message='Perusahaan tidak diizinkan.'; end if;
 if m.workflow_stage not in ('WAITING_OWNER','REVISION_REQUIRED') or m.status not in ('DRAFT','PENDING') or m.online_simulation is not null then raise sqlstate 'PT409' using message='Simulasi sudah dibuat atau MoU bukan draft/pending.'; end if;
 if p_receipt is null or p_receipt->>'mode' is distinct from 'ACADEMIC_SIMULATION'
   or p_receipt->>'acceptedBy' is distinct from a.id::text
   or p_receipt->>'termsVersion' is distinct from 'ACADEMIC-MOU-2026-11-23-v3'
   or p_receipt->>'termsHash' is null or length(p_receipt->>'termsHash')<>64
   or p_receipt->>'sha256' is null or length(p_receipt->>'sha256')<>64
   or p_receipt->>'documentPath' is null
   or p_receipt->>'documentPath' not like 'agreements-simulation/'||m.company_id::text||'/'||m.id::text||'/%'
   or p_receipt->'consents'->>'terms' is distinct from 'true'
   or p_receipt->'consents'->>'authority' is distinct from 'true'
   or p_receipt->'consents'->>'privacy' is distinct from 'true'
   or p_receipt->'consents'->>'simulation' is distinct from 'true' then
   raise sqlstate 'PT400' using message='Bukti persetujuan simulasi tidak lengkap.';
 end if;
 -- Backend validates current terms hash and generates the PDF; clients cannot execute this RPC.
 update rental_company_agreements set online_simulation=p_receipt || jsonb_build_object('acceptedBy',a.id,'recordedAt',now()),updated_at=now() where id=m.id returning * into m;
 return m.online_simulation;
end $$;
revoke all on function public.transrent_mou_simulation(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.transrent_mou_simulation(uuid,uuid,jsonb) to service_role;

insert into public.transrent_schema_versions(version) values('020');
notify pgrst,'reload schema';
commit;
