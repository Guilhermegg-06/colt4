import fs from 'node:fs';
import { spawn } from 'node:child_process';
const status=JSON.parse(fs.readFileSync('.local/supabase-status.json','utf8').replace(/^\uFEFF/,''));
if(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(status.API_URL))throw new Error('Somente Supabase local');
const windows=process.platform==='win32';
const server=spawn(windows?'npm.cmd':'npm',['run','dev','--','--port','5174'],{env:{...process.env,VITE_SUPABASE_URL:status.API_URL,VITE_SUPABASE_PUBLISHABLE_KEY:status.PUBLISHABLE_KEY},stdio:['ignore','pipe','pipe'],shell:windows});
let tail='';server.stderr.on('data',data=>{tail=(tail+data.toString()).slice(-1000);});server.stdout.on('data',()=>{});
try{
  let ready=false;
  for(let i=0;i<120;i++){try{if((await fetch('http://127.0.0.1:5174')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}
  if(!ready)throw new Error(`Servidor de teste não iniciou: ${tail}`);
  const child=spawn(windows?'npx.cmd':'npx',['playwright','test','--config','playwright.live.config.ts'],{stdio:'inherit',env:process.env,shell:windows});
  process.exitCode=await new Promise(resolve=>child.on('exit',code=>resolve(code??1)));
}finally{
  if(windows)spawn('taskkill',['/pid',String(server.pid),'/T','/F'],{stdio:'ignore'});else server.kill('SIGTERM');
}
