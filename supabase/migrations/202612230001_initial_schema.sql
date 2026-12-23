-- Crockery inventory: base schema (two application tables only).
begin;

create table public.products (
    id uuid primary key default gen_random_uuid(),
    name text not null check (length(trim(name)) > 0),
    quantity integer not null default 0 check (quantity >= 0),
    company_name text not null default '',
    incoming_date date not null default current_date,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table public.sales (
    id uuid primary key default gen_random_uuid(),
    product_id uuid not null references public.products(id) on delete restrict,
    quantity integer not null check (quantity > 0),
    sold_at timestamptz not null default now(),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index idx_products_active_name on public.products (is_active, name);
create index idx_products_company on public.products (company_name);
create index idx_sales_product_id on public.sales (product_id);
create index idx_sales_sold_at on public.sales (sold_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

create trigger products_set_updated_at before update on public.products
for each row execute function public.set_updated_at();
create trigger sales_set_updated_at before update on public.sales
for each row execute function public.set_updated_at();

alter table public.products enable row level security;
alter table public.sales enable row level security;

create policy "Authenticated users can read products"
on public.products for select to authenticated
using ((select auth.uid()) is not null);

create policy "Authenticated users can read sales"
on public.sales for select to authenticated
using ((select auth.uid()) is not null);

revoke all on table public.products, public.sales from anon, authenticated;
grant select on table public.products, public.sales to authenticated;
grant usage on schema public to authenticated;

alter table public.products replica identity full;
alter table public.sales replica identity full;

do $$
begin
    if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
        begin alter publication supabase_realtime add table public.products; exception when duplicate_object then null; end;
        begin alter publication supabase_realtime add table public.sales; exception when duplicate_object then null; end;
    end if;
end;
$$;

commit;
