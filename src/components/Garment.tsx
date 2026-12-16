import type { CSSProperties } from 'react';
import type { Product } from '../data';
export function Garment({product,back=false,className=''}:{product:Product;back?:boolean;className?:string}) {
  const url=back?product.images.back:product.images.front,point=back?product.focal?.back:product.focal?.front;
  if(!url)return <span className="garment-placeholder">Imagem indisponível.</span>;
  return <span role="img" aria-label={`${product.name}, ${back?'costas':'frente'}`} className={`garment-art ${product.silhouette} ${product.imageMode==='photo'?'single-photo':''} ${back?'back':''} ${className}`} style={{'--garment-image':`url(${url})`,...(product.imageMode==='photo'&&point?{backgroundPosition:`${point.x}% ${point.y}%`}:{})} as CSSProperties}/>;
}
export function LookPhoto({product,className=''}:{product:Product;className?:string}) {
  const point=product.focal?.look;
  return product.images.look?<span role="img" aria-label={`Look com ${product.name}`} className={`look-photo ${product.imageMode==='photo'?'single-photo':''} ${className}`} style={{'--photo-position':`${point?.x??50}% ${point?.y??50}%`,backgroundImage:`url(${product.images.look})`,backgroundPosition:product.imageMode==='photo'&&point?`${point.x}% ${point.y}%`:`${product.images.lookPosition} center`} as CSSProperties}/>:<span className="garment-placeholder">Imagem indisponível.</span>;
}
