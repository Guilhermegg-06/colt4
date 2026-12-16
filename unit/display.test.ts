import {expect,it} from 'vitest';
import {demoSnapshot,demoId} from '../src/services/demo';
import {storefrontDisplaySchema,validateDisplay,deriveDisplay} from '../src/domain/display';
function fixture(){const s=demoSnapshot();s.site_content=[];s.products.forEach(p=>{p.attributes.cor='branco';p.attributes.imersivo=false;});s.product_images.forEach(i=>i.storage_path=`catalog-public/${i.product_id}/${i.id}.webp`);return s;}
function display(s=fixture()){
  const p=s.products[0],images=s.product_images.filter(i=>i.product_id===p.id);
  return {version:1 as const,rail:[{id:demoId(6,1),product_id:p.id,front_image_id:images[0].id,back_image_id:images[1].id}],looks:[{id:demoId(6,2),product_id:p.id,image_id:images[2].id}],editorial:[{id:demoId(6,3),product_id:p.id,image_id:images[2].id,position:{x:20,y:70}}]};
}
it('seleção explícita preserva ordem, slots e fotos; cor e imersivo não limitam a curadoria',()=>{
  const s=fixture(),d=display(s);d.rail.unshift({...d.rail[0],id:demoId(6,4)});
  validateDisplay(d,s);s.site_content.push({id:demoId(7,1),section_key:'storefront_display',content:d,status:'published',sort_order:0});
  const result=deriveDisplay(s,'/api');expect(result.rail.map(p=>p.slotId)).toEqual([demoId(6,4),demoId(6,1)]);expect(result.rail[0].images.front).toContain(d.rail[0].front_image_id);expect(result.editorial[0].focal?.look).toEqual({x:20,y:70});
});
it('rejeita limites, slots duplicados, fotos cruzadas, rascunhos e categorias incompatíveis na arara',()=>{
  const s=fixture(),d=display(s);
  expect(()=>storefrontDisplaySchema.parse({...d,rail:Array.from({length:11},()=>d.rail[0])})).toThrow();
  expect(()=>storefrontDisplaySchema.parse({...d,looks:[{...d.looks[0],id:d.rail[0].id}]})).toThrow();
  expect(()=>validateDisplay({...d,rail:[{...d.rail[0],front_image_id:s.product_images[3].id}]},s)).toThrow();
  s.product_images[0].storage_path=s.product_images[0].storage_path.replace('catalog-public/','catalog-drafts/');expect(()=>validateDisplay(d,s)).toThrow();
  s.product_images[0].storage_path=s.product_images[0].storage_path.replace('catalog-drafts/','catalog-public/');s.products[0].category_id=s.categories.find(c=>c.slug==='correntes')!.id;
  expect(()=>validateDisplay(d,s)).toThrow();expect(()=>validateDisplay({...d,rail:[]},s)).not.toThrow();
});
it('0/1/N, vazio deliberado e remoção pública não preenchem slots nem deixam referências quebradas',()=>{
  const s=fixture(),d=display(s);expect(deriveDisplay(s,'/api').rail).toEqual([]);
  const row={id:demoId(7,1),section_key:'storefront_display',content:d,status:'published' as const,sort_order:0};s.site_content=[row];expect(deriveDisplay(s,'/api').looks).toHaveLength(1);
  s.products[0].status='archived';expect(deriveDisplay(s,'/api').rail).toEqual([]);expect(deriveDisplay(s,'/api').editorial).toEqual([]);
  s.products[0].status='published';s.product_images=[];expect(deriveDisplay(s,'/api').looks).toEqual([]);
  row.content={version:1,rail:[],looks:[],editorial:[]};expect(deriveDisplay(s,'/api').rail).toEqual([]);
});
it('fotos demonstrativas locais só participam da demonstração explícita',()=>{
  const s=demoSnapshot(),d=display(s);s.site_content=[{id:demoId(7,1),section_key:'storefront_display',content:d,status:'published',sort_order:0}];
  expect(deriveDisplay(s,'/api').rail).toHaveLength(0);expect(deriveDisplay(s,undefined,true).rail).toHaveLength(1);
});
