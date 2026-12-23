-- The v1 update_product_details RPC is superseded by update_product in migration 2.
-- Remove the older function so the only quantity-changing product edit path is atomic.
begin;
drop function if exists public.update_product_details(uuid, text, text, date);
commit;
