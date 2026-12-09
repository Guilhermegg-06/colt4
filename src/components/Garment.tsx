import type { CSSProperties } from 'react';
import type { Product } from '../data';
export function Garment({product,back=false,className=''}:{product:Product;back?:boolean;className?:string}) {
  return <span role="img" aria-label={`${product.name}, ${back?'costas':'frente'}`} className={`garment-art ${product.silhouette} ${back?'back':''} ${className}`} style={{'--garment-image':`url(${back?product.images.back:product.images.front})`} as CSSProperties}/>;
}
export function LookPhoto({product,className=''}:{product:Product;className?:string}) {
  return <span role="img" aria-label={`Look com ${product.name} preta`} className={`look-photo ${className}`} style={{backgroundImage:`url(${product.images.look})`,backgroundPosition:`${product.images.lookPosition} center`}}/>;
}
