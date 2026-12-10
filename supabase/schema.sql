-- ALVIORA POS Secure Multi-Tenant SaaS Schema & RLS (Supabase / PostgreSQL)
create extension if not exists "pgcrypto";

-- 1. TENANTS (Business Workspaces)
create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users(id) on delete set null,
  business_name text not null default 'Alviora Technologies',
  business_type text not null default 'Other'
    check (business_type in ('Restaurant', 'Cafe', 'Retail Shop', 'Bakery', 'Salon', 'Other')),
  outlet_name text not null default 'Main Outlet',
  contact_email text,
  contact_phone text,
  country text not null default 'India',
  currency text not null default '₹',
  gst_rate numeric(5,2) not null default 5,
  receipt_footer text not null default 'Thank you for visiting! Powered by Alviora POS.',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.tenants
  add column if not exists owner_user_id uuid references auth.users(id) on delete set null,
  add column if not exists business_type text not null default 'Other',
  add column if not exists contact_email text,
  add column if not exists contact_phone text,
  add column if not exists country text not null default 'India',
  add column if not exists updated_at timestamptz not null default now();

-- 2. TENANT MEMBERSHIPS (RBAC: owner, manager, cashier, staff)
create table if not exists public.tenant_members (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'staff'
    check (role in ('owner', 'manager', 'cashier', 'staff')),
  created_at timestamptz not null default now(),
  unique (tenant_id, user_id)
);

-- 3. BUSINESS TABLES
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete cascade,
  name text not null,
  category text not null default 'General',
  price numeric(10,2) not null default 0,
  stock integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete cascade,
  name text not null,
  phone text,
  visits integer not null default 0,
  total_spent numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete cascade,
  bill_number text not null,
  customer_name text default 'Walk-in Guest',
  items_count integer not null default 0,
  items_summary text not null default '',
  subtotal numeric(12,2) not null default 0,
  gst numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants(id) on delete cascade,
  name text not null,
  role text not null default 'Billing Cashier',
  shift text not null default 'Morning (9 AM - 5 PM)',
  status text not null default 'Active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Add updated_at to existing tables safely
alter table public.categories add column if not exists updated_at timestamptz not null default now();
alter table public.products add column if not exists updated_at timestamptz not null default now();
alter table public.customers add column if not exists updated_at timestamptz not null default now();
alter table public.orders add column if not exists updated_at timestamptz not null default now();
alter table public.staff add column if not exists updated_at timestamptz not null default now();

-- Unique indexes for idempotent upserts (prevent duplicate sync records)
create unique index if not exists idx_categories_tenant_name on public.categories (tenant_id, lower(name)) where tenant_id is not null;
create unique index if not exists idx_products_tenant_name on public.products (tenant_id, lower(name)) where tenant_id is not null;
create unique index if not exists idx_orders_tenant_bill on public.orders (tenant_id, bill_number) where tenant_id is not null;

-- 4. SECURITY HELPER FUNCTIONS (Prevent RLS recursion & verify role)
create or replace function public.is_tenant_member(check_tenant_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.tenant_members
    where tenant_id = check_tenant_id
      and user_id = auth.uid()
  );
$$;

create or replace function public.has_tenant_role(check_tenant_id uuid, allowed_roles text[])
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.tenant_members
    where tenant_id = check_tenant_id
      and user_id = auth.uid()
      and role = any(allowed_roles)
  );
$$;

-- Atomic workspace creation RPC (creates tenant + assigns caller as owner)
create or replace function public.create_business_workspace(
  p_business_name text,
  p_business_type text,
  p_outlet_name text default 'Main Outlet',
  p_contact_email text default null,
  p_contact_phone text default null,
  p_country text default 'India',
  p_currency text default '₹'
)
returns public.tenants
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_tenant public.tenants;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  insert into public.tenants (
    owner_user_id,
    business_name,
    business_type,
    outlet_name,
    contact_email,
    contact_phone,
    country,
    currency
  )
  values (
    v_user_id,
    trim(p_business_name),
    p_business_type,
    coalesce(nullif(trim(p_outlet_name), ''), 'Main Outlet'),
    p_contact_email,
    p_contact_phone,
    coalesce(nullif(trim(p_country), ''), 'India'),
    coalesce(nullif(trim(p_currency), ''), '₹')
  )
  returning * into v_tenant;

  insert into public.tenant_members (tenant_id, user_id, role)
  values (v_tenant.id, v_user_id, 'owner');

  return v_tenant;
