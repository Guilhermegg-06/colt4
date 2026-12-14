import { afterEach,expect,it,vi } from 'vitest';
import { ApiClient } from '../src/services/http';
import { CatalogRepository } from '../src/services/catalog';
import { demoSnapshot } from '../src/services/demo';
afterEach(()=>vi.unstubAllGlobals());
it('vitrine consulta sem credenciais e rejeita resposta fora do contrato',async()=>{
  const fetcher=vi.fn().mockResolvedValue(Response.json(demoSnapshot()));vi.stubGlobal('fetch',fetcher);
  const repository=new CatalogRepository(new ApiClient('/api',true));
  expect((await repository.snapshot(true)).products).toHaveLength(3);
  expect(fetcher.mock.calls[0][1].credentials).toBe('omit');
  fetcher.mockResolvedValue(Response.json({...demoSnapshot(),products:[{id:'bad'}]}));
  await expect(repository.snapshot(true)).rejects.toThrow();
});
it('sessão usa cookie e erro do servidor não é apresentado como persistência bem-sucedida',async()=>{
  const fetcher=vi.fn().mockResolvedValue(Response.json({user:{id:'92000000-0000-4000-8000-000000000001',app_metadata:{role:'admin'}}}));vi.stubGlobal('fetch',fetcher);
  const client=new ApiClient('/api');expect((await client.auth.getUser()).data.user?.app_metadata.role).toBe('admin');
  expect(fetcher.mock.calls[0][1].credentials).toBe('include');
  fetcher.mockResolvedValue(Response.json({error:'Acesso negado.'},{status:403}));
  await expect(new CatalogRepository(client).remove('products','92000000-0000-4000-8000-000000000001')).rejects.toThrow('Acesso negado.');
});
