do $$ begin
  if not exists(select 1 from pg_roles where rolname='cult_four_api') then
    create role cult_four_api nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
  end if;
end $$;
create table private.admin_users(user_id uuid primary key,created_at timestamptz not null default now());
revoke all on private.admin_users from public,cult_four_api;
grant select on private.admin_users to cult_four_api;
create function private.is_admin() returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from private.admin_users where user_id=nullif(current_setting('cult_four.user_id',true),'')::uuid)
$$;
create function private.product_public(pid uuid) returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from public.products p join public.categories c on c.id=p.category_id where p.id=pid and p.status='published' and c.active)
$$;
grant usage on schema public,private to cult_four_api;
revoke all on all functions in schema private from public;
grant execute on all functions in schema private to cult_four_api;
do $$ declare t text; begin
  foreach t in array array['categories','category_attributes','products','product_variants','product_images','site_content','store_settings'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,cult_four_api',t);
    execute format('grant select,insert,update,delete on public.%I to cult_four_api',t);
    execute format('create policy admin_all on public.%I for all to cult_four_api using ((select private.is_admin())) with check ((select private.is_admin()))',t);
  end loop;
end $$;
create policy public_read on public.categories for select to cult_four_api using(active);
create policy public_read on public.category_attributes for select to cult_four_api using(exists(select 1 from public.categories c where c.id=category_id and c.active));
create policy public_read on public.products for select to cult_four_api using(status='published' and exists(select 1 from public.categories c where c.id=category_id and c.active));
create policy public_read on public.product_variants for select to cult_four_api using(active and private.product_public(product_id));
create policy public_read on public.product_images for select to cult_four_api using((storage_path like 'catalog-public/%' or storage_path like 'local/%') and private.product_public(product_id) and (variant_id is null or exists(select 1 from public.product_variants v where v.id=variant_id and v.active)));
create policy public_read on public.site_content for select to cult_four_api using(status='published');
create policy public_read on public.store_settings for select to cult_four_api using(true);
