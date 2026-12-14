import { createClient } from '@supabase/supabase-js';
import { ApiClient } from './http';
const apiBase=import.meta.env.VITE_API_BASE as string|undefined;
const url=import.meta.env.VITE_SUPABASE_URL as string|undefined;
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string|undefined;
export const isDemo=!apiBase&&!url&&!key;
export const configurationError=apiBase?(apiBase!=='/api'?'Configure a API da aplicação em /api.':null):!isDemo&&(!url||!key||!/^https?:\/\//.test(url)||!key.startsWith('sb_publishable_'))?'Configure o backend com credenciais públicas válidas.':null;
export const mediaBaseUrl=apiBase??url;
export const supabase=!isDemo&&!configurationError?(apiBase?new ApiClient(apiBase):createClient(url!,key!,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}})):null;
// The storefront always queries as anon, including when its owner is logged in.
export const publicSupabase=!isDemo&&!configurationError?(apiBase?new ApiClient(apiBase,true):createClient(url!,key!,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'cult-four-public'}})):null;
