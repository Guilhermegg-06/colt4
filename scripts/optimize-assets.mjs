// Format/size optimization only: no crops or changes to image content.
import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve('public/assets');
const originals=path.resolve('.local/source-assets');
await fs.mkdir(originals,{recursive:true});
for(const file of await fs.readdir(root)) {
  if(!file.endsWith('.png'))continue;
  const input=path.join(root,file);
  const output=path.join(root,file.replace(/\.png$/,'.webp'));
  await sharp(input).webp({quality:88,effort:6}).toFile(output);
  console.log(file,(await fs.stat(input)).size,'→',(await fs.stat(output)).size);
  await fs.rename(input,path.join(originals,file));
}