end;
$$;

-- 5. ENABLE ROW LEVEL SECURITY ON ALL TABLES
alter table public.tenants enable row level security;
alter table public.tenant_members enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.staff enable row level security;

-- Drop any old policies safely
do $$
declare
  r record;
begin
  for r in (
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('tenants', 'tenant_members', 'categories', 'products', 'customers', 'orders', 'staff')
  ) loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- TENANTS POLICIES
create policy "tenants_select_member" on public.tenants
  for select to authenticated
  using (public.is_tenant_member(id));

create policy "tenants_insert_owner" on public.tenants
  for insert to authenticated
  with check (owner_user_id = auth.uid());

create policy "tenants_update_owner_manager" on public.tenants
  for update to authenticated
  using (public.has_tenant_role(id, array['owner', 'manager']))
  with check (public.has_tenant_role(id, array['owner', 'manager']));

create policy "tenants_delete_owner" on public.tenants
  for delete to authenticated
  using (public.has_tenant_role(id, array['owner']));

-- TENANT MEMBERS POLICIES
create policy "members_select_same_tenant" on public.tenant_members
  for select to authenticated
  using (public.is_tenant_member(tenant_id));

create policy "members_insert_owner_manager" on public.tenant_members
  for insert to authenticated
  with check (public.has_tenant_role(tenant_id, array['owner', 'manager']));

create policy "members_update_owner" on public.tenant_members
  for update to authenticated
  using (public.has_tenant_role(tenant_id, array['owner']))
  with check (public.has_tenant_role(tenant_id, array['owner']));

create policy "members_delete_owner" on public.tenant_members
  for delete to authenticated
  using (public.has_tenant_role(tenant_id, array['owner']));

-- CATEGORIES POLICIES (All members read; Owner/Manager write)
create policy "categories_select_member" on public.categories
  for select to authenticated
  using (tenant_id is not null and public.is_tenant_member(tenant_id));

create policy "categories_write_owner_manager" on public.categories
  for all to authenticated
  using (tenant_id is not null and public.has_tenant_role(tenant_id, array['owner', 'manager']))
  with check (tenant_id is not null and public.has_tenant_role(tenant_id, array['owner', 'manager']));

-- PRODUCTS POLICIES (All members read; Owner/Manager/Staff manage catalog & stock)
create policy "products_select_member" on public.products
  for select to authenticated
  using (tenant_id is not null and public.is_tenant_member(tenant_id));

create policy "products_insert_authorized" on public.products
  for insert to authenticated
  with check (tenant_id is not null and public.has_tenant_role(tenant_id, array['owner', 'manager', 'staff']));

create policy "products_update_authorized" on public.products
  for update to authenticated
  using (tenant_id is not null and public.has_tenant_role(tenant_id, array['owner', 'manager', 'staff']))
  with check (tenant_id is not null and public.has_tenant_role(tenant_id, array['owner', 'manager', 'staff']));

create policy "products_delete_owner_manager" on public.products
  for delete to authenticated
  using (tenant_id is not null and public.has_tenant_role(tenant_id, array['owner', 'manager']));

-- CUSTOMERS POLICIES (All members read; Owner/Manager/Cashier create & update)
create policy "customers_select_member" on public.customers
  for select to authenticated
  using (tenant_id is not null and public.is_tenant_member(tenant_id));

create policy "customers_insert_authorized" on public.customers
  for insert to authenticated
  with check (tenant_id is not null and public.has_tenant_role(tenant_id, array['owner', 'manager', 'cashier']));

create policy "customers_update_authorized" on public.customers
  for update to authenticated
  using (tenant_id is not null and public.has_tenant_role(tenant_id, array['owner', 'manager', 'cashier']))
  with check (tenant_id is not null and public.has_tenant_role(tenant_id, array['owner', 'manager', 'cashier']));

create policy "customers_delete_owner_manager" on public.customers
  for delete to authenticated
  using (tenant_id is not null and public.has_tenant_role(tenant_id, array['owner', 'manager']));

-- ORDERS POLICIES (All members read; Owner/Manager/Cashier create bills; Owner/Manager edit/void)
create policy "orders_select_member" on public.orders
  for select to authenticated
  using (tenant_id is not null and public.is_tenant_member(tenant_id));

