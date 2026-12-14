import { z } from 'zod';
const userSchema=z.object({id:z.uuid(),email:z.email().optional(),app_metadata:z.record(z.string(),z.unknown()).default({})});
export type AppUser=z.infer<typeof userSchema>;
export class ApiClient {
  private readonly listeners=new Set<()=>void>();
  constructor(readonly base:string,readonly publicOnly=false){}
  async request<T>(path:string,init:RequestInit={}):Promise<T>{
    const headers=new Headers(init.headers);if(init.body&&!(init.body instanceof FormData))headers.set('Content-Type','application/json');
    const response=await fetch(`${this.base}${path}`,{...init,headers,credentials:this.publicOnly?'omit':'include',cache:'no-store'});
    const data=await response.json().catch(()=>{throw new Error('Resposta inválida do serviço.');});
    if(!response.ok)throw new Error(typeof data?.error==='string'?data.error:'Não foi possível concluir a operação.');
    return data as T;
  }
  private changed(){this.listeners.forEach(fn=>fn());if(typeof localStorage!=='undefined')localStorage.setItem('cult-four-auth-update',String(Date.now()));}
  readonly auth={
    getUser:async()=>{
      try{const data=await this.request<{user:unknown}>('/auth/session');return{data:{user:data.user?userSchema.parse(data.user):null},error:null};}
      catch(error){return{data:{user:null},error:error instanceof Error?error:new Error('Sessão indisponível.')};}
    },
    getSession:async()=>{const result=await this.auth.getUser();return{data:{session:result.data.user?{user:result.data.user}:null},error:result.error};},
    signInWithPassword:async(input:{email:string;password:string})=>{
      try{const data=await this.request<{user:unknown}>('/auth/login',{method:'POST',body:JSON.stringify(input)});const user=userSchema.parse(data.user);this.changed();return{data:{user},error:null};}
      catch(error){return{data:{user:null},error:error instanceof Error?error:new Error('Falha ao entrar.')};}
    },
    signOut:async()=>{try{await this.request('/auth/logout',{method:'POST'});this.changed();return{error:null};}catch(error){return{error:error instanceof Error?error:new Error('Falha ao sair.')};}},
    onAuthStateChange:(callback:()=>void)=>{
      this.listeners.add(callback);const storage=(event:StorageEvent)=>{if(event.key==='cult-four-auth-update')callback();};
      if(typeof window!=='undefined'){window.addEventListener('focus',callback);window.addEventListener('storage',storage);}
      return{data:{subscription:{unsubscribe:()=>{this.listeners.delete(callback);if(typeof window!=='undefined'){window.removeEventListener('focus',callback);window.removeEventListener('storage',storage);}}}}};
    },
  };
}
