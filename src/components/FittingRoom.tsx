import { useEffect, useRef, useState } from 'react';
import { m as motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, Pause, Play, Plus } from '@phosphor-icons/react';
import { formatPrice } from '../data';
import { useStorefront } from '../services/storefront';
import type { Product } from '../data';
import { Garment, LookPhoto } from './Garment';
export default function FittingRoom({onOpen}:{onOpen:(p:Product)=>void}) {
  const {looks,isDemo}=useStorefront();
  const [index,setIndex]=useState(0);
  const [playing,setPlaying]=useState(false);
  const [visible,setVisible]=useState(false);
  const section=useRef<HTMLElement>(null);
  const startX=useRef<number|null>(null);
  const swiped=useRef(false);
  const reduce=useReducedMotion();
  const product=looks[index%Math.max(1,looks.length)]?.product;
  const step=(n:number)=>setIndex(i=>(i+n+looks.length)%looks.length);
  useEffect(()=>{if(!section.current)return;const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{threshold:.35});observer.observe(section.current);return()=>observer.disconnect();},[]);
  useEffect(()=>{if(!playing||reduce||!visible)return;const timer=window.setInterval(()=>setIndex(i=>(i+1)%looks.length),4500);return()=>window.clearInterval(timer);},[playing,reduce,visible]);
  if(!product)return null;
  return <section ref={section} id="provador" className="fitting-section" aria-label="Provador interativo">
    <div className="fitting-main">
      <div className="fitting-heading"><h2>ENCONTRE SUA FORMA.</h2><p>Oito looks. Três caimentos. Clique no do meio.</p></div>
      <div className="look-stage" role="region" aria-label="Looks da coleção" aria-roledescription="carrossel de looks" tabIndex={0} onKeyDown={e=>{if(e.key==='ArrowLeft'){e.preventDefault();step(-1);}if(e.key==='ArrowRight'){e.preventDefault();step(1);}}} onPointerDown={e=>{startX.current=e.clientX;swiped.current=false;}} onPointerCancel={()=>{startX.current=null;}} onPointerUp={e=>{if(startX.current!==null&&Math.abs(e.clientX-startX.current)>35){swiped.current=true;step(e.clientX<startX.current?1:-1);}startX.current=null;}}>
        {[-2,-1,0,1,2].map(relative=>{const look=looks[(index+relative+looks.length)%looks.length];return <motion.button initial={false} key={relative} className={`look-figure relative-${relative}`} aria-label={relative===0?`Experimentar ${look.product.name}`:`${relative<0?'Look anterior':'Próximo look'}: ${look.label}`} onClick={()=>{if(swiped.current){swiped.current=false;return;}relative===0?onOpen(product):step(relative);}} animate={{scale:relative===0?1:.79,opacity:relative===0?1:Math.abs(relative)===1?.6:.28,filter:relative===0?'blur(0px)':'blur(3px)'}} transition={{duration:reduce?0:.5}}><LookPhoto product={look.product}/></motion.button>;})}
      </div>
      <div className="look-controls"><button className="icon-button" aria-label="Look anterior" onClick={()=>step(-1)}><ArrowLeft/></button><div className="look-timeline" aria-label="Sequência de looks">{looks.map((look,i)=><button key={look.id} className={i===index?'active':''} onClick={()=>setIndex(i)} aria-label={`Look ${i+1}: ${look.label}`} aria-current={i===index?'true':undefined}><span>{String(i+1).padStart(2,'0')}</span>{i===index&&<span className="look-name">{look.label}</span>}</button>)}</div><button className="icon-button play-button" aria-label={playing?'Pausar looks':'Reproduzir looks'} aria-pressed={playing} disabled={!!reduce} onClick={()=>setPlaying(!playing)}>{playing?<Pause/>:<Play/>}</button><button className="icon-button" aria-label="Próximo look" onClick={()=>step(1)}><ArrowRight/></button></div>
    </div>
    <aside className="look-sidebar"><div><p className="sidebar-title">Vista o essencial</p><div className="look-product"><div className="product-thumb"><Garment product={product}/></div><div><h3>{product.name}</h3><p>{product.fit}</p><span>{formatPrice(product.price)}</span></div><button className="icon-button" aria-label={`Detalhes de ${product.name}`} onClick={()=>onOpen(product)}><Plus size={18}/></button></div><p className="look-note">Preto. Sem estampas.<br/>O caimento faz a diferença.</p></div><div className="sidebar-purchase"><p><span>{product.availability}</span><strong>{formatPrice(product.price)}</strong></p><button className="solid-button" onClick={()=>onOpen(product)}>Escolher tamanho</button><small>{isDemo?'Vitrine demonstrativa. Calças e calçados não estão à venda.':'Consulte as opções e a disponibilidade do produto.'}</small></div></aside>
  </section>;
}
