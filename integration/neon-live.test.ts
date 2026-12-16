import { afterAll,beforeAll,expect,it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { Pool,neonConfig } from '@neondatabase/serverless';
import { handle } from '../server/api';
import type { Env } from '../server/ports';
import type {Snapshot} from '../src/domain/contracts';
import {addCartItem,reviewCart,acceptCartPrices} from '../src/domain/cart';
// @ts-expect-error Node-only provisioning helpers are deliberately outside the frontend.
import { createUser,removeTestUser } from '../scripts/neon-users.mjs';
const config=JSON.parse(await readFile('.local/neon-qa.json','utf8'));
if(config.projectId!=='nameless-base-31483996'||config.branchId==='br-green-mouse-bep0up6p'||config.parentBranchId!=='br-green-mouse-bep0up6p'||!config.name?.startsWith('cult-four-op005-qa-'))throw new Error('Only isolated CULT FOUR QA branches are allowed');
const env=config.env as Env;
if(!env.S3_ENDPOINT.includes(config.branchId))throw new Error('Storage must use the isolated branch');
neonConfig.webSocketConstructor=WebSocket;
const owner=new Pool({connectionString:config.databaseUrl,max:1});
const suffix=crypto.randomUUID().slice(0,8);
let user:{id:string;email:string;password:string},common:typeof user,cookie='',commonCookie='',categoryId='',productId='',contentId='';
function req(path:string,method='GET',body?:unknown,token=cookie){const headers:Record<string,string>={Origin:env.APP_ORIGIN};if(token)headers.Cookie=token;if(body!==undefined&&!(body instanceof FormData))headers['Content-Type']='application/json';return new Request(`${env.APP_ORIGIN}/api${path}`,{method,headers,body:body instanceof FormData?body:body===undefined?undefined:JSON.stringify(body)});}
beforeAll(async()=>{
  user=await createUser(owner,`cult-four-qa-owner-${suffix}@example.com`,'QA temporário',true);
  common=await createUser(owner,`cult-four-qa-common-${suffix}@example.com`,'QA comum',false);
});
afterAll(async()=>{
  try{
    if(contentId){const r=await handle(req(`/admin/records/site_content/${contentId}`,'DELETE'),env);if(!r.ok)throw new Error('QA curation cleanup failed');}
    if(productId){const r=await handle(req(`/admin/records/products/${productId}`,'DELETE'),env);if(!r.ok)throw new Error('QA product cleanup failed');}
    if(categoryId){const r=await handle(req(`/admin/records/categories/${categoryId}`,'DELETE'),env);if(!r.ok)throw new Error('QA category cleanup failed');}
  }finally{if(user)await removeTestUser(owner,user);if(common)await removeTestUser(owner,common);await owner.end();}
});
it('Neon real: login/logout, signup bloqueado e usuário comum sem privilégios',async()=>{
  const r=await handle(req('/auth/login','POST',{email:user.email,password:user.password},''),env);
  expect(r.status).toBe(200);cookie=r.headers.get('set-cookie')!.split(';')[0];expect(cookie).toContain('__Host-cult_session=');
  expect((await r.json()).user.app_metadata.role).toBe('admin');
  const session=await handle(req('/auth/session'),env);expect((await session.json()).user.id).toBe(user.id);
  const anon=await handle(req('/admin/catalog','GET',undefined,''),env);expect(anon.status).toBe(401);
  const ordinary=await handle(req('/auth/login','POST',{email:common.email,password:common.password},''),env);expect(ordinary.status).toBe(200);commonCookie=ordinary.headers.get('set-cookie')!.split(';')[0];
  expect((await handle(req('/admin/catalog','GET',undefined,commonCookie),env)).status).toBe(403);
  const signup=await fetch(`${config.authUrl}/sign-up/email`,{method:'POST',headers:{'Content-Type':'application/json',Origin:env.APP_ORIGIN},body:JSON.stringify({email:`cult-four-qa-signup-${suffix}@example.com`,password:'Test-Only-Not-Used-123!',name:'Denied'})});
  expect(signup.ok).toBe(false);
  const social=await fetch(`${config.authUrl}/sign-in/social`,{method:'POST',headers:{'Content-Type':'application/json',Origin:env.APP_ORIGIN},body:JSON.stringify({provider:'google',callbackURL:env.APP_ORIGIN})});
  expect(social.ok).toBe(false);
});
it('Neon real: CRUD, variantes, estoque, Storage privado, publicação e arquivamento',async()=>{
  async function create(table:string,body:unknown){const r=await handle(req(`/admin/records/${table}`,'POST',body),env);expect(r.status).toBe(200);return r.json();}
  const category=await create('categories',{name:`QA TEMPORÁRIO ${suffix}`,slug:`qa-${suffix}`});categoryId=category.id;
  const product=await create('products',{category_id:categoryId,name:`QA TEMPORÁRIO ${suffix}`,slug:`qa-${suffix}`,price_cents:4990});productId=product.id;
  const variant=await create('product_variants',{product_id:productId,sku:`QA-${suffix}`,stock_quantity:5});
  const bytes=await readFile('public/assets/black-tee-side.webp');const form=new FormData();form.set('file',new File([new Uint8Array(bytes).buffer],'qa.webp',{type:'image/webp'}));form.set('alt_text','Imagem temporária de homologação');
  const upload=await handle(req(`/admin/products/${productId}/images`,'POST',form),env);expect(upload.status).toBe(200);const image=await upload.json();
  const display={version:1,rail:[],looks:[{id:crypto.randomUUID(),product_id:productId,image_id:image.id}],editorial:[{id:crypto.randomUUID(),product_id:productId,image_id:image.id}]};
  const content={section_key:'storefront_display',content:display,status:'published'};
  expect((await handle(req('/admin/records/site_content','POST',content),env)).status).toBe(400);
  expect((await fetch(`${env.S3_ENDPOINT}/${image.storage_path}`)).ok).toBe(false);
  expect((await handle(req(`/media/${image.storage_path}`),env)).status).toBe(404);
  expect((await handle(req(`/admin/products/${productId}/status`,'POST',{status:'published'}),env)).status).toBe(200);
  contentId=(await create('site_content',content)).id;
  const publicPath=image.storage_path.replace('catalog-drafts/','catalog-public/');
  expect((await handle(req(`/media/${publicPath}`,'GET',undefined,''),env)).status).toBe(200);
  const publicSnapshot=await(await handle(req('/catalog','GET',undefined,''),env)).json() as Snapshot;
  expect(publicSnapshot.products.some(p=>p.id===productId)).toBe(true);expect(publicSnapshot.site_content.find(c=>c.id===contentId)?.content.looks).toHaveLength(1);
  const cart=addCartItem([],publicSnapshot,productId,variant.id,2);
  expect(reviewCart(cart,publicSnapshot).issues).toEqual([]);
  expect((await handle(req(`/admin/records/products/${productId}`,'PUT',{...product,status:'published',price_cents:5990}),env)).status).toBe(200);
  const changed=await(await handle(req('/catalog','GET',undefined,''),env)).json() as Snapshot;
  expect(reviewCart(cart,changed).issues.some(i=>i.kind==='price')).toBe(true);expect(reviewCart(acceptCartPrices(cart,changed),changed).issues).toEqual([]);
  const nextForm=new FormData();nextForm.set('file',new File([new Uint8Array(bytes).buffer],'replacement.webp',{type:'image/webp'}));nextForm.set('alt_text','Nova foto temporária');
  const replacement=await handle(req(`/admin/products/${productId}/images`,'POST',nextForm),env);expect(replacement.status).toBe(200);const next=await replacement.json();
  const newContent={...content,content:{...display,looks:[{...display.looks[0],image_id:next.id}]}};
  expect((await handle(req(`/admin/records/site_content/${contentId}`,'PUT',newContent),env)).status).toBe(400);
  expect((await handle(req(`/admin/products/${productId}/status`,'POST',{status:'published'}),env)).status).toBe(200);
  expect((await handle(req(`/admin/records/site_content/${contentId}`,'PUT',newContent),env)).status).toBe(200);
  expect((await handle(req(`/admin/records/product_variants/${variant.id}`,'PUT',{...variant,stock_quantity:0}),env)).status).toBe(200);
  expect(reviewCart(cart,await(await handle(req('/catalog','GET',undefined,''),env)).json()).issues.some(i=>i.kind==='stock')).toBe(true);
  expect((await handle(req(`/admin/products/${productId}/status`,'POST',{status:'archived'}),env)).status).toBe(200);
  expect((await handle(req(`/media/${publicPath}`,'GET',undefined,''),env)).status).toBe(404);
  expect((await (await handle(req('/catalog','GET',undefined,''),env)).json()).products.some((p:{id:string})=>p.id===productId)).toBe(false);
  expect((await(await handle(req('/catalog','GET',undefined,''),env)).json()).site_content.find((c:{id:string})=>c.id===contentId).content.looks).toEqual([]);
  const logout=await handle(req('/auth/logout','POST'),env);expect(logout.status).toBe(200);
  expect((await handle(req('/admin/catalog'),env)).status).toBe(401);
  const login=await handle(req('/auth/login','POST',{email:user.email,password:user.password},''),env);expect(login.status).toBe(200);cookie=login.headers.get('set-cookie')!.split(';')[0];
});
