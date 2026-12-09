export async function compressImage(file:File):Promise<Blob>{
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size===0||file.size>10*1024*1024)throw new Error('Envie JPG, PNG ou WebP de até 10 MB');
  const bitmap=await createImageBitmap(file);
  try{
    const scale=Math.min(1,2048/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Não foi possível processar a imagem');ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Falha ao converter imagem')),'image/webp',.86));
    if(blob.type!=='image/webp')throw new Error('Este navegador não oferece conversão WebP');return blob;
  }finally{bitmap.close();}
}
