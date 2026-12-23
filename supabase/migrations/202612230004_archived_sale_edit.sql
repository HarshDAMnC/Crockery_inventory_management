-- Allows modifying a historical sale that references an archived product,
-- but never allows choosing an archived product for a different sale.
begin;
create or replace function public.update_sale(
    p_sale_id uuid, p_product_id uuid, p_quantity integer, p_sold_at timestamptz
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
    if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
    if p_quantity is null or p_quantity <= 0 then raise exception 'Sale quantity must be greater than zero' using errcode = '22023'; end if;
    select * into v_old from public.sales where id = p_sale_id for update;
    if not found then raise exception 'Sale not found' using errcode = 'P0002'; end if;

    perform p.id from public.products p
     where p.id in (v_old.product_id, p_product_id)
     order by p.id for update;

    update public.products set quantity = quantity + v_old.quantity where id = v_old.product_id;

    select * into v_product
      from public.products
     where id = p_product_id
       and (is_active = true or p_product_id = v_old.product_id);
    if not found then raise exception 'Selected product not found or archived' using errcode = 'P0002'; end if;
    if v_product.quantity < p_quantity then
        raise exception 'Insufficient stock. Only % units are available.', v_product.quantity using errcode = 'P0001';
    end if;

    update public.products set quantity = quantity - p_quantity where id = p_product_id;
    update public.sales
       set product_id = p_product_id, quantity = p_quantity, sold_at = coalesce(p_sold_at, now())
     where id = p_sale_id returning * into v_old;
    return to_jsonb(v_old);
end;
$$;
revoke all on function public.update_sale(uuid, uuid, integer, timestamptz) from public, anon;
grant execute on function public.update_sale(uuid, uuid, integer, timestamptz) to authenticated;
commit;
