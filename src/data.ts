import type { AttributeValues,CatalogProduct,ProductVariant } from './domain/contracts';
export type Product = {
  id: string; name: string; price: number;
  images: { front: string; back: string; look: string; lookPosition: string };
  description: string; availability: 'Disponível' | 'Indisponível';
  fit: string; sizes: readonly string[]; silhouette: 'regular' | 'oversized' | 'cropped';
  imageMode?:'atlas'|'photo'; categoryId?:string; record?:CatalogProduct; variants?:ProductVariant[]; attributes?:AttributeValues;
  slotId?:string; focal?:{front?:{x:number;y:number};back?:{x:number;y:number};look?:{x:number;y:number}};
};
const images = { front:'/assets/black-tee-atlas.webp', back:'/assets/black-tee-atlas.webp', look:'/assets/looks-atlas.webp' };
export const products: readonly Product[] = [
  {id:'cf-regular', name:'Camiseta Regular',price:129,images:{...images,lookPosition:'0%'},description:'Camiseta preta de gola redonda. Caimento reto, mangas curtas e acabamento essencial.',availability:'Disponível',fit:'Reto e essencial',sizes:['P','M','G','GG'],silhouette:'regular'},
  {id:'cf-oversized',name:'Camiseta Oversized',price:159,images:{...images,lookPosition:'50%'},description:'Camiseta preta ampla, com ombros deslocados e mangas alongadas. Mais espaço para o movimento.',availability:'Disponível',fit:'Amplo e solto',sizes:['P','M','G','GG'],silhouette:'oversized'},
  {id:'cf-cropped',name:'Camiseta Cropped',price:119,images:{...images,lookPosition:'100%'},description:'Camiseta preta de comprimento curto e modelagem reta. Gola redonda e mangas curtas.',availability:'Disponível',fit:'Curto e reto',sizes:['P','M','G'],silhouette:'cropped'},
];
// Ten physical hangers, three catalog IDs. Repetition is scenery, not inventory.
export const railProducts = [0,1,0,2,1,0,1,2,0,1].map(i=>products[i]);
// Eight editorial positions reuse the same three products, as in the reference's sequence.
export const looks = [0,1,2,1,0,2,0,1].map((i,index)=>({id:`look-${index+1}`,product:products[i],label:['Reto','Volume','Curto','Solto','Essencial','Forma','Cotidiano','Amplo'][index]}));
export const formatPrice = (value:number) => new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(value);
