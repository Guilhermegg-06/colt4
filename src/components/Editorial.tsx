import { useEffect,useRef, useState } from 'react';
import { m as motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import type { PointerEvent } from 'react';
import { ArrowLeft, ArrowRight, ArrowsOutSimple } from '@phosphor-icons/react';
import { formatPrice } from '../data';
import { useStorefront } from '../services/storefront';
import type { Product } from '../data';
import { LookPhoto } from './Garment';
export function Manifesto() {
  const {snapshot}=useStorefront();
  const custom=snapshot.site_content.find(c=>c.section_key==='manifesto')?.content.lines;
  const lines=Array.isArray(custom)&&custom.every(l=>typeof l==='string')?custom:['O PRETO COMO PONTO DE PARTIDA.','O CORPO COMO MEDIDA.','TRÊS CAIMENTOS.','O SEU JEITO DE VESTIR.'];
  const ref=useRef<HTMLElement>(null);const reduce=useReducedMotion();
  const {scrollYProgress}=useScroll({target:ref,offset:['start end','end start']});
  const y=useTransform(scrollYProgress,[0,1],[45,-45]);
  return <section ref={ref} id="sobre" className="manifesto"><motion.div style={{y:reduce?0:y}}><p className="eyebrow">CULT FOUR</p><h2>{lines.map((line,i)=><span key={i} style={{color:i===lines.length-1?undefined:'inherit',display:'block'}}>{String(line)}</span>)}</h2></motion.div></section>;
}
export function GlassEditorial({onOpen}:{onOpen:(p:Product)=>void}) {
  const {editorial:products,isDemo}=useStorefront();
  const [index,setIndex]=useState(0);const [lensOn,setLensOn]=useState(false);
  const frame=useRef<HTMLDivElement>(null);const reduce=useReducedMotion();
  const x=useMotionValue(50),y=useMotionValue(50);
  const sx=useSpring(x,{stiffness:180,damping:24}),sy=useSpring(y,{stiffness:180,damping:24});
  const left=useTransform(reduce?x:sx,v=>`${v}%`),top=useTransform(reduce?y:sy,v=>`${v}%`);
  const current=index%Math.max(1,products.length),product=products[current];const next=products[(current+1)%Math.max(1,products.length)];
  useEffect(()=>{setIndex(i=>products.length?i%products.length:0);},[products.length]);
  function move(e:PointerEvent<HTMLDivElement>){if((e.target as Element).closest('button')){setLensOn(false);return;}const b=e.currentTarget.getBoundingClientRect();x.set((e.clientX-b.left)/b.width*100);y.set((e.clientY-b.top)/b.height*100);setLensOn(true);}
  if(!product||!next)return null;
  return <section id="editorial" className="editorial-section"><div className="section-heading"><h2>OUTRA PERSPECTIVA.</h2><p>Mova a lente. Descubra outro caimento.</p></div><div ref={frame} className="glass-frame" onPointerMove={move} onPointerLeave={()=>setLensOn(false)} onPointerDown={e=>{move(e);setLensOn(true);}}>
      <motion.div key={product.slotId??current} className={`editorial-base ${isDemo?`editorial-scene scene-${current}`:'editorial-selected'}`} initial={reduce||current===0?false:{opacity:0}} animate={{opacity:1}} transition={{duration:reduce?0:.45}} role={isDemo?'img':undefined} aria-label={isDemo?'Editorial em preto e branco com camiseta básica preta em arquitetura de concreto':undefined}>{!isDemo&&<LookPhoto product={product}/>}</motion.div>
      <motion.div className={`glass-lens ${lensOn?'visible':''}`} style={{left,top}} aria-hidden="true"><div className="lens-photo"><LookPhoto product={next}/></div><span className="lens-shine"/></motion.div>
      <div className="lens-instruction"><ArrowsOutSimple size={20}/><span>Arraste a lente</span></div>
      <div className="editorial-caption"><div><span className="eyebrow">EM MOVIMENTO</span><h3>{(isDemo?product.name.replace('Camiseta ',''):product.name).toUpperCase()}</h3></div><div className="editorial-actions"><div><button disabled={products.length<2} className="icon-button" aria-label="Imagem editorial anterior" onClick={()=>setIndex(i=>(i+products.length-1)%products.length)}><ArrowLeft/></button><span>{String(current+1).padStart(2,'0')} / {String(products.length).padStart(2,'0')}</span><button disabled={products.length<2} className="icon-button" aria-label="Próxima imagem editorial" onClick={()=>setIndex(i=>(i+1)%products.length)}><ArrowRight/></button></div><button className="light-button" onClick={()=>onOpen(product)}>{isDemo?'Ver a camiseta':'Ver o produto'}</button></div></div>
    </div></section>;
}
export function Catalog({onOpen}:{onOpen:(p:Product)=>void}) {
  const {products,snapshot,isDemo}=useStorefront();
  const [category,setCategory]=useState(''),[search,setSearch]=useState('');
  const filtered=products.filter(p=>(!category||p.categoryId===category)&&p.name.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')));
  return <section id="colecao" className="catalog-section"><div className="section-heading"><h2>{isDemo?'TRÊS FORMAS. UM ESSENCIAL.':'COLEÇÃO CULT FOUR.'}</h2><p>Explore a coleção</p></div><div className="catalog-controls"><label>Categoria<select aria-label="Filtrar por categoria" value={category} onChange={e=>setCategory(e.target.value)}><option value="">Todas</option>{snapshot.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Buscar<input type="search" aria-label="Buscar produtos" placeholder="Nome do produto" value={search} onChange={e=>setSearch(e.target.value)}/></label></div>{filtered.length===0&&<p className="catalog-empty">Nenhum produto disponível para esta seleção.</p>}<div className="product-grid">{filtered.map(p=><article className="catalog-product" key={p.id}><button className="catalog-image" onClick={()=>onOpen(p)} aria-label={`Ver ${p.name}`}><LookPhoto product={p}/><span className="view-product">Experimentar <ArrowsOutSimple size={18}/></span></button><div className="catalog-info"><div><h3><button onClick={()=>onOpen(p)}>{p.name}</button></h3><p>{p.fit}</p></div><span>{formatPrice(p.price)}</span></div></article>)}</div></section>;
}
