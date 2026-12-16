import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {unstable_dev} from 'wrangler';

// Exercise the built Pages API in workerd, using only a local controlled Auth server.
const config=JSON.parse(await readFile('wrangler.jsonc','utf8'));
const folder=await mkdtemp(join(tmpdir(),'cult-four-edge-'));
assert.ok(resolve(folder).startsWith(resolve(join(tmpdir(),'cult-four-edge-'))));
let worker,redirect=false,authRequests=0,redirectRequests=0;
const upstream=createServer((req,res)=>{
  if(req.url.endsWith('/sign-in/email')){
    authRequests++;res.writeHead(redirect?302:401,redirect?{Location:'/must-not-follow'}:{'Content-Type':'application/json'});res.end('{}');
  }else{redirectRequests++;res.writeHead(200);res.end('{}');}
});
await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
try{
  const file=join(folder,'wrangler.json');
  await writeFile(file,JSON.stringify({name:'cult-four-local-edge-test',compatibility_date:config.compatibility_date,compatibility_flags:config.compatibility_flags??[]}));
  const origin='http://127.0.0.1:8798';
  worker=await unstable_dev(resolve('.local/pages-worker/index.js'),{config:file,port:8798,ip:'127.0.0.1',local:true,inspect:false,logLevel:'error',vars:{APP_ORIGIN:origin,NEON_AUTH_URL:`http://127.0.0.1:${upstream.address().port}/auth`,DATABASE_URL:'postgresql://api:unused@database.invalid/catalog',S3_ENDPOINT:'https://storage.invalid',S3_REGION:'us-east-2',S3_ACCESS_KEY_ID:'unused',S3_SECRET_ACCESS_KEY:'unused'},experimental:{disableExperimentalWarning:true,disableDevRegistry:true,watch:false}});
  const login=()=>fetch(`${origin}/api/auth/login`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email:'qa@example.com',password:'test-only-invalid'})});
  assert.equal((await login()).status,401,'The deployed runtime must reach Auth and reject invalid credentials normally');
  assert.equal(authRequests,1);
  redirect=true;
  assert.equal((await login()).status,500,'Unexpected Auth redirects must fail closed');
  assert.equal(authRequests,2);assert.equal(redirectRequests,0,'Credentials must never follow an Auth redirect');
  assert.equal((await fetch(`${origin}/api/admin/catalog`)).status,401);
  console.log('Edge runtime: Auth request, redirect protection and anonymous denial passed.');
}finally{
  await worker?.stop();await new Promise(resolve=>upstream.close(resolve));await rm(folder,{recursive:true,force:true});
}
