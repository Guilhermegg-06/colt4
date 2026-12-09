import type { CatalogProduct,ProductVariant } from './contracts';
export function buildOrder(product:CatalogProduct,variant:ProductVariant,quantity:number,phone:string){
  if(product.status!=='published'||!variant.active||variant.product_id!==product.id)throw new Error('Produto ou variante indisponível');
  if(!Number.isSafeInteger(quantity)||quantity<1||quantity>variant.stock_quantity)throw new Error('Quantidade fora do estoque disponível');
  const unitCents=variant.price_cents??product.promotional_price_cents??product.price_cents;
  const totalCents=unitCents*quantity;
  const money=(value:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(value/100);
  const attributes=Object.entries(variant.attributes).map(([k,v])=>`${k} ${v}`).join(', ');
  const message=`Olá, CULT FOUR! Tenho interesse em ${product.name}. Variante: ${attributes||'Padrão'} (SKU ${variant.sku}). Quantidade: ${quantity}. Preço unitário: ${money(unitCents)}. Total: ${money(totalCents)}. Gostaria de confirmar a disponibilidade.`;
  const digits=phone.replace(/\D/g,'');
  return{message,unitCents,totalCents,url:/^\d{10,15}$/.test(digits)?`https://wa.me/${digits}?text=${encodeURIComponent(message)}`:null};
}
