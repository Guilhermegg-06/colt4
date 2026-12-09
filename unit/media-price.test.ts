import { expect,it } from 'vitest';
import { moneyToCents } from '../src/admin/Editor';
import { compressImage } from '../src/services/media';
it('preço aceita centavos BRL e rejeita precisão inválida',()=>{
  expect(moneyToCents('0,29')).toBe(29);expect(moneyToCents('12.30')).toBe(1230);expect(moneyToCents('')).toBeNull();
  expect(()=>moneyToCents('-1')).toThrow();expect(()=>moneyToCents('1.234')).toThrow();
});
it('upload rejeita SVG, arquivo vazio e limite excedido antes de decodificar',async()=>{
  await expect(compressImage(new File(['<svg/>'],'x.svg',{type:'image/svg+xml'}))).rejects.toThrow();
  await expect(compressImage(new File([],'x.png',{type:'image/png'}))).rejects.toThrow();
  await expect(compressImage(new File([new Uint8Array(10*1024*1024+1)],'x.jpg',{type:'image/jpeg'}))).rejects.toThrow();
});
