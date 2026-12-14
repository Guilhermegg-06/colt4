import type { SupabaseClient } from '@supabase/supabase-js';
import { emptySnapshot,schemas } from '../domain/contracts';
import type { CatalogProduct,ProductImage,Snapshot,TableName,Tables } from '../domain/contracts';
import { ApiClient } from './http';
import { CatalogRepository as LegacyRepository } from './legacy-catalog';
class HttpRepository {
  constructor(private readonly api:ApiClient){}
  async list<K extends TableName>(table:K,publicOnly=false):Promise<Tables[K][]> {
    if(publicOnly)return (await this.snapshot(true))[table];
    return schemas[table].array().parse(await this.api.request(`/admin/records/${table}`)) as Tables[K][];
  }
  async snapshot(publicOnly=false):Promise<Snapshot>{
    const body=await this.api.request<Snapshot>(publicOnly?'/catalog':'/admin/catalog');const result=emptySnapshot();
    for(const table of Object.keys(result) as TableName[])Object.assign(result,{[table]:schemas[table].array().parse(body[table])});return result;
  }
  async save<K extends TableName>(table:K,value:unknown,id?:string):Promise<Tables[K]>{return schemas[table].parse(await this.api.request(`/admin/records/${table}${id?`/${id}`:''}`,{method:id?'PUT':'POST',body:JSON.stringify(schemas[table].parse(value))})) as Tables[K];}
  async setStatus(id:string,status:CatalogProduct['status']){await this.api.request(`/admin/products/${id}/status`,{method:'POST',body:JSON.stringify({status})});}
  async remove(table:TableName,id:string){await this.api.request(`/admin/records/${table}/${id}`,{method:'DELETE'});}
  async upload(productId:string,files:File[],variantId:string|null=null){
    if(files.length<1||files.length>20)throw new Error('Selecione entre 1 e 20 imagens por envio');
    const {compressImage}=await import('./media');
    for(const file of files){const blob=await compressImage(file);const form=new FormData();form.set('file',new File([blob],`${file.name}.webp`,{type:'image/webp'}));form.set('alt_text',file.name.replace(/\.[^.]+$/,''));if(variantId)form.set('variant_id',variantId);await this.api.request(`/admin/products/${productId}/images`,{method:'POST',body:form});}
  }
  async preview(image:ProductImage){return image.storage_path.startsWith('local/')?`/assets/${image.storage_path.slice(6)}`:`${this.api.base}/admin/images/${image.id}`;}
}
// Retain the tested local Supabase adapter for existing local data and regression checks.
export class CatalogRepository {
  private readonly implementation:Pick<LegacyRepository,'list'|'snapshot'|'save'|'setStatus'|'remove'|'upload'|'preview'>;
  constructor(readonly client:ApiClient|SupabaseClient){this.implementation=client instanceof ApiClient?new HttpRepository(client):new LegacyRepository(client);}
  list<K extends TableName>(table:K,publicOnly=false){return this.implementation.list(table,publicOnly);}
  snapshot(publicOnly=false){return this.implementation.snapshot(publicOnly);}
  save<K extends TableName>(table:K,value:unknown,id?:string){return this.implementation.save(table,value,id);}
  setStatus(id:string,status:CatalogProduct['status']){return this.implementation.setStatus(id,status);}
  remove(table:TableName,id:string){return this.implementation.remove(table,id);}
  upload(productId:string,files:File[],variantId:string|null=null){return this.implementation.upload(productId,files,variantId);}
  preview(image:ProductImage){return this.implementation.preview(image);}
}
