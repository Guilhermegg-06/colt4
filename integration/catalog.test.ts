import { afterAll,beforeAll,describe,expect,it } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { readFile } from 'node:fs/promises';
import { CatalogRepository } from '../src/services/catalog';
import { requireAdmin } from '../src/services/auth';
const status=JSON.parse((await readFile('.local/supabase-status.json','utf8')).replace(/^\uFEFF/,'')) as Record<string,string>;
if(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(status.API_URL))throw new Error('Testes de integração permitidos somente em Supabase local');
const options={auth:{persistSession:false,autoRefreshToken:false}};
const owner=createClient(status.API_URL,status.SECRET_KEY??status.SERVICE_ROLE_KEY,options);
const admin=createClient(status.API_URL,status.PUBLISHABLE_KEY,options);
const common=createClient(status.API_URL,status.PUBLISHABLE_KEY,options);
const anon=createClient(status.API_URL,status.PUBLISHABLE_KEY,options);
const repo=new CatalogRepository(admin);const suffix=crypto.randomUUID().slice(0,8);const password=`Cf-${crypto.randomUUID()}!`;
let adminId='',commonId='',productId='',categoryId='';
beforeAll(async()=>{
  for(const [client,role] of [[admin,'admin'],[common,'user']] as const){
    const email=`op002-${role}-${suffix}@example.com`;
    const created=await owner.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{role}});if(created.error)throw created.error;
    if(role==='admin')adminId=created.data.user.id;else commonId=created.data.user.id;
    const signed=await client.auth.signInWithPassword({email,password});if(signed.error)throw signed.error;
  }
});
afterAll(async()=>{
  if(productId)await repo.remove('products',productId).catch(()=>{});
  if(categoryId)await repo.remove('categories',categoryId).catch(()=>{});
  if(adminId)await owner.auth.admin.deleteUser(adminId);if(commonId)await owner.auth.admin.deleteUser(commonId);
});
describe('Supabase local real: Auth, REST/RLS e Storage',()=>{
  it('bloqueia signup público, usuário comum e sessão encerrada',async()=>{
    const signup=await anon.auth.signUp({email:`signup-${suffix}@example.com`,password});expect(signup.error).toBeTruthy();
    await common.auth.updateUser({data:{role:'admin'}});await expect(requireAdmin(common)).rejects.toThrow(/restrito/);
    expect((await common.from('categories').insert({name:'Ataque',slug:`ataque-${suffix}`})).error).toBeTruthy();
    expect((await anon.from('products').insert({name:'Ataque'})).error).toBeTruthy();
    const temporary=createClient(status.API_URL,status.PUBLISHABLE_KEY,options);await expect(requireAdmin(temporary)).rejects.toThrow(/expirada/);
  });
  it('CRUD, atributos, variantes, publicação e arquivamento persistem com mídia real',async()=>{
    const c=await repo.save('categories',{name:'Integração',slug:`integration-${suffix}`});categoryId=c.id;
    await repo.save('category_attributes',{category_id:c.id,key:'diametro',label:'Diâmetro',type:'number',scope:'product',required:true});
    const p=await repo.save('products',{category_id:c.id,name:'Produto integração',slug:`integration-product-${suffix}`,price_cents:5990,attributes:{diametro:40}});productId=p.id;
    await expect(repo.save('products',{...p,attributes:{diametro:'quarenta'}},p.id)).rejects.toThrow();
    const v=await repo.save('product_variants',{product_id:p.id,sku:`TEST-${suffix}`,stock_quantity:5});
    const imageId=crypto.randomUUID(),path=`${p.id}/${imageId}.webp`;
    const image=await repo.save('product_images',{id:imageId,product_id:p.id,storage_path:`catalog-drafts/${path}`,alt_text:'Imagem de teste',sort_order:0});
    const bytes=await readFile('public/assets/black-tee-side.webp');
    expect((await admin.storage.from('catalog-drafts').upload(path,bytes,{contentType:'image/webp'})).error).toBeNull();
    expect((await anon.storage.from('catalog-drafts').download(path)).error).toBeTruthy();
    expect((await anon.from('products').select('*').eq('id',p.id)).data).toEqual([]);
    expect((await common.storage.from('catalog-drafts').upload(`${p.id}/${crypto.randomUUID()}.webp`,bytes,{contentType:'image/webp'})).error).toBeTruthy();
    await repo.setStatus(p.id,'published');
    const publicUrl=admin.storage.from('catalog-public').getPublicUrl(path).data.publicUrl;
    expect((await fetch(publicUrl)).ok).toBe(true);
    expect((await new CatalogRepository(anon).snapshot(true)).products.some(p=>p.id===productId)).toBe(true);
    const independent=new CatalogRepository(createClient(status.API_URL,status.PUBLISHABLE_KEY,options));expect((await independent.list('products')).some(p=>p.id===productId)).toBe(true);
    expect((await admin.from('products').update({status:'archived'}).eq('id',p.id)).error).toBeTruthy();
    await repo.save('product_variants',{...v,stock_quantity:0},v.id);expect((await repo.list('product_variants')).find(x=>x.id===v.id)?.stock_quantity).toBe(0);
    await repo.setStatus(p.id,'archived');
    expect((await anon.from('products').select('*').eq('id',p.id)).data).toEqual([]);
    expect((await fetch(publicUrl,{headers:{'Cache-Control':'no-cache'}})).ok).toBe(false);
    expect((await repo.list('product_images')).find(i=>i.id===image.id)?.storage_path).toBe(`catalog-drafts/${path}`);
    await repo.remove('product_variants',v.id);
  });
  it('conteúdo publicado e configurações persistem; usuário comum não os altera',async()=>{
    const original=(await repo.list('store_settings'))[0];
    let contentId='';
    try{
      const content=await repo.save('site_content',{section_key:`qa_${suffix}`,content:{title:'Teste de publicação'},status:'draft'});contentId=content.id;
      expect((await anon.from('site_content').select('*').eq('id',content.id)).data).toEqual([]);
      await repo.save('site_content',{...content,status:'published'},content.id);
      expect((await anon.from('site_content').select('*').eq('id',content.id)).data).toHaveLength(1);
      await repo.save('store_settings',{...original,brand_name:'CULT FOUR QA'},original.id);
      expect((await new CatalogRepository(anon).list('store_settings'))[0].brand_name).toBe('CULT FOUR QA');
      const denied=await common.from('store_settings').update({brand_name:'Ataque'}).eq('id',original.id).select('id');expect(denied.data??[]).toEqual([]);
      expect((await repo.list('store_settings'))[0].brand_name).toBe('CULT FOUR QA');
      await repo.save('site_content',{...content,status:'archived'},content.id);
      expect((await anon.from('site_content').select('*').eq('id',content.id)).data).toEqual([]);
    }finally{
      await repo.save('store_settings',original,original.id);
      if(contentId)await repo.remove('site_content',contentId);
    }
  });
});
