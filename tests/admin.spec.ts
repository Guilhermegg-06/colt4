import { test,expect } from '@playwright/test';
test('admin demo é isolado e somente leitura',async({page})=>{
  await page.goto('/admin');await expect(page.getByRole('heading',{name:'Administração',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Abrir prévia somente leitura'}).click();
  await expect(page.getByRole('heading',{name:'Visão geral'})).toBeVisible();
  await page.getByRole('link',{name:'Produtos',exact:true}).click();
  await expect(page.getByRole('button',{name:'Novo registro'})).toBeDisabled();
  await expect(page.locator('main table tbody tr')).toHaveCount(3);
  await page.setViewportSize({width:375,height:900});await page.getByRole('button',{name:'Menu administrativo'}).click();
  await page.getByRole('link',{name:'Categorias',exact:true}).click();await expect(page.locator('main table tbody tr')).toHaveCount(9);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:'.local/admin-demo-mobile.png'});
  await page.goto('/');await expect(page.getByRole('heading',{level:1})).toHaveText('ESSENCIAIS EM PRETO.');
});
test('catálogo filtra categoria e pesquisa sem criar produtos',async({page})=>{
  await page.goto('/');await page.locator('#colecao').scrollIntoViewIfNeeded();
  await page.getByRole('combobox',{name:'Filtrar por categoria'}).selectOption({label:'Relógios'});
  await expect(page.locator('.catalog-product')).toHaveCount(0);await expect(page.getByText('Nenhum produto disponível para esta seleção.')).toBeVisible();
  await page.getByRole('combobox',{name:'Filtrar por categoria'}).selectOption('');await page.getByRole('searchbox',{name:'Buscar produtos'}).fill('Oversized');await expect(page.locator('.catalog-product')).toHaveCount(1);
});
