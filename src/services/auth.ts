import { canManage } from '../domain/contracts';
type AuthClient={auth:{getUser:()=>Promise<{data:{user:{app_metadata?:Record<string,unknown>;user_metadata?:Record<string,unknown>}|null};error:unknown}>}};
export async function requireAdmin(client:AuthClient){
  const {data,error}=await client.auth.getUser();
  if(error||!data.user)throw new Error('Sessão expirada. Entre novamente.');
  if(!canManage(data.user))throw new Error('Acesso restrito ao administrador.');
  return data.user;
}
