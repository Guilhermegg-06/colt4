export const config = {
  brand: 'CULT FOUR',
  // Replace with the official logo path when provided. The text wordmark is provisional.
  logo: null as string | null,
  whatsapp: '', // Country code + area code + number, digits only. Empty = demo.
  instagram: 'https://www.instagram.com/cult.four/',
};
export function purchaseLink(name:string,size:string,price:string,phone=config.whatsapp) {
  const digits=phone.replace(/\D/g,'');
  if(!/^\d{10,15}$/.test(digits)) return null;
  const message=`Olá, CULT FOUR! Tenho interesse na ${name}, tamanho ${size}, cor preta, por ${price}. Gostaria de confirmar a disponibilidade.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
// Layer scale: header 20; navigation 30; modal 50; notification 60.
export function formatWhatsApp(phone:string){const digits=phone.replace(/\D/g,'');return /^55\d{11}$/.test(digits)?`(${digits.slice(2,4)}) ${digits.slice(4,9)}-${digits.slice(9)}`:digits;}
