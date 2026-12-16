import { useEffect,useRef,useState } from 'react';
import { m as motion,useReducedMotion } from 'motion/react';
import { ArrowClockwise,Check,ShoppingBag,X } from '@phosphor-icons/react';
import type { Product } from '../data';
import { formatPrice } from '../data';
import {unitPrice} from '../domain/cart';
import { imageUrl } from '../domain/presentation';
import { useStorefront } from '../services/storefront';
import {mediaBaseUrl} from '../services/client';
import {useCart} from '../services/cart';
import { Garment } from './Garment';
export default function ProductDialog({product,onClose}:{product:Product;onClose:()=>void}){
  const {config,isDemo,snapshot}=useStorefront(),cart=useCart();
  const dialog=useRef<HTMLDialogElement>(null),start=useRef<number|null>(null);
  const variants=product.variants??[];
  const initial=variants.find(v=>v.attributes.tamanho==='M'&&v.stock_quantity>0)??variants.find(v=>v.stock_quantity>0)??variants[0];
  const [variantId,setVariantId]=useState(initial?.id??''),[quantity,setQuantity]=useState(1),[back,setBack]=useState(false);
  const reduce=useReducedMotion();const variant=variants.find(v=>v.id===variantId);
  const [purchaseError,setPurchaseError]=useState('');
  const price=product.record&&variant?unitPrice(product.record,variant)/100:product.price;
  const orderError=!variant||!product.record?'Produto sem variante disponível':!Number.isSafeInteger(quantity)||quantity<1||quantity>Math.min(999,variant.stock_quantity)?'Quantidade fora do estoque disponível':'';
  const variantImages=snapshot.product_images.filter(i=>i.product_id===product.id&&i.variant_id===variantId).sort((a,b)=>a.sort_order-b.sort_order);
  const displayed=variantImages.length?{...product,imageMode:'photo' as const,focal:undefined,images:{...product.images,front:imageUrl(variantImages[0].storage_path,mediaBaseUrl,isDemo),back:imageUrl((variantImages[1]??variantImages[0]).storage_path,mediaBaseUrl,isDemo)}}:product;
  const flip=displayed.imageMode!=='photo'||displayed.images.back!==displayed.images.front;
  useEffect(()=>{dialog.current?.showModal();const old=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=old;};},[]);
  function add(){if(orderError||!variant)return;setPurchaseError('');try{cart.add(product.id,variant.id,quantity);onClose();cart.setOpen(true);}catch(error){setPurchaseError(error instanceof Error?error.message:'Não foi possível adicionar o produto.');}}
  function select(id:string){setVariantId(id);setQuantity(1);setBack(false);setPurchaseError('');}
  return <dialog ref={dialog} className="product-dialog" onClose={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose();}} aria-labelledby="product-title"><div className="dialog-layout">
    <button className="dialog-close icon-button" aria-label="Fechar produto" onClick={onClose}><X size={24}/></button>
    <div className="dialog-visual"><span className="eyebrow">{back?'COSTAS':'FRENTE'}</span><div className="product-turntable" onPointerDown={e=>{start.current=e.clientX;}} onPointerUp={e=>{if(flip&&start.current!==null&&Math.abs(e.clientX-start.current)>35)setBack(!back);start.current=null;}}>
      {displayed.images.front?<motion.div className="turntable-plane" animate={{rotateY:back?180:0}} transition={{duration:reduce?0:.65,ease:[.22,1,.36,1]}}><div className="product-face"><Garment product={displayed}/></div><div className="product-face back-face"><Garment product={displayed} back/></div></motion.div>:<p>Imagem ainda não disponível.</p>}
    </div>{flip&&<button className="flip-button" onClick={()=>setBack(!back)}><ArrowClockwise size={19}/>{back?'Ver frente':'Ver costas'}</button>}</div>
    <div className="dialog-details"><p className="eyebrow">{config.brand}</p><h2 id="product-title">{product.name}</h2><p className="dialog-price">{formatPrice(price)}</p><p className="product-description">{product.description}</p>
      <dl className="product-attributes">{Object.entries(product.attributes??{cor:'Preto'}).filter(([key])=>key!=='imersivo').map(([key,value])=><div key={key}><dt>{key.replace(/_/g,' ')}</dt><dd>{typeof value==='boolean'?(value?'Sim':'Não'):String(value)}</dd></div>)}</dl>
      <fieldset className="sizes"><legend>{variants.every(v=>'tamanho' in v.attributes)?'Tamanho':'Opções'}</legend>{variants.map(v=><button key={v.id} type="button" aria-pressed={variantId===v.id} disabled={!v.active||v.stock_quantity<1} onClick={()=>select(v.id)}>{Object.values(v.attributes).join(' / ')||'Padrão'}</button>)}</fieldset>
      {variant&&<label className="order-quantity">Quantidade<input aria-label="Quantidade" type="number" min={1} max={Math.min(999,variant.stock_quantity)} step={1} value={quantity} onChange={e=>{setQuantity(Number(e.target.value));setPurchaseError('');}}/></label>}
      <p className="availability"><Check size={15}/>{purchaseError||orderError||`${product.availability}${isDemo?' no catálogo demonstrativo':''}`}</p><button className="solid-button purchase-button" onClick={add} disabled={!!orderError||product.availability!=='Disponível'}><ShoppingBag size={20}/>Adicionar ao carrinho</button>
      {isDemo&&<small className="demo-note">Modo demonstração. Nenhuma mensagem será enviada.</small>}
    </div></div></dialog>;
}
