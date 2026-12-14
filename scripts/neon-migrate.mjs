import { readFile,readdir,writeFile } from 'node:fs/promises';
import { createHash,randomBytes } from 'node:crypto';
import { Pool,neonConfig } from '@neondatabase/serverless';
import { projectId,branchId } from './neon-project.mjs';
neonConfig.webSocketConstructor=WebSocket;
const path='.local/neon-bootstrap.json';
const config=JSON.parse(await readFile(path,'utf8'));
if(config.projectId!==projectId||config.branchId!==branchId)throw new Error('Only CULT FOUR is allowed');
const db=new Pool({connectionString:config.databaseUrl,max:1});
try{
  const existing=await db.query("select tablename from pg_tables where schemaname='public'");
  console.log(`CULT FOUR: ${existing.rows.length} existing public tables inspected.`);
  await db.query('create schema if not exists private; revoke all on schema private from public; create table if not exists private.schema_migrations(name text primary key,checksum text not null,applied_at timestamptz not null default now())');
  for(const file of [...(await readdir('neon/migrations')).filter(f=>f.endsWith('.sql')).sort(),'seed.sql']){
    const sql=(await readFile(file==='seed.sql'?'neon/seed.sql':`neon/migrations/${file}`,'utf8')).replace(/^\uFEFF/,'');
    const checksum=createHash('sha256').update(sql).digest('hex');
    const applied=(await db.query('select checksum from private.schema_migrations where name=$1',[file])).rows[0];
    if(applied){if(applied.checksum!==checksum)throw new Error(`Applied migration changed: ${file}`);continue;}
    await db.query('begin');
    try{await db.query(sql);await db.query('insert into private.schema_migrations(name,checksum) values($1,$2)',[file,checksum]);await db.query('commit');}
    catch(error){await db.query('rollback');throw error;}
    console.log(`Applied ${file}`);
  }
  if(!config.apiDatabaseUrl){
    const role=(await db.query("select rolcanlogin from pg_roles where rolname='cult_four_api'")).rows[0];
    if(role.rolcanlogin)throw new Error('API role already initialized; do not reset its password. Recover its existing connection.');
    const password=randomBytes(32).toString('hex');
    await db.query(`alter role cult_four_api login password '${password}'`);
    const url=new URL(config.databaseUrl);url.username='cult_four_api';url.password=password;
    config.apiDatabaseUrl=url.toString();
    await writeFile(path,JSON.stringify(config,null,2),{mode:0o600});
  }
  const result=await db.query("select (select count(*)::int from public.products) products,(select count(*)::int from public.categories) categories,(select count(*)::int from pg_class where relnamespace='public'::regnamespace and relkind='r' and relrowsecurity) protected_tables");
  console.log(JSON.stringify(result.rows[0]));
}finally{await db.end();}
