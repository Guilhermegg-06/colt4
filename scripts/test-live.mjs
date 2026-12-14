import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const status=JSON.parse(fs.readFileSync('.local/supabase-status.json','utf8').replace(/^\uFEFF/,''));
if(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(status.API_URL))throw new Error('Somente Supabase local');
process.env.VITE_SUPABASE_URL=status.API_URL;
process.env.VITE_API_BASE='';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY=status.PUBLISHABLE_KEY;
// Own the server directly: terminating npm left Vite alive on Linux CI.
const server=await createServer({server:{host:'127.0.0.1',port:5174,strictPort:true}});
try{
  await server.listen();
  const cli=fileURLToPath(import.meta.resolve('@playwright/test/cli'));
  const child=spawn(process.execPath,[cli,'test','--config','playwright.live.config.ts'],{stdio:'inherit',env:process.env});
  process.exitCode=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',code=>resolve(code??1));});
}finally{
  await server.close();
}
