-- TransRent Midtrans Snap Sandbox adapter.
-- Run this once after migration 016 on the same Supabase project used by the backend.
begin;

do $$ begin
  if not exists(select 1 from public.transrent_schema_versions where version='016') then
    raise exception 'Apply migration 016 before 017';
  end if;
  if exists(select 1 from public.transrent_schema_versions where version='017') then
    raise exception '017 already applied; do not replay';
  end if;
end $$;

alter table public.payment_orders drop constraint if exists payment_orders_provider_check;
alter table public.payment_orders add constraint payment_orders_provider_check
  check(provider in ('INTERNAL_MANUAL','MIDTRANS'));
alter table public.payment_orders add column if not exists provider_order_id text;
alter table public.payment_orders add column if not exists provider_transaction_id text;
alter table public.payment_orders add column if not exists provider_status text;
alter table public.payment_orders add column if not exists provider_payload jsonb;
create unique index if not exists payment_orders_provider_order_id_unique
  on public.payment_orders(provider_order_id) where provider_order_id is not null;

create or replace function public.transrent_midtrans_attach(
  p_actor uuid,
  p_order_id uuid,
  p_payload jsonb
)
returns jsonb language plpgsql security invoker set search_path=public,extensions,pg_temp as $$
declare
  actor profiles%rowtype;
  payment_order payment_orders%rowtype;
  provider_order text;
begin
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then
    raise sqlstate 'PT400' using message='Payload Midtrans tidak valid.';
  end if;
  select * into actor from profiles where id=p_actor;
  if not found then raise sqlstate 'PT403' using message='Akun tidak ditemukan.'; end if;
  select * into payment_order from payment_orders where id=p_order_id for update;
  if not found or payment_order.customer_id<>p_actor or actor.role<>'CUSTOMER' then
    raise sqlstate 'PT404' using message='Tagihan tidak ditemukan.';
  end if;
  if payment_order.status not in ('PENDING','DECLARED') then
    if payment_order.status='PAID' then return to_jsonb(payment_order); end if;
    raise sqlstate 'PT409' using message='Tagihan tidak dapat dihubungkan ke Midtrans.';
  end if;
  provider_order:=nullif(trim(p_payload->>'providerOrderId'),'');
  if provider_order is null or length(provider_order)>50 then
    raise sqlstate 'PT400' using message='Provider order ID Midtrans tidak valid.';
  end if;
  update payment_orders
    set provider='MIDTRANS',provider_order_id=provider_order,
        provider_status=coalesce(nullif(trim(p_payload->>'providerStatus'),''),'CHECKOUT_CREATED'),
        provider_payload=p_payload,
        updated_at=now()
    where id=payment_order.id
    returning * into payment_order;
  return to_jsonb(payment_order);
exception when unique_violation then
  raise sqlstate 'PT409' using message='Provider order ID Midtrans sudah terhubung ke tagihan lain.';
