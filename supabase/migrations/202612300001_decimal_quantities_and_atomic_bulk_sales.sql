-- Decimal inventory quantities and atomic multi-line sales.
-- Existing quantities are integers, so converting to NUMERIC(12,2) preserves
-- every existing value exactly. The generated total_amount column is rebuilt
-- because PostgreSQL does not allow altering a source column while a generated
-- column depends on it.

begin;

alter table public.sales drop column total_amount;

alter table public.products
    alter column quantity type numeric(12,2)
    using quantity::numeric(12,2);

alter table public.sales
    alter column quantity type numeric(12,2)
    using quantity::numeric(12,2);

alter table public.sales
    add column total_amount numeric(14,2)
    generated always as (round(quantity * price, 2)) stored;

-- Replace integer overloads so old signatures cannot shadow the decimal RPCs.
drop function if exists public.create_product(text, text, integer, date, numeric, text);
drop function if exists public.update_product(uuid, text, text, integer, date, numeric, text);
drop function if exists public.adjust_inventory(uuid, integer);
drop function if exists public.create_sale(uuid, integer, timestamptz, numeric, text);
drop function if exists public.update_sale(uuid, uuid, integer, timestamptz, numeric, text);

create function public.create_product(
    p_name text,
    p_company_name text,
    p_quantity numeric,
    p_incoming_date date,
    p_price numeric,
    p_quantity_type text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_product public.products;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;
    if p_name is null or length(trim(p_name)) = 0 then
        raise exception 'Product name is required' using errcode = '22023';
    end if;
    if p_quantity is null or p_quantity < 0 or p_quantity <> round(p_quantity, 2) then
        raise exception 'Quantity must be zero or greater with at most 2 decimal places' using errcode = '22023';
    end if;
    if p_price is null or p_price < 0 or p_price <> round(p_price, 2) then
        raise exception 'Price must be zero or greater with at most 2 decimal places' using errcode = '22023';
    end if;
    if p_quantity_type not in ('pieces', 'bundles', 'boxes') then
        raise exception 'Quantity type must be pieces, bundles, or boxes' using errcode = '22023';
    end if;

    insert into public.products(name, company_name, quantity, incoming_date, price, quantity_type)
    values (
        trim(p_name),
        coalesce(trim(p_company_name), ''),
        p_quantity,
        coalesce(p_incoming_date, current_date),
        p_price,
        p_quantity_type
    )
    returning * into v_product;

    return to_jsonb(v_product);
end;
$$;

-- Product edit is deliberately additive: p_quantity_to_add is added to the
-- database's current locked stock. Concurrent sales/receipts cannot be lost.
create function public.update_product(
    p_product_id uuid,
    p_name text,
    p_company_name text,
    p_quantity_to_add numeric,
    p_incoming_date date,
    p_price numeric,
    p_quantity_type text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_product public.products;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;
    if p_name is null or length(trim(p_name)) = 0 then
        raise exception 'Product name is required' using errcode = '22023';
    end if;
    if p_quantity_to_add is null or p_quantity_to_add < 0
       or p_quantity_to_add <> round(p_quantity_to_add, 2) then
        raise exception 'Stock to add must be zero or greater with at most 2 decimal places' using errcode = '22023';
    end if;
    if p_price is null or p_price < 0 or p_price <> round(p_price, 2) then
        raise exception 'Price must be zero or greater with at most 2 decimal places' using errcode = '22023';
    end if;
    if p_quantity_type not in ('pieces', 'bundles', 'boxes') then
        raise exception 'Quantity type must be pieces, bundles, or boxes' using errcode = '22023';
    end if;

    select * into v_product
      from public.products
     where id = p_product_id and is_active = true
     for update;
    if not found then
        raise exception 'Product not found or archived' using errcode = 'P0002';
    end if;

    if p_quantity_type <> v_product.quantity_type
       and exists (select 1 from public.sales where product_id = p_product_id) then
        raise exception 'Quantity type cannot be changed after sales exist. Create a new product for a different unit type.'
            using errcode = '22023';
    end if;

    update public.products
       set name = trim(p_name),
           company_name = coalesce(trim(p_company_name), ''),
           quantity = quantity + p_quantity_to_add,
           incoming_date = coalesce(p_incoming_date, current_date),
           price = p_price,
           quantity_type = p_quantity_type
     where id = p_product_id
     returning * into v_product;

    return to_jsonb(v_product);
end;
$$;

-- Backward-compatible overload for the currently deployed backend during
-- the short migration/deployment window. The old application submits an
-- absolute integer quantity in p_quantity; new code uses p_quantity_to_add.
create function public.update_product(
    p_product_id uuid,
    p_name text,
    p_company_name text,
    p_quantity integer,
    p_incoming_date date,
    p_price numeric,
    p_quantity_type text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_product public.products;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;
    if p_name is null or length(trim(p_name)) = 0 then
        raise exception 'Product name is required' using errcode = '22023';
    end if;
    if p_quantity is null or p_quantity < 0 then
        raise exception 'Quantity cannot be negative' using errcode = '22023';
    end if;
    if p_price is null or p_price < 0 then
        raise exception 'Price must be zero or greater' using errcode = '22023';
    end if;
    if p_quantity_type not in ('pieces', 'bundles', 'boxes') then
        raise exception 'Quantity type must be pieces, bundles, or boxes' using errcode = '22023';
    end if;

    select * into v_product
      from public.products
     where id = p_product_id and is_active = true
     for update;
    if not found then
        raise exception 'Product not found or archived' using errcode = 'P0002';
    end if;

    if p_quantity_type <> v_product.quantity_type
       and exists (select 1 from public.sales where product_id = p_product_id) then
        raise exception 'Quantity type cannot be changed after sales exist. Create a new product for a different unit type.'
            using errcode = '22023';
    end if;

    update public.products
       set name = trim(p_name),
           company_name = coalesce(trim(p_company_name), ''),
           quantity = p_quantity,
           incoming_date = coalesce(p_incoming_date, current_date),
           price = p_price,
           quantity_type = p_quantity_type
     where id = p_product_id
     returning * into v_product;

    return to_jsonb(v_product);
end;
$$;

create function public.adjust_inventory(p_product_id uuid, p_delta numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_product public.products;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;
    if p_delta is null or p_delta = 0 or p_delta <> round(p_delta, 2) then
        raise exception 'Stock adjustment must be non-zero with at most 2 decimal places' using errcode = '22023';
    end if;

    select * into v_product
      from public.products
     where id = p_product_id and is_active = true
     for update;
    if not found then
        raise exception 'Product not found or archived' using errcode = 'P0002';
    end if;
    if v_product.quantity + p_delta < 0 then
        raise exception 'Insufficient stock. Available quantity is %.', v_product.quantity using errcode = 'P0001';
    end if;

    update public.products
       set quantity = quantity + p_delta
     where id = p_product_id
     returning * into v_product;

    return to_jsonb(v_product);
end;
$$;

create function public.create_sale(
    p_product_id uuid,
    p_quantity numeric,
    p_sold_at timestamptz,
    p_price numeric,
    p_customer_name text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_product public.products;
    v_sale public.sales;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;
    if p_quantity is null or p_quantity <= 0 or p_quantity <> round(p_quantity, 2) then
        raise exception 'Sale quantity must be greater than zero with at most 2 decimal places' using errcode = '22023';
    end if;
    if p_price is null or p_price < 0 or p_price <> round(p_price, 2) then
        raise exception 'Sale price must be zero or greater with at most 2 decimal places' using errcode = '22023';
    end if;

    select * into v_product
      from public.products
     where id = p_product_id and is_active = true
     for update;
    if not found then
        raise exception 'Product not found or archived' using errcode = 'P0002';
    end if;
    if v_product.quantity < p_quantity then
        raise exception 'Insufficient stock. Only % % are available.', v_product.quantity, v_product.quantity_type
            using errcode = 'P0001';
    end if;

    update public.products
       set quantity = quantity - p_quantity
     where id = p_product_id;

    insert into public.sales(product_id, quantity, quantity_type, sold_at, price, customer_name)
    values (
        p_product_id,
        p_quantity,
        v_product.quantity_type,
        coalesce(p_sold_at, now()),
        p_price,
        coalesce(trim(p_customer_name), '')
    )
    returning * into v_sale;

    return to_jsonb(v_sale);
end;
$$;

-- One invocation creates all sale rows in one transaction. Distinct product
-- rows are locked in UUID order; duplicate product lines are aggregated for
-- stock validation before any inventory is changed.
create function public.create_sales_batch(
    p_items jsonb,
    p_customer_name text,
    p_sold_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_item record;
    v_need record;
    v_product public.products;
    v_sale public.sales;
    v_sales jsonb := '[]'::jsonb;
    v_count integer;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;
    if p_items is null or jsonb_typeof(p_items) <> 'array' then
        raise exception 'Sale items must be an array' using errcode = '22023';
    end if;

    v_count := jsonb_array_length(p_items);
    if v_count < 1 or v_count > 50 then
        raise exception 'A bulk sale must contain between 1 and 50 items' using errcode = '22023';
    end if;

    -- Validate the entire payload before acquiring locks or mutating anything.
    for v_item in
        select * from jsonb_to_recordset(p_items)
        as x(product_id uuid, quantity numeric, price numeric)
    loop
        if v_item.product_id is null then
            raise exception 'Every sale item must have a product' using errcode = '22023';
        end if;
        if v_item.quantity is null or v_item.quantity <= 0
           or v_item.quantity <> round(v_item.quantity, 2) then
            raise exception 'Every sale quantity must be positive with at most 2 decimal places' using errcode = '22023';
        end if;
        if v_item.price is null or v_item.price < 0
           or v_item.price <> round(v_item.price, 2) then
            raise exception 'Every sale price must be zero or greater with at most 2 decimal places' using errcode = '22023';
        end if;
    end loop;

    -- Lock all product rows in the same deterministic order used by other
    -- multi-product routines. The aggregate prevents duplicate lines from
    -- individually passing while their combined quantity exceeds stock.
    for v_need in
        select x.product_id, sum(x.quantity)::numeric as required_quantity
          from jsonb_to_recordset(p_items)
          as x(product_id uuid, quantity numeric, price numeric)
         group by x.product_id
         order by x.product_id
    loop
        select * into v_product
          from public.products
         where id = v_need.product_id
         for update;

        if not found then
            raise exception 'A selected product does not exist' using errcode = 'P0002';
        end if;
        if not v_product.is_active then
            raise exception 'A selected product is archived' using errcode = 'P0002';
        end if;
        if v_product.quantity < v_need.required_quantity then
            raise exception 'Insufficient stock for %. Required %, available %.',
                v_product.name, v_need.required_quantity, v_product.quantity
                using errcode = 'P0001';
        end if;
    end loop;

    -- All rows are locked and all quantities validated. Any later error rolls
    -- the entire function call back, including earlier inserts/stock changes.
    for v_item in
        select * from jsonb_to_recordset(p_items)
        as x(product_id uuid, quantity numeric, price numeric)
    loop
        select * into v_product
          from public.products
         where id = v_item.product_id;

        update public.products
           set quantity = quantity - v_item.quantity
         where id = v_item.product_id;

        insert into public.sales(product_id, quantity, quantity_type, sold_at, price, customer_name)
        values (
            v_item.product_id,
            v_item.quantity,
            v_product.quantity_type,
            coalesce(p_sold_at, now()),
            v_item.price,
            coalesce(trim(p_customer_name), '')
        )
        returning * into v_sale;

        v_sales := v_sales || jsonb_build_array(to_jsonb(v_sale));
    end loop;

    return jsonb_build_object(
        'items', v_sales,
        'count', v_count,
        'customer_name', coalesce(trim(p_customer_name), ''),
        'sold_at', coalesce(p_sold_at, now())
    );
end;
$$;

create function public.update_sale(
    p_sale_id uuid,
    p_product_id uuid,
    p_quantity numeric,
    p_sold_at timestamptz,
    p_price numeric,
    p_customer_name text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_old public.sales;
    v_product public.products;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;
    if p_quantity is null or p_quantity <= 0 or p_quantity <> round(p_quantity, 2) then
        raise exception 'Sale quantity must be greater than zero with at most 2 decimal places' using errcode = '22023';
    end if;
    if p_price is null or p_price < 0 or p_price <> round(p_price, 2) then
        raise exception 'Sale price must be zero or greater with at most 2 decimal places' using errcode = '22023';
    end if;

    select * into v_old from public.sales where id = p_sale_id for update;
    if not found then
        raise exception 'Sale not found' using errcode = 'P0002';
    end if;

    perform p.id
      from public.products p
     where p.id in (v_old.product_id, p_product_id)
     order by p.id
     for update;

    update public.products
       set quantity = quantity + v_old.quantity
     where id = v_old.product_id;

    select * into v_product
      from public.products
     where id = p_product_id
       and (is_active = true or p_product_id = v_old.product_id);
    if not found then
        raise exception 'Selected product not found or archived' using errcode = 'P0002';
    end if;
    if v_product.quantity < p_quantity then
        raise exception 'Insufficient stock. Only % % are available.', v_product.quantity, v_product.quantity_type
            using errcode = 'P0001';
    end if;

    update public.products
       set quantity = quantity - p_quantity
     where id = p_product_id;

    update public.sales
       set product_id = p_product_id,
           quantity = p_quantity,
           quantity_type = v_product.quantity_type,
           sold_at = coalesce(p_sold_at, now()),
           price = p_price,
           customer_name = coalesce(trim(p_customer_name), '')
     where id = p_sale_id
     returning * into v_old;

    return to_jsonb(v_old);
end;
$$;

create or replace function public.delete_sale(p_sale_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_sale public.sales;
    v_product public.products;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;

    select * into v_sale from public.sales where id = p_sale_id for update;
    if not found then
        raise exception 'Sale not found' using errcode = 'P0002';
    end if;

    select * into v_product
      from public.products
     where id = v_sale.product_id
     for update;
    if not found then
        raise exception 'Product not found for this sale' using errcode = 'P0002';
    end if;

    update public.products
       set quantity = quantity + v_sale.quantity
     where id = v_sale.product_id;
    delete from public.sales where id = p_sale_id;

    return jsonb_build_object('deleted_sale_id', p_sale_id, 'restored_quantity', v_sale.quantity);
end;
$$;

create or replace function public.get_dashboard_summary(p_low_stock_threshold integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_result jsonb;
    v_month_start timestamptz;
    v_next_month timestamptz;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;

    v_month_start := date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
    v_next_month := v_month_start + interval '1 month';

    select jsonb_build_object(
        'total_active_products',
            (select count(*) from public.products where is_active = true),
        'stock_by_type',
            jsonb_build_object(
                'pieces', coalesce((select sum(quantity) from public.products where is_active = true and quantity_type = 'pieces'), 0),
                'bundles', coalesce((select sum(quantity) from public.products where is_active = true and quantity_type = 'bundles'), 0),
                'boxes', coalesce((select sum(quantity) from public.products where is_active = true and quantity_type = 'boxes'), 0)
            ),
        'sales_by_type_this_month',
            jsonb_build_object(
                'pieces', coalesce((select sum(quantity) from public.sales where quantity_type = 'pieces' and sold_at >= v_month_start and sold_at < v_next_month), 0),
                'bundles', coalesce((select sum(quantity) from public.sales where quantity_type = 'bundles' and sold_at >= v_month_start and sold_at < v_next_month), 0),
                'boxes', coalesce((select sum(quantity) from public.sales where quantity_type = 'boxes' and sold_at >= v_month_start and sold_at < v_next_month), 0)
            ),
        'revenue_this_month',
            coalesce((select sum(total_amount) from public.sales where sold_at >= v_month_start and sold_at < v_next_month), 0),
        'transactions_this_month',
            (select count(*) from public.sales where sold_at >= v_month_start and sold_at < v_next_month),
        'low_stock_count',
            (select count(*) from public.products where is_active = true and quantity <= greatest(p_low_stock_threshold, 0)),
        'low_stock_threshold', greatest(p_low_stock_threshold, 0)
    ) into v_result;

    return v_result;
end;
$$;

drop function if exists public.get_monthly_sales(date);
create function public.get_monthly_sales(p_month date default null)
returns table(
    month_start date,
    pieces_sold numeric,
    bundles_sold numeric,
    boxes_sold numeric,
    transactions bigint,
    revenue numeric
)
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_anchor date;
begin
    if auth.uid() is null then
        raise exception 'Authentication required' using errcode = '28000';
    end if;

    v_anchor := date_trunc('month', coalesce(p_month, (now() at time zone 'Asia/Kolkata')::date))::date;

    return query
    with months as (
        select (v_anchor - month_offset * interval '1 month')::date as month_start
          from generate_series(5, 0, -1) as g(month_offset)
    ),
    totals as (
        select
            date_trunc('month', s.sold_at at time zone 'Asia/Kolkata')::date as month_start,
            sum(s.quantity) filter (where s.quantity_type = 'pieces')::numeric as pieces_sold,
            sum(s.quantity) filter (where s.quantity_type = 'bundles')::numeric as bundles_sold,
            sum(s.quantity) filter (where s.quantity_type = 'boxes')::numeric as boxes_sold,
            count(*)::bigint as transactions,
            sum(s.total_amount)::numeric as revenue
        from public.sales s
        where s.sold_at >= ((v_anchor - interval '5 months')::date::timestamp at time zone 'Asia/Kolkata')
          and s.sold_at < ((v_anchor + interval '1 month')::date::timestamp at time zone 'Asia/Kolkata')
        group by 1
    )
    select
        m.month_start,
        coalesce(t.pieces_sold, 0),
        coalesce(t.bundles_sold, 0),
        coalesce(t.boxes_sold, 0),
        coalesce(t.transactions, 0),
        coalesce(t.revenue, 0)
    from months m
    left join totals t on t.month_start = m.month_start
    order by m.month_start;
end;
$$;

-- Restrict all replacement RPCs to authenticated users; integer overloads were dropped above.

revoke all on function public.create_product(text, text, numeric, date, numeric, text) from public, anon;
revoke all on function public.update_product(uuid, text, text, numeric, date, numeric, text) from public, anon;
revoke all on function public.update_product(uuid, text, text, integer, date, numeric, text) from public, anon;
revoke all on function public.adjust_inventory(uuid, numeric) from public, anon;
revoke all on function public.create_sale(uuid, numeric, timestamptz, numeric, text) from public, anon;
revoke all on function public.create_sales_batch(jsonb, text, timestamptz) from public, anon;
revoke all on function public.update_sale(uuid, uuid, numeric, timestamptz, numeric, text) from public, anon;

grant execute on function public.create_product(text, text, numeric, date, numeric, text) to authenticated;
grant execute on function public.update_product(uuid, text, text, numeric, date, numeric, text) to authenticated;
grant execute on function public.update_product(uuid, text, text, integer, date, numeric, text) to authenticated;
grant execute on function public.adjust_inventory(uuid, numeric) to authenticated;
grant execute on function public.create_sale(uuid, numeric, timestamptz, numeric, text) to authenticated;
grant execute on function public.create_sales_batch(jsonb, text, timestamptz) to authenticated;
grant execute on function public.update_sale(uuid, uuid, numeric, timestamptz, numeric, text) to authenticated;
grant execute on function public.delete_sale(uuid) to authenticated;
grant execute on function public.get_dashboard_summary(integer) to authenticated;
revoke all on function public.get_monthly_sales(date) from public, anon;
grant execute on function public.get_monthly_sales(date) to authenticated;

commit;
