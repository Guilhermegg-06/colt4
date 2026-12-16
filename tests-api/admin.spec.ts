import { test,expect } from '@playwright/test';
import type {Page} from '@playwright/test';
import { PGlite } from '@electric-sql/pglite';
import { readdir,readFile } from 'node:fs/promises';
import { handle } from '../server/api';
import {reviewDemoOrder} from '../tests/cart-helper';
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
  const shop=await context.newPage();await shop.goto('/');await expect(shop.locator('.catalog-product')).toHaveCount(1);await shop.getByRole('button',{name:'Ver Camiseta QA',exact:true}).click();await shop.getByRole('button',{name:'Adicionar ao carrinho'}).click();await reviewDemoOrder(shop);await expect(shop.getByRole('status',{name:'Prévia do pedido'})).toContainText('QA-API-M');await shop.keyboard.press('Escape');
  await page.getByRole('region',{name:'Variantes e estoque'}).getByRole('button',{name:'Editar',exact:true}).click();await page.getByLabel('Estoque',{exact:true}).fill('0');await page.getByRole('button',{name:'Salvar',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
  await shop.reload();await shop.getByRole('button',{name:'Ver Camiseta QA',exact:true}).click();await expect(shop.getByRole('button',{name:'Adicionar ao carrinho'})).toBeDisabled();await shop.keyboard.press('Escape');
  await page.getByRole('button',{name:'Voltar aos produtos'}).click();row=page.getByRole('row').filter({hasText:'Camiseta QA'});await row.getByRole('button',{name:'Arquivar',exact:true}).click();await expect(row.getByRole('cell',{name:'Arquivado',exact:true})).toBeVisible();
  await shop.reload();await expect(shop.locator('.catalog-product')).toHaveCount(0);await page.reload();await expect(page.getByRole('heading',{name:'Produtos',exact:true,level:1})).toBeVisible();
  await page.getByRole('button',{name:'Sair',exact:true}).click();await expect(page.getByRole('button',{name:'Entrar',exact:true})).toBeVisible();
});
test('sessão comum é recusada pela interface e a vitrine não herda permissões do admin',async({page})=>{
  await page.goto('/admin');await page.getByLabel('Email',{exact:true}).fill('common@example.com');await page.getByLabel('Senha',{exact:true}).fill('Only-a-fake-test-password');await page.getByRole('button',{name:'Entrar',exact:true}).click();await expect(page.getByRole('heading',{name:'Acesso restrito'})).toBeVisible();
  await page.goto('/');await expect(page.locator('.catalog-product')).toHaveCount(0);
});