end $$;
revoke all on function public.transrent_midtrans_attach(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.transrent_midtrans_attach(uuid,uuid,jsonb) to service_role;

create or replace function public.transrent_midtrans_notification(
  p_order_number text,
  p_transaction_id text,
  p_transaction_status text,
  p_status_code text,
  p_gross_amount numeric,
  p_payload jsonb
)
returns jsonb language plpgsql security invoker set search_path=public,extensions,pg_temp as $$
declare
  payment_order payment_orders%rowtype;
  reservation_row reservations%rowtype;
  rental_row rentals%rowtype;
  existing_payment payments%rowtype;
  total_fine numeric:=0;
  due numeric:=0;
  status_value text:=lower(coalesce(p_transaction_status,''));
  next_status text;
  successful boolean:=(p_status_code='200' and status_value in ('capture','settlement'));
  provider_reference text:=coalesce(nullif(p_transaction_id,''),p_order_number);
begin
  if nullif(trim(p_order_number),'') is null or p_gross_amount is null then
    raise sqlstate 'PT400' using message='Notifikasi Midtrans tidak lengkap.';
  end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then
    raise sqlstate 'PT400' using message='Payload notifikasi Midtrans tidak valid.';
  end if;
  select * into payment_order from payment_orders where order_number=p_order_number for update;
  if not found then raise sqlstate 'PT404' using message='Order Midtrans tidak ditemukan.'; end if;
  if payment_order.provider='INTERNAL_MANUAL'
     and payment_order.provider_order_id is not null
     and payment_order.provider_order_id<>p_order_number then
    raise sqlstate 'PT409' using message='Order tidak terhubung ke Midtrans.';
  end if;
  if p_gross_amount<>payment_order.amount then
    raise sqlstate 'PT409' using message='Nominal notifikasi Midtrans tidak sama dengan tagihan.';
  end if;

  update payment_orders set
    provider='MIDTRANS',provider_order_id=coalesce(provider_order_id,p_order_number),
    provider_transaction_id=coalesce(nullif(p_transaction_id,''),provider_transaction_id),
    provider_status=status_value,provider_payload=coalesce(provider_payload,'{}'::jsonb)||p_payload,updated_at=now()
    where id=payment_order.id returning * into payment_order;

  if payment_order.status='PAID' then return to_jsonb(payment_order); end if;

  if successful then
    if payment_order.purpose='RESERVATION' then
      select * into reservation_row from reservations where id=payment_order.reservation_id for update;
      if not found or reservation_row.total_amount<>payment_order.amount then
        raise sqlstate 'PT409' using message='Reservasi tidak ditemukan atau nominalnya berubah.';
      end if;
      if reservation_row.status not in ('PENDING_PAYMENT','CONFIRMED','RENTED','COMPLETED') then
        raise sqlstate 'PT409' using message='Status reservasi tidak dapat diselesaikan.';
      end if;
      select * into existing_payment from payments where reservation_id=reservation_row.id and status='PAID' for update;
      if not found then
        insert into payments(reservation_id,provider,provider_reference,amount,status,paid_at)
          values(reservation_row.id,'MIDTRANS',provider_reference,payment_order.amount,'PAID',now());
      elsif existing_payment.provider<>'MIDTRANS' or existing_payment.amount<>payment_order.amount then
        raise sqlstate 'PT409' using message='Pembayaran reservasi sudah tercatat dengan data berbeda.';
      end if;
      update reservations set status='CONFIRMED',paid_at=coalesce(paid_at,now()) where id=reservation_row.id;
    else
      select * into rental_row from rentals where id=payment_order.rental_id for update;
      if not found then raise sqlstate 'PT404' using message='Rental pembayaran tidak ditemukan.'; end if;
      select coalesce(sum(amount),0) into total_fine from fines where rental_id=rental_row.id and status<>'CANCELLED';
      select greatest(0,total_fine-(select deposit_amount from reservations where id=rental_row.reservation_id)-coalesce((rental_row.fine_payment->>'amount')::numeric,0)) into due;
      if rental_row.fine_payment is null and due<>payment_order.amount then
        raise sqlstate 'PT409' using message='Nominal pelunasan denda sudah berubah.';
      end if;
      if rental_row.fine_payment is null then
        update rentals set fine_payment=jsonb_build_object(
          'id',gen_random_uuid(),'provider','MIDTRANS','providerReference',provider_reference,
          'amount',payment_order.amount,'status','PAID','paidAt',now()
        ) where id=rental_row.id;
        update fines set status='APPROVED' where rental_id=rental_row.id and status<>'CANCELLED';
      end if;
    end if;
    update payment_orders set status='PAID',approved_at=coalesce(approved_at,now()),updated_at=now()
      where id=payment_order.id returning * into payment_order;
  else
    next_status:=case
      when status_value='expire' then 'EXPIRED'
      when status_value='cancel' then 'CANCELLED'
      when status_value in ('deny','failure') then 'REJECTED'
      else null
    end;
    if next_status is not null and payment_order.status<>'PAID' then
      update payment_orders set status=next_status,updated_at=now() where id=payment_order.id returning * into payment_order;
    end if;
  end if;
  return to_jsonb(payment_order);
exception when invalid_text_representation or numeric_value_out_of_range then
  raise sqlstate 'PT400' using message='Format notifikasi Midtrans tidak valid.';
end $$;
revoke all on function public.transrent_midtrans_notification(text,text,text,text,numeric,jsonb) from public,anon,authenticated;
grant execute on function public.transrent_midtrans_notification(text,text,text,text,numeric,jsonb) to service_role;

insert into public.transrent_schema_versions(version) values('017');
notify pgrst,'reload schema';
commit;
