import { createClient } from '@supabase/supabase-js';
const url=import.meta.env.VITE_SUPABASE_URL as string|undefined;
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string|undefined;
export const isDemo=!url&&!key;
export const configurationError=!isDemo&&(!url||!key||!/^https?:\/\//.test(url)||!key.startsWith('sb_publishable_'))?'Configure URL e chave publicável Supabase válidas. Chaves secretas não são aceitas.':null;
export const supabase=!isDemo&&!configurationError?createClient(url!,key!,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}}):null;
// The storefront always queries as anon, including when its owner is logged in.
export const publicSupabase=!isDemo&&!configurationError?createClient(url!,key!,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'cult-four-public'}}):null;
