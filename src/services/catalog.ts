import type { SupabaseClient } from '@supabase/supabase-js';
import { emptySnapshot,schemas,validateAttributes } from '../domain/contracts';
import type { CatalogProduct,ProductImage,Snapshot,TableName,Tables } from '../domain/contracts';
import { requireAdmin } from './auth';
export class CatalogRepository {
  constructor(readonly client:SupabaseClient){}
  private check(error:{message:string}|null){if(error)throw new Error(error.message);}
  async list<K extends TableName>(table:K,publicOnly=false):Promise<Tables[K][]> {
    let query=this.client.from(table).select('*');
    if(publicOnly){if(table==='products'||table==='site_content')query=query.eq('status','published');if(table==='categories'||table==='product_variants')query=query.eq('active',true);}
    const {data,error}=await query;this.check(error);
    const rows=schemas[table].array().parse(data);
    if(rows.some(row=>!row.id))throw new Error('Resposta do banco sem identificador');
    return rows as Tables[K][];
  }
  async snapshot(publicOnly=false):Promise<Snapshot>{
    const result=emptySnapshot();
    await Promise.all((Object.keys(result) as TableName[]).map(async table=>{Object.assign(result,{[table]:await this.list(table,publicOnly)});}));
    if(publicOnly){result.products=result.products.filter(p=>result.categories.some(c=>c.id===p.category_id&&c.active));const visible=new Set(result.products.map(p=>p.id));result.product_variants=result.product_variants.filter(v=>visible.has(v.product_id)&&v.active);result.product_images=result.product_images.filter(i=>visible.has(i.product_id)&&(i.storage_path.startsWith('catalog-public/')||i.storage_path.startsWith('local/'))&&(!i.variant_id||result.product_variants.some(v=>v.id===i.variant_id)));}
    return result;
  }
  private async rawSave<K extends TableName>(table:K,body:Record<string,unknown>,id?:string):Promise<Tables[K]>{
    const result=await (id?this.client.from(table).update(body).eq('id',id):this.client.from(table).insert(body)).select('*').single();
    this.check(result.error);return schemas[table].parse(result.data) as Tables[K];
  }
  async save<K extends TableName>(table:K,value:unknown,id?:string):Promise<Tables[K]>{
    await requireAdmin(this.client);
    const body={...schemas[table].parse(value)} as Record<string,unknown>;
    delete body.created_at;delete body.updated_at;
    if(id)delete body.id;
    if(table==='products'){
      const p=body as unknown as CatalogProduct;
      const definitions=(await this.list('category_attributes')).filter(a=>a.category_id===p.category_id);
      validateAttributes(definitions,p.attributes,'product',p.status==='published');
      const existing=id?(await this.list('products')).find(p=>p.id===id):undefined;
      const target=p.status;body.status=existing?.status??'draft';
      const saved=await this.rawSave(table,body,id);
      if(target!==body.status)await this.setStatus(saved.id,target);
      return {...saved,status:target} as Tables[K];
    }
    if(table==='product_variants'){
      const p=(await this.list('products')).find(p=>p.id===body.product_id);if(!p)throw new Error('Produto não encontrado');
      const definitions=(await this.list('category_attributes')).filter(a=>a.category_id===p.category_id);
      validateAttributes(definitions,body.attributes as Record<string,string|number|boolean>,'variant',p.status==='published'&&!!body.active);
      if(id&&!body.active)await this.hideImages((await this.list('product_images')).filter(i=>i.variant_id===id));
    }
    if(table==='categories'&&id&&!body.active){for(const p of (await this.list('products')).filter(p=>p.category_id===id&&p.status==='published'))await this.setStatus(p.id,'archived');}
    return this.rawSave(table,body,id);
  }
  private async objectExists(bucket:string,path:string){const {data,error}=await this.client.storage.from(bucket).list(path.split('/')[0],{limit:1000});this.check(error);return data?.some(f=>f.name===path.split('/')[1])??false;}
  private async copy(source:string,target:string,path:string){
    const from=await this.client.storage.from(source).download(path);this.check(from.error);if(!from.data)throw new Error('Arquivo de origem ausente');
    const to=await this.client.storage.from(target).upload(path,from.data,{contentType:'image/webp',cacheControl:'0',upsert:target==='catalog-drafts'});this.check(to.error);
  }
  private async hideImages(images:ProductImage[]){
    for(const image of images){
      if(!image.storage_path.startsWith('catalog-public/'))continue;
      const path=image.storage_path.slice('catalog-public/'.length);
      if(!await this.objectExists('catalog-drafts',path))await this.copy('catalog-public','catalog-drafts',path);
      const result=await this.client.storage.from('catalog-public').remove([path]);this.check(result.error);
      await this.rawSave('product_images',{storage_path:`catalog-drafts/${path}`},image.id);
    }
  }
  async setStatus(id:string,status:CatalogProduct['status']){
    await requireAdmin(this.client);
    const p=(await this.list('products')).find(p=>p.id===id);if(!p)throw new Error('Produto não encontrado');
    const images=(await this.list('product_images')).filter(i=>i.product_id===id);
    if(status!=='published'){
      await this.hideImages(images);
      // Remove incomplete-publication orphans before changing visibility.
      const listed=await this.client.storage.from('catalog-public').list(id,{limit:1000});this.check(listed.error);
      if(listed.data?.length){const removed=await this.client.storage.from('catalog-public').remove(listed.data.map(f=>`${id}/${f.name}`));this.check(removed.error);}
      await this.rawSave('products',{status},id);return;
    }
    const variants=await this.list('product_variants');
    const added:string[]=[];const changed:ProductImage[]=[];
    try{
      await this.rawSave('products',{status:'published'},id);
      for(const image of images){
        if(!image.storage_path.startsWith('catalog-drafts/')||image.variant_id&&!variants.some(v=>v.id===image.variant_id&&v.active))continue;
        const path=image.storage_path.slice('catalog-drafts/'.length);
        if(!await this.objectExists('catalog-public',path)){await this.copy('catalog-drafts','catalog-public',path);added.push(path);}
        await this.rawSave('product_images',{storage_path:`catalog-public/${path}`},image.id);changed.push(image);
      }
    }catch(error){
      try{if(added.length){const removed=await this.client.storage.from('catalog-public').remove(added);this.check(removed.error);}for(const image of changed)await this.rawSave('product_images',{storage_path:image.storage_path},image.id);await this.rawSave('products',{status:p.status},id);}catch{throw new Error('Publicação incompleta. Verifique a mídia antes de repetir.');}
      throw error;
    }
  }
  async remove(table:TableName,id:string){
    await requireAdmin(this.client);
    const images=await this.list('product_images');
    const related=images.filter(i=>table==='products'?i.product_id===id:table==='product_variants'?i.variant_id===id:table==='product_images'?i.id===id:false);
    await this.hideImages(related);
    for(const image of related){if(image.storage_path.startsWith('local/'))continue;const path=image.storage_path.replace(/^catalog-(drafts|public)\//,'');const result=await this.client.storage.from('catalog-drafts').remove([path]);this.check(result.error);}
    if(table==='products')await this.setStatus(id,'archived');
    const result=await this.client.from(table).delete().eq('id',id).select('id');this.check(result.error);if(!result.data?.length)throw new Error('Registro não encontrado ou acesso negado');
  }
  async upload(productId:string,files:File[],variantId:string|null=null){
    await requireAdmin(this.client);
    if(files.length===0||files.length>20)throw new Error('Selecione entre 1 e 20 imagens por envio');
    const {compressImage}=await import('./media');
    const existing=(await this.list('product_images')).filter(i=>i.product_id===productId);
    let order=Math.max(-1,...existing.map(i=>i.sort_order))+1;
    for(const file of files){
      const blob=await compressImage(file);const id=crypto.randomUUID();const path=`${productId}/${id}.webp`;
      const result=await this.client.storage.from('catalog-drafts').upload(path,blob,{contentType:'image/webp',cacheControl:'0',upsert:false});this.check(result.error);
      try{await this.save('product_images',{id,product_id:productId,variant_id:variantId,storage_path:`catalog-drafts/${path}`,alt_text:file.name.replace(/\.[^.]+$/,''),sort_order:order++});}catch(error){await this.client.storage.from('catalog-drafts').remove([path]);throw error;}
    }
  }
  async preview(image:ProductImage){if(image.storage_path.startsWith('local/'))return `/assets/${image.storage_path.slice(6)}`;const [bucket,...segments]=image.storage_path.split('/');if(bucket==='catalog-public')return this.client.storage.from(bucket).getPublicUrl(segments.join('/')).data.publicUrl;const result=await this.client.storage.from(bucket).createSignedUrl(segments.join('/'),60);this.check(result.error);return result.data?.signedUrl??'';}
}
