import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { m as motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import type { MotionValue } from 'motion/react';
import { ArrowDown, HandGrabbing } from '@phosphor-icons/react';
import { formatPrice } from '../data';
import { useStorefront } from '../services/storefront';
import type { Product } from '../data';
import { Garment } from './Garment';

function RailPiece({product,index,active,base,isDemo,scale,dragPosition,onActive,onOpen}:{product:Product;index:number;active:number|null;base:number;isDemo:boolean;scale:number;dragPosition:MotionValue<number>;onActive:(index:number|null)=>void;onOpen:(p:Product)=>void}) {
  const reduce=useReducedMotion();
  const offset=useMotionValue(0);
  const x=useSpring(offset,{stiffness:220,damping:25});
  const swing=useMotionValue(0);
  const rotate=useSpring(swing,{stiffness:160,damping:9});
  const pointer=useRef<{id:number;x:number;y:number;offset:number;moved:boolean}|null>(null);
  const releasedDrag=useRef(false);
  const distance=active===null?0:index-active;
  const neighbor=active===null||active===index?0:Math.sign(distance)*Math.max(0,64-Math.abs(distance)*13);
  const front=active===index;
  const collision=useMotionValue(neighbor);
  const push=useSpring(collision,{stiffness:150,damping:19});
  const mounted=useRef(false);
  useEffect(()=>{
    collision.set(neighbor);
    if(mounted.current&&!reduce)swing.set(active!==null&&active!==index?Math.sign(distance)*Math.max(0,5-Math.abs(distance)):0);
    mounted.current=true;
    const settle=window.setTimeout(()=>swing.set(0),180);
    const unsubscribe=dragPosition.on('change',position=>{
      if(position<0||active===index){collision.set(neighbor);swing.set(0);return;}
      const gap=base+offset.get()-position;
      collision.set(Math.sign(gap)*Math.max(0,100-Math.abs(gap)*.65));
      if(!reduce)swing.set(Math.sign(gap)*Math.max(0,8-Math.abs(gap)*.035));
    });
    return()=>{window.clearTimeout(settle);unsubscribe();};
  },[active,index,base,neighbor,distance,collision,dragPosition,offset,reduce,swing]);
  function down(e:PointerEvent<HTMLButtonElement>) {
    if(e.button!==0)return;
    pointer.current={id:e.pointerId,x:e.clientX,y:e.clientY,offset:offset.get(),moved:false};
    releasedDrag.current=false;
    e.currentTarget.setPointerCapture(e.pointerId);
    onActive(index);
    dragPosition.set(base+offset.get());
  }
  function move(e:PointerEvent<HTMLButtonElement>) {
    const p=pointer.current;if(!p)return;
    const dx=(e.clientX-p.x)/scale;
    if(Math.abs(dx)>6||Math.abs(e.clientY-p.y)>8)p.moved=true;
    if(p.moved){offset.set(Math.max(32-base,Math.min(968-base,p.offset+dx)));dragPosition.set(base+offset.get());swing.set(reduce?0:Math.max(-12,Math.min(12,dx*.16)));}
  }
  function up(e:PointerEvent<HTMLButtonElement>) {
    const p=pointer.current;if(!p)return;
    releasedDrag.current=p.moved;
    pointer.current=null;swing.set(0);dragPosition.set(-1);
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
    if(p.moved&&e.clientY-p.y>70)onOpen(product);
  }
  return <motion.div className="rail-position" style={{left:base,x:reduce?offset:x,zIndex:front?12:10-index*.1}}>
    <motion.button className="rail-piece" aria-label={`${product.name}, cabide ${index+1}. Arraste ou abra para ver frente e costas.`} data-testid={`hanger-${index}`} style={{rotate:reduce?0:rotate,x:reduce?collision:push}} onPointerEnter={()=>{if(!pointer.current)onActive(index);}} onFocus={()=>onActive(index)} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={()=>{pointer.current=null;swing.set(0);dragPosition.set(-1);}} onClick={()=>{if(!releasedDrag.current)onOpen(product);releasedDrag.current=false;}}>
      <motion.span initial={false} className="hanging-plane" animate={{rotateY:front?0:-71,rotateZ:front?0:(index%2?1.6:-1.6)}} transition={reduce?{duration:0}:{type:'spring',stiffness:110,damping:18}}>
        <span className="hanger" aria-hidden="true"><span className="hanger-hook"/><span className="hanger-neck"/><span className="hanger-shoulder left"/><span className="hanger-shoulder right"/><span className="hanger-bottom"/></span>
        <motion.span initial={false} className="rail-front-art" animate={{opacity:!isDemo||front?1:0}} transition={{duration:reduce?0:.25}}><Garment product={product}/></motion.span>
      </motion.span>
      {isDemo&&<motion.span initial={false} className={`rail-side-art ${product.silhouette}`} aria-hidden="true" animate={{opacity:front?0:1,rotateY:front?30:0}} transition={{duration:reduce?0:.3}}/>}
      <motion.span initial={false} className="price-tag" animate={{rotate:front?-7:10}} transition={reduce?{duration:0}:{type:'spring',stiffness:85,damping:7}}>{formatPrice(product.price).replace(',00','')}</motion.span>
    </motion.button>
  </motion.div>;
}
export default function ClothingRail({onOpen}:{onOpen:(p:Product)=>void}) {
  const {railProducts,looks,snapshot,isDemo}=useStorefront();
  const hero=snapshot.site_content.find(c=>c.section_key==='hero')?.content;
  const viewport=useRef<HTMLDivElement>(null);
  const [scale,setScale]=useState(()=>Math.max(.7,document.documentElement.clientWidth/1000));
  const [active,setActive]=useState<number|null>(4);
  useEffect(()=>{setActive(i=>railProducts.length?Math.min(i??4,railProducts.length-1):null);},[railProducts.length]);
  const dragPosition=useMotionValue(-1);
  useEffect(()=>{
    if(!viewport.current)return;
    const observer=new ResizeObserver(([entry])=>setScale(Math.max(.7,entry.contentRect.width/1000)));
    observer.observe(viewport.current);return()=>observer.disconnect();
  },[railProducts.length]);
  useEffect(()=>{if(viewport.current&&viewport.current.clientWidth<700){const center=railProducts.length===1?500:isDemo?448:64+Math.min(4,railProducts.length-1)*864/(railProducts.length-1);viewport.current.scrollLeft=center*scale-viewport.current.clientWidth/2;}},[scale,railProducts.length,isDemo]);
  const current=active===null?null:railProducts[active];
  return <section id="arara" className="rail-hero" aria-labelledby="hero-title">
    <div className="rail-heading"><p className="eyebrow">{typeof hero?.eyebrow==='string'?hero.eyebrow:'COLEÇÃO ESSENCIAL'}</p><h1 id="hero-title">{typeof hero?.title==='string'?hero.title:isDemo?'ESSENCIAIS EM PRETO.':'ESSENCIAIS CULT FOUR.'}</h1></div>
    {railProducts.length?<div ref={viewport} className="rail-viewport" style={{height:440*scale}}>
      <div className="rail-world" style={{width:1000*scale,height:440*scale}}>
        <div className="rail-scaled" style={{transform:`scale(${scale})`}} onPointerLeave={()=>setActive(null)}>
          <div className="metal-rail" aria-hidden="true"><i/><i/></div>
          {railProducts.map((product,index)=><RailPiece key={product.slotId??index} product={product} index={index} active={active} base={railProducts.length===1?500:64+index*864/(railProducts.length-1)} isDemo={isDemo} scale={scale} dragPosition={dragPosition} onActive={setActive} onOpen={onOpen}/>)}
        </div>
      </div>
    </div>:<p className="storefront-empty">A coleção está sendo preparada.</p>}
    {railProducts.length>0&&<div className="rail-caption"><p className="rail-current">{current?current.name:'Encontre o seu caimento.'}</p><p className="rail-instruction"><HandGrabbing size={16}/><span>Passe, arraste, experimente. Toque para ver as costas.</span></p>{looks.length>0&&<a href="#provador" className="text-link">Explorar os looks <ArrowDown size={16}/></a>}</div>}
    <div className="hero-bottom"><span>{isDemo?'PRETO / TRÊS CAIMENTOS':`${railProducts.length} POSIÇÕES NA ARARA`}</span><span>CULT FOUR</span><span>{isDemo?'VITRINE DEMONSTRATIVA':'COLEÇÃO CULT FOUR'}</span></div>
  </section>;
}
