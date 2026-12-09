import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';
const status=JSON.parse(fs.readFileSync('.local/supabase-status.json','utf8').replace(/^\uFEFF/,''));
if(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(status.API_URL))throw new Error('Este helper só cria usuário no Supabase local');
const email=process.env.LOCAL_ADMIN_EMAIL,password=process.env.LOCAL_ADMIN_PASSWORD;
if(!email||!password||password.length<12)throw new Error('Defina LOCAL_ADMIN_EMAIL e LOCAL_ADMIN_PASSWORD (12+ caracteres) no terminal');
const client=createClient(status.API_URL,status.SECRET_KEY??status.SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const result=await client.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{role:'admin'}});
if(result.error)throw result.error;console.log('Administrador local criado. Entre em /admin com as credenciais escolhidas.');
