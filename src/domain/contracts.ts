import { z } from 'zod';
import {storefrontDisplaySchema} from './display';
const uuid=z.string().uuid();
const text=z.string().trim().min(1).max(200);
const slug=z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(120);
const cents=z.number().int().min(0).max(2147483647);
const order=z.number().int().min(0).default(0);
const attrs=z.record(z.string(),z.union([z.string(),z.number().finite(),z.boolean()]));
export const statusSchema=z.enum(['draft','published','archived']);
export const categorySchema=z.object({id:uuid.optional(),parent_id:uuid.nullable().default(null),name:text,slug,active:z.boolean().default(true),sort_order:order});
export const attributeSchema=z.object({id:uuid.optional(),category_id:uuid,key:z.string().regex(/^[a-z][a-z0-9_]*$/).max(50),label:text,type:z.enum(['text','number','select','boolean']),scope:z.enum(['product','variant']),required:z.boolean().default(false),options:z.array(text).default([])}).refine(v=>v.type!=='select'||v.options.length>0,'Seleção requer opções').refine(v=>new Set(v.options).size===v.options.length,'Opções repetidas');
export const productSchema=z.object({id:uuid.optional(),category_id:uuid,name:text,slug,description:z.string().max(10000).default(''),brand:text.default('CULT FOUR'),price_cents:cents,promotional_price_cents:cents.nullable().default(null),attributes:attrs.default({}),status:statusSchema.default('draft'),featured:z.boolean().default(false),created_at:z.string().optional(),updated_at:z.string().optional()}).refine(v=>v.promotional_price_cents===null||v.promotional_price_cents<=v.price_cents,'Promoção não pode superar o preço');
export const variantSchema=z.object({id:uuid.optional(),product_id:uuid,sku:z.string().trim().regex(/^[A-Za-z0-9_-]+$/).max(100),attributes:attrs.default({}),price_cents:cents.nullable().default(null),stock_quantity:z.number().int().min(0).max(2147483647).default(0),active:z.boolean().default(true)});
export const imageSchema=z.object({id:uuid.optional(),product_id:uuid,variant_id:uuid.nullable().default(null),storage_path:z.string().max(500).refine(v=>/^(catalog-drafts|catalog-public)\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.webp$/.test(v)||/^local\/[a-z0-9-]+\.webp$/.test(v),'Caminho de mídia inválido'),alt_text:z.string().trim().min(1).max(500),sort_order:order});
export const contentSchema=z.object({id:uuid.optional(),section_key:z.string().regex(/^[a-z][a-z0-9_]*$/).max(100),content:z.record(z.string(),z.json()),status:statusSchema.default('draft'),sort_order:order,updated_at:z.string().optional()}).superRefine((value,ctx)=>{if(value.section_key==='storefront_display'&&!storefrontDisplaySchema.safeParse(value.content).success)ctx.addIssue({code:'custom',path:['content'],message:'Confira a configuração visual da vitrine.'});});
export const settingsSchema=z.object({id:uuid.optional(),brand_name:text,logo_path:z.string().max(500).nullable().default(null).refine(v=>v===null||v===''||/^(catalog-public|local)\/[a-zA-Z0-9/_.-]+$/.test(v)&&!v.includes('..'),'Logo deve ser mídia publicada'),whatsapp:z.string().regex(/^(?:\d{10,15})?$/).default(''),instagram:z.union([z.literal(''),z.url().refine(v=>v.startsWith('https://'),'Use HTTPS')]).default('')});
export type Category=z.infer<typeof categorySchema>&{id:string};
export type CategoryAttribute=z.infer<typeof attributeSchema>&{id:string};
export type CatalogProduct=z.infer<typeof productSchema>&{id:string};
export type ProductVariant=z.infer<typeof variantSchema>&{id:string};
export type ProductImage=z.infer<typeof imageSchema>&{id:string};
export type SiteContent=z.infer<typeof contentSchema>&{id:string};
export type StoreSettings=z.infer<typeof settingsSchema>&{id:string};
export type AttributeValues=z.infer<typeof attrs>;
export type Tables={categories:Category;category_attributes:CategoryAttribute;products:CatalogProduct;product_variants:ProductVariant;product_images:ProductImage;site_content:SiteContent;store_settings:StoreSettings};
export type TableName=keyof Tables;
export const schemas={categories:categorySchema,category_attributes:attributeSchema,products:productSchema,product_variants:variantSchema,product_images:imageSchema,site_content:contentSchema,store_settings:settingsSchema};
export type Snapshot={ [K in TableName]:Tables[K][] };
export function emptySnapshot():Snapshot{return{categories:[],category_attributes:[],products:[],product_variants:[],product_images:[],site_content:[],store_settings:[]};}
export function validateAttributes(definitions:readonly Pick<CategoryAttribute,'key'|'label'|'type'|'scope'|'required'|'options'>[],values:AttributeValues,scope:'product'|'variant',requireAll=true){
  const fields=definitions.filter(d=>d.scope===scope);
  for(const key of Object.keys(values))if(!fields.some(d=>d.key===key))throw new Error(`Atributo não declarado: ${key}`);
  for(const field of fields){const value=values[field.key];if(value===undefined||value===''){if(requireAll&&field.required)throw new Error(`${field.label} é obrigatório`);continue;}if(field.type==='select'&&!field.options.includes(String(value))||field.type==='select'&&typeof value!=='string'||field.type==='number'&&(typeof value!=='number'||!Number.isFinite(value))||field.type==='boolean'&&typeof value!=='boolean'||field.type==='text'&&typeof value!=='string')throw new Error(`${field.label}: valor inválido`);}
}
export function assertSameProduct(productId:string,variant:Pick<ProductVariant,'product_id'>){if(productId!==variant.product_id)throw new Error('Variante pertence a outro produto');}
export function assertAcyclic(categories:readonly {id:string;parent_id:string|null}[]){const parents=new Map(categories.map(c=>[c.id,c.parent_id]));for(const category of categories){const seen=new Set<string>();let id:string|null|undefined=category.id;while(id){if(seen.has(id))throw new Error('Hierarquia contém ciclo');seen.add(id);id=parents.get(id);}}}
export function canManage(user:{app_metadata?:Record<string,unknown>;user_metadata?:Record<string,unknown>}|null|undefined){return user?.app_metadata?.role==='admin';}
