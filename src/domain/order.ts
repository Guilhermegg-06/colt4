import type { CatalogProduct,ProductVariant } from './contracts';
import type {Snapshot} from './contracts';
import {z} from 'zod';
import {reviewCart,formatCents} from './cart';
import type {CartItem} from './cart';
export const customerSchema=z.object({name:z.string().trim().min(2,'Informe seu nome.').max(150),city:z.string().trim().min(2,'Informe cidade e bairro.').max(200),delivery:z.enum(['Entrega','Retirada']),payment:z.enum(['A combinar','Pix','Crédito','Débito']),notes:z.string().trim().max(1000).default('')}).strict();
export type CartCustomer=z.infer<typeof customerSchema>;
export function buildCartOrder(items:CartItem[],snapshot:Snapshot,customer:unknown,phone:string,demo=false){
  if(!items.length)throw Error('Seu carrinho está vazio.');const person=customerSchema.parse(customer),review=reviewCart(items,snapshot);
  if(review.issues.length)throw Error(review.issues.map(i=>i.message).join('\n'));
  const lines=['Olá, CULT FOUR! Quero fazer um pedido:',''];
  review.lines.forEach((item,index)=>{
    const attributes=Object.entries(item.attributes).map(([key,value])=>`${key.replace(/_/g,' ')} ${typeof value==='boolean'?(value?'Sim':'Não'):value}`).join(', ');
    lines.push(`${index+1}. ${item.name} — ${attributes||'Padrão'} (SKU ${item.sku})`,`   Quantidade: ${item.quantity} | ${formatCents(item.unitCents)}/un. | Subtotal: ${formatCents(item.subtotalCents)}`,'');
  });
  lines.push(`Total dos produtos: ${formatCents(review.totalCents)}`,`Nome: ${person.name}`,`Cidade/Bairro: ${person.city}`,`Entrega/Retirada: ${person.delivery}`,`Pagamento: ${person.payment}`);
  if(person.notes)lines.push(`Observações: ${person.notes}`);
  lines.push('','Aguardo confirmação de disponibilidade, frete e condições de entrega pela loja.');
  const message=lines.join('\n'),digits=phone.replace(/\D/g,'');
  return{message,url:!demo&&/^\d{10,15}$/.test(digits)?`https://wa.me/${digits}?text=${encodeURIComponent(message)}`:null,...review};
}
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
