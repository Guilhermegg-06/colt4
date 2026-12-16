import { describe,it,expect,vi } from 'vitest';
import { requireAdmin } from '../src/services/auth';
import { buildOrder } from '../src/domain/order';
import { toDisplayProduct } from '../src/domain/presentation';
import {deriveDisplay} from '../src/domain/display';
import { demoSnapshot } from '../src/services/demo';
import type { SupabaseClient } from '@supabase/supabase-js';
describe('autorização e contrato de vitrine',()=>{
  it('getUser é obrigatório e user_metadata não concede privilégios',async()=>{
    const client={auth:{getUser:vi.fn().mockResolvedValue({data:{user:{user_metadata:{role:'admin'},app_metadata:{}}},error:null})}} as unknown as SupabaseClient;
    await expect(requireAdmin(client)).rejects.toThrow(/restrito/);
    expect(client.auth.getUser).toHaveBeenCalledOnce();
    vi.mocked(client.auth.getUser).mockResolvedValue({data:{user:null},error:new Error('expired')} as never);
    await expect(requireAdmin(client)).rejects.toThrow(/expirada/);
  });
  it('pedido usa centavos, promoção, variante, quantidade e bloqueia estoque',()=>{
    const snapshot=demoSnapshot();const p=snapshot.products[0];const v=snapshot.product_variants.find(v=>v.product_id===p.id)!;
    const order=buildOrder({...p,promotional_price_cents:9900},v,2,'5511999999999');
    expect(order.totalCents).toBe(19800);expect(order.message).toContain(v.sku);expect(order.message).toContain('Quantidade: 2');expect(new URL(order.url!).searchParams.get('text')).toBe(order.message);
    expect(()=>buildOrder(p,{...v,stock_quantity:0},1,'')).toThrow(/estoque/);
    expect(()=>buildOrder(p,v,0,'')).toThrow();expect(()=>buildOrder({...p,status:'draft'},v,1,'')).toThrow();
    expect(()=>buildOrder(p,{...v,product_id:'other'},1,'')).toThrow();
    expect(buildOrder(p,v,1,'').url).toBeNull();
  });
  it('curadoria mantém a seleção sem inserir automaticamente produtos de outras categorias',()=>{
    const s=demoSnapshot();expect(deriveDisplay(s,undefined,true).rail).toHaveLength(10);
    s.products.push({...s.products[0],id:'watch',category_id:s.categories.find(c=>c.slug==='relogios')!.id});
    expect(deriveDisplay(s,undefined,true).rail).toHaveLength(10);
    const p=toDisplayProduct(s.products[0],s,undefined,true);expect(p.variants).toHaveLength(4);expect(p.price).toBe(129);
    const noStock={...s,product_variants:[]};expect(toDisplayProduct(s.products[0],noStock).availability).toBe('Indisponível');
  });
});
