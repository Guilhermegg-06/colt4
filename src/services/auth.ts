import type { SupabaseClient } from '@supabase/supabase-js';
import { canManage } from '../domain/contracts';
export async function requireAdmin(client:SupabaseClient){
  const {data,error}=await client.auth.getUser();
  if(error||!data.user)throw new Error('Sessão expirada. Entre novamente.');
  if(!canManage(data.user))throw new Error('Acesso restrito ao administrador.');
  return data.user;
}
