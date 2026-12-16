import {expect} from '@playwright/test';
import type {Page} from '@playwright/test';
export async function reviewDemoOrder(page:Page){
  await expect(page.getByRole('dialog',{name:/Seu carrinho/})).toBeVisible();
  await expect(page.locator('a[href*="wa.me/"][href*="text="]')).toHaveCount(0);
  await page.getByRole('button',{name:'Finalizar compra',exact:true}).click();
  await page.getByLabel('Nome',{exact:true}).fill('Cliente de teste');await page.getByLabel('Cidade/Bairro',{exact:true}).fill('Maceió / Centro');
  await page.getByLabel('Entrega/Retirada',{exact:true}).selectOption('Retirada');await page.getByLabel('Forma de pagamento',{exact:true}).selectOption('Pix');
  await page.getByRole('button',{name:'Validar pedido',exact:true}).click();
  await expect(page.getByRole('status',{name:'Prévia do pedido'})).toBeVisible();
}
