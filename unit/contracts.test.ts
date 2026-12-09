import { describe, expect, it } from 'vitest';
import { categorySchema, attributeSchema, productSchema, variantSchema, imageSchema, settingsSchema, contentSchema, validateAttributes, assertSameProduct, assertAcyclic, canManage } from '../src/domain/contracts';
const id='10000000-0000-4000-8000-000000000001';
describe('contratos multicategoria',()=>{
  it('preços são centavos inteiros, promoção e estoque válidos',()=>{
    expect(productSchema.parse({category_id:id,name:'Camiseta',slug:'camiseta',price_cents:12900}).status).toBe('draft');
    for(const price_cents of [-1,12.3])expect(()=>productSchema.parse({category_id:id,name:'X',slug:'x',price_cents})).toThrow();
    expect(()=>productSchema.parse({category_id:id,name:'X',slug:'x',price_cents:100,promotional_price_cents:101})).toThrow();
    expect(()=>variantSchema.parse({product_id:id,sku:'CF-M',stock_quantity:-1})).toThrow();
  });
  it('atributos respeitam tipo, opções, obrigatoriedade, escopo e chaves declaradas',()=>{
    const definitions=[attributeSchema.parse({category_id:id,key:'tamanho',label:'Tamanho',type:'select',scope:'variant',required:true,options:['P','M']}),attributeSchema.parse({category_id:id,key:'diametro',label:'Diâmetro',type:'number',scope:'product'})];
    expect(()=>validateAttributes(definitions,{tamanho:'M'},'variant')).not.toThrow();
    for(const attrs of [{},{tamanho:'XXL'},{tamanho:'P',diametro:2},{tamanho:2}] as Record<string,string|number|boolean>[])expect(()=>validateAttributes(definitions,attrs,'variant')).toThrow();
    expect(()=>validateAttributes(definitions,{diametro:'20'},'product')).toThrow();
    expect(()=>validateAttributes(definitions,{diametro:20},'product')).not.toThrow();
  });
  it('hierarquia não aceita ciclos e imagem não cruza produtos',()=>{
    const other='10000000-0000-4000-8000-000000000002';
    expect(()=>assertAcyclic([{id,parent_id:other},{id:other,parent_id:id}])).toThrow();
    expect(()=>assertSameProduct(id,{product_id:other})).toThrow();
    expect(()=>assertSameProduct(id,{product_id:id})).not.toThrow();
  });
  it('valida demais entidades e caminhos sem travessia',()=>{
    expect(categorySchema.parse({name:'Tênis',slug:'tenis'}).active).toBe(true);
    expect(()=>imageSchema.parse({product_id:id,storage_path:'../private.png',alt_text:'X'})).toThrow();
    expect(()=>settingsSchema.parse({brand_name:'CULT FOUR',whatsapp:'abc'})).toThrow();
    expect(contentSchema.parse({section_key:'manifesto',content:{title:'Olá'}}).status).toBe('draft');
  });
  it('somente app_metadata validado pelo Auth autoriza administração',()=>{
    expect(canManage({app_metadata:{role:'admin'},user_metadata:{}})).toBe(true);
    expect(canManage({app_metadata:{},user_metadata:{role:'admin'}})).toBe(false);
    expect(canManage(null)).toBe(false);
  });
});
