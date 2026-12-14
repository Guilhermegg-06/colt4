create schema if not exists private;
revoke all on schema private from public;

create table public.categories (
  id uuid primary key default gen_random_uuid(), parent_id uuid references public.categories(id) on delete restrict,
  name text not null check(length(trim(name)) between 1 and 200), slug text not null unique check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  active boolean not null default true, sort_order integer not null default 0 check(sort_order>=0), check(parent_id is distinct from id)
);
create table public.category_attributes (
  id uuid primary key default gen_random_uuid(), category_id uuid not null references public.categories(id) on delete cascade,
  key text not null check(key ~ '^[a-z][a-z0-9_]*$'), label text not null check(length(trim(label)) between 1 and 200),
  type text not null check(type in ('text','number','select','boolean')), scope text not null check(scope in ('product','variant')),
  required boolean not null default false, options jsonb not null default '[]' check(jsonb_typeof(options)='array'),
  unique(category_id,key), check(type<>'select' or jsonb_array_length(options)>0)
);
create table public.products (
  id uuid primary key default gen_random_uuid(), category_id uuid not null references public.categories(id) on delete restrict,
  name text not null check(length(trim(name)) between 1 and 200), slug text not null unique check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null default '' check(length(description)<=10000), brand text not null default 'CULT FOUR',
  price_cents integer not null check(price_cents>=0), promotional_price_cents integer check(promotional_price_cents>=0 and promotional_price_cents<=price_cents),
  attributes jsonb not null default '{}' check(jsonb_typeof(attributes)='object'),
  status text not null default 'draft' check(status in ('draft','published','archived')), featured boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.product_variants (
  id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete cascade,
  sku text not null unique check(sku ~ '^[A-Za-z0-9_-]+$'), attributes jsonb not null default '{}' check(jsonb_typeof(attributes)='object'),
  price_cents integer check(price_cents>=0), stock_quantity integer not null default 0 check(stock_quantity>=0), active boolean not null default true,
  unique(id,product_id)
);
create table public.product_images (
  id uuid primary key default gen_random_uuid(), product_id uuid not null references public.products(id) on delete cascade,
  variant_id uuid, storage_path text not null check(storage_path ~ '^(catalog-drafts|catalog-public)/[a-f0-9-]{36}/[a-f0-9-]{36}\.webp$' or storage_path ~ '^local/[a-z0-9-]+\.webp$'),
  alt_text text not null check(length(trim(alt_text)) between 1 and 500), sort_order integer not null default 0 check(sort_order>=0),
  foreign key(variant_id,product_id) references public.product_variants(id,product_id) on delete cascade
);
create table public.site_content (
  id uuid primary key default gen_random_uuid(), section_key text not null unique check(section_key ~ '^[a-z][a-z0-9_]*$'),
  content jsonb not null default '{}' check(jsonb_typeof(content)='object'), status text not null default 'draft' check(status in ('draft','published','archived')),
  sort_order integer not null default 0 check(sort_order>=0), updated_at timestamptz not null default now()
);
create table public.store_settings (
  id uuid primary key default '00000000-0000-4000-8000-000000000001' check(id='00000000-0000-4000-8000-000000000001'),
  brand_name text not null check(length(trim(brand_name)) between 1 and 200), logo_path text,
  whatsapp text not null default '' check(whatsapp ~ '^(\d{10,15})?$'), instagram text not null default '' check(instagram='' or instagram like 'https://%'),
  check(logo_path is null or logo_path='' or (logo_path ~ '^(catalog-public|local)/[a-zA-Z0-9/_.-]+$' and logo_path not like '%..%'))
);
create index categories_parent_idx on public.categories(parent_id);
create index categories_active_order_idx on public.categories(active,sort_order);
create index products_category_idx on public.products(category_id);
create index products_published_idx on public.products(featured,created_at) where status='published';
create index variants_product_idx on public.product_variants(product_id,active);
create index images_product_order_idx on public.product_images(product_id,sort_order);
create index images_variant_idx on public.product_images(variant_id);
create index content_published_idx on public.site_content(sort_order) where status='published';

create function private.validate_attributes(cat uuid, vals jsonb, target_scope text, require_all boolean) returns void
language plpgsql set search_path='' as $$
declare field record; k text; val jsonb;
begin
  if jsonb_typeof(vals)<>'object' then raise exception 'Atributos devem ser objeto'; end if;
  for k in select jsonb_object_keys(vals) loop
    if not exists(select 1 from public.category_attributes a where a.category_id=cat and a.scope=target_scope and a.key=k) then raise exception 'Atributo não declarado: %',k; end if;
  end loop;
  for field in select * from public.category_attributes where category_id=cat and scope=target_scope loop
    val=vals->field.key;
    if val is null or val='null'::jsonb or val='""'::jsonb then
      if require_all and field.required then raise exception 'Atributo obrigatório: %',field.label; end if;
    elsif (field.type in ('text','select') and jsonb_typeof(val)<>'string') or (field.type='number' and jsonb_typeof(val)<>'number') or (field.type='boolean' and jsonb_typeof(val)<>'boolean') then
      raise exception 'Tipo inválido: %',field.label;
    elsif field.type='select' and not field.options @> jsonb_build_array(val) then raise exception 'Opção inválida: %',field.label;
    end if;
  end loop;
end $$;
create function private.validate_category() returns trigger language plpgsql set search_path='' as $$
begin
  perform pg_advisory_xact_lock(2002001);
  if new.parent_id is not null and exists(with recursive ancestors as (select c.id,c.parent_id from public.categories c where id=new.parent_id union select c.id,c.parent_id from public.categories c join ancestors a on c.id=a.parent_id) select 1 from ancestors where id=new.id) then raise exception 'Hierarquia contém ciclo'; end if;
  if not new.active and exists(select 1 from public.products where category_id=new.id and status='published') then raise exception 'Arquive os produtos antes de desativar a categoria'; end if;
  return new;
end $$;
create trigger categories_validate before insert or update on public.categories for each row execute function private.validate_category();
create function private.validate_definition() returns trigger language plpgsql set search_path='' as $$
declare option jsonb; cat uuid;
begin
  perform pg_advisory_xact_lock(2002001);
  cat=case when tg_op='DELETE' then old.category_id else new.category_id end;
  if exists(select 1 from public.products where category_id=cat and status='published') then raise exception 'Arquive os produtos antes de alterar os campos'; end if;
  if tg_op='DELETE' then return old; end if;
  for option in select value from jsonb_array_elements(new.options) loop
    if jsonb_typeof(option)<>'string' or length(option#>>'{}')=0 then raise exception 'Opção deve ser texto não vazio'; end if;
  end loop;
  if (select count(*)<>count(distinct value) from jsonb_array_elements(new.options)) then raise exception 'Opções repetidas'; end if;
  return new;
end $$;
create trigger definitions_validate before insert or update or delete on public.category_attributes for each row execute function private.validate_definition();
create function private.validate_product() returns trigger language plpgsql set search_path='' as $$
declare v record;
begin
  perform pg_advisory_xact_lock(2002001);
  perform private.validate_attributes(new.category_id,new.attributes,'product',new.status='published');
  if new.status='published' and not exists(select 1 from public.categories where id=new.category_id and active) then raise exception 'Categoria inativa'; end if;
  if tg_op='UPDATE' then
    for v in select * from public.product_variants where product_id=new.id loop perform private.validate_attributes(new.category_id,v.attributes,'variant',new.status='published' and v.active); end loop;
  end if;
  new.updated_at=now(); return new;
end $$;
create trigger products_validate before insert or update on public.products for each row execute function private.validate_product();
create function private.validate_variant() returns trigger language plpgsql set search_path='' as $$
declare p record;
begin
  perform pg_advisory_xact_lock(2002001);
  select * into p from public.products where id=new.product_id;
  perform private.validate_attributes(p.category_id,new.attributes,'variant',p.status='published' and new.active);
  return new;
end $$;
create trigger variants_validate before insert or update on public.product_variants for each row execute function private.validate_variant();
create function private.touch_content() returns trigger language plpgsql set search_path='' as $$ begin new.updated_at=now(); return new; end $$;
create trigger content_updated before update on public.site_content for each row execute function private.touch_content();
