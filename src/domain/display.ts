import {z} from 'zod';
import type {Snapshot,ProductImage} from './contracts';
import {imageUrl,toDisplayProduct} from './presentation';
const point=z.object({x:z.number().min(0).max(100).default(50),y:z.number().min(0).max(100).default(50)}).strict().default({x:50,y:50});
const base=z.object({id:z.uuid(),product_id:z.uuid()});
const rail=base.extend({front_image_id:z.uuid(),back_image_id:z.uuid(),front_position:point,back_position:point}).strict().refine(s=>s.front_image_id!==s.back_image_id,'Escolha fotos distintas para frente e costas.');
const photo=base.extend({image_id:z.uuid(),position:point,label:z.string().trim().max(80).default('')}).strict();
export const storefrontDisplaySchema=z.object({version:z.literal(1).default(1),rail:z.array(rail).max(10),looks:z.array(photo).max(8),editorial:z.array(photo).max(8)}).strict().refine(d=>{const ids=[...d.rail,...d.looks,...d.editorial].map(s=>s.id);return new Set(ids).size===ids.length;},'Cada posição deve ter uma identificação única.');
export type StorefrontDisplay=z.infer<typeof storefrontDisplaySchema>;
export type DisplaySection='rail'|'looks'|'editorial';
export type DisplaySlot=StorefrontDisplay[DisplaySection][number];
export const emptyDisplay=():StorefrontDisplay=>({version:1,rail:[],looks:[],editorial:[]});
export const sectionLabels={rail:'Arara',looks:'Looks',editorial:'Editorial'} as const;
export const displayLimits={rail:10,looks:8,editorial:8} as const;
export const railCategory=(slug:string)=>['camisetas','polos','casacos'].includes(slug);
export function slotImageIds(slot:DisplaySlot){return 'front_image_id' in slot?[slot.front_image_id,slot.back_image_id]:[slot.image_id];}
function checkSlot(slot:DisplaySlot,section:DisplaySection,s:Snapshot,allowLocal=false){
  const product=s.products.find(p=>p.id===slot.product_id),category=s.categories.find(c=>c.id===product?.category_id&&c.active);
  if(!product||product.status!=='published'||!category)throw Error('Publique o produto em uma categoria ativa antes de incluí-lo na vitrine.');
  if(section==='rail'&&!railCategory(category.slug))throw Error('A arara aceita camisetas, polos e casacos compatíveis com o cabide.');
  for(const id of slotImageIds(slot)){
    const image=s.product_images.find(i=>i.id===id);
    if(!image||image.product_id!==product.id)throw Error('Escolha fotos pertencentes ao produto desta posição.');
    if(image.variant_id&&!s.product_variants.some(v=>v.id===image.variant_id&&v.product_id===product.id&&v.active))throw Error('A foto pertence a uma variante desativada.');
    if(!/^catalog-public\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.webp$/.test(image.storage_path)&&!(allowLocal&&image.storage_path.startsWith('local/')))throw Error('Publique as fotos selecionadas antes de salvar a vitrine.');
  }
}
export function validateDisplay(input:unknown,s:Snapshot,allowLocal=false):StorefrontDisplay{
  const d=storefrontDisplaySchema.parse(input);for(const section of ['rail','looks','editorial'] as const)for(const slot of d[section])checkSlot(slot,section,s,allowLocal);return d;
}
export function pruneDisplay(input:unknown,s:Snapshot,allowLocal=false):StorefrontDisplay{
  const parsed=storefrontDisplaySchema.safeParse(input);if(!parsed.success)return emptyDisplay();const result=parsed.data;
  for(const section of ['rail','looks','editorial'] as const){const valid=result[section].filter(slot=>{try{checkSlot(slot,section,s,allowLocal);return true;}catch{return false;}});Object.assign(result,{[section]:valid});}return result;
}
export function readDisplay(s:Snapshot){return storefrontDisplaySchema.safeParse(s.site_content.find(c=>c.section_key==='storefront_display')?.content).data??emptyDisplay();}
export function deriveDisplay(s:Snapshot,baseUrl?:string,allowLocal=false){
  const row=s.site_content.find(c=>c.section_key==='storefront_display'&&c.status==='published');
  const d=pruneDisplay(row?.content,s,allowLocal);
  const url=(id:string)=>imageUrl(s.product_images.find(i=>i.id===id)!.storage_path,baseUrl,allowLocal);
  const product=(slot:DisplaySlot)=>({...toDisplayProduct(s.products.find(p=>p.id===slot.product_id)!,s,baseUrl,allowLocal),slotId:slot.id});
  return{
    rail:d.rail.map(slot=>{const p=product(slot);return{...p,images:{...p.images,front:url(slot.front_image_id),back:url(slot.back_image_id)},focal:{front:slot.front_position,back:slot.back_position}};}),
    looks:d.looks.map(slot=>{const p=product(slot);return{id:slot.id,label:slot.label||p.name,product:{...p,images:{...p.images,look:url(slot.image_id)},focal:{look:slot.position}}};}),
    editorial:d.editorial.map(slot=>{const p=product(slot);return{...p,images:{...p.images,look:url(slot.image_id)},focal:{look:slot.position}};}),
  };
}
export function referencedImages(d:unknown){const parsed=storefrontDisplaySchema.safeParse(d);return parsed.success?new Set([...parsed.data.rail,...parsed.data.looks,...parsed.data.editorial].flatMap(slotImageIds)):new Set<string>();}
export function selectableImage(image:ProductImage,s:Snapshot){return !image.variant_id||s.product_variants.some(v=>v.id===image.variant_id&&v.active);}
