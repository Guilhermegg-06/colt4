import { expect, test } from '@playwright/test';
import { products, looks, railProducts } from '../src/data';
import { purchaseLink } from '../src/config';
import {reviewDemoOrder} from './cart-helper';

test('catálogo limitado e WhatsApp codificado com modo demo seguro',()=>{
  expect(products).toHaveLength(3);
  expect(new Set(products.map(p=>p.id)).size).toBe(3);
  expect(railProducts).toHaveLength(10);
  expect(looks).toHaveLength(8);
  expect([...railProducts,...looks.map(l=>l.product)].every(p=>products.includes(p))).toBe(true);
  expect(purchaseLink('Camiseta Regular','M','R$ 129,00')).toBeNull();
  expect(purchaseLink('Camiseta Regular','M','R$ 129,00','123')).toBeNull();
  const link=purchaseLink('Camiseta Regular','G','R$ 129,00','5511999999999')!;
  expect(new URL(link).searchParams.get('text')).toContain('tamanho G');
  expect(link).toContain('%24');
  expect(new URL(link).pathname).toBe('/5511999999999');
});

for(const width of [375,768,1440])test(`experiência real em ${width}px`,async({browser})=>{
  const context=await browser.newContext({viewport:{width,height:950},hasTouch:width===375,isMobile:width===375});
  const page=await context.newPage();
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  const badResponses:string[]=[];page.on('response',response=>{if(response.status()>=400)badResponses.push(response.url());});
  await page.goto('/');
  await expect(page.getByRole('heading',{level:1})).toBeVisible();
  await page.evaluate(()=>document.fonts.ready);
  await expect(page.getByTestId('hanger-1')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.screenshot({path:`.local/mvp-${width}-hero.png`});
  // Touch uses the same hanger controls; desktop opens with keyboard as well.
  const hanger=page.getByTestId(width===375?'hanger-2':'hanger-4');
  if(width===375)await hanger.tap();else{await hanger.focus();await page.keyboard.press('Enter');}
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button',{name:'Ver costas',exact:true}).click();
  await expect(page.getByRole('button',{name:'Ver frente',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'G',exact:true}).click();
  await page.screenshot({path:`.local/mvp-${width}-product.png`});
  await page.getByRole('button',{name:'Adicionar ao carrinho',exact:true}).click();await reviewDemoOrder(page);
  await expect(page.getByRole('status',{name:'Prévia do pedido'})).toContainText('tamanho G');
  expect(context.pages()).toHaveLength(1);
  await page.screenshot({path:`.local/mvp-${width}-cart.png`});
  await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('#provador').scrollIntoViewIfNeeded();
  await page.getByRole('button',{name:'Look 3: Curto',exact:true}).click();
  await expect(page.locator('.look-sidebar h3')).toHaveText('Camiseta Cropped');
  await page.getByRole('button',{name:'Próximo look',exact:true}).click();
  await expect(page.locator('.look-sidebar h3')).toHaveText('Camiseta Oversized');
  await page.screenshot({path:`.local/mvp-${width}-looks.png`});
  await page.locator('#editorial').scrollIntoViewIfNeeded();
  const frame=page.locator('.glass-frame');await frame.scrollIntoViewIfNeeded();
  const bounds=(await frame.boundingBox())!;await page.mouse.move(bounds.x+bounds.width*.5,bounds.y+bounds.height*.45);
  await expect(page.locator('.glass-lens')).toHaveClass(/visible/);
  await page.getByRole('button',{name:'Próxima imagem editorial',exact:true}).click();
  await expect(page.locator('.editorial-caption h3')).toHaveText('OVERSIZED');
  await page.screenshot({path:`.local/mvp-${width}-lens.png`});
  await page.locator('#colecao').scrollIntoViewIfNeeded();
  await expect(page.locator('.catalog-product')).toHaveCount(3);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.screenshot({path:`.local/mvp-${width}-catalog.png`,fullPage:true});
  if(width===375){await page.getByRole('button',{name:'Abrir navegação'}).tap();await page.getByRole('link',{name:'Looks',exact:true}).tap();await expect(page.getByRole('button',{name:'Abrir navegação'})).toHaveAttribute('aria-expanded','false');}
  expect(errors).toEqual([]);expect(badResponses).toEqual([]);
  await context.close();
});

test('hover abre a peça, desloca vizinhas e arraste move o cabide',async({page})=>{
  await page.setViewportSize({width:1440,height:950});await page.goto('/');
  const hanger=page.getByTestId('hanger-6');await hanger.hover({position:{x:40,y:120}});
  await expect.poll(async()=>hanger.locator('.hanging-plane').evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).m11)).toBeGreaterThan(.98);
  const sibling=page.getByTestId('hanger-5');
  expect(await sibling.evaluate(el=>Math.abs(new DOMMatrix(getComputedStyle(el).transform).m41))).toBeGreaterThan(10);
  const position=page.locator('.rail-position').nth(6);
  const before=await position.evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).m41);
  const box=(await hanger.boundingBox())!;
  await page.mouse.move(box.x+40,box.y+100);await page.mouse.down();await page.mouse.move(box.x+130,box.y+105,{steps:12});await page.mouse.up();
  await expect.poll(()=>position.evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).m41)).toBeGreaterThan(before+35);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('movimento reduzido mantém navegação e frente/costas acessíveis',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');
  await expect(page.getByRole('button',{name:/Reproduzir looks|Pausar looks/})).toHaveCount(0);
  await page.getByTestId('hanger-4').focus();await page.keyboard.press('Enter');
  await page.getByRole('button',{name:'Ver costas',exact:true}).click();
  await expect(page.getByRole('button',{name:'Ver frente',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto');
});

test('gestos touch arrastam o cabide e trocam look sem abrir produto',async({browser})=>{
  const context=await browser.newContext({viewport:{width:375,height:950},hasTouch:true,isMobile:true});
  const page=await context.newPage();await page.goto('/');
  const cdp=await context.newCDPSession(page);
  async function swipe(x:number,y:number,dx:number){
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let i=1;i<=10;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/10,y}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  const hanger=page.getByTestId('hanger-2');const b=(await hanger.boundingBox())!;
  await swipe(b.x+b.width/2,b.y+100,55);
  await expect.poll(()=>page.locator('.rail-position').nth(2).evaluate(e=>new DOMMatrix(getComputedStyle(e).transform).m41)).toBeGreaterThan(35);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('#provador').scrollIntoViewIfNeeded();const stage=(await page.locator('.look-stage').boundingBox())!;
  await swipe(230,stage.y+150,-85);
  await expect(page.locator('.look-sidebar h3')).toHaveText('Camiseta Oversized');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await context.close();
});
