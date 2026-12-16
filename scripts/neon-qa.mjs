import {spawn} from 'node:child_process';
import {readFile,writeFile,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {api,neon,projectId,branchId as productionBranch} from './neon-project.mjs';
const file='.local/neon-qa.json',source=JSON.parse(await readFile('.local/neon-bootstrap.json','utf8'));
if(source.projectId!==projectId||source.branchId!==productionBranch)throw Error('Unexpected production reference');
const name=`cult-four-op005-qa-${crypto.randomUUID().slice(0,8)}`;
let branch;
try{
  const created=JSON.parse(neon(['branches','create','--project-id',projectId,'--parent',productionBranch,'--name',name,'--cu','0.25','--no-secrets','--output','json']));
  const candidate=created.branch??created;
  if(!candidate.id||candidate.id===productionBranch||candidate.name!==name||candidate.parent_id!==productionBranch)throw Error('Unexpected isolated branch');
  branch=candidate.id;console.log(`Neon isolated QA branch: ${branch}`);
  const base=`/projects/${projectId}/branches/${branch}`;
  const auth=api(`${base}/auth`),storage=api(`${base}/storage`);
  if(!auth.base_url||auth.base_url===source.authUrl||!storage.s3_endpoint?.includes(branch))throw Error('Services are not isolated');
  const databaseUrl=neon(['connection-string',branch,'--project-id',projectId,'--role-name',decodeURIComponent(new URL(source.databaseUrl).username),'--database-name','cultfour','--pooled']);
  if(new URL(databaseUrl).hostname===new URL(source.databaseUrl).hostname)throw Error('Database must be isolated');
  const apiUrl=new URL(databaseUrl),originalApi=new URL(source.apiDatabaseUrl);apiUrl.username=originalApi.username;apiUrl.password=originalApi.password;
  const env={DATABASE_URL:apiUrl.toString(),NEON_AUTH_URL:auth.base_url,S3_ENDPOINT:storage.s3_endpoint,S3_REGION:storage.region,S3_ACCESS_KEY_ID:source.storageCredentials.token_id,S3_SECRET_ACCESS_KEY:source.storageCredentials.s3_secret_access_key,APP_ORIGIN:'https://colt4.pages.dev'};
  await writeFile(file,JSON.stringify({projectId,branchId:branch,parentBranchId:productionBranch,name,databaseUrl,authUrl:auth.base_url,env},null,2),{mode:0o600});
  const child=spawn(process.execPath,[resolve('node_modules/vitest/vitest.mjs'),'run','--config','vitest.neon.config.ts'],{stdio:'inherit',env:process.env});
  process.exitCode=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',code=>resolve(code??1));});
}finally{
  if(branch){
    const current=api(`/projects/${projectId}/branches/${branch}`);const actual=current.branch??current;
    if(branch===productionBranch||actual.name!==name||actual.parent_id!==productionBranch)throw Error('Refusing cleanup of an unrelated branch');
    api(`/projects/${projectId}/branches/${branch}`,['-X','DELETE']);
    await unlink(file).catch(()=>{});console.log('Temporary Neon QA branch removed; production was not used for QA writes.');
  }
}