async function backend(path:string,method='GET',body?:unknown){
  const response=await handle(new Request(`${origin}/api${path}`,{method,headers:{Origin:origin,Cookie:'cult_session_dev=owner',...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),env,{db,storage,fetch:upstream});
  expect(response.status).toBe(200);return response.json();
}
async function login(page:Page){await page.goto('/admin');await page.getByLabel('Email',{exact:true}).fill('admin@example.com');await page.getByLabel('Senha',{exact:true}).fill('Only-a-fake-test-password');await page.getByRole('button',{name:'Entrar',exact:true}).click();await expect(page.getByRole('heading',{name:'Visão geral'})).toBeVisible();}
async function productUi(page:Page,name:string,category:string,sku:string){
  if(await page.getByRole('button',{name:'Voltar aos produtos'}).isVisible())await page.getByRole('button',{name:'Voltar aos produtos'}).click();
  await page.getByRole('link',{name:'Produtos',exact:true}).click();await page.getByRole('button',{name:'Novo registro'}).click();await page.getByLabel('Categoria',{exact:true}).selectOption({label:category});
  await page.getByLabel('Nome',{exact:true}).fill(name);await page.getByLabel('Slug',{exact:true}).fill(sku.toLowerCase());await page.getByLabel('Preço (R$)',{exact:true}).fill(category==='Camisetas'?'49,90':'29,90');
  if(category==='Camisetas'){await page.getByLabel('Cor *',{exact:true}).fill('branco');await page.getByLabel('Tecido *',{exact:true}).fill('Algodão');await page.getByLabel('Modelagem *',{exact:true}).selectOption('regular');}
  else{await page.getByLabel('Material *',{exact:true}).fill('aço');await page.getByLabel('Comprimento (cm)',{exact:true}).fill('60');}
  await page.getByRole('button',{name:'Salvar',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('row').filter({has:page.getByRole('cell',{name,exact:true})}).getByRole('button',{name:'Variantes e imagens'}).click();await page.getByRole('button',{name:'Novo registro'}).click();
  await page.getByLabel('SKU',{exact:true}).fill(sku);await page.getByLabel('Estoque',{exact:true}).fill('5');if(category==='Camisetas')await page.getByLabel('Tamanho *',{exact:true}).selectOption('M');
  await page.getByRole('button',{name:'Salvar',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByLabel('Enviar imagens',{exact:true}).setInputFiles(['public/assets/black-tee-side.webp','public/assets/black-tee-atlas.webp','public/assets/looks-atlas.webp']);await expect(page.getByText('Imagens enviadas como rascunho. Publique para exibi-las.')).toBeVisible();
  await page.getByRole('button',{name:'Publicar produto e mídia',exact:true}).click();await expect(page.getByText('Alteração salva.',{exact:true})).toBeVisible();
}
test('lojista escolhe e substitui fotos; cliente revisa variantes, persiste e finaliza sem envio real',async({page,context})=>{
  test.setTimeout(150000);await login(page);await productUi(page,'Camiseta curada','Camisetas','CURADA-M');
  await page.getByRole('button',{name:'Novo registro'}).click();await page.getByLabel('SKU',{exact:true}).fill('CURADA-G');await page.getByLabel('Estoque',{exact:true}).fill('4');await page.getByLabel('Tamanho *',{exact:true}).selectOption('G');await page.getByRole('button',{name:'Salvar',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
  let display=page.getByRole('region',{name:'Exibição na vitrine'});
  await display.getByRole('button',{name:'Adicionar à arara',exact:true}).click();await display.getByRole('button',{name:'Adicionar aos looks',exact:true}).click();await display.getByRole('button',{name:'Foto do look: looks-atlas',exact:true}).click();await display.getByRole('button',{name:'Adicionar ao editorial',exact:true}).click();await display.getByRole('button',{name:'Foto editorial: looks-atlas',exact:true}).click();await display.getByRole('button',{name:'Salvar/publicar vitrine'}).click();await expect(display.getByRole('status')).toHaveText('Vitrine publicada.');
  await productUi(page,'Corrente curada','Correntes','CORRENTE-QA');display=page.getByRole('region',{name:'Exibição na vitrine'});
  await expect(display.getByRole('button',{name:'Adicionar à arara',exact:true})).toBeDisabled();await display.getByRole('button',{name:'Adicionar aos looks',exact:true}).click();await display.getByRole('button',{name:'Adicionar ao editorial',exact:true}).click();await display.getByRole('button',{name:'Salvar/publicar vitrine'}).click();await expect(display.getByRole('status')).toHaveText('Vitrine publicada.');
  await page.getByRole('link',{name:'Conteúdo',exact:true}).click();const full=page.getByRole('region',{name:'Vitrine',exact:true});await full.getByRole('button',{name:'Mover Looks 2 para cima'}).click();await full.getByRole('button',{name:'Mover Editorial 2 para cima'}).click();await full.getByRole('button',{name:'Salvar/publicar vitrine'}).click();await expect(full.getByRole('status')).toHaveText('Vitrine publicada.');
  const data=await backend('/admin/catalog'),tee=data.products.find((p:{slug:string})=>p.slug==='curada-m'),row=data.site_content.find((c:{section_key:string})=>c.section_key==='storefront_display'),oldFront=row.content.rail[0].front_image_id;
  await page.getByRole('link',{name:'Produtos',exact:true}).click();await page.getByRole('row').filter({has:page.getByRole('cell',{name:'Camiseta curada',exact:true})}).getByRole('button',{name:'Variantes e imagens'}).click();
  await page.getByLabel('Enviar imagens',{exact:true}).setInputFiles({name:'replacement-front.webp',mimeType:'image/webp',buffer:await readFile('public/assets/black-tee-side.webp')});await expect(page.getByText('Imagens enviadas como rascunho. Publique para exibi-las.')).toBeVisible();display=page.getByRole('region',{name:'Exibição na vitrine'});await display.getByRole('button',{name:'Frente: replacement-front',exact:true}).click();await display.getByRole('button',{name:'Salvar/publicar vitrine'}).click();await expect(display.getByRole('status')).toHaveText('Vitrine publicada.');
  const saved=await backend('/admin/catalog'),selection=saved.site_content.find((c:{section_key:string})=>c.section_key==='storefront_display').content,newFront=saved.product_images.find((i:{id:string})=>i.id===selection.rail[0].front_image_id);expect(newFront.id).not.toBe(oldFront);expect(newFront.storage_path).toMatch(/^catalog-public\//);expect(saved.product_images.find((i:{id:string})=>i.id===oldFront).storage_path).toMatch(/^catalog-public\//);
  const settings=saved.store_settings[0];await backend(`/admin/records/store_settings/${settings.id}`,'PUT',{...settings,whatsapp:'5582999522738'});
  const shop=await context.newPage(),assets:string[]=[];shop.on('request',r=>{if(/assets\/(?:black-tee|looks-atlas|editorial)/.test(r.url()))assets.push(r.url());});await shop.goto('/');await expect(shop.locator('.rail-piece')).toHaveCount(1);await expect(shop.locator('.rail-side-art')).toHaveCount(0);await expect(shop.locator('.look-sidebar h3')).toHaveText('Corrente curada');await expect(shop.locator('.editorial-caption h3')).toHaveText('CORRENTE CURADA');await expect(shop.locator('.editorial-actions>div>span')).toHaveText('01 / 02');
  await expect(shop.getByTestId('hanger-0').locator('.garment-art')).toHaveAttribute('style',new RegExp(newFront.id));expect(assets).toEqual([]);
  await shop.emulateMedia({reducedMotion:'reduce'});
  for(const width of [375,768,1440]){
    await shop.setViewportSize({width,height:900});await expect(shop.locator('.rail-piece')).toHaveCount(1);await expect(shop.locator('.look-figure')).toHaveCount(2);
    expect(await shop.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await shop.getByRole('button',{name:'Próxima imagem editorial',exact:true}).click();await expect(shop.locator('.editorial-actions>div>span')).toHaveText('02 / 02');await shop.getByRole('button',{name:'Imagem editorial anterior',exact:true}).click();
    await shop.screenshot({path:`.local/op005-real-${width}.png`,fullPage:true});
  }
  async function add(name:string,size:string|null,quantity:string){await shop.getByRole('button',{name:`Ver ${name}`,exact:true}).click();if(size)await shop.getByRole('button',{name:size,exact:true}).click();await shop.getByLabel('Quantidade',{exact:true}).fill(quantity);await expect(shop.locator('a[href*="wa.me/"][href*="text="]')).toHaveCount(0);await shop.getByRole('button',{name:'Adicionar ao carrinho',exact:true}).click();}
  await add('Camiseta curada','M','1');await shop.getByRole('button',{name:'Continuar comprando',exact:true}).click();await add('Camiseta curada','G','2');await shop.getByRole('button',{name:'Continuar comprando',exact:true}).click();await add('Corrente curada',null,'1');await expect(shop.locator('.cart-item')).toHaveCount(3);
  await shop.reload();await shop.getByRole('button',{name:'Abrir carrinho, 4 unidades'}).click();await expect(shop.locator('.cart-item')).toHaveCount(3);await shop.getByRole('button',{name:'Aumentar CURADA-M'}).click();await shop.getByRole('button',{name:'Diminuir CURADA-M'}).click();
  const second=await context.newPage();await second.goto('/');await expect(second.getByRole('button',{name:'Abrir carrinho, 4 unidades'})).toBeVisible();
  await shop.getByRole('button',{name:'Finalizar compra',exact:true}).click();await shop.getByLabel('Nome',{exact:true}).fill('Cliente QA');await shop.getByLabel('Cidade/Bairro',{exact:true}).fill('Maceió / Centro');await shop.getByLabel('Entrega/Retirada',{exact:true}).selectOption('Retirada');await shop.getByLabel('Forma de pagamento',{exact:true}).selectOption('Pix');await shop.getByRole('button',{name:'Validar pedido',exact:true}).click();const link=shop.getByRole('link',{name:'Comprar pelo WhatsApp',exact:true});await expect(link).toBeVisible();
  const href=await link.getAttribute('href');expect(new URL(href!).pathname).toBe('/5582999522738');const message=new URL(href!).searchParams.get('text')!;for(const part of ['CURADA-M','CURADA-G','CORRENTE-QA','Cliente QA','179,60','tamanho G'])expect(message).toContain(part);
  expect(await shop.evaluate(()=>localStorage.getItem('cult_four_cart_v1'))).not.toContain('Cliente QA');await context.route('https://wa.me/**',route=>route.fulfill({contentType:'text/html',body:'Pedido interceptado para QA'}));const popupPromise=context.waitForEvent('page');await link.click();const popup=await popupPromise;await expect(popup.getByText('Pedido interceptado para QA')).toBeVisible();await popup.close();await expect(shop.locator('.cart-item')).toHaveCount(3);
  await shop.getByRole('button',{name:'Limpar carrinho',exact:true}).click();await shop.getByRole('button',{name:'Cancelar limpeza'}).click();await expect(shop.locator('.cart-item')).toHaveCount(3);await shop.getByRole('button',{name:'Limpar carrinho',exact:true}).click();await shop.getByRole('button',{name:'Confirmar limpeza'}).click();await expect(shop.getByText('Seu carrinho está vazio.')).toBeVisible();await expect(second.getByRole('button',{name:'Abrir carrinho, 0 unidades'})).toBeVisible();
  await backend(`/admin/products/${tee.id}/status`,'POST',{status:'archived'});await shop.keyboard.press('Escape');await shop.reload();await expect(shop.locator('.rail-piece')).toHaveCount(0);await expect(shop.getByRole('button',{name:'Ver Camiseta curada',exact:true})).toHaveCount(0);
  await expect(shop.getByRole('button',{name:'Próximo look',exact:true})).toBeDisabled();await expect(shop.getByRole('button',{name:'Próxima imagem editorial',exact:true})).toBeDisabled();
  await page.getByRole('link',{name:'Conteúdo',exact:true}).click();await expect(full).toBeVisible();await expect(full.locator('.curation-slot')).toHaveCount(5);
  for(const name of ['Retirar da arara','Retirar dos looks','Retirar do editorial']){
    const buttons=full.getByRole('button',{name,exact:true});let count=await buttons.count();
    while(count){await buttons.first().click();await expect(buttons).toHaveCount(--count);}
  }
  await full.getByRole('button',{name:'Salvar/publicar vitrine'}).click();await expect(full.getByRole('status')).toHaveText('Vitrine publicada.');
  await shop.reload();await expect(shop.locator('#provador,#editorial')).toHaveCount(0);await expect(shop.locator('.catalog-product')).toHaveCount(1);await expect(shop.locator('nav a[href="#provador"],nav a[href="#editorial"]')).toHaveCount(0);await shop.screenshot({path:'.local/op005-curated-empty.png',fullPage:true});await second.close();
});

test('finalização bloqueia preço, estoque, arquivamento e falha de rede sem apagar os itens',async({page,context})=>{
  test.setTimeout(90000);await login(page);await productUi(page,'Camiseta revisão','Camisetas','REVISAO-M');const data=await backend('/admin/catalog'),product=data.products.find((p:{slug:string})=>p.slug==='revisao-m');
  const shop=await context.newPage();await shop.goto('/');await shop.getByRole('button',{name:'Ver Camiseta revisão',exact:true}).click();await shop.getByRole('button',{name:'M',exact:true}).click();await shop.getByRole('button',{name:'Adicionar ao carrinho',exact:true}).click();await shop.getByRole('button',{name:'Finalizar compra'}).click();await shop.getByLabel('Nome',{exact:true}).fill('Cliente alteração');await shop.getByLabel('Cidade/Bairro',{exact:true}).fill('Maceió');
  await backend(`/admin/records/products/${product.id}`,'PUT',{...product,price_cents:5990,status:'published'});await shop.getByRole('button',{name:'Validar pedido',exact:true}).click();await expect(shop.getByText(/preço alterado de/).first()).toBeVisible();await expect(shop.getByRole('link',{name:'Comprar pelo WhatsApp'})).toHaveCount(0);await shop.getByRole('button',{name:'Confirmar preços atualizados'}).click();
  const updated=await backend('/admin/catalog'),variant=updated.product_variants.find((v:{sku:string})=>v.sku==='REVISAO-M');await backend(`/admin/records/product_variants/${variant.id}`,'PUT',{...variant,stock_quantity:0});await shop.getByRole('button',{name:'Validar pedido',exact:true}).click();await expect(shop.getByText(/estoque disponível 0/).first()).toBeVisible();await expect(shop.locator('.cart-item')).toHaveCount(1);
  await backend(`/admin/products/${product.id}/status`,'POST',{status:'archived'});await shop.getByRole('button',{name:'Validar pedido',exact:true}).click();await expect(shop.getByText(/produto ou variante indisponível/).first()).toBeVisible();await expect(shop.locator('.cart-item')).toHaveCount(1);
  await context.route('**/api/catalog',route=>route.abort('failed'));await shop.getByRole('button',{name:'Validar pedido',exact:true}).click();await expect(shop.getByRole('link',{name:'Comprar pelo WhatsApp'})).toHaveCount(0);await expect(shop.locator('.cart-item')).toHaveCount(1);await expect(shop.locator('.cart-notice').last()).toBeVisible();await context.unroute('**/api/catalog');
  await shop.getByRole('button',{name:'Remover REVISAO-M'}).click();await expect(shop.getByText('Seu carrinho está vazio.')).toBeVisible();
});
