import {expect,it} from 'vitest';
import {demoSnapshot} from '../src/services/demo';
import {CART_KEY,addCartItem,updateCartQuantity,removeCartItem,parseCart,serializeCart,reviewCart,acceptCartPrices,cartTotals} from '../src/domain/cart';
import {buildCartOrder} from '../src/domain/order';
it('agrupa apenas a mesma variante e valida estoque agregado',()=>{
  const s=demoSnapshot(),p=s.products[0],v=s.product_variants[0],other=s.product_variants[1];v.stock_quantity=3;
  let items=addCartItem([],s,p.id,v.id,2);items=addCartItem(items,s,p.id,v.id,1);expect(items[0].quantity).toBe(3);
  expect(()=>addCartItem(items,s,p.id,v.id,1)).toThrow();items=addCartItem(items,s,p.id,other.id,1);expect(items).toHaveLength(2);
  expect(()=>updateCartQuantity(items,s,v.id,4)).toThrow();items=updateCartQuantity(items,s,v.id,1);expect(cartTotals(items).units).toBe(2);expect(removeCartItem(items,v.id)).toHaveLength(1);
});
it('preços são centavos inteiros com precedência variante > promoção > base',()=>{
  const s=demoSnapshot(),p=s.products[0],v=s.product_variants[0];p.price_cents=10000;p.promotional_price_cents=8990;v.price_cents=7999;
  const items=addCartItem([],s,p.id,v.id,3);expect(items[0].unitCents).toBe(7999);expect(cartTotals(items).totalCents).toBe(23997);
  v.price_cents=null;expect(addCartItem([],s,p.id,v.id,1)[0].unitCents).toBe(8990);p.promotional_price_cents=null;expect(addCartItem([],s,p.id,v.id,1)[0].unitCents).toBe(10000);
});
it('persistência versionada suporta corrupção e não inclui dados do cliente',()=>{
  expect(CART_KEY).toBe('cult_four_cart_v1');for(const value of [null,'bad','{}','{"version":2,"items":[]}'])expect(parseCart(value)).toEqual([]);
  const s=demoSnapshot(),items=addCartItem([],s,s.products[0].id,s.product_variants[0].id,2),raw=serializeCart(items);
  expect(parseCart(raw)).toEqual(items);expect(parseCart(raw.replace('"quantity":2','"quantity":-1'))).toEqual([]);
  expect(serializeCart(items.map(i=>({...i,customer:{name:'Não persistir'}})))).not.toContain('Não persistir');
  expect(parseCart(JSON.stringify({version:1,items:[items[0],items[0]]}))[0].quantity).toBe(4);
});
it('preço, estoque, variante desativada e produto arquivado exigem revisão sem apagar o item',()=>{
  const s=demoSnapshot(),p=s.products[0],v=s.product_variants[0],items=addCartItem([],s,p.id,v.id,2);
  p.price_cents+=100;expect(reviewCart(items,s).issues.some(i=>i.kind==='price')).toBe(true);
  expect(reviewCart(acceptCartPrices(items,s),s).issues).toEqual([]);v.stock_quantity=1;expect(reviewCart(items,s).issues.some(i=>i.kind==='stock')).toBe(true);
  v.active=false;expect(reviewCart(items,s).lines).toHaveLength(1);expect(reviewCart(items,s).issues.some(i=>i.kind==='unavailable')).toBe(true);
  p.status='archived';expect(reviewCart(items,s).lines).toHaveLength(1);expect(()=>buildCartOrder(items,s,{name:'Ana',city:'Maceió / Centro',delivery:'Retirada',payment:'Pix',notes:''},'5582999522738')).toThrow();
});
it('mensagem contém pedido completo, atributos e dados mínimos; codifica exatamente uma vez',()=>{
  const s=demoSnapshot(),p=s.products[0],v=s.product_variants[0];p.name='Camiseta & algodão';p.price_cents=8990;
  const items=addCartItem([],s,p.id,v.id,2),customer={name:'Ana Ç',city:'Maceió / Centro',delivery:'Retirada' as const,payment:'Pix' as const,notes:'Sem estampa & sem frete combinado'};
  const order=buildCartOrder(items,s,customer,'5582999522738');expect(new URL(order.url!).pathname).toBe('/5582999522738');expect(new URL(order.url!).searchParams.get('text')).toBe(order.message);
  for(const part of [p.name,v.sku,'tamanho P','cor preto','Quantidade: 2','179,80','Nome: Ana Ç','Cidade/Bairro: Maceió / Centro','Retirada','Pix',customer.notes])expect(order.message).toContain(part);
  expect(()=>buildCartOrder(items,s,{...customer,name:''},'5582999522738')).toThrow();expect(buildCartOrder(items,s,customer,'').url).toBeNull();expect(buildCartOrder(items,s,customer,'5582999522738',true).url).toBeNull();
});
