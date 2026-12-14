import { test,expect } from '@playwright/test';
import { PGlite } from '@electric-sql/pglite';
import { readdir,readFile } from 'node:fs/promises';
import { handle } from '../server/api';
import type { Database,Env,ObjectStore } from '../server/ports';
const pg=new PGlite();const admin='93000000-0000-4000-8000-000000000001',common='93000000-0000-4000-8000-000000000002';
const origin='http://127.0.0.1:5176';
const env:Env={APP_ORIGIN:origin,DATABASE_URL:'test',NEON_AUTH_URL:'https://auth.test/auth',S3_ENDPOINT:'https://storage.test',S3_REGION:'test',S3_ACCESS_KEY_ID:'test',S3_SECRET_ACCESS_KEY:'test'};
const db:Database={batch:(id,queries)=>pg.transaction(async tx=>{await tx.exec('set local role cult_four_api');await tx.query("select set_config('cult_four.user_id',$1,true)",[id]);const data=[];for(const q of queries)data.push((await tx.query(q.text,q.values)).rows as Record<string,unknown>[]);return data;})};
const files=new Map<string,ArrayBuffer>();
const storage:ObjectStore={get:async(b,k)=>new Response(files.get(`${b}/${k}`)??null,{status:files.has(`${b}/${k}`)?200:404}),put:async(b,k,v)=>{files.set(`${b}/${k}`,v);},copy:async(f,t,k)=>{files.set(`${t}/${k}`,files.get(`${f}/${k}`)!);},deleteMany:async(b,keys)=>{keys.forEach(k=>files.delete(`${b}/${k}`));}};
const upstream:typeof fetch=async(url,init)=>{
  if(String(url).endsWith('/sign-in/email')){const input=JSON.parse(String(init?.body));if(input.password!=='Only-a-fake-test-password')return new Response(null,{status:401});const token=input.email==='admin@example.com'?'owner':'common';return Response.json({user:{id:token==='owner'?admin:common,email:input.email}},{headers:{'Set-Cookie':`__Secure-neon-auth.session_token=${token}; Path=/; HttpOnly; Secure`}});}
  if(String(url).endsWith('/sign-out'))return Response.json({ok:true});
  const cookie=new Headers(init?.headers).get('cookie')??'';const id=cookie.includes('=owner')?admin:cookie.includes('=common')?common:null;
  return Response.json(id?{user:{id,email:'qa@example.com'},session:{userId:id,expiresAt:'2099-01-01T00:00:00Z'}}:null);
};
test.beforeAll(async()=>{
  for(const f of (await readdir('neon/migrations')).filter(f=>f.endsWith('.sql')).sort())await pg.exec(await readFile(`neon/migrations/${f}`,'utf8'));
  await pg.exec(await readFile('neon/seed.sql','utf8'));await pg.query('insert into private.admin_users(user_id) values($1)',[admin]);
});
test.afterAll(()=>pg.close());
test.beforeEach(async({context})=>{
  await context.route('**/api/**',async route=>{
    const input=route.request();const method=input.method();const raw=input.postDataBuffer();
    const request=new Request(input.url(),{method,headers:input.headers(),body:['GET','HEAD'].includes(method)?undefined:raw?new Uint8Array(raw).buffer:undefined});
    const response=await handle(request,env,{db,storage,fetch:upstream});
    await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
  });
});
test('interface usa a API: login, CRUD, imagens, publicação, estoque, arquivamento e logout',async({page,context})=>{
  await page.goto('/admin');await page.getByLabel('Email',{exact:true}).fill('admin@example.com');await page.getByLabel('Senha',{exact:true}).fill('Only-a-fake-test-password');await page.getByRole('button',{name:'Entrar',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Visão geral'})).toBeVisible();
  await page.getByRole('link',{name:'Produtos',exact:true}).click();await page.getByRole('button',{name:'Novo registro'}).click();
  await page.getByLabel('Categoria',{exact:true}).selectOption({label:'Camisetas'});await page.getByLabel('Nome',{exact:true}).fill('Camiseta QA');await page.getByLabel('Slug',{exact:true}).fill('camiseta-qa');await page.getByLabel('Preço (R$)',{exact:true}).fill('49,90');
  await page.getByLabel('Cor *',{exact:true}).fill('preto');await page.getByLabel('Tecido *',{exact:true}).fill('Algodão');await page.getByLabel('Modelagem *',{exact:true}).selectOption('regular');await page.getByRole('button',{name:'Salvar',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
  let row=page.getByRole('row').filter({hasText:'Camiseta QA'});await row.getByRole('button',{name:'Variantes e imagens'}).click();await page.getByRole('button',{name:'Novo registro'}).click();
  await page.getByLabel('SKU',{exact:true}).fill('QA-API-M');await page.getByLabel('Estoque',{exact:true}).fill('5');await page.getByLabel('Tamanho *',{exact:true}).selectOption('M');await page.getByRole('button',{name:'Salvar',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('Enviar imagens',{exact:true}).setInputFiles(['public/assets/black-tee-side.webp','public/assets/black-tee-atlas.webp']);await expect(page.getByText('Imagens enviadas como rascunho. Publique para exibi-las.')).toBeVisible({timeout:30000});
  await page.getByRole('button',{name:'Publicar produto e mídia',exact:true}).click();await expect(page.getByText('Alteração salva.',{exact:true})).toBeVisible({timeout:30000});
  const shop=await context.newPage();await shop.goto('/');await expect(shop.locator('.catalog-product')).toHaveCount(1);await shop.getByRole('button',{name:'Ver Camiseta QA',exact:true}).click();await shop.getByRole('button',{name:'Simular pedido no WhatsApp'}).click();await expect(shop.getByRole('status')).toContainText('QA-API-M');await shop.keyboard.press('Escape');
  await page.getByRole('region',{name:'Variantes e estoque'}).getByRole('button',{name:'Editar',exact:true}).click();await page.getByLabel('Estoque',{exact:true}).fill('0');await page.getByRole('button',{name:'Salvar',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
  await shop.reload();await shop.getByRole('button',{name:'Ver Camiseta QA',exact:true}).click();await expect(shop.getByRole('button',{name:'Simular pedido no WhatsApp'})).toBeDisabled();await shop.keyboard.press('Escape');
  await page.getByRole('button',{name:'Voltar aos produtos'}).click();row=page.getByRole('row').filter({hasText:'Camiseta QA'});await row.getByRole('button',{name:'Arquivar',exact:true}).click();await expect(row.getByRole('cell',{name:'Arquivado',exact:true})).toBeVisible();
  await shop.reload();await expect(shop.locator('.catalog-product')).toHaveCount(0);await page.reload();await expect(page.getByRole('heading',{name:'Produtos',exact:true,level:1})).toBeVisible();
  await page.getByRole('button',{name:'Sair',exact:true}).click();await expect(page.getByRole('button',{name:'Entrar',exact:true})).toBeVisible();
});
test('sessão comum é recusada pela interface e a vitrine não herda permissões do admin',async({page})=>{
  await page.goto('/admin');await page.getByLabel('Email',{exact:true}).fill('common@example.com');await page.getByLabel('Senha',{exact:true}).fill('Only-a-fake-test-password');await page.getByRole('button',{name:'Entrar',exact:true}).click();await expect(page.getByRole('heading',{name:'Acesso restrito'})).toBeVisible();
  await page.goto('/');await expect(page.locator('.catalog-product')).toHaveCount(0);
});
