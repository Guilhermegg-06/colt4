import type { CatalogProduct,Snapshot } from './contracts';
import type { Product } from '../data';
export function imageUrl(path:string,baseUrl?:string){if(path.startsWith('local/'))return `/assets/${path.slice(6)}`;if(path.startsWith('catalog-public/')&&baseUrl)return baseUrl==='/api'?`/api/media/${path}`:`${baseUrl}/storage/v1/object/public/${path}`;return '';}
export function toDisplayProduct(p:CatalogProduct,s:Snapshot,baseUrl?:string):Product{
  const images=s.product_images.filter(i=>i.product_id===p.id&&!i.variant_id).sort((a,b)=>a.sort_order-b.sort_order);
  const variants=s.product_variants.filter(v=>v.product_id===p.id&&v.active);
  const silhouette=['regular','oversized','cropped'].includes(String(p.attributes.modelagem))?p.attributes.modelagem as Product['silhouette']:'regular';
  const local=images[0]?.storage_path.startsWith('local/');
  const url=(n:number)=>imageUrl((images[n]??images[0])?.storage_path??'',baseUrl);
  const price=p.promotional_price_cents??p.price_cents;
  return{id:p.id,name:p.name,price:price/100,description:p.description,availability:variants.some(v=>v.stock_quantity>0)?'Disponível':'Indisponível',fit:String(p.attributes.modelagem??''),sizes:variants.map(v=>String(v.attributes.tamanho??v.attributes.numeracao??v.sku)),silhouette,images:{front:url(0),back:url(1),look:url(2),lookPosition:local?({regular:'0%',oversized:'50%',cropped:'100%'}[silhouette]):'50%'},imageMode:local?'atlas':'photo',categoryId:p.category_id,record:p,variants,attributes:p.attributes};
}
export function immersiveProducts(s:Snapshot,baseUrl?:string){
  const category=s.categories.find(c=>c.slug==='camisetas'&&c.active);
  return s.products.filter(p=>p.category_id===category?.id&&p.status==='published'&&p.attributes.imersivo===true&&String(p.attributes.cor).toLowerCase()==='preto'&&['regular','oversized','cropped'].includes(String(p.attributes.modelagem))&&s.product_images.filter(i=>i.product_id===p.id&&!i.variant_id).length>=3).map(p=>toDisplayProduct(p,s,baseUrl));
}
