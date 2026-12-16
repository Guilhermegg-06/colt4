import {useEffect,useState} from 'react';
import type {CSSProperties} from 'react';
import type {Snapshot,ProductImage} from '../domain/contracts';
import {displayLimits,readDisplay,sectionLabels,railCategory,selectableImage,slotImageIds} from '../domain/display';
import type {DisplaySection,DisplaySlot,StorefrontDisplay} from '../domain/display';
import type {CatalogRepository} from '../services/catalog';
import {saveDisplay} from '../services/curation';
import {Button} from './ui/button';

function Photo({image,repository,demo}:{image?:ProductImage;repository:CatalogRepository|null;demo:boolean}){
  const [url,setUrl]=useState('');
  useEffect(()=>{let active=true;setUrl('');if(image){const pending=demo?Promise.resolve(image.storage_path.startsWith('local/')?`/assets/${image.storage_path.slice(6)}`:''):repository?.preview(image);void pending?.then(value=>{if(active)setUrl(value);}).catch(()=>{});}return()=>{active=false;};},[image,repository,demo]);
  return url?<img className="curation-thumbnail" src={url} alt={image?.alt_text??''}/>:<span className="curation-no-photo">Sem foto</span>;
}
const sections=['rail','looks','editorial'] as const;
export function DisplayEditor({snapshot,repository,demo,productId,onSaved}:{snapshot:Snapshot;repository:CatalogRepository|null;demo:boolean;productId?:string;onSaved:()=>Promise<void>}){
  const row=snapshot.site_content.find(c=>c.section_key==='storefront_display');
  const [display,setDisplay]=useState(()=>readDisplay(snapshot)),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  useEffect(()=>{setDisplay(readDisplay(snapshot));},[row]);
  function change(section:DisplaySection,slots:DisplaySlot[]){setDisplay(d=>({...d,[section]:slots}) as StorefrontDisplay);setNotice('');setError('');}
  function newSlot(section:DisplaySection,id:string,slotId:string=crypto.randomUUID()):DisplaySlot{
    const photos=snapshot.product_images.filter(i=>i.product_id===id&&selectableImage(i,snapshot)).sort((a,b)=>a.sort_order-b.sort_order);
    return section==='rail'?{id:slotId,product_id:id,front_image_id:photos[0]?.id??'',back_image_id:photos[1]?.id??'',front_position:{x:50,y:50},back_position:{x:50,y:50}}:{id:slotId,product_id:id,image_id:photos[0]?.id??'',position:{x:50,y:50},label:''};
  }
  async function save(){
    if(demo||!repository)return;setBusy(true);setError('');setNotice('');
    try{
      if(sections.some(section=>display[section].some(slot=>!slot.product_id||slotImageIds(slot).some(id=>!id))))throw Error('Escolha o produto e todas as fotos de cada posição, ou retire a posição incompleta.');
      await saveDisplay(repository,display);await onSaved();localStorage.setItem('cult-four-catalog-update',String(Date.now()));setNotice('Vitrine publicada.');
    }catch(error){setError(error instanceof Error?error.message:'Não foi possível publicar a vitrine.');}finally{setBusy(false);}
  }
  return <section className="admin-list curation" aria-label={productId?'Exibição na vitrine':'Vitrine'}>
    <h2>{productId?'Exibição na vitrine':'Vitrine'}</h2>
    <p>Escolha as fotos e a ordem de cada seção. Retirar uma posição mantém o produto no catálogo. Fotos novas de produtos publicados serão publicadas antes de alterar a seleção.</p>
    {productId&&<p>Para configurar, salve o produto, envie as fotos e publique o produto e a mídia.</p>}
    <fieldset disabled={demo||busy}>
      {sections.map(section=>{
        const eligible=snapshot.products.filter(p=>(!productId||p.id===productId)&&p.status==='published'&&snapshot.categories.some(c=>c.id===p.category_id&&c.active&&(section!=='rail'||railCategory(c.slug))));
        const first=eligible[0];const entries=display[section].map((slot,index)=>({slot,index})).filter(({slot})=>!productId||slot.product_id===productId);
        return <section className="curation-section" key={section} aria-label={`Seleção: ${sectionLabels[section]}`}>
          <div className="admin-list-heading"><h3>{sectionLabels[section]}</h3><Button variant="outline" disabled={!first||display[section].length>=displayLimits[section]} onClick={()=>change(section,[...display[section],newSlot(section,first.id)])}>{({rail:'Adicionar à arara',looks:'Adicionar aos looks',editorial:'Adicionar ao editorial'})[section]}</Button></div>
          {!entries.length&&<p className="admin-empty">Nenhuma posição selecionada.{!first?' Publique um produto compatível para começar.':''}</p>}
          {entries.map(({slot,index})=>{
            const product=snapshot.products.find(p=>p.id===slot.product_id),photos=snapshot.product_images.filter(i=>i.product_id===slot.product_id&&selectableImage(i,snapshot));
            const update=(next:DisplaySlot)=>change(section,display[section].map(s=>s.id===slot.id?next:s));
            const move=(step:number)=>{const next=[...display[section]],target=index+step;if(target<0||target>=next.length)return;[next[index],next[target]]=[next[target],next[index]];change(section,next);};
            const choices='front_image_id' in slot?[{key:'front_image_id' as const,label:'Frente',point:'front_position' as const},{key:'back_image_id' as const,label:'Costas',point:'back_position' as const}]:[{key:'image_id' as const,label:section==='looks'?'Foto do look':'Foto editorial',point:'position' as const}];
            return <article className="curation-slot" key={slot.id} aria-label={`${sectionLabels[section]} ${index+1}: ${product?.name??'Produto removido'}`}>
              <div className="curation-slot-heading"><strong>{index+1}. {product?.name??'Produto removido'}</strong><span>{product?.status==='published'?'Publicado':'Indisponível — retire ou substitua esta posição'}</span></div>
              <label>Produto<select aria-label={`Produto ${sectionLabels[section]} ${index+1}`} value={slot.product_id} onChange={e=>update(newSlot(section,e.target.value,slot.id))}>{!eligible.some(p=>p.id===slot.product_id)&&<option value={slot.product_id}>{product?.name??'Produto indisponível'}</option>}{eligible.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
              {choices.map(choice=>{
                const selected=(slot as unknown as Record<string,string>)[choice.key],position=(slot as unknown as Record<string,{x:number;y:number}>)[choice.point];
                return <fieldset className="curation-photo-picker" key={choice.key}><legend>{choice.label}</legend><div className="curation-photos">{photos.map(image=><button type="button" key={image.id} aria-label={`${choice.label}: ${image.alt_text}`} aria-pressed={selected===image.id} onClick={()=>update({...slot,[choice.key]:image.id})}><Photo image={image} repository={repository} demo={demo}/><span>{image.alt_text}</span><small>{image.storage_path.startsWith('catalog-drafts/')?'Nova foto — será publicada':'Publicada'}</small></button>)}</div>{!selected&&<p>Selecione uma foto de {choice.label.toLowerCase()}.</p>}{!photos.length&&<p>Envie as fotos no detalhe do produto.</p>}<div className="curation-focus">{(['x','y'] as const).map(axis=><label key={axis}>Foco {choice.label} {axis.toUpperCase()}<input type="range" min="0" max="100" value={position[axis]} onChange={e=>update({...slot,[choice.point]:{...position,[axis]:Number(e.target.value)}})}/></label>)}</div><div className={section==="rail"?"curation-crop-preview curation-crop-rail":"curation-crop-preview"} style={{'--focus':`${position.x}% ${position.y}%`} as CSSProperties}><Photo image={photos.find(i=>i.id===selected)} repository={repository} demo={demo}/></div></fieldset>;
              })}
              <div className="admin-row-actions"><Button variant="outline" disabled={index===0} aria-label={`Mover ${sectionLabels[section]} ${index+1} para cima`} onClick={()=>move(-1)}>↑</Button><Button variant="outline" disabled={index===display[section].length-1} aria-label={`Mover ${sectionLabels[section]} ${index+1} para baixo`} onClick={()=>move(1)}>↓</Button><Button variant="ghost" onClick={()=>change(section,display[section].filter(s=>s.id!==slot.id))}>{({rail:'Retirar da arara',looks:'Retirar dos looks',editorial:'Retirar do editorial'})[section]}</Button></div>
            </article>;
          })}
        </section>;
      })}
      <Button onClick={()=>void save()}>{busy?'Publicando…':'Salvar/publicar vitrine'}</Button>
    </fieldset>
    {error&&<p role="alert" className="admin-error">{error}</p>}{notice&&<p role="status" className="admin-success">{notice}</p>}
  </section>;
}
