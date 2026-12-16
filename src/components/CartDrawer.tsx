import {useEffect,useRef,useState} from 'react';
import type {FormEvent} from 'react';
import {X,Minus,Plus,Trash,WhatsappLogo} from '@phosphor-icons/react';
import {useCart} from '../services/cart';
import {useStorefront} from '../services/storefront';
import {mediaBaseUrl} from '../services/client';
import {imageUrl} from '../domain/presentation';
import {formatCents,parseCart} from '../domain/cart';
import {buildCartOrder,customerSchema} from '../domain/order';
import type {CartCustomer} from '../domain/order';
import './cart.css';
export default function CartDrawer(){
  const cart=useCart(),{isDemo,snapshot}=useStorefront();
  const dialog=useRef<HTMLDialogElement>(null);
  const feedback=useRef<HTMLDivElement>(null);
  const [checkout,setCheckout]=useState(false),[confirmClear,setConfirmClear]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [customer,setCustomer]=useState<CartCustomer>({name:'',city:'',delivery:'Entrega',payment:'A combinar',notes:''});
  const [quote,setQuote]=useState<{order:ReturnType<typeof buildCartOrder>;signature:string;customerKey:string}|null>(null);
  const close=()=>cart.setOpen(false);
  useEffect(()=>{const before=document.activeElement as HTMLElement|null;dialog.current?.showModal();const overflow=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=overflow;if(before?.isConnected)before.focus();else document.querySelector<HTMLButtonElement>('[data-cart-trigger]')?.focus();};},[]);
  useEffect(()=>{setQuote(null);setError('');},[cart.items,snapshot]);
  useEffect(()=>{if(!cart.items.length){setCheckout(false);setConfirmClear(false);}},[cart.items.length]);
  useEffect(()=>{if(quote||error)feedback.current?.scrollIntoView({block:'end'});},[quote,error]);
  function change(action:()=>void){setQuote(null);setError('');try{action();}catch(e){setError(e instanceof Error?e.message:'Não foi possível alterar o carrinho.');}}
  function field<K extends keyof CartCustomer>(key:K,value:CartCustomer[K]){setQuote(null);setError('');setCustomer(c=>({...c,[key]:value}));}
  async function prepare(event:FormEvent){
    event.preventDefault();if(busy)return;setBusy(true);setQuote(null);setError('');
    try{
      const person=customerSchema.safeParse(customer);if(!person.success)throw Error(person.error.issues[0]?.message??'Confira seus dados.');
      const signature=cart.signature(),fresh=await cart.refreshCatalog();
      if(cart.signature()!==signature)throw Error('O carrinho foi alterado. Confira os itens e valide novamente.');
      const order=buildCartOrder(parseCart(signature),fresh,person.data,fresh.store_settings[0]?.whatsapp??'',isDemo);
      setQuote({order,signature,customerKey:JSON.stringify(customer)});
    }catch(e){setError(e instanceof Error?e.message:'Não foi possível consultar preços e estoque. Tente novamente.');}finally{setBusy(false);}
  }
  const ready=quote&&quote.signature===cart.signature()&&quote.customerKey===JSON.stringify(customer)?quote:null;
  return <dialog ref={dialog} className="cart-drawer" aria-labelledby="cart-title" onClose={close} onClick={e=>{if(e.target===e.currentTarget)close();}}>
    <header className="cart-heading"><h2 id="cart-title">Seu carrinho <small>{cart.review.units} {cart.review.units===1?'unidade':'unidades'}</small></h2><button className="icon-button" aria-label="Fechar carrinho" onClick={close}><X size={24}/></button></header>
    <div className="cart-body">
      {!cart.items.length?<div className="cart-empty"><p>Seu carrinho está vazio.</p><button className="text-link" onClick={close}>Continuar comprando</button></div>:<>
        <ul className="cart-items">{cart.review.lines.map(item=>{
          const url=item.unavailable?'':imageUrl(item.imagePath,mediaBaseUrl,isDemo),available=cart.source.product_variants.find(v=>v.id===item.variantId)?.stock_quantity??0;
          return <li className="cart-item" key={`${item.productId}:${item.variantId}`} aria-label={`Item: ${item.name}, ${item.sku}`}>
            <div className="cart-photo">{url?<img src={url} alt={item.name}/>:<span>Foto indisponível</span>}</div>
            <div className="cart-item-detail"><h3>{item.name}</h3><p>{Object.entries(item.attributes).map(([k,v])=>`${k.replace(/_/g,' ')}: ${String(v)}`).join(' · ')}</p><small>SKU {item.sku}</small><p>{formatCents(item.unitCents)} / un.</p>
              <div className="cart-quantity"><button className="icon-button" aria-label={`Diminuir ${item.sku}`} disabled={item.quantity<=1||item.unavailable} onClick={()=>change(()=>cart.change(item.variantId,item.quantity-1))}><Minus size={15}/></button><label><span className="cart-sr">Quantidade {item.sku}</span><input aria-label={`Quantidade ${item.sku}`} type="number" min="1" max={available} step="1" disabled={item.unavailable} value={item.quantity} onChange={e=>change(()=>cart.change(item.variantId,Number(e.target.value)))}/></label><button className="icon-button" aria-label={`Aumentar ${item.sku}`} disabled={item.quantity>=available||item.unavailable} onClick={()=>change(()=>cart.change(item.variantId,item.quantity+1))}><Plus size={15}/></button></div>
              <strong>{formatCents(item.subtotalCents)}</strong>
            </div><button className="icon-button" aria-label={`Remover ${item.sku}`} onClick={()=>change(()=>cart.remove(item.variantId))}><Trash size={19}/></button>
          </li>;
        })}</ul>
        {cart.review.issues.length>0&&<div className="cart-notice" role="alert"><p>Revise os itens antes de continuar.</p>{cart.review.issues.map((issue,i)=><p key={`${issue.variantId}-${i}`}>{issue.message}</p>)}{cart.review.issues.some(i=>i.kind==='price')&&<button className="text-link" onClick={()=>change(cart.acceptPrices)}>Confirmar preços atualizados</button>}</div>}
        {checkout&&<form className="cart-customer" onSubmit={event=>void prepare(event)}>
          <h3>Informações do cliente</h3><p>Confira o pedido e informe os dados para iniciar o atendimento.</p>
          <label>Nome<input required minLength={2} maxLength={150} autoComplete="name" value={customer.name} onChange={e=>field('name',e.target.value)}/></label>
          <label>Cidade/Bairro<input required minLength={2} maxLength={200} autoComplete="address-level2" value={customer.city} onChange={e=>field('city',e.target.value)}/></label>
          <label>Entrega/Retirada<select aria-label="Entrega/Retirada" value={customer.delivery} onChange={e=>field('delivery',e.target.value as CartCustomer['delivery'])}><option>Entrega</option><option>Retirada</option></select></label>
          <label>Forma de pagamento<select aria-label="Forma de pagamento" value={customer.payment} onChange={e=>field('payment',e.target.value as CartCustomer['payment'])}>{['A combinar','Pix','Crédito','Débito'].map(p=><option key={p}>{p}</option>)}</select></label>
          <label>Observações (opcional)<textarea maxLength={1000} rows={3} value={customer.notes} onChange={e=>field('notes',e.target.value)}/></label>
          <button className="solid-button" type="submit" disabled={busy}>{busy?'Consultando preços e estoque…':'Validar pedido'}</button>
        </form>}
      </>}
      <div ref={feedback}>{ready&&<section className="cart-ready" aria-label="Pedido validado"><p>Preços e estoque conferidos. O carrinho será mantido até você limpá-lo.</p>{ready.order.url?<a className="solid-button" href={ready.order.url} target="_blank" rel="noopener noreferrer"><WhatsappLogo size={20}/>Comprar pelo WhatsApp</a>:<><p>Modo demonstração. Nenhuma mensagem será enviada.</p><pre role="status" aria-label="Prévia do pedido">{ready.order.message}</pre></>}</section>}{cart.storageError&&<p role="alert" className="cart-notice">{cart.storageError}</p>}{error&&<p role="alert" className="cart-notice">{error}</p>}</div>
    </div>
    {cart.items.length>0&&<footer className="cart-footer"><dl><div><dt>Subtotal</dt><dd>{formatCents(cart.review.subtotalCents)}</dd></div><div><dt>Total dos produtos</dt><dd>{formatCents(cart.review.totalCents)}</dd></div></dl><p>Frete, disponibilidade e condições finais a confirmar com a loja.</p>{!checkout&&<button className="solid-button" onClick={()=>{setCheckout(true);setError('');}}>Finalizar compra</button>}<button className="text-link" onClick={close}>Continuar comprando</button>{confirmClear?<div className="cart-confirm" role="group" aria-label="Confirmar limpeza do carrinho"><p>Remover todos os itens?</p><button className="text-link" onClick={()=>change(()=>{cart.clear();setConfirmClear(false);})}>Confirmar limpeza</button><button className="text-link" onClick={()=>setConfirmClear(false)}>Cancelar limpeza</button></div>:<button className="text-link" onClick={()=>setConfirmClear(true)}>Limpar carrinho</button>}</footer>}
  </dialog>;
}
