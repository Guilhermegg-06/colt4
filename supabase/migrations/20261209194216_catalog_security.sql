-- All authorization is based on signed, server-owned app_metadata.
create function private.is_admin() returns boolean language sql stable set search_path='' as $$
  select (select auth.uid()) is not null and coalesce((select auth.jwt())->'app_metadata'->>'role'='admin',false)
$$;
create function private.product_public(pid uuid) returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from public.products p join public.categories c on c.id=p.category_id where p.id=pid and p.status='published' and c.active)
$$;
do $$ declare t text; begin
  foreach t in array array['categories','category_attributes','products','product_variants','product_images','site_content','store_settings'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon,authenticated',t);
    execute format('grant select on public.%I to anon,authenticated',t);
    execute format('grant insert,update,delete on public.%I to authenticated',t);
    execute format('create policy admin_all on public.%I for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))',t);
  end loop;
end $$;
create policy public_read on public.categories for select to anon,authenticated using(active);
create policy public_read on public.category_attributes for select to anon,authenticated using(exists(select 1 from public.categories c where c.id=category_id and c.active));
create policy public_read on public.products for select to anon,authenticated using(status='published' and exists(select 1 from public.categories c where c.id=category_id and c.active));
create policy public_read on public.product_variants for select to anon,authenticated using(active and private.product_public(product_id));
create policy public_read on public.product_images for select to anon,authenticated using((storage_path like 'catalog-public/%' or storage_path like 'local/%') and private.product_public(product_id) and (variant_id is null or exists(select 1 from public.product_variants v where v.id=variant_id and v.active)));
create policy public_read on public.site_content for select to anon,authenticated using(status='published');
create policy public_read on public.store_settings for select to anon,authenticated using(true);
grant usage on schema private to anon,authenticated;
revoke execute on all functions in schema private from public;
grant execute on function private.is_admin(),private.product_public(uuid) to anon,authenticated;
grant execute on function private.validate_attributes(uuid,jsonb,text,boolean) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('catalog-drafts','catalog-drafts',false,10485760,array['image/webp']),
 ('catalog-public','catalog-public',true,10485760,array['image/webp'])
on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create function private.media_path_valid(object_name text) returns boolean language sql immutable set search_path='' as $$ select object_name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}\.webp$' $$;
create function private.media_publishable(object_name text) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.product_images i join public.products p on p.id=i.product_id
 where object_name=i.product_id::text||'/'||i.id::text||'.webp' and p.status='published'
 and (i.variant_id is null or exists(select 1 from public.product_variants v where v.id=i.variant_id and v.active)))
$$;
grant execute on function private.media_path_valid(text),private.media_publishable(text) to anon,authenticated;
create policy catalog_read on storage.objects for select to anon,authenticated using(
 (bucket_id='catalog-drafts' and (select private.is_admin())) or
 (bucket_id='catalog-public' and ((select private.is_admin()) or private.media_publishable(name)))
);
create policy catalog_insert on storage.objects for insert to authenticated with check(
 (select private.is_admin()) and private.media_path_valid(name) and
 ((bucket_id='catalog-drafts' and exists(select 1 from public.products p where p.id::text=split_part(storage.objects.name,'/',1))) or
 (bucket_id='catalog-public' and private.media_publishable(name)))
);
create policy catalog_update on storage.objects for update to authenticated using(bucket_id='catalog-drafts' and (select private.is_admin())) with check(bucket_id='catalog-drafts' and (select private.is_admin()) and private.media_path_valid(name));
create policy catalog_delete on storage.objects for delete to authenticated using(bucket_id in ('catalog-drafts','catalog-public') and (select private.is_admin()));

-- Public buckets ignore SELECT RLS for downloads: require physical removal before
-- archiving/deleting metadata. Object API deletion handles Storage bytes.
create function private.guard_public_media() returns trigger language plpgsql set search_path='' as $$
declare pid uuid; image_id uuid; variant uuid; block_change boolean=false;
begin
 if tg_table_name='products' then pid=old.id;block_change=tg_op='DELETE'; if tg_op='UPDATE' then block_change=new.status<>'published';end if;
 elsif tg_table_name='product_variants' then pid=old.product_id;variant=old.id;block_change=tg_op='DELETE';if tg_op='UPDATE' then block_change=not new.active or new.product_id<>old.product_id;end if;
 elsif tg_table_name='product_images' then pid=old.product_id;image_id=old.id;block_change=tg_op='DELETE';if tg_op='UPDATE' then block_change=new.product_id<>old.product_id or new.variant_id is distinct from old.variant_id or (old.storage_path like 'catalog-public/%' and new.storage_path<>old.storage_path);end if;
 end if;
 if block_change and exists(select 1 from storage.objects o where o.bucket_id='catalog-public' and (case when image_id is not null then o.name=pid::text||'/'||image_id::text||'.webp' when variant is not null then o.name in (select i.product_id::text||'/'||i.id::text||'.webp' from public.product_images i where i.variant_id=variant) else split_part(o.name,'/',1)=pid::text end)) then raise exception 'Remova a mídia pública pelo serviço antes de arquivar ou excluir';end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;
create trigger products_media_guard before update or delete on public.products for each row execute function private.guard_public_media();
create trigger variants_media_guard before update or delete on public.product_variants for each row execute function private.guard_public_media();
create trigger images_media_guard before update or delete on public.product_images for each row execute function private.guard_public_media();
revoke execute on function private.guard_public_media() from public;
