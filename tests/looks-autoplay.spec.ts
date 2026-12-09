import { test,expect } from '@playwright/test';
for(const width of [375,1440])test(`looks avançam automaticamente em loop a cada 3,5s em ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:950});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.clock.install({time:new Date('2026-01-01T00:00:00Z')});
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.goto('/');
  const current=page.locator('.look-timeline [aria-current="true"]');
  await expect(current).toHaveAttribute('aria-label','Look 1: Reto');
  await expect(page.getByRole('button',{name:/Reproduzir looks|Pausar looks/})).toHaveCount(0);
  await page.clock.runFor(3499);await expect(current).toHaveAttribute('aria-label','Look 1: Reto');
  await page.clock.runFor(1);await expect(current).toHaveAttribute('aria-label','Look 2: Volume');
  for(let i=0;i<7;i++){
    await page.clock.fastForward(3500);
    await expect(current).toHaveAttribute('aria-label',new RegExp(`^Look ${(i+2)%8+1}:`));
  }
  await expect(current).toHaveAttribute('aria-label','Look 1: Reto');
});
test('movimento reduzido mantém os looks estáveis e navegação disponível',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.clock.install({time:new Date('2026-01-01T00:00:00Z')});
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await page.goto('/');
  const current=page.locator('.look-timeline [aria-current="true"]');
  await expect(current).toHaveAttribute('aria-label','Look 1: Reto');
  await page.clock.fastForward(14000);
  await expect(current).toHaveAttribute('aria-label','Look 1: Reto');
  await expect(page.getByRole('button',{name:'Próximo look',exact:true})).toBeEnabled();
});
