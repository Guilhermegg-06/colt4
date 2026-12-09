import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
const exe=process.platform==='win32'?'npx.cmd':'npx';
const mode=process.argv[2]??'status';
function run(command,args,options={}){const result=spawnSync(command,args,{stdio:'inherit',shell:process.platform==='win32',...options});if(result.status!==0)process.exit(result.status??1);return result;}
fs.mkdirSync('.local',{recursive:true});
if(mode==='start'){
  const found=spawnSync('docker',['network','inspect','cult-four-local'],{stdio:'ignore'});
  if(found.status!==0)run('docker',['network','create','--driver','bridge','--opt','com.docker.network.bridge.host_binding_ipv4=127.0.0.1','cult-four-local']);
  const result=run(exe,['supabase','start','--network-id','cult-four-local','--exclude','realtime,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor','--output','json'],{stdio:['ignore','pipe','inherit']});
  fs.writeFileSync('.local/supabase-start.json',result.stdout);
}
if(mode==='stop'){run(exe,['supabase','stop','--project-id','colt4']);process.exit(0);}
const result=run(exe,['supabase','status','--output','json'],{stdio:['ignore','pipe','inherit']});
const text=result.stdout.toString('utf8').replace(/^\uFEFF/,'');const status=JSON.parse(text);
if(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(status.API_URL))throw new Error('Somente stack local é permitido por este helper');
fs.writeFileSync('.local/supabase-status.json',text);
if(mode==='env'){
  if(fs.existsSync('.env.local'))throw new Error('.env.local já existe; preserve a configuração ou edite manualmente');
  fs.writeFileSync('.env.local',`VITE_SUPABASE_URL=${status.API_URL}\nVITE_SUPABASE_PUBLISHABLE_KEY=${status.PUBLISHABLE_KEY}\n`);
  console.log('.env.local criado somente com URL e chave publicável locais.');
}else console.log('Stack local disponível. Chaves de teste salvas apenas em .local/supabase-status.json.');
