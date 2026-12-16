import {createContext,useContext,useEffect,useMemo,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import type {Snapshot} from '../domain/contracts';
import {CART_KEY,parseCart,serializeCart,addCartItem,updateCartQuantity,removeCartItem,acceptCartPrices,reviewCart} from '../domain/cart';
import type {CartItem} from '../domain/cart';
import {loadStorefrontSnapshot,useStorefront} from './storefront';
function initial(){try{return parseCart(localStorage.getItem(CART_KEY));}catch{return[];}}
function useCartState(){
  const {snapshot}=useStorefront();
  const [items,setItems]=useState<CartItem[]>(initial),[isOpen,setOpen]=useState(false),[reviewed,setReviewed]=useState<Snapshot|null>(null),[storageError,setStorageError]=useState('');
  const current=useRef(items);current.current=items;
  const source=reviewed??snapshot;
  const review=useMemo(()=>reviewCart(items,source),[items,source]);
  function commit(next:CartItem[]){current.current=next;setItems(next);}
  useEffect(()=>{setReviewed(null);},[snapshot]);
  useEffect(()=>{try{const raw=serializeCart(items);if(localStorage.getItem(CART_KEY)!==raw)localStorage.setItem(CART_KEY,raw);setStorageError('');}catch{setStorageError('O carrinho está disponível nesta aba, mas não foi possível salvá-lo neste navegador.');}},[items]);
  useEffect(()=>{const sync=(event:StorageEvent)=>{if(event.key===CART_KEY||event.key===null)commit(parseCart(event.key===null?null:event.newValue));};window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync);},[]);
  return{items,isOpen,setOpen,source,review,storageError,signature:()=>serializeCart(current.current),
    add:(productId:string,variantId:string,quantity:number)=>commit(addCartItem(current.current,source,productId,variantId,quantity)),
    change:(variantId:string,quantity:number)=>commit(updateCartQuantity(current.current,source,variantId,quantity)),
    remove:(variantId:string)=>commit(removeCartItem(current.current,variantId)),clear:()=>commit([]),
    acceptPrices:()=>commit(acceptCartPrices(current.current,source)),
    refreshCatalog:async()=>{const fresh=await loadStorefrontSnapshot();setReviewed(fresh);return fresh;},
  };
}
const CartContext=createContext<ReturnType<typeof useCartState>|null>(null);
export function CartProvider({children}:{children:ReactNode}){const value=useCartState();return <CartContext.Provider value={value}>{children}</CartContext.Provider>;}
export function useCart(){const value=useContext(CartContext);if(!value)throw Error('Carrinho indisponível.');return value;}
