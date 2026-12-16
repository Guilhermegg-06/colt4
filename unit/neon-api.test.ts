import { beforeAll,afterAll,expect,it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile,readdir } from 'node:fs/promises';
import { handle } from '../server/api';
import type { Database,Env,ObjectStore } from '../server/ports';
const pg=new PGlite();
const admin='91000000-0000-4000-8000-000000000001',common='91000000-0000-4000-8000-000000000002';
const env:Env={DATABASE_URL:'postgresql://private-test-credential',NEON_AUTH_URL:'https://auth.test/auth',S3_ENDPOINT:'https://storage.test',S3_REGION:'us-east-2',S3_ACCESS_KEY_ID:'test',S3_SECRET_ACCESS_KEY:'private-test-secret',APP_ORIGIN:'https://shop.test'};
const db:Database={batch:(id,queries)=>pg.transaction(async tx=>{
  await tx.exec('set local role cult_four_api');await tx.query("select set_config('cult_four.user_id',$1,true)",[id]);
  const results=[];for(const q of queries)results.push((await tx.query(q.text,q.values)).rows as Record<string,unknown>[]);return results;
})};
class Storage implements ObjectStore{
  files=new Map<string,ArrayBuffer>();failCopy=false;
  async get(b:string,k:string){const body=this.files.get(`${b}/${k}`);return body?new Response(body.slice(0),{headers:{'Content-Type':'image/webp'}}):new Response(null,{status:404});}
  async put(b:string,k:string,v:ArrayBuffer){this.files.set(`${b}/${k}`,v);}
  async copy(f:string,t:string,k:string){if(this.failCopy)throw new Error('copy failed');const v=this.files.get(`${f}/${k}`);if(!v)throw new Error('missing source');this.files.set(`${t}/${k}`,v);}
  async deleteMany(b:string,keys:string[]){keys.forEach(k=>this.files.delete(`${b}/${k}`));}
}
const storage=new Storage();
const upstream:typeof fetch=async(_url,init)=>{
  const token=new Headers(init?.headers).get('cookie')??'';
  const id=token.includes('owner-token')?admin:token.includes('common-token')?common:null;
  return Response.json(id?{user:{id,email:'qa@example.com',role:'admin'},session:{userId:id,expiresAt:'2099-01-01T00:00:00Z'}}:null);
};
const deps={db,storage,fetch:upstream};
function req(path:string,method='GET',body?:unknown,token='owner-token',origin=env.APP_ORIGIN){
  const headers:Record<string,string>={Origin:origin};if(token)headers.Cookie=`__Host-cult_session=${token}`;
  if(body!==undefined&&!(body instanceof FormData))headers['Content-Type']='application/json';
  return new Request(`${env.APP_ORIGIN}/api${path}`,{method,headers,body:body instanceof FormData?body:body===undefined?undefined:JSON.stringify(body)});
}
beforeAll(async()=>{
  for(const f of (await readdir('neon/migrations')).filter(f=>f.endsWith('.sql')).sort())await pg.exec(await readFile(`neon/migrations/${f}`,'utf8'));
  await pg.exec(await readFile('neon/seed.sql','utf8'));
  await pg.query('insert into private.admin_users(user_id) values($1)',[admin]);
});
afterAll(()=>pg.close());
it('nega escrita anônima, usuário comum e origem externa; não expõe rotas internas ou signup',async()=>{
  for(const token of ['', 'common-token'])expect((await handle(req('/admin/records/categories','POST',{name:'X',slug:'x'},token),env,deps)).status).toBe(token?403:401);
  expect((await handle(req('/admin/records/categories','POST',{},'owner-token','https://evil.test'),env,deps)).status).toBe(403);
  expect((await handle(req('/admin/records/private.admin_users'),env,deps)).status).toBe(404);
  expect((await handle(req('/auth/sign-up/email','POST',{}),env,deps)).status).toBe(404);
});
it('CRUD, upload, publicação, estoque e arquivamento passam por Auth e RLS',async()=>{
  async function create(table:string,value:unknown){const r=await handle(req(`/admin/records/${table}`,'POST',value),env,deps);expect(r.status).toBe(200);return r.json();}
  const category=await create('categories',{name:'QA',slug:'api-qa'});
  const product=await create('products',{category_id:category.id,name:'QA',slug:'api-qa',price_cents:4990});
  const variant=await create('product_variants',{product_id:product.id,sku:'API-QA',stock_quantity:5});
  const bytes=await readFile('public/assets/black-tee-side.webp');const form=new FormData();form.set('file',new File([new Uint8Array(bytes).buffer],'qa.webp',{type:'image/webp'}));form.set('alt_text','QA');
  const uploaded=await handle(req(`/admin/products/${product.id}/images`,'POST',form),env,deps);expect(uploaded.status).toBe(200);const image=await uploaded.json();
  expect((await handle(req(`/media/${image.storage_path}`),env,deps)).status).toBe(404);
  const draft=await (await handle(req('/catalog'),env,deps)).json();expect(draft.products).toHaveLength(0);
  storage.failCopy=true;expect((await handle(req(`/admin/products/${product.id}/status`,'POST',{status:'published'}),env,deps)).status).toBeGreaterThanOrEqual(400);storage.failCopy=false;
  expect((await (await handle(req('/catalog'),env,deps)).json()).products).toHaveLength(0);
  expect((await handle(req(`/admin/products/${product.id}/status`,'POST',{status:'published'}),env,deps)).status).toBe(200);
  const publicPath=image.storage_path.replace('catalog-drafts/','catalog-public/');
  expect((await handle(req(`/media/${publicPath}`,'GET',undefined,''),env,deps)).status).toBe(200);
  expect((await (await handle(req('/catalog'),env,deps)).json()).products).toHaveLength(1);
  expect((await handle(req(`/admin/records/product_variants/${variant.id}`,'PUT',{...variant,stock_quantity:0}),env,deps)).status).toBe(200);
  expect((await (await handle(req('/catalog'),env,deps)).json()).product_variants[0].stock_quantity).toBe(0);
  expect((await handle(req(`/admin/products/${product.id}/status`,'POST',{status:'archived'}),env,deps)).status).toBe(200);
  expect((await handle(req(`/media/${publicPath}`),env,deps)).status).toBe(404);
  expect((await (await handle(req('/catalog'),env,deps)).json()).products).toHaveLength(0);
  expect((await handle(req(`/admin/records/products/${product.id}`,'DELETE'),env,deps)).status).toBe(200);
  expect(storage.files.size).toBe(0);
});
it('não aceita arquivo falso nem dados de imagem que contornem o upload',async()=>{
  const body={product_id:admin,storage_path:`catalog-public/${admin}/${admin}.webp`,alt_text:'forged'};
  expect((await handle(req('/admin/records/product_images','POST',body),env,deps)).status).toBeGreaterThanOrEqual(400);
  const form=new FormData();form.set('file',new File(['plain text'],'fake.webp',{type:'image/webp'}));
  expect((await handle(req(`/admin/products/${admin}/images`,'POST',form),env,deps)).status).toBeGreaterThanOrEqual(400);
});
it('sessão não retorna token ou privilégios vindos do perfil do usuário',async()=>{
  const result=await handle(req('/auth/session','GET',undefined,'common-token'),env,deps);const body=await result.json();
  expect(body.user.app_metadata.role).not.toBe('admin');expect(JSON.stringify(body)).not.toContain('common-token');
  for(const session of [{userId:admin,expiresAt:'invalid'},{userId:admin,expiresAt:'2000-01-01'},{userId:common,expiresAt:'2099-01-01'},{}]){
    const malformed:typeof fetch=async()=>Response.json({user:{id:admin},session});
    expect((await handle(req('/admin/catalog'),env,{...deps,fetch:malformed})).status).toBe(401);
  }
  const broken:Database={batch:async()=>{throw new Error(env.DATABASE_URL);}};
  const error=await handle(req('/catalog'),env,{...deps,db:broken});expect(error.status).toBe(500);expect(await error.text()).not.toContain('private-test-credential');
});
it('curadoria valida propriedade e publicação, troca mídia com segurança e some após arquivamento',async()=>{
  async function create(table:string,value:unknown){const r=await handle(req(`/admin/records/${table}`,'POST',value),env,deps);expect(r.status).toBe(200);return r.json();}
  async function upload(id:string,label:string){const form=new FormData();form.set('file',new File([new Uint8Array(await readFile('public/assets/black-tee-side.webp')).buffer],`${label}.webp`,{type:'image/webp'}));form.set('alt_text',label);const r=await handle(req(`/admin/products/${id}/images`,'POST',form),env,deps);expect(r.status).toBe(200);return r.json();}
  const category=await create('categories',{name:'Acessório QA',slug:'curation-accessory'});
  const tee=await create('products',{category_id:'20000000-0000-4000-8000-000000000001',name:'Camiseta branca',slug:'curation-tee',price_cents:5990,attributes:{cor:'branco',tecido:'Algodão',modelagem:'regular'}});
  const accessory=await create('products',{category_id:category.id,name:'Acessório',slug:'curation-accessory',price_cents:2990});
  const front=await upload(tee.id,'Frente'),back=await upload(tee.id,'Costas'),model=await upload(accessory.id,'Em uso');
  const display={version:1,rail:[{id:crypto.randomUUID(),product_id:tee.id,front_image_id:front.id,back_image_id:back.id}],looks:[{id:crypto.randomUUID(),product_id:accessory.id,image_id:model.id}],editorial:[{id:crypto.randomUUID(),product_id:accessory.id,image_id:model.id}]};
  const body={section_key:'storefront_display',content:display,status:'published'};
  expect((await handle(req('/admin/records/site_content','POST',body),env,deps)).status).toBe(400);
  for(const id of [tee.id,accessory.id])expect((await handle(req(`/admin/products/${id}/status`,'POST',{status:'published'}),env,deps)).status).toBe(200);
  expect((await handle(req('/admin/records/site_content','POST',{...body,content:{...display,rail:[{...display.rail[0],front_image_id:model.id}]}}),env,deps)).status).toBe(400);
  expect((await handle(req('/admin/records/site_content','POST',body,'common-token'),env,deps)).status).toBe(403);
  const content=await create('site_content',body);
  expect((await handle(req(`/admin/records/product_images/${front.id}`,'DELETE'),env,deps)).status).toBe(409);
  const next=await upload(tee.id,'Nova frente');
  const replacement={...body,content:{...display,rail:[{...display.rail[0],front_image_id:next.id}]}};
  expect((await handle(req(`/admin/records/site_content/${content.id}`,'PUT',replacement),env,deps)).status).toBe(400);
  storage.failCopy=true;expect((await handle(req(`/admin/products/${tee.id}/status`,'POST',{status:'published'}),env,deps)).status).toBeGreaterThanOrEqual(400);storage.failCopy=false;
  let publicData=await(await handle(req('/catalog','GET',undefined,''),env,deps)).json();expect(publicData.site_content.find((c:{id:string})=>c.id===content.id).content.rail[0].front_image_id).toBe(front.id);
  expect((await handle(req(`/admin/products/${tee.id}/status`,'POST',{status:'published'}),env,deps)).status).toBe(200);
  expect((await handle(req(`/admin/records/site_content/${content.id}`,'PUT',replacement),env,deps)).status).toBe(200);
  expect((await handle(req(`/media/${front.storage_path.replace('catalog-drafts/','catalog-public/')}`,'GET',undefined,''),env,deps)).status).toBe(200);
  expect((await handle(req(`/admin/records/product_images/${front.id}`,'DELETE'),env,deps)).status).toBe(200);
  expect((await handle(req(`/admin/products/${tee.id}/status`,'POST',{status:'archived'}),env,deps)).status).toBe(200);
  publicData=await(await handle(req('/catalog','GET',undefined,''),env,deps)).json();const publicDisplay=publicData.site_content.find((c:{id:string})=>c.id===content.id).content;expect(publicDisplay.rail).toEqual([]);expect(publicDisplay.looks).toHaveLength(1);
  await handle(req(`/admin/records/site_content/${content.id}`,'DELETE'),env,deps);
  for(const id of [tee.id,accessory.id])expect((await handle(req(`/admin/records/products/${id}`,'DELETE'),env,deps)).status).toBe(200);
  expect((await handle(req(`/admin/records/categories/${category.id}`,'DELETE'),env,deps)).status).toBe(200);expect(storage.files.size).toBe(0);
});
