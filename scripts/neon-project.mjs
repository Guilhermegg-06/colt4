import { spawnSync } from 'node:child_process';
import { existsSync,mkdirSync,readFileSync,writeFileSync } from 'node:fs';

// Operations are deliberately pinned to CULT FOUR, never to the current CLI context.
export const projectId='nameless-base-31483996';
export const branchId='br-green-mouse-bep0up6p';
export function neon(args){
  const result=spawnSync(process.platform==='win32'?'npm.cmd':'npm',['exec','--yes','--package=neon','--','neon',...args,'--profile','cult-four-codex'],{encoding:'utf8',shell:process.platform==='win32',stdio:['ignore','pipe','pipe']});
  if(result.status!==0)throw new Error(`Neon command failed (${result.status}); no credentials printed.`);
  return result.stdout.trim();
}
export function api(path,args=[]){
  if(!path.startsWith(`/projects/${projectId}/`))throw new Error('Only CULT FOUR is allowed');
  const result=neon(['api',path,...args]);
  return result?JSON.parse(result):null;
}
if(process.argv[2]==='capture'){
  const databaseUrl=neon(['connection-string',branchId,'--project-id',projectId,'--database-name','cultfour','--pooled']);
  if(!databaseUrl.startsWith('postgresql://')||!databaseUrl.includes('ep-empty-meadow-begyv9ti'))throw new Error('Unexpected database connection');
  const auth=api(`/projects/${projectId}/branches/${branchId}/auth`);
  const storage=api(`/projects/${projectId}/branches/${branchId}/storage`);
  mkdirSync('.local',{recursive:true});
  const previous=existsSync('.local/neon-bootstrap.json')?JSON.parse(readFileSync('.local/neon-bootstrap.json','utf8')):{};
  if(previous.projectId&&previous.projectId!==projectId)throw new Error('Unexpected saved project');
  writeFileSync('.local/neon-bootstrap.json',JSON.stringify({...previous,projectId,branchId,databaseUrl,authUrl:auth.base_url,storage},null,2),{mode:0o600});
  console.log('CULT FOUR connection captured in ignored .local/; no credentials printed.');
}
