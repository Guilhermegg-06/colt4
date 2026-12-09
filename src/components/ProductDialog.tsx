import { useEffect,useRef,useState } from 'react';
import { m as motion,useReducedMotion } from 'motion/react';
import { ArrowClockwise,Check,WhatsappLogo,X } from '@phosphor-icons/react';
import type { Product } from '../data';
import { formatPrice } from '../data';
import { purchaseLink } from '../config';
import { buildOrder } from '../domain/order';
import { imageUrl } from '../domain/presentation';
import { useStorefront } from '../services/storefront';
import { publicSupabase } from '../services/client';
import { productSchema,variantSchema } from '../domain/contracts';
import { Garment } from './Garment';
export default function ProductDialog({product,onClose}:{product:Product;onClose:()=>void}){
  const {config,isDemo,snapshot,refresh}=useStorefront();
  const dialog=useRef<HTMLDialogElement>(null),start=useRef<number|null>(null);
  const variants=product.variants??[];
  const initial=variants.find(v=>v.attributes.tamanho==='M'&&v.stock_quantity>0)??variants.find(v=>v.stock_quantity>0)??variants[0];
  const [variantId,setVariantId]=useState(initial?.id??''),[quantity,setQuantity]=useState(1),[back,setBack]=useState(false),[demo,setDemo]=useState(false),[copied,setCopied]=useState(false),[legacySize,setLegacySize]=useState('M');
  const reduce=useReducedMotion();const variant=variants.find(v=>v.id===variantId);
  const [purchaseError,setPurchaseError]=useState(''),[purchasing,setPurchasing]=useState(false);
  let link:string|null=null,message='',orderError='';let price=product.price;
  try{
    if(product.record){if(!variant)throw new Error('Produto sem variante disponível');const order=buildOrder(product.record,variant,quantity,config.whatsapp);link=order.url;message=order.message;price=order.unitCents/100;}
    else{link=purchaseLink(product.name,legacySize,formatPrice(price),config.whatsapp);message=`Olá, CULT FOUR! Tenho interesse na ${product.name}, tamanho ${legacySize}, cor preta, por ${formatPrice(price)}. Gostaria de confirmar a disponibilidade.`;}
  }catch(error){orderError=error instanceof Error?error.message:'Produto indisponível';}
  const variantImages=snapshot.product_images.filter(i=>i.product_id===product.id&&i.variant_id===variantId).sort((a,b)=>a.sort_order-b.sort_order);
  const displayed=variantImages.length?{...product,imageMode:'photo' as const,images:{...product.images,front:imageUrl(variantImages[0].storage_path,import.meta.env.VITE_SUPABASE_URL),back:imageUrl((variantImages[1]??variantImages[0]).storage_path,import.meta.env.VITE_SUPABASE_URL)}}:product;
  const flip=displayed.imageMode!=='photo'||displayed.images.back!==displayed.images.front;
  useEffect(()=>{dialog.current?.showModal();const old=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=old;};},[]);
  async function buy(){
    if(orderError||purchasing)return;setPurchasing(true);setPurchaseError('');
    try{
      if(!isDemo&&product.record&&variant&&publicSupabase){
        const [p,v]=await Promise.all([publicSupabase.from('products').select('*').eq('id',product.id).eq('status','published').maybeSingle(),publicSupabase.from('product_variants').select('*').eq('id',variant.id).eq('active',true).maybeSingle()]);
        if(p.error||v.error||!p.data||!v.data)throw new Error('Produto ou variante não está mais disponível');
        const freshProduct=productSchema.parse(p.data),freshVariant=variantSchema.parse(v.data);
        const checked=buildOrder({...freshProduct,id:product.id},{...freshVariant,id:variant.id},quantity,config.whatsapp);
        if(checked.unitCents!==Math.round(price*100)){await refresh();throw new Error('O preço mudou. Feche e abra o produto para conferir o valor atualizado.');}
        link=checked.url;
      }
      if(link)window.open(link,'_blank','noopener,noreferrer');else setDemo(true);
    }catch(error){setPurchaseError(error instanceof Error?error.message:'Não foi possível confirmar a disponibilidade');}finally{setPurchasing(false);}
  }
  function select(id:string){setVariantId(id);setQuantity(1);setDemo(false);setCopied(false);setBack(false);setPurchaseError('');}
  return <dialog ref={dialog} className="product-dialog" onClose={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose();}} aria-labelledby="product-title"><div className="dialog-layout">
    <button className="dialog-close icon-button" aria-label="Fechar produto" onClick={onClose}><X size={24}/></button>
    <div className="dialog-visual"><span className="eyebrow">{back?'COSTAS':'FRENTE'}</span><div className="product-turntable" onPointerDown={e=>{start.current=e.clientX;}} onPointerUp={e=>{if(flip&&start.current!==null&&Math.abs(e.clientX-start.current)>35)setBack(!back);start.current=null;}}>
      {displayed.images.front?<motion.div className="turntable-plane" animate={{rotateY:back?180:0}} transition={{duration:reduce?0:.65,ease:[.22,1,.36,1]}}><div className="product-face"><Garment product={displayed}/></div><div className="product-face back-face"><Garment product={displayed} back/></div></motion.div>:<p>Imagem ainda não disponível.</p>}
    </div>{flip&&<button className="flip-button" onClick={()=>setBack(!back)}><ArrowClockwise size={19}/>{back?'Ver frente':'Ver costas'}</button>}</div>
    <div className="dialog-details"><p className="eyebrow">{config.brand}</p><h2 id="product-title">{product.name}</h2><p className="dialog-price">{formatPrice(price)}</p><p className="product-description">{product.description}</p>
      <dl className="product-attributes">{Object.entries(product.attributes??{cor:'Preto'}).filter(([key])=>key!=='imersivo').map(([key,value])=><div key={key}><dt>{key.replace(/_/g,' ')}</dt><dd>{typeof value==='boolean'?(value?'Sim':'Não'):String(value)}</dd></div>)}</dl>
      <fieldset className="sizes"><legend>{variants.every(v=>'tamanho' in v.attributes)?'Tamanho':'Opções'}</legend>{variants.length?variants.map(v=><button key={v.id} type="button" aria-pressed={variantId===v.id} disabled={!v.active||v.stock_quantity<1} onClick={()=>select(v.id)}>{Object.values(v.attributes).join(' / ')||'Padrão'}</button>):!product.record&&product.sizes.map(size=><button key={size} type="button" aria-pressed={legacySize===size} onClick={()=>{setLegacySize(size);setDemo(false);}}>{size}</button>)}</fieldset>
      {variant&&<label className="order-quantity">Quantidade<input aria-label="Quantidade" type="number" min={1} max={variant.stock_quantity} step={1} value={quantity} onChange={e=>{setQuantity(Number(e.target.value));setDemo(false);setPurchaseError('');}}/></label>}
      <p className="availability"><Check size={15}/>{purchaseError||orderError||`${product.availability}${isDemo?' no catálogo demonstrativo':''}`}</p><button className="solid-button purchase-button" onClick={()=>void buy()} disabled={purchasing||!!orderError||product.availability!=='Disponível'}><WhatsappLogo size={20}/>{purchasing?'Confirmando…':link?'Consultar no WhatsApp':'Simular pedido no WhatsApp'}</button>
      {!config.whatsapp&&<small className="demo-note">Modo demonstração. Nenhuma mensagem será enviada.</small>}{demo&&<div className="demo-order" role="status"><strong>Prévia do pedido</strong><p>{message}</p><button className="text-link" onClick={async()=>{try{await navigator.clipboard.writeText(message);setCopied(true);}catch{setCopied(false);}}}>{copied?'Mensagem copiada':'Copiar mensagem'}</button></div>}
    </div></div></dialog>;
}
