import { useRef, useState } from 'react';
import { m as motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import type { PointerEvent } from 'react';
import { ArrowLeft, ArrowRight, ArrowsOutSimple } from '@phosphor-icons/react';
import { products, formatPrice } from '../data';
import type { Product } from '../data';
import { LookPhoto } from './Garment';
export function Manifesto() {
  const ref=useRef<HTMLElement>(null);const reduce=useReducedMotion();
  const {scrollYProgress}=useScroll({target:ref,offset:['start end','end start']});
  const y=useTransform(scrollYProgress,[0,1],[45,-45]);
  return <section ref={ref} id="sobre" className="manifesto"><motion.div style={{y:reduce?0:y}}><p className="eyebrow">CULT FOUR</p><h2>O PRETO COMO PONTO DE PARTIDA.<br/>O CORPO COMO MEDIDA.<br/>TRÊS CAIMENTOS.<br/><span>O SEU JEITO DE VESTIR.</span></h2></motion.div></section>;
}
export function GlassEditorial({onOpen}:{onOpen:(p:Product)=>void}) {
  const [index,setIndex]=useState(0);const [lensOn,setLensOn]=useState(false);
  const frame=useRef<HTMLDivElement>(null);const reduce=useReducedMotion();
  const x=useMotionValue(50),y=useMotionValue(50);
  const sx=useSpring(x,{stiffness:180,damping:24}),sy=useSpring(y,{stiffness:180,damping:24});
  const left=useTransform(reduce?x:sx,v=>`${v}%`),top=useTransform(reduce?y:sy,v=>`${v}%`);
  const product=products[index];const next=products[(index+1)%products.length];
  function move(e:PointerEvent<HTMLDivElement>){if((e.target as Element).closest('button')){setLensOn(false);return;}const b=e.currentTarget.getBoundingClientRect();x.set((e.clientX-b.left)/b.width*100);y.set((e.clientY-b.top)/b.height*100);setLensOn(true);}
  return <section id="editorial" className="editorial-section"><div className="section-heading"><h2>OUTRA PERSPECTIVA.</h2><p>Mova a lente. Descubra outro caimento.</p></div><div ref={frame} className="glass-frame" onPointerMove={move} onPointerLeave={()=>setLensOn(false)} onPointerDown={e=>{move(e);setLensOn(true);}}>
      <motion.div key={index} className={`editorial-base editorial-scene scene-${index}`} initial={reduce||index===0?false:{opacity:0}} animate={{opacity:1}} transition={{duration:reduce?0:.45}} role="img" aria-label="Editorial em preto e branco com camiseta básica preta em arquitetura de concreto"/>
      <motion.div className={`glass-lens ${lensOn?'visible':''}`} style={{left,top}} aria-hidden="true"><div className="lens-photo"><LookPhoto product={next}/></div><span className="lens-shine"/></motion.div>
      <div className="lens-instruction"><ArrowsOutSimple size={20}/><span>Arraste a lente</span></div>
      <div className="editorial-caption"><div><span className="eyebrow">EM MOVIMENTO</span><h3>{product.name.replace('Camiseta ','').toUpperCase()}</h3></div><div className="editorial-actions"><div><button className="icon-button" aria-label="Imagem editorial anterior" onClick={()=>setIndex(i=>(i+2)%3)}><ArrowLeft/></button><span>{String(index+1).padStart(2,'0')} / 03</span><button className="icon-button" aria-label="Próxima imagem editorial" onClick={()=>setIndex(i=>(i+1)%3)}><ArrowRight/></button></div><button className="light-button" onClick={()=>onOpen(product)}>Ver a camiseta</button></div></div>
    </div></section>;
}
export function Catalog({onOpen}:{onOpen:(p:Product)=>void}) {
  return <section id="colecao" className="catalog-section"><div className="section-heading"><h2>TRÊS FORMAS. UM ESSENCIAL.</h2><p>Explore a coleção</p></div><div className="product-grid">{products.map(p=><article className="catalog-product" key={p.id}><button className="catalog-image" onClick={()=>onOpen(p)} aria-label={`Ver ${p.name}`}><LookPhoto product={p}/><span className="view-product">Experimentar <ArrowsOutSimple size={18}/></span></button><div className="catalog-info"><div><h3><button onClick={()=>onOpen(p)}>{p.name}</button></h3><p>{p.fit}</p></div><span>{formatPrice(p.price)}</span></div></article>)}</div></section>;
}