create policy "orders_insert_billing" on public.orders
  for insert to authenticated
  with check (tenant_id is not null and public.has_tenant_role(tenant_id, array['owner', 'manager', 'cashier']));

create policy "orders_update_owner_manager" on public.orders
  for update to authenticated
  using (tenant_id is not null and public.has_tenant_role(tenant_id, array['owner', 'manager']))
  with check (tenant_id is not null and public.has_tenant_role(tenant_id, array['owner', 'manager']));

create policy "orders_delete_owner" on public.orders
  for delete to authenticated
  using (tenant_id is not null and public.has_tenant_role(tenant_id, array['owner']));

-- STAFF POLICIES (All members read; Owner/Manager write)
create policy "staff_select_member" on public.staff
  for select to authenticated
  using (tenant_id is not null and public.is_tenant_member(tenant_id));

create policy "staff_write_owner_manager" on public.staff
  for all to authenticated
  using (tenant_id is not null and public.has_tenant_role(tenant_id, array['owner', 'manager']))
  with check (tenant_id is not null and public.has_tenant_role(tenant_id, array['owner', 'manager']));

-- Grant execute on RPC to authenticated users only
revoke all on function public.create_business_workspace(text, text, text, text, text, text, text) from public;
grant execute on function public.create_business_workspace(text, text, text, text, text, text, text) to authenticated;

-- =========================================================
-- RESTAURANT & CAFE MULTI-TENANT TABLES, INDEXES & RLS
-- =========================================================

create table if not exists public.floors (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tables (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  floor_id uuid references public.floors(id) on delete set null,
  table_code text not null,
  capacity int not null default 4 check (capacity > 0),
  status text not null default 'Available' check (status in ('Available', 'Occupied', 'Reserved', 'Cleaning')),
  merged_into_table_id uuid references public.tables(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, table_code)
);

create table if not exists public.kitchen_stations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  station_type text not null default 'Kitchen',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.kots (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  order_id uuid references public.orders(id) on delete cascade,
  table_id uuid references public.tables(id) on delete set null,
  station_id uuid references public.kitchen_stations(id) on delete set null,
  kot_number text not null,
  status text not null default 'New' check (status in ('New', 'Preparing', 'Ready', 'Served', 'Cancelled')),
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  table_id uuid references public.tables(id) on delete set null,
  bill_number text not null,
  subtotal numeric(12,2) not null default 0,
  discount_amount numeric(12,2) not null default 0,
  tax_amount numeric(12,2) not null default 0,
  total_amount numeric(12,2) not null default 0,
  paid_amount numeric(12,2) not null default 0,
  payment_status text not null default 'Unpaid' check (payment_status in ('Unpaid', 'Partial', 'Paid', 'Refunded')),
  payments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_tenant_created on public.orders (tenant_id, created_at desc);
create index if not exists idx_products_tenant_category on public.products (tenant_id, category);
create index if not exists idx_tables_tenant_status on public.tables (tenant_id, status);
create index if not exists idx_kots_tenant_status_created on public.kots (tenant_id, status, created_at desc);
create index if not exists idx_bills_tenant_status_created on public.bills (tenant_id, payment_status, created_at desc);

alter table public.floors enable row level security;
alter table public.tables enable row level security;
alter table public.kitchen_stations enable row level security;
alter table public.kots enable row level security;
alter table public.bills enable row level security;

drop policy if exists "floors_member_all" on public.floors;
create policy "floors_member_all" on public.floors
  for all using (public.is_tenant_member(tenant_id))
  with check (public.is_tenant_member(tenant_id));

drop policy if exists "tables_member_all" on public.tables;
create policy "tables_member_all" on public.tables
  for all using (public.is_tenant_member(tenant_id))
  with check (public.is_tenant_member(tenant_id));

drop policy if exists "kitchen_stations_member_all" on public.kitchen_stations;
create policy "kitchen_stations_member_all" on public.kitchen_stations
  for all using (public.is_tenant_member(tenant_id))
  with check (public.is_tenant_member(tenant_id));

drop policy if exists "kots_member_all" on public.kots;
create policy "kots_member_all" on public.kots
  for all using (public.is_tenant_member(tenant_id))
  with check (public.is_tenant_member(tenant_id));

drop policy if exists "bills_member_all" on public.bills;
create policy "bills_member_all" on public.bills
  for all using (public.is_tenant_member(tenant_id))
  with check (public.is_tenant_member(tenant_id));
