import { HttpError } from './ports';
import type { Database,Env,Row } from './ports';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const tokenPattern=/^[a-zA-Z0-9_.%~-]{1,2048}$/;
export class Auth {
  readonly cookieName:string;
  constructor(private readonly env:Env,private readonly db:Database,private readonly upstream:typeof fetch){this.upstream=upstream.bind(globalThis);this.cookieName=env.APP_ORIGIN.startsWith('https:')?'__Host-cult_session':'cult_session_dev';}
  token(request:Request){const value=request.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(`${this.cookieName}=`))?.slice(this.cookieName.length+1);return value&&tokenPattern.test(value)?value:null;}
  cookie(token:string,clear=false){return `${this.cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${clear?0:604800}${this.env.APP_ORIGIN.startsWith('https:')?'; Secure':''}`;}
  private async normalized(user:Row){
    if(typeof user.id!=='string'||!uuid.test(user.id))throw new HttpError(401,'Sessão inválida.');
    const [[row]]=await this.db.batch(user.id,[{text:'select private.is_admin() allowed'}]);
    return{id:user.id,email:typeof user.email==='string'?user.email:undefined,app_metadata:row.allowed?{role:'admin'}:{}};
  }
  async session(request:Request){
    const token=this.token(request);if(!token)return null;
    const response=await this.upstream(`${this.env.NEON_AUTH_URL}/get-session`,{headers:{Cookie:`__Secure-neon-auth.session_token=${token}`,Origin:this.env.APP_ORIGIN,'Cache-Control':'no-cache'},redirect:'error'});
    if(!response.ok){if(response.status>=500)throw new HttpError(503,'Autenticação indisponível.');return null;}
    const data=await response.json() as {user?:Row;session?:{userId?:string;expiresAt?:string}}|null;
    const expiry=data?.session?.expiresAt?new Date(data.session.expiresAt).getTime():NaN;
    if(!data?.user||data.session?.userId!==data.user.id||!Number.isFinite(expiry)||expiry<=Date.now())return null;
    return this.normalized(data.user);
  }
  async requireAdmin(request:Request){const user=await this.session(request);if(!user)throw new HttpError(401,'Entre novamente.');if(user.app_metadata.role!=='admin')throw new HttpError(403,'Acesso restrito ao administrador.');return user;}
  async login(email:string,password:string){
    const response=await this.upstream(`${this.env.NEON_AUTH_URL}/sign-in/email`,{method:'POST',headers:{'Content-Type':'application/json',Origin:this.env.APP_ORIGIN},body:JSON.stringify({email,password}),redirect:'error'});
    if(!response.ok)throw new HttpError(response.status>=500?503:401,'Não foi possível entrar. Confira email e senha.');
    const cookies=response.headers.getSetCookie();
    const token=cookies.map(c=>c.match(/^__Secure-neon-auth\.session_token=([^;]+)/)?.[1]).find(Boolean);
    if(!token||!tokenPattern.test(token))throw new HttpError(502,'A autenticação não retornou uma sessão válida.');
    const data=await response.json() as {user?:Row};if(!data.user)throw new HttpError(502,'Resposta de autenticação inválida.');
    return{user:await this.normalized(data.user),cookie:this.cookie(token)};
  }
  async logout(request:Request){
    const token=this.token(request);
    if(token){const response=await this.upstream(`${this.env.NEON_AUTH_URL}/sign-out`,{method:'POST',headers:{Cookie:`__Secure-neon-auth.session_token=${token}`,Origin:this.env.APP_ORIGIN,'Content-Type':'application/json'},body:'{}',redirect:'error'});if(!response.ok)throw new HttpError(503,'Não foi possível encerrar a sessão. Tente novamente.');}
    return this.cookie('',true);
  }
}
