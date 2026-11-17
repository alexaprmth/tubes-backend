-- Penghapusan armada bersifat nonaktif agar seluruh riwayat tetap tersimpan.
create or replace function public.transrent_archive_vehicle(p_actor uuid, p_vehicle uuid)
returns jsonb language plpgsql security invoker set search_path=public,extensions,pg_temp as $$
declare a profiles%rowtype; v vehicles%rowtype; c uuid;
begin
  select * into a from profiles where id=p_actor;
  if not found or a.role not in ('RENTAL_ADMIN','CENTRAL_ADMIN') then
    raise sqlstate 'PT403' using message='Hanya pengelola rental yang dapat menghapus kendaraan.';
  end if;
  select company_id into c from vehicles where id=p_vehicle;
  if c is null then raise sqlstate 'PT404' using message='Kendaraan tidak ditemukan.'; end if;
  if a.role <> 'CENTRAL_ADMIN' and c is distinct from a.company_id then
    raise sqlstate 'PT403' using message='Akses perusahaan lain ditolak.';
  end if;
  perform pg_advisory_xact_lock(hashtext(c::text));
  select * into v from vehicles where id=p_vehicle for update;
  if not found then raise sqlstate 'PT404' using message='Kendaraan tidak ditemukan.'; end if;
  if exists(select 1 from rentals where vehicle_id=p_vehicle and status in ('SCHEDULED','ACTIVE','RETURN_PENDING_REVIEW'))
     or exists(select 1 from reservations where vehicle_id=p_vehicle and (status='CONFIRMED' or status='PENDING_PAYMENT' and (expires_at is null or expires_at>now()))) then
    raise sqlstate 'PT409' using message='Selesaikan reservasi dan rental kendaraan sebelum menghapusnya.';
  end if;
  if exists(select 1 from maintenances where vehicle_id=p_vehicle and status in ('SCHEDULED','IN_PROGRESS')) then
    raise sqlstate 'PT409' using message='Selesaikan atau batalkan perawatan sebelum menghapus kendaraan.';
  end if;
  update vehicles set status='INACTIVE' where id=p_vehicle returning * into v;
  return to_jsonb(v);
end $$;
revoke all on function public.transrent_archive_vehicle(uuid,uuid) from public,anon,authenticated;
grant execute on function public.transrent_archive_vehicle(uuid,uuid) to service_role;
