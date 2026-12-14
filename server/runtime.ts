import { neon } from '@neondatabase/serverless';
import { AwsClient } from 'aws4fetch';
import { HttpError } from './ports';
import type { Database,Env,ObjectStore,Row,Statement } from './ports';

export class NeonDatabase implements Database {
  private readonly sql;
  constructor(url:string){this.sql=neon(url);}
  async batch(userId:string,statements:Statement[]):Promise<Row[][]>{
    const result=await this.sql.transaction([
      this.sql.query("select set_config('cult_four.user_id',$1,true)",[userId]),
      ...statements.map(q=>this.sql.query(q.text,q.values??[])),
    ],{isolationLevel:'RepeatableRead'});
    return result.slice(1) as Row[][];
  }
}
const keyPattern=/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.webp$/;
export class NeonStorage implements ObjectStore {
  private readonly aws;
  constructor(private readonly env:Env){this.aws=new AwsClient({accessKeyId:env.S3_ACCESS_KEY_ID,secretAccessKey:env.S3_SECRET_ACCESS_KEY,region:env.S3_REGION,service:'s3',retries:2});}
  private url(bucket:string,key?:string){
    if(!['catalog-drafts','catalog-public'].includes(bucket)||key&&!keyPattern.test(key))throw new HttpError(400,'Caminho de mídia inválido.');
    return `${this.env.S3_ENDPOINT}/${bucket}${key?`/${key}`:''}`;
  }
  private async checked(response:Response){if(!response.ok)throw new HttpError(response.status===404?404:503,response.status===404?'Imagem não encontrada.':'Armazenamento indisponível.');return response;}
  async get(bucket:string,key:string){return this.checked(await this.aws.fetch(this.url(bucket,key)));}
  async put(bucket:string,key:string,body:ArrayBuffer){await this.checked(await this.aws.fetch(this.url(bucket,key),{method:'PUT',headers:{'Content-Type':'image/webp','Cache-Control':'no-store'},body}));}
  async copy(from:string,to:string,key:string){
    const result=await this.checked(await this.aws.fetch(this.url(to,key),{method:'PUT',headers:{'x-amz-copy-source':`/${from}/${key}`}}));
    if((await result.text()).includes('<Error>'))throw new HttpError(503,'Falha ao publicar a imagem.');
  }
  async deleteMany(bucket:string,keys:string[]){
    const unique=[...new Set(keys)];
    for(let i=0;i<unique.length;i+=1000){
      const group=unique.slice(i,i+1000);group.forEach(k=>this.url(bucket,k));
      const body=`<Delete>${group.map(k=>`<Object><Key>${k}</Key></Object>`).join('')}<Quiet>true</Quiet></Delete>`;
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body));
      const checksum=btoa(String.fromCharCode(...new Uint8Array(digest)));
      const response=await this.checked(await this.aws.fetch(`${this.url(bucket)}?delete`,{method:'POST',headers:{'Content-Type':'application/xml','x-amz-checksum-sha256':checksum},body}));
      if((await response.text()).includes('<Error>'))throw new HttpError(503,'Falha ao remover mídia.');
    }
  }
}
