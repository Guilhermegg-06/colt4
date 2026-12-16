import { emptySnapshot,schemas } from '../src/domain/contracts';
import type { CatalogProduct,ProductImage,Snapshot,TableName } from '../src/domain/contracts';
import { HttpError } from './ports';
import type { Database,ObjectStore,Row,Statement } from './ports';
import {pruneDisplay,validateDisplay,referencedImages} from '../src/domain/display';
export const tables=Object.keys(schemas) as TableName[];
export class Catalog {
  constructor(private readonly db:Database,private readonly storage:ObjectStore,private readonly userId:string){}
  private async query(text:string,values:unknown[]=[]){return (await this.db.batch(this.userId,[{text,values}]))[0];}
  async list(table:TableName){return this.query(`select * from public.${table} limit 1000`);}
  async snapshot():Promise<Snapshot>{
    const data=await this.db.batch(this.userId,tables.map(t=>({text:`select * from public.${t} limit 1000`})));
    const result=emptySnapshot();tables.forEach((t,i)=>Object.assign(result,{[t]:data[i]}));
    if(!this.userId)result.site_content=result.site_content.map(row=>row.section_key==='storefront_display'?{...row,content:pruneDisplay(row.content,result)}:row);return result;
  }
  private async one(table:TableName,id:string){const row=(await this.query(`select * from public.${table} where id=$1`,[id]))[0];if(!row)throw new HttpError(404,'Registro não encontrado.');return row;}
  private write(table:TableName,body:Row,id?:string):Statement{
    const clean={...body};delete clean.created_at;delete clean.updated_at;
    if(id||clean.id===undefined)delete clean.id;
    const entries=Object.entries(clean);const values=entries.map(([,v])=>v!==null&&typeof v==='object'?JSON.stringify(v):v);
    const text=id?`update public.${table} set ${entries.map(([k],i)=>`"${k}"=$${i+1}`).join(',')} where id=$${values.length+1} returning *`:`insert into public.${table} (${entries.map(([k])=>`"${k}"`).join(',')}) values (${values.map((_,i)=>`$${i+1}`).join(',')}) returning *`;
    return{text,values:id?[...values,id]:values};
  }
  async save(table:TableName,input:unknown,id?:string):Promise<Row>{
    const body={...schemas[table].parse(input)} as Row;
    if(table==='site_content'&&body.section_key==='storefront_display'){
      try{body.content=validateDisplay(body.content,await this.snapshot());}catch(error){throw new HttpError(400,error instanceof Error?error.message:'Configuração da vitrine inválida.');}
    }
    if(table==='product_images'){
      if(!id)throw new HttpError(400,'Use o envio de imagens para criar a mídia.');
      const old=await this.one(table,id);
      if(body.product_id!==old.product_id||body.storage_path!==old.storage_path)throw new HttpError(400,'O arquivo e o produto da imagem não podem ser alterados.');
    }
    if(table==='categories'&&id&&!body.active){
      for(const p of await this.query("select id from products where category_id=$1 and status='published'",[id]))await this.setStatus(String(p.id),'archived');
    }
    const target=table==='products'?body.status as CatalogProduct['status']:undefined;
    if(table==='products'){
      const old=id?await this.one(table,id):null;
      if(old?.status==='published'&&target!=='published')await this.setStatus(id!,target!);
      body.status=old?.status==='published'&&target==='published'?'published':'draft';
    }
    const rows=(await this.db.batch(this.userId,[this.write(table,body,id)]))[0];
    if(!rows[0])throw new HttpError(404,'Registro não encontrado.');
    if(table==='products'&&target!==body.status){await this.setStatus(String(rows[0].id),target!);rows[0].status=target;}
    if(table==='product_variants'&&id&&!body.active)await this.hideImages((await this.query('select * from product_images where variant_id=$1',[id])) as ProductImage[]);
    return rows[0];
  }
  private key(image:ProductImage){return image.storage_path.replace(/^catalog-(drafts|public)\//,'');}
  private async hideImages(images:ProductImage[]){
    const published=images.filter(i=>i.storage_path.startsWith('catalog-public/'));
    if(!published.length)return;
    await this.db.batch(this.userId,published.map(i=>({text:'update product_images set storage_path=$1 where id=$2',values:[`catalog-drafts/${this.key(i)}`,i.id]})));
    await this.storage.deleteMany('catalog-public',published.map(i=>this.key(i)));
  }
  async setStatus(id:string,status:CatalogProduct['status']){
    await this.one('products',id);
    const images=await this.query('select * from product_images where product_id=$1',[id]) as ProductImage[];
    if(status!=='published'){
      await this.db.batch(this.userId,[{text:'update products set status=$1 where id=$2',values:[status,id]},...images.filter(i=>i.storage_path.startsWith('catalog-public/')).map(i=>({text:'update product_images set storage_path=$1 where id=$2',values:[`catalog-drafts/${this.key(i)}`,i.id]}))]);
      await this.storage.deleteMany('catalog-public',images.filter(i=>!i.storage_path.startsWith('local/')).map(i=>this.key(i)));return;
    }
    const variants=await this.query('select id,active from product_variants where product_id=$1',[id]);
    const drafts=images.filter(i=>i.storage_path.startsWith('catalog-drafts/')&&(!i.variant_id||variants.some(v=>v.id===i.variant_id&&v.active)));
    const copied:string[]=[];
    try{
      for(const image of drafts){const key=this.key(image);await this.storage.copy('catalog-drafts','catalog-public',key);copied.push(key);}
      await this.db.batch(this.userId,[{text:"update products set status='published' where id=$1",values:[id]},...drafts.map(i=>({text:'update product_images set storage_path=$1 where id=$2',values:[`catalog-public/${this.key(i)}`,i.id]}))]);
    }catch(error){if(copied.length)await this.storage.deleteMany('catalog-public',copied);throw error;}
  }
  async remove(table:TableName,id:string){
    await this.one(table,id);
    if(table==='product_images'){
      const content=await this.query("select content from site_content where section_key='storefront_display'");
      if(content.some(row=>referencedImages(row.content).has(id)))throw new HttpError(409,'Retire esta foto da vitrine antes de excluí-la.');
    }
    let images:ProductImage[]=[];
    if(table==='products')await this.setStatus(id,'archived');
    if(table==='product_variants')await this.query('update product_variants set active=false where id=$1',[id]);
    if(['products','product_variants','product_images'].includes(table)){
      const column=table==='products'?'product_id':table==='product_variants'?'variant_id':'id';
      images=await this.query(`select * from product_images where ${column}=$1`,[id]) as ProductImage[];
      await this.hideImages(images);
      const keys=images.filter(i=>!i.storage_path.startsWith('local/')).map(i=>this.key(i));
      await Promise.all(['catalog-drafts','catalog-public'].map(bucket=>this.storage.deleteMany(bucket,keys)));
    }
    await this.query(`delete from public.${table} where id=$1 returning id`,[id]);
  }
  async upload(productId:string,file:File,variantId:string|null,alt:string){
    await this.one('products',productId);
    if(variantId){const variant=await this.one('product_variants',variantId);if(variant.product_id!==productId)throw new HttpError(400,'Variante pertence a outro produto.');}
    const bytes=await file.arrayBuffer();const head=new Uint8Array(bytes,0,Math.min(12,bytes.byteLength));
    if(file.type!=='image/webp'||bytes.byteLength<16||bytes.byteLength>10*1024*1024||String.fromCharCode(...head.slice(0,4))!=='RIFF'||String.fromCharCode(...head.slice(8,12))!=='WEBP')throw new HttpError(400,'Envie uma imagem WebP válida de até 10 MB.');
    const id=crypto.randomUUID(),key=`${productId}/${id}.webp`;
    const order=Number((await this.query('select coalesce(max(sort_order),-1)+1 n from product_images where product_id=$1',[productId]))[0].n);
    const body=schemas.product_images.parse({id,product_id:productId,variant_id:variantId,storage_path:`catalog-drafts/${key}`,alt_text:alt,sort_order:order});
    await this.storage.put('catalog-drafts',key,bytes);
    try{return (await this.db.batch(this.userId,[this.write('product_images',body)]))[0][0];}
    catch(error){await this.storage.deleteMany('catalog-drafts',[key]);throw error;}
  }
}
