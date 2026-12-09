-- Atomic POS Checkout RPC with Tenant RBAC Check, Idempotency & Stock Deduction
-- Note: Does NOT disable Row Level Security (RLS).

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  product_id text not null,
  product_name text not null,
  order_id text,
  movement_type text not null check (movement_type in ('SALE', 'REFUND', 'CANCEL', 'ADJUSTMENT')),
  delta integer not null,
  resulting_stock integer not null,
  reason text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.stock_movements enable row level security;

drop policy if exists "stock_movements_select_member" on public.stock_movements;
create policy "stock_movements_select_member" on public.stock_movements
  for select to authenticated
  using (tenant_id is not null and public.is_tenant_member(tenant_id));

drop policy if exists "stock_movements_insert_billing" on public.stock_movements;
create policy "stock_movements_insert_billing" on public.stock_movements
  for insert to authenticated
  with check (
    tenant_id is not null
    and public.has_tenant_role(tenant_id, array['owner', 'manager', 'cashier'])
  );

create or replace function public.process_pos_checkout(
  p_tenant_id uuid,
  p_invoice_no text,
  p_idempotency_key text,
  p_customer_name text,
  p_items_count integer,
  p_total numeric,
  p_status text,
  p_items jsonb
)
returns jsonb
language plpgsql
security invoker
as $$
declare
  v_uid uuid := auth.uid();
  v_existing_id text;
  v_item jsonb;
  v_prod_id text;
  v_prod_name text;
  v_qty integer;
  v_current_stock integer;
  v_new_stock integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if not public.has_tenant_role(p_tenant_id, array['owner', 'manager', 'cashier']) then
    raise exception 'Insufficient permissions for POS checkout';
  end if;

  -- Idempotency check by tenant + idempotency key
  if p_idempotency_key is not null and length(trim(p_idempotency_key)) > 0 then
    select id into v_existing_id
    from public.orders
    where tenant_id = p_tenant_id
      and idempotency_key = p_idempotency_key
    limit 1;

    if v_existing_id is not null then
      return jsonb_build_object(
        'ok', true,
        'duplicate', true,
        'order_id', v_existing_id
      );
    end if;
  end if;

  -- Lock & validate product stock atomically
  for v_item in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb))
  loop
    v_prod_id := coalesce(v_item->>'id', '');
    v_prod_name := coalesce(v_item->>'name', v_prod_id);
    v_qty := greatest(0, coalesce((v_item->>'qty')::integer, 0));

    if v_qty > 0 and v_prod_id <> '' then
      select coalesce(stock, 0)
      into v_current_stock
      from public.products
      where tenant_id = p_tenant_id
        and id::text = v_prod_id
      for update;

      if found then
        if v_current_stock < v_qty then
          raise exception 'Insufficient stock for % (available: %, requested: %)', v_prod_name, v_current_stock, v_qty;
        end if;
        v_new_stock := v_current_stock - v_qty;

        update public.products
        set stock = v_new_stock
        where tenant_id = p_tenant_id
          and id::text = v_prod_id;

        insert into public.stock_movements (
          tenant_id, product_id, product_name, order_id,
          movement_type, delta, resulting_stock, reason, created_by
        ) values (
          p_tenant_id, v_prod_id, v_prod_name, p_invoice_no,
          'SALE', -v_qty, v_new_stock, 'Atomic POS Checkout', v_uid
        );
      end if;
    end if;
  end loop;

  insert into public.orders (
    id, tenant_id, idempotency_key, customer, items_count, total, status, created_by
  ) values (
    p_invoice_no, p_tenant_id, p_idempotency_key, p_customer_name,
    p_items_count, p_total, p_status, v_uid
  );

  return jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'order_id', p_invoice_no
  );
end;
$$;
