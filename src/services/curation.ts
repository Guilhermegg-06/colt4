import type {CatalogRepository} from './catalog';
import {slotImageIds,validateDisplay,storefrontDisplaySchema} from '../domain/display';
export async function saveDisplay(repository:Pick<CatalogRepository,'snapshot'|'setStatus'|'save'>,input:unknown){
  const display=storefrontDisplaySchema.parse(input);
  let snapshot=await repository.snapshot();
  for(const productId of new Set([...display.rail,...display.looks,...display.editorial].map(slot=>slot.product_id))){
    const product=snapshot.products.find(p=>p.id===productId);
    if(product?.status!=='published')throw Error('Publique o produto antes de incluí-lo na vitrine.');
    const chosen=[...display.rail,...display.looks,...display.editorial].filter(slot=>slot.product_id===productId).flatMap(slotImageIds);
    if(snapshot.product_images.some(i=>chosen.includes(i.id)&&i.product_id===productId&&i.storage_path.startsWith('catalog-drafts/')))await repository.setStatus(productId,'published');
  }
  snapshot=await repository.snapshot();
  const content=validateDisplay(display,snapshot);
  const row=snapshot.site_content.find(c=>c.section_key==='storefront_display');
  await repository.save('site_content',{section_key:'storefront_display',content,status:'published',sort_order:row?.sort_order??0},row?.id);
}
