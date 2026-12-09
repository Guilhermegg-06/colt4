import { createContext,useCallback,useContext,useEffect,useMemo,useRef,useState } from 'react';
import type { ReactNode } from 'react';
import { emptySnapshot } from '../domain/contracts';
import type { Snapshot } from '../domain/contracts';
import { imageUrl,immersiveProducts,toDisplayProduct } from '../domain/presentation';
import { config as defaults } from '../config';
import { demoSnapshot } from './demo';
import { configurationError,isDemo,publicSupabase } from './client';
import { CatalogRepository } from './catalog';
const repository=publicSupabase?new CatalogRepository(publicSupabase):null;
function present(snapshot:Snapshot){
  const compatible=immersiveProducts(snapshot,import.meta.env.VITE_SUPABASE_URL);
  const settings=snapshot.store_settings[0];
  return{snapshot,products:snapshot.products.map(p=>toDisplayProduct(p,snapshot,import.meta.env.VITE_SUPABASE_URL)),compatible,
    railProducts:[0,1,0,2,1,0,1,2,0,1].flatMap(i=>compatible.length?[compatible[i%compatible.length]]:[]),
    looks:[0,1,2,1,0,2,0,1].flatMap((i,index)=>compatible.length?[{id:`look-${index+1}`,product:compatible[i%compatible.length],label:['Reto','Volume','Curto','Solto','Essencial','Forma','Cotidiano','Amplo'][index]}]:[]),
    config:{brand:settings?.brand_name??defaults.brand,logo:settings?.logo_path?imageUrl(settings.logo_path,import.meta.env.VITE_SUPABASE_URL):null,whatsapp:settings?.whatsapp??'',instagram:settings?.instagram??''},
  };
}
const initial=present(isDemo?demoSnapshot():emptySnapshot());
const StoreContext=createContext({...initial,isDemo,status:isDemo?'ready':'loading',error:'',refresh:async()=>{}});
export function StoreProvider({children}:{children:ReactNode}){
  const [snapshot,setSnapshot]=useState<Snapshot>(()=>isDemo?demoSnapshot():emptySnapshot());
  const [status,setStatus]=useState(isDemo?'ready':'loading'),[error,setError]=useState('');const sequence=useRef(0);
  const refresh=useCallback(async()=>{if(isDemo)return;const request=++sequence.current;try{if(configurationError||!repository)throw new Error(configurationError??'Supabase indisponível');const result=await repository.snapshot(true);if(request===sequence.current){setSnapshot(result);setStatus('ready');setError('');}}catch(error){if(request===sequence.current){setSnapshot(emptySnapshot());setStatus('error');setError(error instanceof Error?error.message:'Falha ao carregar catálogo');}}},[]);
  useEffect(()=>{void refresh();const update=()=>{void refresh();};window.addEventListener('storage',update);window.addEventListener('focus',update);return()=>{sequence.current++;window.removeEventListener('storage',update);window.removeEventListener('focus',update);};},[refresh]);
  const value=useMemo(()=>({...present(snapshot),isDemo,status,error,refresh}),[snapshot,status,error,refresh]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
export const useStorefront=()=>useContext(StoreContext);
