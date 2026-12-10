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
  v_db_price numeric;
  v_qty integer;
  v_current_stock integer;
  v_new_stock integer;
  v_computed_subtotal numeric := 0;
  v_computed_items_count integer := 0;
  v_final_total numeric;
  v_final_items_count integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if not public.has_tenant_role(p_tenant_id, array['owner', 'manager', 'cashier']) then
    raise exception 'Insufficient permissions for POS checkout';
  end if;

  if p_invoice_no is null or btrim(p_invoice_no) = '' then
    raise exception 'Invoice number is required';
  end if;

  if p_idempotency_key is null or btrim(p_idempotency_key) = '' then
    raise exception 'Idempotency key is required';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'At least one order item is required';
  end if;

  -- Idempotency check by tenant + idempotency key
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

  -- Lock products, validate quantities & stock, compute authoritative subtotal & item count
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_prod_id := coalesce(v_item->>'product_id', v_item->>'id', '');
    v_qty := coalesce((v_item->>'qty')::integer, (v_item->>'quantity')::integer, 0);

    if v_qty <= 0 then
      raise exception 'Invalid item quantity: %', v_qty;
    end if;

    v_computed_items_count := v_computed_items_count + v_qty;

    if v_prod_id <> '' then
      select name, price, stock
      into v_prod_name, v_db_price, v_current_stock
      from public.products
      where tenant_id = p_tenant_id
        and id::text = v_prod_id
      for update;

      if not found then
        raise exception 'Product not found in tenant catalog: %', v_prod_id;
      end if;

      if v_db_price is null or v_db_price < 0 then
        raise exception 'Invalid catalog price for product: %', v_prod_id;
      end if;

      v_computed_subtotal := v_computed_subtotal + (v_db_price * v_qty);

      if v_current_stock is not null then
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
    else
      v_db_price := coalesce((v_item->>'price')::numeric, -1);
      if v_db_price < 0 then
        raise exception 'Invalid item price';
      end if;
      v_computed_subtotal := v_computed_subtotal + (v_db_price * v_qty);
    end if;
  end loop;

  v_computed_subtotal := round(v_computed_subtotal::numeric, 2);

  if p_total is not null then
    if p_total < 0 or abs(p_total - v_computed_subtotal) > 0.05 then
      raise exception 'Order total mismatch (expected: %, provided: %)', v_computed_subtotal, p_total;
    end if;
    v_final_total := round(p_total::numeric, 2);
  else
    v_final_total := v_computed_subtotal;
  end if;

  if p_items_count is not null and p_items_count > 0 and p_items_count <> v_computed_items_count then
    raise exception 'Items count mismatch (expected: %, provided: %)', v_computed_items_count, p_items_count;
  end if;
  v_final_items_count := v_computed_items_count;

  insert into public.orders (
    id, tenant_id, idempotency_key, customer, items_count, total, status, created_by
  ) values (
    p_invoice_no, p_tenant_id, p_idempotency_key, p_customer_name,
    v_final_items_count, v_final_total, coalesce(nullif(btrim(p_status), ''), 'Completed'), v_uid
  );

  return jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'order_id', p_invoice_no,
    'total', v_final_total,
    'items_count', v_final_items_count
  );
end;
$$;
