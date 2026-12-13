-- Sassya Delivery Platform — initial schema
-- Run in Supabase SQL Editor, or: supabase db push
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text, role text not null default 'company'
    check (role in ('admin','company','rider')),
  client_id uuid, rider_id uuid, created_at timestamptz default now()
);
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null, contact_name text default '', phone text default '',
  email text default '', pickup_address text default '',
  active boolean default true, created_at timestamptz default now()
);
create table if not exists public.riders (
  id uuid primary key default gen_random_uuid(),
  name text not null, phone text default '', vehicle text default '',
  verified boolean default false, active boolean default true,
  created_at timestamptz default now()
);
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  client_id uuid references public.clients(id),
  rider_id uuid references public.riders(id),
  customer_name text not null, customer_phone text default '',
  pickup_address text not null, drop_address text not null,
  parcel text default 'Parcel', distance_km numeric default 0,
  charge numeric default 0, rider_pay numeric default 0,
  status text not null default 'pending'
    check (status in ('pending','assigned','accepted','picked_up','delivered','rejected','cancelled')),
  otp text not null, proof_url text,
  source text default 'admin' check (source in ('admin','company','public')),
  created_at timestamptz default now(), delivered_at timestamptz
);
create table if not exists public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  status text not null, note text default '',
  created_at timestamptz default now()
);
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id),
  rider_id uuid references public.riders(id),
  amount numeric not null, kind text check (kind in ('client_bill','rider_payout')),
  note text default '', created_at timestamptz default now()
);
create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  order_code text default '', client_id uuid references public.clients(id),
  message text not null, resolved boolean default false,
  created_at timestamptz default now()
);
create table if not exists public.settings (
  id uuid primary key,
  base_fare numeric default 60, per_km numeric default 18,
  min_fare numeric default 80, rider_share_pct numeric default 70
);
insert into public.settings (id) values ('00000000-0000-0000-0000-000000000001')
  on conflict (id) do nothing;

create index if not exists orders_status_idx on public.orders(status);
create index if not exists orders_client_idx on public.orders(client_id);
create index if not exists orders_rider_idx on public.orders(rider_id);
create index if not exists orders_created_idx on public.orders(created_at desc);

-- Role helpers (security definer avoids RLS recursion on profiles)
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as
$$ select role from public.profiles where id = auth.uid() $$;
create or replace function public.my_client_id() returns uuid
language sql stable security definer set search_path = public as
$$ select client_id from public.profiles where id = auth.uid() $$;
create or replace function public.my_rider_id() returns uuid
language sql stable security definer set search_path = public as
$$ select rider_id from public.profiles where id = auth.uid() $$;

alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.riders enable row level security;
alter table public.orders enable row level security;
alter table public.order_events enable row level security;
alter table public.payments enable row level security;
alter table public.complaints enable row level security;
alter table public.settings enable row level security;

-- profiles: own row; admin all
create policy profiles_own on public.profiles
  for select using (id = auth.uid() or public.my_role() = 'admin');
create policy profiles_admin_write on public.profiles
  for all using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

-- clients / riders: admin full; company sees own client; rider sees self
create policy clients_read on public.clients for select
  using (public.my_role() = 'admin' or id = public.my_client_id());
create policy clients_admin on public.clients for all
  using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
create policy riders_read on public.riders for select
  using (public.my_role() in ('admin','company') or id = public.my_rider_id());
create policy riders_admin on public.riders for all
  using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

-- orders: admin full; company own; rider assigned (can update status/proof);
-- public booking insert + tracking select by code is handled app-side:
-- anonymous insert allowed for source='public', no anonymous select of all rows.
create policy orders_admin on public.orders for all
  using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
create policy orders_company on public.orders for all
  using (public.my_role() = 'company' and client_id = public.my_client_id())
  with check (public.my_role() = 'company' and client_id = public.my_client_id());
create policy orders_rider_read on public.orders for select
  using (public.my_role() = 'rider' and rider_id = public.my_rider_id());
create policy orders_rider_update on public.orders for update
  using (public.my_role() = 'rider' and rider_id = public.my_rider_id())
  with check (public.my_role() = 'rider' and rider_id = public.my_rider_id());
create policy orders_public_insert on public.orders for insert
  to anon, authenticated with check (source = 'public' and client_id is null);

create policy events_read on public.order_events for select
  using (public.my_role() = 'admin' or exists (
    select 1 from public.orders o where o.id = order_id
    and (o.client_id = public.my_client_id() or o.rider_id = public.my_rider_id())));
create policy events_write on public.order_events for insert
  with check (auth.uid() is not null);

create policy payments_admin on public.payments for all
  using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
create policy payments_own_read on public.payments for select
  using (client_id = public.my_client_id() or rider_id = public.my_rider_id());

create policy complaints_admin on public.complaints for all
  using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
create policy complaints_company on public.complaints for all
  using (public.my_role() = 'company' and client_id = public.my_client_id())
  with check (public.my_role() = 'company' and client_id = public.my_client_id());

create policy settings_read on public.settings for select using (true);
create policy settings_admin on public.settings for all
  using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

-- Proof photos bucket (public read so company can view proof links;
-- restrict later with signed URLs if privacy needs grow)
insert into storage.buckets (id, name, public)
values ('proof-photos', 'proof-photos', true)
on conflict (id) do nothing;
create policy proof_read on storage.objects for select
  using (bucket_id = 'proof-photos');
create policy proof_upload on storage.objects for insert
  to authenticated with check (bucket_id = 'proof-photos');
