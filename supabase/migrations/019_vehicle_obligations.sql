-- Pencatatan kewajiban kendaraan; tidak melakukan pembayaran eksternal.
create table if not exists public.vehicle_obligations (
  id uuid primary key,
  company_id uuid not null references public.rental_companies(id) on delete restrict,
  vehicle_id uuid not null references public.vehicles(id) on delete restrict,
  category text not null check (category in ('TAX','STNK','INSURANCE','OTHER')),
  title text not null check (length(trim(title)) between 1 and 200),
  due_date date not null,
  amount bigint not null check (amount >= 0),
  status text not null default 'PENDING' check (status in ('PENDING','PAID','CANCELLED')),
  paid_date date,
  notes text not null default '',
  created_at timestamptz not null default now(),
  check ((status = 'PAID' and paid_date is not null) or (status <> 'PAID' and paid_date is null))
);
create index if not exists vehicle_obligations_company_due on public.vehicle_obligations(company_id, due_date);
alter table public.vehicle_obligations enable row level security;
revoke all on public.vehicle_obligations from public, anon, authenticated;
grant select, insert, update on public.vehicle_obligations to service_role;
