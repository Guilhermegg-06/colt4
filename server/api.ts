import { z } from 'zod';
import { schemas,statusSchema } from '../src/domain/contracts';
import type { TableName } from '../src/domain/contracts';
import { Auth } from './auth';
import { Catalog } from './catalog';
import { HttpError } from './ports';
import type { Database,Env,ObjectStore } from './ports';
import { NeonDatabase,NeonStorage } from './runtime';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const json=(body:unknown,status=200,extra:Record<string,string>={})=>Response.json(body,{status,headers:{...headers,...extra}});
async function read(request:Request,limit:number){
  if(Number(request.headers.get('content-length'))>limit)throw new HttpError(413,'Arquivo ou conteúdo muito grande.');
  const reader=request.body?.getReader();if(!reader)return new Uint8Array();
  const chunks:Uint8Array[]=[];let length=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>limit){await reader.cancel();throw new HttpError(413,'Arquivo ou conteúdo muito grande.');}chunks.push(value);}}finally{reader.releaseLock();}
  const result=new Uint8Array(length);let offset=0;for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length;}return result;
}
async function body(request:Request){if(!request.headers.get('content-type')?.startsWith('application/json'))throw new HttpError(415,'Envie conteúdo JSON.');try{return JSON.parse(new TextDecoder().decode(await read(request,65536)));}catch(error){if(error instanceof HttpError)throw error;throw new HttpError(400,'JSON inválido.');}}
export async function handle(request:Request,env:Env,dependencies?:{db:Database;storage:ObjectStore;fetch:typeof fetch}):Promise<Response>{
  try{
    if(!['DATABASE_URL','NEON_AUTH_URL','S3_ENDPOINT','S3_REGION','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY','APP_ORIGIN'].every(k=>env[k as keyof Env]))throw new HttpError(503,'Serviço ainda não configurado.');
    const path=new URL(request.url).pathname.replace(/^\/api/,'');
    if(!['GET','POST','PUT','DELETE'].includes(request.method))throw new HttpError(405,'Método não permitido.');
    if(request.method!=='GET'&&(request.headers.get('origin')!==env.APP_ORIGIN||new URL(request.url).origin!==env.APP_ORIGIN))throw new HttpError(403,'Origem não autorizada.');
    const db=dependencies?.db??new NeonDatabase(env.DATABASE_URL),storage=dependencies?.storage??new NeonStorage(env);
    const auth=new Auth(env,db,dependencies?.fetch??fetch);
    if(path==='/health'&&request.method==='GET'){await db.batch('',[{text:'select 1 ok'}]);return json({status:'ready'});}
    if(path==='/catalog'&&request.method==='GET')return json(await new Catalog(db,storage,'').snapshot());
    if(path==='/auth/session'&&request.method==='GET')return json({user:await auth.session(request)});
    if(path==='/auth/login'&&request.method==='POST'){
      const data=z.object({email:z.email().max(320),password:z.string().min(1).max(1024)}).parse(await body(request));
      const result=await auth.login(data.email,data.password);return json({user:result.user},200,{'Set-Cookie':result.cookie});
    }
    if(path==='/auth/logout'&&request.method==='POST')return json({ok:true},200,{'Set-Cookie':await auth.logout(request)});
    const publicMedia=path.match(/^\/media\/(catalog-public\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.webp)$/);
    if(publicMedia&&request.method==='GET'){
      const [[image]]=await db.batch('',[{text:'select id from product_images where storage_path=$1',values:[publicMedia[1]]}]);
      if(!image)throw new HttpError(404,'Imagem não encontrada.');
      const response=await storage.get('catalog-public',publicMedia[1].slice('catalog-public/'.length));if(!response.ok)throw new HttpError(404,'Imagem não encontrada.');
      return new Response(response.body,{headers:{...headers,'Content-Type':'image/webp'}});
    }
    if(!path.startsWith('/admin/'))throw new HttpError(404,'Rota não encontrada.');
    const user=await auth.requireAdmin(request);const catalog=new Catalog(db,storage,user.id);
    if(path==='/admin/catalog'&&request.method==='GET')return json(await catalog.snapshot());
    const records=path.match(/^\/admin\/records\/([a-z_]+)(?:\/([a-f0-9-]{36}))?$/);
    if(records){
      if(!Object.hasOwn(schemas,records[1]))throw new HttpError(404,'Rota não encontrada.');
      const table=records[1] as TableName,id=records[2]?z.uuid().parse(records[2]):undefined;
      if(request.method==='GET'&&!id)return json(await catalog.list(table));
      if(request.method==='POST'&&!id||request.method==='PUT'&&id)return json(await catalog.save(table,await body(request),id));
      if(request.method==='DELETE'&&id){await catalog.remove(table,id);return json({ok:true});}
    }
    const status=path.match(/^\/admin\/products\/([a-f0-9-]{36})\/status$/);
    if(status&&request.method==='POST'){const data=z.object({status:statusSchema}).parse(await body(request));await catalog.setStatus(z.uuid().parse(status[1]),data.status);return json({ok:true});}
    const upload=path.match(/^\/admin\/products\/([a-f0-9-]{36})\/images$/);
    if(upload&&request.method==='POST'){
      if(!request.headers.get('content-type')?.startsWith('multipart/form-data;'))throw new HttpError(415,'Envie um formulário de imagem.');
      const bytes=await read(request,10*1024*1024+16384);
      const form=await new Request(request.url,{method:'POST',headers:request.headers,body:bytes.buffer as ArrayBuffer}).formData();
      const file=form.get('file');if(!(file instanceof File))throw new HttpError(400,'Selecione uma imagem.');
      const variant=form.get('variant_id');const variantId=variant?z.uuid().parse(variant):null;
      const alt=z.string().trim().min(1).max(500).parse(form.get('alt_text')||file.name.replace(/\.[^.]+$/,''));
      return json(await catalog.upload(z.uuid().parse(upload[1]),file,variantId,alt));
    }
    const preview=path.match(/^\/admin\/images\/([a-f0-9-]{36})$/);
    if(preview&&request.method==='GET'){
      const [[image]]=await db.batch(user.id,[{text:'select storage_path from product_images where id=$1',values:[z.uuid().parse(preview[1])]}]);
      if(!image)throw new HttpError(404,'Imagem não encontrada.');
      const [bucket,...key]=String(image.storage_path).split('/');if(bucket==='local')return Response.redirect(`${env.APP_ORIGIN}/assets/${key.join('/')}`,302);
      const response=await storage.get(bucket,key.join('/'));return new Response(response.body,{status:response.status,headers:{...headers,'Content-Type':'image/webp'}});
    }
    throw new HttpError(404,'Rota não encontrada.');
  }catch(error){
    if(error instanceof HttpError)return json({error:error.message},error.status);
    if(error instanceof z.ZodError)return json({error:'Confira os campos obrigatórios e seus valores.'},400);
    const code=(error as {code?:string})?.code;
    if(code==='23505')return json({error:'Já existe um registro com esse slug ou SKU.'},409);
    if(code==='23503')return json({error:'O registro possui vínculos ou pertence a outro produto.'},409);
    if(code==='23514'||code==='22P02')return json({error:'Valor inválido. Confira preço, estoque e atributos.'},400);
    if(code==='42501')return json({error:'Acesso negado.'},403);
    if(code==='P0001')return json({error:String((error as Error).message).slice(0,300)},400);
    return json({error:'Não foi possível concluir a operação. Tente novamente.'},500);
  }
}
