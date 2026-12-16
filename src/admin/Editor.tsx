import { useEffect,useRef,useState } from 'react';
import type { FormEvent } from 'react';
import type { AttributeValues,Snapshot,TableName } from '../domain/contracts';
import { Button } from './ui/button';
type Field={key:string;label:string;type?:'text'|'textarea'|'number'|'money'|'checkbox'|'select'|'json';options?:{value:string;label:string}[];optional?:boolean};
type RecordValue=Record<string,unknown>;
export function moneyToCents(value:unknown):number|null{
  if(value===''||value===null||value===undefined)return null;
  const normalized=String(value).trim().replace(',','.');
  if(!/^\d+(\.\d{1,2})?$/.test(normalized))throw new Error('Preço inválido. Use até duas casas decimais.');
  return Math.round(Number(normalized)*100);
}
export function Editor({table,record,defaults={},snapshot,onSave,onCancel}:{table:TableName;record?:RecordValue;defaults?:RecordValue;snapshot:Snapshot;onSave:(value:RecordValue)=>Promise<void>;onCancel:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [value,setValue]=useState<RecordValue>(()=>{const v={...defaults,...record};for(const key of ['price_cents','promotional_price_cents'])if(v[key]!==undefined&&v[key]!==null)v[key]=(Number(v[key])/100).toFixed(2);if(table==='site_content')v.content=JSON.stringify(v.content??{},null,2);if(table==='category_attributes')v.options=Array.isArray(v.options)?v.options.join('\n'):'';return v;});
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{dialog.current?.showModal();return()=>dialog.current?.close();},[]);
  const set=(key:string,v:unknown)=>setValue(current=>({...current,[key]:v}));
  const option=(rows:{id:string;name?:string;sku?:string}[])=>rows.map(row=>({value:row.id,label:row.name??row.sku??row.id}));
  const status={key:'status',label:'Publicação',type:'select' as const,options:[{value:'draft',label:'Rascunho'},{value:'published',label:'Publicado'},{value:'archived',label:'Arquivado'}]};
  const fields:Record<TableName,Field[]>={
    categories:[{key:'name',label:'Nome'},{key:'slug',label:'Slug'},{key:'parent_id',label:'Categoria pai',type:'select',optional:true,options:option(snapshot.categories.filter(c=>c.id!==record?.id))},{key:'sort_order',label:'Ordem',type:'number'},{key:'active',label:'Ativa',type:'checkbox'}],
    category_attributes:[{key:'key',label:'Chave do atributo'},{key:'label',label:'Rótulo'},{key:'type',label:'Tipo',type:'select',options:[{value:'text',label:'Texto'},{value:'number',label:'Número'},{value:'select',label:'Seleção'},{value:'boolean',label:'Sim / não'}]},{key:'scope',label:'Aplicar em',type:'select',options:[{value:'product',label:'Produto'},{value:'variant',label:'Variante'}]},{key:'required',label:'Obrigatório',type:'checkbox'},{key:'options',label:'Opções (uma por linha, para seleção)',type:'textarea',optional:true}],
    products:[{key:'category_id',label:'Categoria',type:'select',options:option(snapshot.categories)},{key:'name',label:'Nome'},{key:'slug',label:'Slug'},{key:'brand',label:'Marca'},{key:'description',label:'Descrição',type:'textarea',optional:true},{key:'price_cents',label:'Preço (R$)',type:'money'},{key:'promotional_price_cents',label:'Preço promocional (R$)',type:'money',optional:true},status,{key:'featured',label:'Destaque',type:'checkbox'}],
    product_variants:[{key:'sku',label:'SKU'},{key:'price_cents',label:'Preço da variante (R$, opcional)',type:'money',optional:true},{key:'stock_quantity',label:'Estoque',type:'number'},{key:'active',label:'Ativa',type:'checkbox'}],
    product_images:[{key:'alt_text',label:'Descrição acessível'},{key:'sort_order',label:'Ordem',type:'number'},{key:'variant_id',label:'Variante da imagem',type:'select',optional:true,options:option(snapshot.product_variants.filter(v=>v.product_id===value.product_id))}],
    site_content:[{key:'section_key',label:'Chave da seção'},{key:'content',label:'Conteúdo JSON',type:'json'},status,{key:'sort_order',label:'Ordem',type:'number'}],
    store_settings:[{key:'brand_name',label:'Nome da marca'},{key:'logo_path',label:'Caminho de logo publicado',optional:true},{key:'whatsapp',label:'WhatsApp (DDI + DDD + número)',optional:true},{key:'instagram',label:'Instagram (https://)',optional:true}],
  };
  const parentProduct=snapshot.products.find(p=>p.id===value.product_id);
  const category=table==='products'?value.category_id:parentProduct?.category_id;
  const scope=table==='products'?'product':'variant';
  const definitions=['products','product_variants'].includes(table)?snapshot.category_attributes.filter(a=>a.category_id===category&&a.scope===scope):[];
  const attributes=(value.attributes??{}) as AttributeValues;
  function attr(key:string,newValue:unknown){const next={...attributes};if(newValue==='')delete next[key];else next[key]=newValue as string|number|boolean;set('attributes',next);}
  async function submit(e:FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError('');try{
    const result={...value};
    for(const field of fields[table]){
      if(field.type==='money')result[field.key]=moneyToCents(value[field.key]);
      if(field.type==='number')result[field.key]=Number(value[field.key]??0);
      if(field.type==='checkbox')result[field.key]=!!value[field.key];
      if(field.optional&&['parent_id','variant_id','logo_path'].includes(field.key)&&!value[field.key])result[field.key]=null;
      if(field.type==='json')result[field.key]=JSON.parse(String(value[field.key]??'{}'));
    }
    if(table==='category_attributes')result.options=String(value.options??'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    if(definitions.length){result.attributes={...attributes};for(const d of definitions)if(d.type==='boolean'&&attributes[d.key]===undefined)(result.attributes as AttributeValues)[d.key]=false;}
    await onSave(result);
  }catch(error){setError(error instanceof Error?error.message:'Não foi possível salvar');}finally{setBusy(false);}}
  return <dialog ref={dialog} className="admin-editor" onCancel={onCancel} aria-labelledby="editor-title"><form onSubmit={submit}><h2 id="editor-title">{record?'Editar registro':'Novo registro'}</h2><fieldset disabled={busy} className="admin-fields">{fields[table].map(field=><label key={field.key} className={field.type==='checkbox'?'check-field':''}>{field.type==='checkbox'?<><input aria-label={field.label} type="checkbox" checked={!!value[field.key]} onChange={e=>set(field.key,e.target.checked)}/>{field.label}</>:<>{field.label}{field.type==='select'?<select aria-label={field.label} required={!field.optional} value={String(value[field.key]??'')} onChange={e=>{set(field.key,e.target.value);if(field.key==='category_id')set('attributes',{});}}><option value="">{field.optional?'Nenhuma':'Selecione'}</option>{field.options?.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>:field.type==='textarea'||field.type==='json'?<textarea aria-label={field.label} required={!field.optional} rows={field.type==='json'?8:3} value={String(value[field.key]??'')} onChange={e=>set(field.key,e.target.value)}/>:<input aria-label={field.label} required={!field.optional} type={field.type==='number'?'number':'text'} min={field.type==='number'?0:undefined} step={field.type==='number'?1:undefined} inputMode={field.type==='money'?'decimal':undefined} value={String(value[field.key]??'')} onChange={e=>set(field.key,e.target.value)}/>}</>}</label>)}
    {definitions.length>0&&<section className="dynamic-fields"><h3>Atributos da categoria</h3>{definitions.map(field=><label key={field.id} className={field.type==='boolean'?'check-field':''}>{field.type==='boolean'?<><input type="checkbox" checked={attributes[field.key]===true} onChange={e=>attr(field.key,e.target.checked)}/>{field.label}</>:<>{field.label}{field.required?' *':''}{field.type==='select'?<select aria-label={field.label+(field.required?' *':'')} value={String(attributes[field.key]??'')} onChange={e=>attr(field.key,e.target.value)}><option value="">Selecione</option>{field.options.map(o=><option key={o} value={o}>{o}</option>)}</select>:<input aria-label={field.label+(field.required?' *':'')} type={field.type==='number'?'number':'text'} step="any" value={String(attributes[field.key]??'')} onChange={e=>attr(field.key,e.target.value===''?'':field.type==='number'?Number(e.target.value):e.target.value)}/>}</>}</label>)}</section>}
    {table==='products'&&<section className="dynamic-fields"><h3>Exibição na vitrine</h3><p>Após salvar, abra Variantes e imagens para escolher as fotos da arara, dos looks e do editorial. A configuração pode ser concluída depois do envio das imagens.</p></section>}</fieldset>{error&&<p role="alert" className="admin-error">{error}</p>}<div className="admin-form-actions"><Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Cancelar</Button><Button type="submit" disabled={busy}>{busy?'Salvando…':'Salvar'}</Button></div></form></dialog>;
}
