import {z} from 'zod';
import type {Snapshot,CatalogProduct,ProductVariant} from './contracts';
export const CART_KEY='cult_four_cart_v1';
const attributes=z.record(z.string(),z.union([z.string(),z.number().finite(),z.boolean()]));
const itemSchema=z.object({productId:z.uuid(),variantId:z.uuid(),sku:z.string().min(1).max(100),name:z.string().min(1).max(200),attributes,quantity:z.number().int().min(1).max(999),unitCents:z.number().int().min(0).max(2147483647),imagePath:z.string().max(500).default('')});
const persisted=z.object({version:z.literal(1),items:z.array(itemSchema).max(100)}).strict();
export type CartItem=z.infer<typeof itemSchema>;
export type CartIssue={variantId:string;kind:'price'|'stock'|'unavailable';message:string};
export type CartLine=CartItem&{subtotalCents:number;unavailable:boolean};
export function unitPrice(p:CatalogProduct,v:ProductVariant){return v.price_cents??p.promotional_price_cents??p.price_cents;}
export const formatCents=(n:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(n/100);
function find(s:Snapshot,productId:string,variantId:string){
  const p=s.products.find(p=>p.id===productId&&p.status==='published'&&s.categories.some(c=>c.id===p.category_id&&c.active));
  const v=s.product_variants.find(v=>v.id===variantId&&v.product_id===productId&&v.active);
  return p&&v?{p,v}:null;
}
function describe(s:Snapshot,p:CatalogProduct,v:ProductVariant){
  const image=s.product_images.filter(i=>i.product_id===p.id&&(i.variant_id===v.id||!i.variant_id)&&!i.storage_path.startsWith('catalog-drafts/')).sort((a,b)=>Number(b.variant_id===v.id)-Number(a.variant_id===v.id)||a.sort_order-b.sort_order)[0];
  return{productId:p.id,variantId:v.id,sku:v.sku,name:p.name,attributes:Object.fromEntries(Object.entries({...p.attributes,...v.attributes}).filter(([key])=>key!=='imersivo')),unitCents:unitPrice(p,v),imagePath:image?.storage_path??''};
}
function quantity(value:number,available:number){if(!Number.isSafeInteger(value)||value<1||value>999||value>available)throw Error('Quantidade fora do estoque disponível.');}
export function addCartItem(items:CartItem[],s:Snapshot,productId:string,variantId:string,amount:number):CartItem[]{
  const found=find(s,productId,variantId);if(!found)throw Error('Produto ou variante indisponível.');
  const matching=items.filter(i=>i.variantId===variantId),old=matching[0],total=matching.reduce((n,i)=>n+i.quantity,0)+amount;
  if(matching.some(i=>i.productId!==productId))throw Error('O carrinho contém uma variante inválida.');
  quantity(amount,found.v.stock_quantity);quantity(total,found.v.stock_quantity);
  if(matching.some(i=>i.unitCents!==unitPrice(found.p,found.v)))throw Error('O preço mudou. Revise o carrinho antes de adicionar mais unidades.');
  if(!old&&items.length>=100)throw Error('O carrinho atingiu o limite de itens.');
  const item=itemSchema.parse({...describe(s,found.p,found.v),quantity:total});
  return old?items.flatMap(i=>i.variantId===variantId?(i===old?[item]:[]):[i]):[...items,item];
}
export function updateCartQuantity(items:CartItem[],s:Snapshot,variantId:string,amount:number){
  const old=items.find(i=>i.variantId===variantId);if(!old)return items;
  if(items.some(i=>i.variantId===variantId&&i.productId!==old.productId))throw Error('O carrinho contém uma variante inválida.');
  const found=find(s,old.productId,variantId);if(!found)throw Error('Produto ou variante indisponível. Remova o item ou aguarde a loja.');quantity(amount,found.v.stock_quantity);
  return items.flatMap(i=>i.variantId===variantId?(i===old?[{...i,quantity:amount}]:[]):[i]);
}
export const removeCartItem=(items:CartItem[],variantId:string)=>items.filter(i=>i.variantId!==variantId);
export function serializeCart(items:CartItem[]){return JSON.stringify({version:1,items:items.map(item=>itemSchema.parse(item))});}
export function parseCart(raw:string|null):CartItem[]{
  if(!raw)return[];try{
    const data=persisted.parse(JSON.parse(raw)),merged:CartItem[]=[];
    for(const item of data.items){const old=merged.find(i=>i.variantId===item.variantId);if(old){if(old.productId!==item.productId||old.sku!==item.sku||old.unitCents!==item.unitCents||old.quantity+item.quantity>999)return[];old.quantity+=item.quantity;}else merged.push(item);}return merged;
  }catch{return[];}
}
export function cartTotals(items:Pick<CartItem,'quantity'|'unitCents'>[]){
  if(items.some(i=>!Number.isSafeInteger(i.unitCents)||i.unitCents<0||!Number.isSafeInteger(i.quantity)||i.quantity<1))throw Error('Preço ou quantidade inválidos.');
  const units=items.reduce((n,i)=>n+i.quantity,0),totalCents=items.reduce((n,i)=>n+i.unitCents*i.quantity,0);
  if(!Number.isSafeInteger(totalCents)||!Number.isSafeInteger(units))throw Error('Total inválido.');return{units,subtotalCents:totalCents,totalCents};
}
export function reviewCart(items:CartItem[],s:Snapshot){
  const issues:CartIssue[]=[],aggregated=new Map<string,number>();for(const item of items)aggregated.set(item.variantId,(aggregated.get(item.variantId)??0)+item.quantity);
  const lines:CartLine[]=items.map(item=>{
    const found=find(s,item.productId,item.variantId);
    if(!found){issues.push({variantId:item.variantId,kind:'unavailable',message:`${item.name}: produto ou variante indisponível. Remova o item para continuar.`});return{...item,subtotalCents:item.unitCents*item.quantity,unavailable:true};}
    const actual=describe(s,found.p,found.v);
    if(actual.unitCents!==item.unitCents)issues.push({variantId:item.variantId,kind:'price',message:`${actual.name}: preço alterado de ${formatCents(item.unitCents)} para ${formatCents(actual.unitCents)}. Confirme a revisão dos preços.`});
    if((aggregated.get(item.variantId)??0)>found.v.stock_quantity||!Number.isSafeInteger(item.quantity)||item.quantity<1)issues.push({variantId:item.variantId,kind:'stock',message:`${actual.name}: estoque disponível ${found.v.stock_quantity}. Ajuste a quantidade ou remova o item.`});
    return{...actual,quantity:item.quantity,subtotalCents:actual.unitCents*item.quantity,unavailable:false};
  });return{lines,issues,...cartTotals(lines)};
}
export function acceptCartPrices(items:CartItem[],s:Snapshot){return items.map(item=>{const found=find(s,item.productId,item.variantId);return found?{...describe(s,found.p,found.v),quantity:item.quantity}:item;});}
