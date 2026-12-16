import { createContext,useCallback,useContext,useEffect,useMemo,useRef,useState } from 'react';
import type { ReactNode } from 'react';
import { emptySnapshot } from '../domain/contracts';
import type { Snapshot } from '../domain/contracts';
import { imageUrl,toDisplayProduct } from '../domain/presentation';
import {deriveDisplay} from '../domain/display';
import { config as defaults } from '../config';
import { demoSnapshot } from './demo';
import { configurationError,isDemo,publicSupabase,mediaBaseUrl } from './client';
import { CatalogRepository } from './catalog';
const repository=publicSupabase?new CatalogRepository(publicSupabase):null;
function present(snapshot:Snapshot){
  const display=deriveDisplay(snapshot,mediaBaseUrl,isDemo);
  const settings=snapshot.store_settings[0];
  return{snapshot,products:snapshot.products.map(p=>toDisplayProduct(p,snapshot,mediaBaseUrl,isDemo)),railProducts:display.rail,looks:display.looks,editorial:display.editorial,
    config:{brand:settings?.brand_name??defaults.brand,logo:settings?.logo_path?imageUrl(settings.logo_path,mediaBaseUrl,true):null,whatsapp:settings?.whatsapp??'',instagram:settings?.instagram??''},
  };
}
export async function loadStorefrontSnapshot():Promise<Snapshot>{if(isDemo)return demoSnapshot();if(configurationError||!repository)throw new Error(configurationError??'Backend indisponível');return repository.snapshot(true);}
const initial=present(isDemo?demoSnapshot():emptySnapshot());
const StoreContext=createContext({...initial,isDemo,status:isDemo?'ready':'loading',error:'',refresh:async()=>{}});
export function StoreProvider({children}:{children:ReactNode}){
  const [snapshot,setSnapshot]=useState<Snapshot>(()=>isDemo?demoSnapshot():emptySnapshot());
  const [status,setStatus]=useState(isDemo?'ready':'loading'),[error,setError]=useState('');const sequence=useRef(0);
  const refresh=useCallback(async()=>{if(isDemo)return;const request=++sequence.current;try{const result=await loadStorefrontSnapshot();if(request===sequence.current){setSnapshot(result);setStatus('ready');setError('');}}catch(error){if(request===sequence.current){setSnapshot(emptySnapshot());setStatus('error');setError(error instanceof Error?error.message:'Falha ao carregar catálogo');}}},[]);
  useEffect(()=>{void refresh();const update=()=>{void refresh();};const storage=(event:StorageEvent)=>{if(event.key==='cult-four-catalog-update')update();};window.addEventListener('storage',storage);window.addEventListener('focus',update);return()=>{sequence.current++;window.removeEventListener('storage',storage);window.removeEventListener('focus',update);};},[refresh]);
  const value=useMemo(()=>({...present(snapshot),isDemo,status,error,refresh}),[snapshot,status,error,refresh]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
export const useStorefront=()=>useContext(StoreContext);
