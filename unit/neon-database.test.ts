import { afterAll,beforeAll,expect,it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readdir,readFile } from 'node:fs/promises';
const db=new PGlite();
const admin='90000000-0000-4000-8000-000000000001';
const common='90000000-0000-4000-8000-000000000002';
const category='90000000-0000-4000-8000-000000000003';
const product='90000000-0000-4000-8000-000000000004';
beforeAll(async()=>{
  for(const f of (await readdir('neon/migrations')).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(`neon/migrations/${f}`,'utf8'));
  await db.exec(await readFile('neon/seed.sql','utf8'));
  await db.query('insert into private.admin_users(user_id) values($1)',[admin]);
  await db.exec('create schema neon_auth; create table neon_auth.secrets(token text);');
});
afterAll(()=>db.close());
async function asUser(id:string,action:()=>Promise<void>){
  await db.exec('set role cult_four_api');
  await db.query("select set_config('cult_four.user_id',$1,false)",[id]);
  try{await action();}finally{await db.exec('reset role');}
}
it('seed comercial contém categorias e atributos, sem produtos fictícios',async()=>{
  expect((await db.query<{n:number}>('select count(*)::int n from categories')).rows[0].n).toBe(9);
  expect((await db.query('select * from category_attributes')).rows.length).toBeGreaterThan(10);
  expect((await db.query('select * from products')).rows).toHaveLength(0);
  expect((await db.query('select * from product_variants')).rows).toHaveLength(0);
});
it('visitante e usuário comum não escrevem nem se promovem a administrador',async()=>{
  for(const id of ['',common])await asUser(id,async()=>{
    await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({app_metadata:{role:'admin'},user_metadata:{role:'admin'}})]);
    await expect(db.exec("insert into categories(name,slug) values('Invasão','invasao')")).rejects.toThrow();
    await expect(db.query('insert into private.admin_users(user_id) values($1)',[common])).rejects.toThrow();
    await expect(db.exec('select * from neon_auth.secrets')).rejects.toThrow();
  });
});
it('admin persiste catálogo; leitura pública só expõe publicados e mídia autorizada',async()=>{
  await asUser(admin,async()=>{
    await db.query('insert into categories(id,name,slug) values($1,$2,$3)',[category,'QA','qa']);
    await db.query('insert into products(id,category_id,name,slug,price_cents) values($1,$2,$3,$4,1000)',[product,category,'QA','qa']);
    await db.query('insert into product_images(product_id,storage_path,alt_text) values($1,$2,$3)',[product,`catalog-drafts/${product}/${product}.webp`,'QA']);
  });
  await asUser('',async()=>expect((await db.query('select * from products')).rows).toHaveLength(0));
  await asUser(admin,async()=>{await db.query("update products set status='published' where id=$1",[product]);});
  await asUser('',async()=>{
    expect((await db.query('select * from products')).rows).toHaveLength(1);
    expect((await db.query('select * from product_images')).rows).toHaveLength(0);
  });
  await asUser(admin,async()=>{await db.query('update product_images set storage_path=$1 where product_id=$2',[`catalog-public/${product}/${product}.webp`,product]);});
  await asUser('',async()=>expect((await db.query('select * from product_images')).rows).toHaveLength(1));
  await asUser(admin,async()=>{await db.query("update products set status='archived' where id=$1",[product]);});
  await asUser('',async()=>{
    expect((await db.query('select * from products')).rows).toHaveLength(0);
    expect((await db.query('select * from product_images')).rows).toHaveLength(0);
  });
});
it('role da API não é proprietária nem pode ignorar RLS',async()=>{
  const role=(await db.query<{rolsuper:boolean;rolbypassrls:boolean}>("select rolsuper,rolbypassrls from pg_roles where rolname='cult_four_api'")).rows[0];
  expect(role).toMatchObject({rolsuper:false,rolbypassrls:false});
  const tables=(await db.query<{relrowsecurity:boolean;owner:string}>("select relrowsecurity,pg_get_userbyid(relowner) owner from pg_class where relnamespace='public'::regnamespace and relkind='r'")).rows;
  expect(tables).toHaveLength(7);
  expect(tables.every(t=>t.relrowsecurity&&t.owner!=='cult_four_api')).toBe(true);
});
