import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readdir, readFile } from 'node:fs/promises';
const db=new PGlite();
const id='10000000-0000-4000-8000-000000000001';
beforeAll(async()=>{
  await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth; create schema storage;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
    grant usage on schema auth,storage to anon,authenticated; grant execute on all functions in schema auth to anon,authenticated;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets,name text,owner_id text,unique(bucket_id,name));
    alter table storage.objects enable row level security; grant select,insert,update,delete on storage.objects to anon,authenticated;`);
  for(const file of (await readdir('supabase/migrations')).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(`supabase/migrations/${file}`,'utf8'));
  await db.exec(await readFile('supabase/seed.sql','utf8'));
});
afterAll(()=>db.close());
async function asRole(role:'anon'|'authenticated',metadata:object,fn:()=>Promise<void>){
  await db.exec(`set role ${role}`);
  await db.query(`select set_config('request.jwt.claims',$1,false)`,[JSON.stringify({sub:id,app_metadata:metadata})]);
  try{await fn();}finally{await db.exec('reset role');}
}
describe('PostgreSQL real em WASM: migrations, constraints e RLS',()=>{
  it('seed contém somente três produtos e todas categorias',async()=>{
    expect((await db.query<{n:number}>('select count(*)::int n from products')).rows[0].n).toBe(3);
    expect((await db.query<{n:number}>('select count(*)::int n from categories')).rows[0].n).toBe(9);
  });
  it('anon lê publicados e não escreve; usuário comum não vira admin via user_metadata',async()=>{
    await asRole('anon',{},async()=>{
      expect((await db.query('select * from products')).rows).toHaveLength(3);
      await expect(db.exec("insert into categories(name,slug) values ('Invasão','invasao')")).rejects.toThrow();
      await expect(db.exec('delete from products')).rejects.toThrow();
    });
    await asRole('authenticated',{},async()=>{
      await db.query(`select set_config('request.jwt.claims',$1,false)`,[JSON.stringify({sub:id,app_metadata:{},user_metadata:{role:'admin'}})]);
      expect((await db.query('select * from products')).rows).toHaveLength(3);
      await expect(db.exec("insert into categories(name,slug) values ('Invasão','invasao')")).rejects.toThrow();
    });
  });
  it('admin faz CRUD real e rascunhos permanecem ocultos',async()=>{
    await asRole('authenticated',{role:'admin'},async()=>{
      await db.query('insert into categories(id,name,slug) values ($1,$2,$3)',[id,'Teste','teste']);
      await db.query('insert into products(id,category_id,name,slug,price_cents) values($1,$1,$2,$3,1000)',[id,'Produto teste','produto-teste']);
      await db.query('update products set price_cents=1200 where id=$1',[id]);
      expect((await db.query<{price_cents:number}>('select price_cents from products where id=$1',[id])).rows[0].price_cents).toBe(1200);
    });
    await asRole('anon',{},async()=>expect((await db.query('select * from products where id=$1',[id])).rows).toHaveLength(0));
    await asRole('authenticated',{role:'admin'},async()=>{await db.query('delete from products where id=$1',[id]);await db.query('delete from categories where id=$1',[id]);});
  });
  it('rejeita estoque/preço inválidos, SKU/slug repetidos e ciclos',async()=>{
    const p=(await db.query<{id:string}>('select id from products limit 1')).rows[0].id;
    await expect(db.query('update products set price_cents=-1 where id=$1',[p])).rejects.toThrow();
    await expect(db.exec('update product_variants set stock_quantity=-1')).rejects.toThrow();
    await expect(db.exec('insert into categories(name,slug) select name,slug from categories limit 1')).rejects.toThrow();
    await expect(db.exec('insert into product_variants(product_id,sku) select product_id,sku from product_variants limit 1')).rejects.toThrow();
    await db.query('insert into categories(id,name,slug) values($1,$2,$3)',[id,'A','ciclo-a']);
    const child=(await db.query<{id:string}>('insert into categories(name,slug,parent_id) values($1,$2,$3) returning id',['B','ciclo-b',id])).rows[0].id;
    await expect(db.query('update categories set parent_id=$1 where id=$2',[child,id])).rejects.toThrow(/ciclo/i);
    await db.query('delete from categories where id=$1',[child]);await db.query('delete from categories where id=$1',[id]);
  });
  it('atributos e imagem de variante são validados dentro do banco',async()=>{
    const ps=(await db.query<{id:string}>('select id from products order by slug')).rows;
    await expect(db.query(`update products set attributes='{"desconhecido":"x"}' where id=$1`,[ps[0].id])).rejects.toThrow();
    const variant=(await db.query<{id:string}>('select id from product_variants where product_id=$1 limit 1',[ps[1].id])).rows[0].id;
    await expect(db.query(`insert into product_images(product_id,variant_id,storage_path,alt_text) values($1,$2,'local/test.webp','Teste')`,[ps[0].id,variant])).rejects.toThrow();
  });
  it('storage nega visitante/usuário comum e impede arquivar com objeto público',async()=>{
    const p=(await db.query<{id:string}>('select id from products limit 1')).rows[0].id;
    const name=`${p}/${id}.webp`;
    await asRole('anon',{},async()=>{await expect(db.query(`insert into storage.objects(bucket_id,name) values('catalog-drafts',$1)`,[name])).rejects.toThrow();});
    await asRole('authenticated',{},async()=>{await expect(db.query(`insert into storage.objects(bucket_id,name) values('catalog-public',$1)`,[name])).rejects.toThrow();});
    await db.query(`insert into product_images(id,product_id,storage_path,alt_text) values($1,$2,$3,'Teste')`,[id,p,`catalog-drafts/${name}`]);
    await asRole('authenticated',{role:'admin'},async()=>{
      await db.query(`insert into storage.objects(bucket_id,name) values('catalog-drafts',$1)`,[name]);
      await db.query(`delete from storage.objects where bucket_id='catalog-drafts' and name=$1`,[name]);
      await db.query(`insert into storage.objects(bucket_id,name) values('catalog-public',$1)`,[name]);
      await expect(db.query(`update products set status='archived' where id=$1`,[p])).rejects.toThrow(/mídia|media/i);
      await db.query(`delete from storage.objects where bucket_id='catalog-public' and name=$1`,[name]);
      await db.query(`delete from product_images where id=$1`,[id]);
    });
  });
});
