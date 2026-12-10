-- TransRent demo seed (data sintetis, aman dijalankan ulang).
-- Jalankan SETELAH schema (transrent-full-schema.sql) dan SETELAH 5 akun demo dibuat di
-- Supabase Authentication > Users (lihat daftar email di bawah). Tidak ada password di file ini.
-- Tidak mengubah data lain: semua ID tetap dan memakai "on conflict".
--
-- Akun yang harus dibuat lebih dulu di Authentication > Users (Auto Confirm User dicentang):
--   central@transrent.demo   -> Admin Pusat
--   admin@balimove.demo      -> Admin Rental BaliMove
--   staff@balimove.demo      -> Staf cabang BaliMove Kuta
--   customer@transrent.demo  -> Pelanggan terverifikasi
--   pending@transrent.demo   -> Pelanggan belum terverifikasi
begin;

insert into public.rental_companies (id, name, legal_name, email, phone, description, status, delivery_radius_km) values
 ('11111111-1111-4111-8111-111111111111','BaliMove Rental','PT BaliMove Transportasi','hello@balimove.demo','081230001000','Rental mobil dan motor untuk perjalanan Bali.','ACTIVE',15),
 ('22222222-2222-4222-8222-222222222222','IslandMotion','CV IslandMotion Nusantara','hello@islandmotion.demo','081230002000','Pilihan kendaraan praktis di Denpasar dan sekitarnya.','ACTIVE',15)
on conflict (id) do nothing;

insert into public.branches (id, company_id, name, address, phone, location) values
 ('31111111-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111111','BaliMove Kuta','Jl. Sunset Road No. 88, Kuta','081230001001',st_setsrid(st_makepoint(115.1682,-8.7179),4326)::geography),
 ('32222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','BaliMove Sanur','Jl. Danau Tamblingan No. 15, Sanur','081230001002',st_setsrid(st_makepoint(115.2631,-8.6884),4326)::geography),
 ('33333333-3333-4333-8333-333333333333','22222222-2222-4222-8222-222222222222','IslandMotion Seminyak','Jl. Raya Seminyak No. 21, Seminyak','081230002001',st_setsrid(st_makepoint(115.1681,-8.6913),4326)::geography)
on conflict (id) do nothing;

-- MoU aktif + izin GPS: syarat agar kendaraan bisa dipesan dan dilacak.
insert into public.rental_company_agreements (id, company_id, agreement_number, status, workflow_stage, gps_tracking_allowed, revenue_share_proposed, signed_at, expires_at, notes) values
 ('61111111-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111111','MOU-DEMO-0001','ACTIVE','ACTIVE',true,true,now()-interval '30 days',now()+interval '335 days','MoU demo sintetis.'),
 ('62222222-2222-4222-8222-222222222222','22222222-2222-4222-8222-222222222222','MOU-DEMO-0002','ACTIVE','ACTIVE',true,true,now()-interval '30 days',now()+interval '335 days','MoU demo sintetis.')
on conflict (id) do nothing;

insert into public.gps_devices (id, company_id, device_code, provider, status) values
 ('41111111-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111111','GPS-AVANZA-01','TransRent Simulator','READY'),
 ('42222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','GPS-VARIO-01','TransRent Simulator','READY'),
 ('43333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','GPS-INNOVA-01','TransRent Simulator','READY'),
 ('44444444-4444-4444-8444-444444444444','22222222-2222-4222-8222-222222222222','GPS-NMAX-01','TransRent Simulator','READY'),
 ('45555555-5555-4555-8555-555555555555','22222222-2222-4222-8222-222222222222','GPS-BRIO-01','TransRent Simulator','READY')
on conflict (id) do nothing;

insert into public.vehicles (id, company_id, branch_id, gps_device_id, name, type, transmission, seats, year, plate_number, price_per_day, deposit_amount, status, gps_status, image_url) values
 ('51111111-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111111','31111111-1111-4111-8111-111111111111','41111111-1111-4111-8111-111111111111','Toyota Avanza G','CAR','Automatic',7,2023,'DK 1782 TR',450000,500000,'AVAILABLE','READY',null),
 ('52222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','31111111-1111-4111-8111-111111111111','42222222-2222-4222-8222-222222222222','Honda Vario 160','MOTORCYCLE','Automatic',2,2024,'DK 4218 TR',130000,250000,'AVAILABLE','READY',null),
 ('53333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','32222222-2222-4222-8222-222222222222','43333333-3333-4333-8333-333333333333','Toyota Innova Reborn','CAR','Automatic',7,2022,'DK 8831 TR',650000,750000,'AVAILABLE','READY',null),
 ('54444444-4444-4444-8444-444444444444','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444','Yamaha NMAX Connected','MOTORCYCLE','Automatic',2,2024,'DK 9901 IM',160000,300000,'AVAILABLE','READY',null),
 ('55555555-5555-4555-8555-555555555555','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333','45555555-5555-4555-8555-555555555555','Honda Brio RS','CAR','Manual',5,2023,'DK 2205 IM',350000,400000,'AVAILABLE','READY',null)
on conflict (id) do nothing;

-- Mengaitkan akun Auth demo ke peran. Akun yang belum dibuat dilewati tanpa error.
update public.profiles set role='CENTRAL_ADMIN',name='Admin Pusat',verification_status='VERIFIED',company_id=null,branch_id=null where email='central@transrent.demo';
update public.profiles set role='RENTAL_ADMIN',name='Admin BaliMove',verification_status='VERIFIED',company_id='11111111-1111-4111-8111-111111111111',branch_id=null where email='admin@balimove.demo';
update public.profiles set role='STAFF',name='Staf BaliMove Kuta',verification_status='VERIFIED',company_id='11111111-1111-4111-8111-111111111111',branch_id='31111111-1111-4111-8111-111111111111' where email='staff@balimove.demo';
update public.profiles set role='CUSTOMER',name='Pelanggan Demo',phone='081200000001',address='Jl. Demo No. 1, Denpasar',verification_status='VERIFIED',ktp_number='5171000000000001',sim_number='000000000001' where email='customer@transrent.demo';
update public.profiles set role='CUSTOMER',name='Pelanggan Belum Verifikasi',phone='081200000002',verification_status='PENDING' where email='pending@transrent.demo';

commit;
select (select count(*) from public.vehicles where id::text like '5%') as demo_vehicles,
       (select count(*) from public.profiles where email like '%@%.demo') as demo_profiles_linked;
