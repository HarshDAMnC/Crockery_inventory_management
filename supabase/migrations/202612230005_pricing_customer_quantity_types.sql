-- Add unit pricing, buyer details, and explicit quantity types.
-- Existing rows are preserved. Pre-existing quantities are classified as pieces
-- because that is the unit the previous UI displayed; historical prices remain
-- zero because no price was stored before this migration.
begin;

alter table public.products
    add column price numeric(12,2) not null default 0.00
        check (price >= 0),
    add column quantity_type text not null default 'pieces'
        check (quantity_type in ('pieces', 'bundles', 'boxes'));

alter table public.sales
    add column price numeric(12,2) not null default 0.00
        check (price >= 0),
    add column customer_name text not null default '',
    add column quantity_type text not null default 'pieces'
        check (quantity_type in ('pieces', 'bundles', 'boxes')),
    add column total_amount numeric(14,2)
        generated always as (quantity::numeric * price) stored;

create index if not exists idx_sales_customer_name on public.sales (customer_name);
create index if not exists idx_sales_quantity_type on public.sales (quantity_type);
create index if not exists idx_products_quantity_type on public.products (quantity_type);

-- Replace old RPC signatures so callers cannot bypass the new required fields
-- through a still-granted legacy overload.
drop function if exists public.create_product(text, text, integer, date);
drop function if exists public.update_product(uuid, text, text, integer, date);
drop function if exists public.create_sale(uuid, integer, timestamptz);
drop function if exists public.update_sale(uuid, uuid, integer, timestamptz);

create function public.create_product(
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

    insert into public.products(name, company_name, quantity, incoming_date, price, quantity_type)
    values (
        trim(p_name),
        coalesce(trim(p_company_name), ''),
        p_quantity,
        coalesce(p_incoming_date, current_date),
        round(p_price, 2),
        p_quantity_type
    )
    returning * into v_product;

    return to_jsonb(v_product);
end;
$$;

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
           price = round(p_price, 2),
           quantity_type = p_quantity_type
     where id = p_product_id
     returning * into v_product;

    return to_jsonb(v_product);
end;
$$;

create function public.create_sale(
    p_product_id uuid,
    p_quantity integer,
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
    if p_quantity is null or p_quantity <= 0 then
        raise exception 'Sale quantity must be greater than zero' using errcode = '22023';
    end if;
    if p_price is null or p_price < 0 then
        raise exception 'Sale price must be zero or greater' using errcode = '22023';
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
        round(p_price, 2),
        coalesce(trim(p_customer_name), '')
    )
    returning * into v_sale;

    return to_jsonb(v_sale);
end;
$$;

create function public.update_sale(
    p_sale_id uuid,
    p_product_id uuid,
    p_quantity integer,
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
    if p_quantity is null or p_quantity <= 0 then
        raise exception 'Sale quantity must be greater than zero' using errcode = '22023';
    end if;
    if p_price is null or p_price < 0 then
        raise exception 'Sale price must be zero or greater' using errcode = '22023';
    end if;

    select * into v_old from public.sales where id = p_sale_id for update;
    if not found then
        raise exception 'Sale not found' using errcode = 'P0002';
    end if;

    -- Lock affected products in deterministic UUID order to avoid deadlocks.
    perform p.id
      from public.products p
     where p.id in (v_old.product_id, p_product_id)
     order by p.id
     for update;

    -- Restore the old transaction before validating its replacement. Any error
    -- below aborts the function transaction and rolls this restoration back.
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
           price = round(p_price, 2),
           customer_name = coalesce(trim(p_customer_name), '')
     where id = p_sale_id
     returning * into v_old;

    return to_jsonb(v_old);
end;
$$;

create or replace function public.get_dashboard_summary(p_low_stock_threshold integer default 5)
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
    pieces_sold bigint,
    bundles_sold bigint,
    boxes_sold bigint,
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
            sum(s.quantity) filter (where s.quantity_type = 'pieces')::bigint as pieces_sold,
            sum(s.quantity) filter (where s.quantity_type = 'bundles')::bigint as bundles_sold,
            sum(s.quantity) filter (where s.quantity_type = 'boxes')::bigint as boxes_sold,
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

revoke all on function public.create_product(text, text, integer, date, numeric, text) from public, anon;
revoke all on function public.update_product(uuid, text, text, integer, date, numeric, text) from public, anon;
revoke all on function public.create_sale(uuid, integer, timestamptz, numeric, text) from public, anon;
revoke all on function public.update_sale(uuid, uuid, integer, timestamptz, numeric, text) from public, anon;
revoke all on function public.get_dashboard_summary(integer) from public, anon;
revoke all on function public.get_monthly_sales(date) from public, anon;

grant execute on function public.create_product(text, text, integer, date, numeric, text) to authenticated;
grant execute on function public.update_product(uuid, text, text, integer, date, numeric, text) to authenticated;
grant execute on function public.create_sale(uuid, integer, timestamptz, numeric, text) to authenticated;
grant execute on function public.update_sale(uuid, uuid, integer, timestamptz, numeric, text) to authenticated;
grant execute on function public.get_dashboard_summary(integer) to authenticated;
grant execute on function public.get_monthly_sales(date) to authenticated;

commit;
