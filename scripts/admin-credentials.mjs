import { spawnSync } from 'node:child_process';
export function readAdminCredential(){
  if(process.platform!=='win32')throw new Error('The initial credential is protected by Windows DPAPI.');
  const command="$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; $cultCipher=[IO.File]::ReadAllBytes((Join-Path (Get-Location) '.local/cult-four-admin.dpapi')); [Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect($cultCipher,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))";
  const result=spawnSync('powershell.exe',['-NoProfile','-Command',command],{encoding:'utf8',stdio:['ignore','pipe','pipe'],windowsHide:true});
  if(result.status!==0)throw new Error('Cannot decrypt the initial credential for this Windows user.');
  return JSON.parse(result.stdout.trim());
}
if(process.argv.includes('--show')){
  const credential=readAdminCredential();
  console.log(`Email: ${credential.email}\nSenha: ${credential.password}`);
}
