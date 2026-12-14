import { readFile,writeFile } from 'node:fs/promises';
import { api,projectId,branchId } from './neon-project.mjs';
const file='.local/neon-bootstrap.json';
const config=JSON.parse(await readFile(file,'utf8'));
if(config.projectId!==projectId||config.branchId!==branchId)throw new Error('Only CULT FOUR is allowed');
const base=`/projects/${projectId}/branches/${branchId}`;
async function change(path,body,method='PATCH'){
  await writeFile('.local/neon-request.json',JSON.stringify(body),{mode:0o600});
  return api(`${base}/${path}`,['-X',method,'-d','@.local/neon-request.json']);
}
await change('auth/email_and_password',{disable_sign_up:true,revoke_sessions_on_password_reset:true});
// The back office uses password sign-in only; remove the new project's default social signup path.
const oauth=api(`${base}/auth/oauth_providers`);
const providers=Array.isArray(oauth)?oauth:oauth?.oauth_providers??oauth?.providers??[];
for(const provider of providers)if(provider.id==='google'&&(provider.provider??provider.type)==='shared')api(`${base}/auth/oauth_providers/google`,['-X','DELETE']);
const domains=api(`${base}/auth/domains`);
if(!JSON.stringify(domains).includes('colt4.pages.dev'))await change('auth/domains',{domain:'https://colt4.pages.dev',auth_provider:'better_auth'},'POST');
if(!config.storageCredentials){
  config.storageCredentials=await change('credentials',{name:'cult-four-pages-media',scopes:['storage:read','storage:write'],principal_type:'user'},'POST');
  await writeFile(file,JSON.stringify(config,null,2),{mode:0o600});
}
const credentials=config.storageCredentials;
if(!credentials.token_id||!credentials.s3_secret_access_key)throw new Error(`Unexpected credential fields: ${Object.keys(credentials).join(',')}`);
const env={DATABASE_URL:config.apiDatabaseUrl,NEON_AUTH_URL:config.authUrl,S3_ENDPOINT:config.storage.s3_endpoint,S3_REGION:config.storage.region,S3_ACCESS_KEY_ID:credentials.token_id,S3_SECRET_ACCESS_KEY:credentials.s3_secret_access_key,APP_ORIGIN:'https://colt4.pages.dev'};
await writeFile('.local/pages-secrets.json',JSON.stringify(env,null,2),{mode:0o600});
console.log(JSON.stringify({signupDisabled:api(`${base}/auth/email_and_password`).disable_sign_up,trustedOrigin:'https://colt4.pages.dev',storageScopes:['storage:read','storage:write'],credentials:'ignored .local/, never frontend'}));
