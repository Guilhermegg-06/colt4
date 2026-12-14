import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { Pool,neonConfig } from '@neondatabase/serverless';
import { createUser } from './neon-users.mjs';
const config=JSON.parse(await readFile('.local/neon-bootstrap.json','utf8'));
const email=process.env.CULT_FOUR_ADMIN_EMAIL;
if(!email)throw new Error('Set CULT_FOUR_ADMIN_EMAIL; never pass a password in chat or command arguments.');
if(config.projectId!=='nameless-base-31483996'||config.branchId!=='br-green-mouse-bep0up6p')throw new Error('Only CULT FOUR is allowed');
if(process.platform!=='win32')throw new Error('Use Windows DPAPI to store the initial credential');
neonConfig.webSocketConstructor=WebSocket;
const db=new Pool({connectionString:config.databaseUrl,max:1});
try{
  await createUser(db,email,'CULT FOUR',true,async credential=>{
    const result=spawnSync('powershell.exe',['-NoProfile','-Command',"$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; $cultBytes=[Text.Encoding]::UTF8.GetBytes([Console]::In.ReadToEnd()); $cultCipher=[Security.Cryptography.ProtectedData]::Protect($cultBytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [IO.File]::WriteAllBytes((Join-Path (Get-Location) '.local/cult-four-admin.dpapi'),$cultCipher)"],{input:JSON.stringify(credential),encoding:'utf8',stdio:['pipe','pipe','pipe'],windowsHide:true});
    if(result.status!==0)throw new Error('Credential encryption failed; user creation rolled back.');
  });
  console.log('CULT FOUR administrator created. Initial credential encrypted with Windows DPAPI in .local/cult-four-admin.dpapi. No password printed.');
}catch(error){console.error(error.message==='User already exists; no password was changed.'?error.message:`Owner bootstrap failed (${error.code??error.name}); no credentials printed.`);process.exitCode=1;}
finally{await db.end();}
