import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
process.env.VITE_API_BASE='/api';process.env.VITE_SUPABASE_URL='';process.env.VITE_SUPABASE_PUBLISHABLE_KEY='';
const server=await createServer({server:{host:'127.0.0.1',port:5176,strictPort:true}});
try{
  await server.listen();
  const child=spawn(process.execPath,[fileURLToPath(import.meta.resolve('@playwright/test/cli')),'test','--config','playwright.api.config.ts'],{stdio:'inherit',env:process.env});
  process.exitCode=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',code=>resolve(code??1));});
}finally{await server.close();}
