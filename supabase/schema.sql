-- ALVIORA POS Multi-Tenant Schema (Supabase / PostgreSQL)
create extension if not exists "pgcrypto";

create table if not exists tenants (
  id uuid primary key default gen_random_uuid(),
  business_name text not null default 'Alviora Technologies',
  outlet_name text not null default 'Main Outlet',
  gst_rate numeric(5,2) not null default 5,
  currency text not null default '₹',
  receipt_footer text not null default 'Thank you for visiting! Powered by Alviora POS.',
  created_at timestamptz not null default now()
);

create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete cascade,
  name text not null,
  category text not null default 'General',
  price numeric(10,2) not null default 0,
  stock integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists customers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete cascade,
  name text not null,
  phone text,
  visits integer not null default 0,
  total_spent numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete cascade,
  bill_number text not null,
  customer_name text default 'Walk-in Guest',
  items_count integer not null default 0,
  items_summary text not null default '',
  subtotal numeric(12,2) not null default 0,
  gst numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists staff (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete cascade,
  name text not null,
  role text not null default 'Billing Cashier',
  shift text not null default 'Morning (9 AM - 5 PM)',
  status text not null default 'Active',
  created_at timestamptz not null default now()
);
