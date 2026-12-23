-- Atomic inventory operations and aggregate queries.
-- RPCs are SECURITY DEFINER by design because direct authenticated table DML
-- is revoked. Each function checks the signed-in Supabase identity and uses a
-- fixed search_path. All users are members of the same private store.

begin;

create or replace function public.create_product(
    p_name text, p_company_name text, p_quantity integer, p_incoming_date date
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_product public.products;
begin
    if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
    if p_name is null or length(trim(p_name)) = 0 then raise exception 'Product name is required' using errcode = '22023'; end if;
    if p_quantity is null or p_quantity < 0 then raise exception 'Quantity cannot be negative' using errcode = '22023'; end if;
    insert into public.products(name, company_name, quantity, incoming_date)
    values (trim(p_name), coalesce(p_company_name, ''), p_quantity, coalesce(p_incoming_date, current_date))
    returning * into v_product;
    return to_jsonb(v_product);
end;
$$;

create or replace function public.update_product(
    p_product_id uuid, p_name text, p_company_name text, p_quantity integer, p_incoming_date date
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_product public.products;
begin
    if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
    if p_name is null or length(trim(p_name)) = 0 then raise exception 'Product name is required' using errcode = '22023'; end if;
    if p_quantity is null or p_quantity < 0 then raise exception 'Quantity cannot be negative' using errcode = '22023'; end if;
    select * into v_product from public.products where id = p_product_id and is_active = true for update;
    if not found then raise exception 'Product not found or archived' using errcode = 'P0002'; end if;
    update public.products set name = trim(p_name), company_name = coalesce(p_company_name, ''),
        quantity = p_quantity, incoming_date = p_incoming_date
    where id = p_product_id returning * into v_product;
    return to_jsonb(v_product);
end;
$$;

create or replace function public.adjust_inventory(p_product_id uuid, p_delta integer)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_product public.products;
begin
    if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
    if p_delta is null or p_delta = 0 then raise exception 'Stock adjustment must be non-zero' using errcode = '22023'; end if;
    select * into v_product from public.products where id = p_product_id and is_active = true for update;
    if not found then raise exception 'Product not found or archived' using errcode = 'P0002'; end if;
    if v_product.quantity + p_delta < 0 then
        raise exception 'Insufficient stock. Available quantity is %.', v_product.quantity using errcode = 'P0001';
    end if;
    update public.products set quantity = quantity + p_delta where id = p_product_id returning * into v_product;
    return to_jsonb(v_product);
end;
$$;

create or replace function public.delete_or_archive_product(p_product_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_product public.products; v_has_sales boolean;
begin
    if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
    select * into v_product from public.products where id = p_product_id for update;
    if not found then raise exception 'Product not found' using errcode = 'P0002'; end if;
    select exists(select 1 from public.sales where product_id = p_product_id) into v_has_sales;
    if v_has_sales then
        update public.products set is_active = false where id = p_product_id returning * into v_product;
        return jsonb_build_object('action', 'archived', 'product', to_jsonb(v_product));
    end if;
    delete from public.products where id = p_product_id;
    return jsonb_build_object('action', 'deleted', 'product_id', p_product_id);
end;
$$;

create or replace function public.create_sale(p_product_id uuid, p_quantity integer, p_sold_at timestamptz)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_product public.products; v_sale public.sales;
begin
    if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
    if p_quantity is null or p_quantity <= 0 then raise exception 'Sale quantity must be greater than zero' using errcode = '22023'; end if;
    select * into v_product from public.products where id = p_product_id and is_active = true for update;
    if not found then raise exception 'Product not found or archived' using errcode = 'P0002'; end if;
    if v_product.quantity < p_quantity then
        raise exception 'Insufficient stock. Only % units are available.', v_product.quantity using errcode = 'P0001';
    end if;
    update public.products set quantity = quantity - p_quantity where id = p_product_id;
    insert into public.sales(product_id, quantity, sold_at)
    values (p_product_id, p_quantity, coalesce(p_sold_at, now()))
    returning * into v_sale;
    return to_jsonb(v_sale);
end;
$$;

create or replace function public.update_sale(
    p_sale_id uuid, p_product_id uuid, p_quantity integer, p_sold_at timestamptz
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_old public.sales; v_product public.products;
begin
    if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
    if p_quantity is null or p_quantity <= 0 then raise exception 'Sale quantity must be greater than zero' using errcode = '22023'; end if;
    select * into v_old from public.sales where id = p_sale_id for update;
    if not found then raise exception 'Sale not found' using errcode = 'P0002'; end if;

    -- Acquire both affected product locks in deterministic UUID order.
    perform p.id from public.products p
     where p.id in (v_old.product_id, p_product_id)
     order by p.id for update;

    update public.products set quantity = quantity + v_old.quantity where id = v_old.product_id;
    select * into v_product from public.products where id = p_product_id and is_active = true;
    if not found then raise exception 'Selected product not found or archived' using errcode = 'P0002'; end if;
    if v_product.quantity < p_quantity then
        raise exception 'Insufficient stock. Only % units are available.', v_product.quantity using errcode = 'P0001';
    end if;
    update public.products set quantity = quantity - p_quantity where id = p_product_id;
    update public.sales set product_id = p_product_id, quantity = p_quantity, sold_at = coalesce(p_sold_at, now())
     where id = p_sale_id returning * into v_old;
    return to_jsonb(v_old);
end;
$$;

create or replace function public.delete_sale(p_sale_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_sale public.sales;
begin
    if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
    select * into v_sale from public.sales where id = p_sale_id for update;
    if not found then raise exception 'Sale not found' using errcode = 'P0002'; end if;
    update public.products set quantity = quantity + v_sale.quantity where id = v_sale.product_id;
    delete from public.sales where id = p_sale_id;
    return jsonb_build_object('deleted_sale_id', p_sale_id, 'restored_quantity', v_sale.quantity);
end;
$$;

create or replace function public.get_dashboard_summary(p_low_stock_threshold integer default 5)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_result jsonb; v_month_start timestamptz; v_next_month timestamptz;
begin
    if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
    v_month_start := date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
    v_next_month := v_month_start + interval '1 month';
    select jsonb_build_object(
        'total_active_products', (select count(*) from public.products where is_active = true),
        'total_units_in_stock', (select coalesce(sum(quantity), 0) from public.products where is_active = true),
        'low_stock_count', (select count(*) from public.products where is_active = true and quantity <= greatest(p_low_stock_threshold, 0)),
        'units_sold_this_month', (select coalesce(sum(quantity), 0) from public.sales where sold_at >= v_month_start and sold_at < v_next_month),
        'transactions_this_month', (select count(*) from public.sales where sold_at >= v_month_start and sold_at < v_next_month),
        'low_stock_threshold', greatest(p_low_stock_threshold, 0)
    ) into v_result;
    return v_result;
end;
$$;

create or replace function public.get_monthly_sales(p_month date default null)
returns table(month_start date, units_sold bigint, transactions bigint)
language plpgsql security definer set search_path = ''
as $$
declare v_anchor date;
begin
    if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
    v_anchor := date_trunc('month', coalesce(p_month, (now() at time zone 'Asia/Kolkata')::date))::date;
    return query
    with months as (
        select (v_anchor - month_offset * interval '1 month')::date as month_start
          from generate_series(5, 0, -1) as g(month_offset)
    ),
    totals as (
        select date_trunc('month', s.sold_at at time zone 'Asia/Kolkata')::date as month_start,
               sum(s.quantity)::bigint as units_sold,
               count(*)::bigint as transactions
          from public.sales s
         where s.sold_at >= ((v_anchor - interval '5 months')::date::timestamp at time zone 'Asia/Kolkata')
           and s.sold_at < ((v_anchor + interval '1 month')::date::timestamp at time zone 'Asia/Kolkata')
         group by 1
    )
    select m.month_start, coalesce(t.units_sold, 0), coalesce(t.transactions, 0)
      from months m left join totals t on t.month_start = m.month_start
     order by m.month_start;
end;
$$;

revoke all on function public.create_product(text, text, integer, date) from public, anon;
revoke all on function public.update_product(uuid, text, text, integer, date) from public, anon;
revoke all on function public.adjust_inventory(uuid, integer) from public, anon;
revoke all on function public.delete_or_archive_product(uuid) from public, anon;
revoke all on function public.create_sale(uuid, integer, timestamptz) from public, anon;
revoke all on function public.update_sale(uuid, uuid, integer, timestamptz) from public, anon;
revoke all on function public.delete_sale(uuid) from public, anon;
revoke all on function public.get_dashboard_summary(integer) from public, anon;
revoke all on function public.get_monthly_sales(date) from public, anon;

grant execute on function public.create_product(text, text, integer, date) to authenticated;
grant execute on function public.update_product(uuid, text, text, integer, date) to authenticated;
grant execute on function public.adjust_inventory(uuid, integer) to authenticated;
grant execute on function public.delete_or_archive_product(uuid) to authenticated;
grant execute on function public.create_sale(uuid, integer, timestamptz) to authenticated;
grant execute on function public.update_sale(uuid, uuid, integer, timestamptz) to authenticated;
grant execute on function public.delete_sale(uuid) to authenticated;
grant execute on function public.get_dashboard_summary(integer) to authenticated;
grant execute on function public.get_monthly_sales(date) to authenticated;

commit;
