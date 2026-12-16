import {readFile} from 'node:fs/promises';
import {readAdminCredential} from './admin-credentials.mjs';
const project=JSON.parse(await readFile('.local/neon-bootstrap.json','utf8'));
if(project.projectId!=='nameless-base-31483996')throw Error('Only CULT FOUR is allowed');
const origin='https://colt4.pages.dev',phone='5582999522738',credential=readAdminCredential();
let cookie='';
async function api(path,method='GET',body){
  const response=await fetch(`${origin}/api${path}`,{method,headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});
  if(!response.ok)throw Error(`CULT FOUR contact configuration failed (${response.status}); no credentials printed.`);
  if(path==='/auth/login')cookie=response.headers.getSetCookie().find(c=>c.startsWith('__Host-cult_session='))?.split(';')[0]??'';
  return response.json();
}
try{
  const signed=await api('/auth/login','POST',{email:credential.email,password:credential.password});
  if(signed.user.id!==credential.id||signed.user.app_metadata.role!=='admin')throw Error('Unexpected administrator');
  const snapshot=await api('/admin/catalog'),settings=snapshot.store_settings[0];if(!settings)throw Error('Missing store settings');
  if(settings.whatsapp&&settings.whatsapp!==phone)throw Error('Contact already changed by the merchant; nothing overwritten.');
  if(settings.whatsapp!==phone)await api(`/admin/records/store_settings/${settings.id}`,'PUT',{...settings,whatsapp:phone});
  const current=(await api('/catalog')).store_settings.find(s=>s.id===settings.id);
  if(current.whatsapp!==phone||Object.keys(settings).some(key=>key!=='whatsapp'&&settings[key]!==current[key]))throw Error('Contact verification failed');
  console.log(JSON.stringify({project:'CULT FOUR',whatsapp:current.whatsapp,otherSettingsPreserved:true,messageSent:false}));
}finally{if(cookie)await api('/auth/logout','POST',{});}
