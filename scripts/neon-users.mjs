import { randomBytes,randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';

// Bootstrap only NEW users; existing credentials are never updated.
export async function createUser(db,email,name,admin=false,beforeCommit){
  const existing=await db.query('select id from neon_auth."user" where lower(email)=lower($1)',[email]);
  if(existing.rows.length)throw new Error('User already exists; no password was changed.');
  const id=randomUUID(),password=randomBytes(32).toString('base64url');
  const hash=await hashPassword(password);
  await db.query('begin');
  try{
    await db.query('insert into neon_auth."user"(id,name,email,"emailVerified",role) values($1,$2,$3,true,$4)',[id,name,email,'user']);
    await db.query('insert into neon_auth.account("accountId","providerId","userId",password,"updatedAt") values($1::uuid::text,$2,$1::uuid,$3,now())',[id,'credential',hash]);
    if(admin)await db.query('insert into private.admin_users(user_id) values($1)',[id]);
    if(beforeCommit)await beforeCommit({id,email,password});
    await db.query('commit');
  }catch(error){await db.query('rollback');throw error;}
  return{id,email,password};
}
export async function removeTestUser(db,user){
  if(!/^cult-four-qa-[a-z0-9-]+@example\.com$/.test(user.email))throw new Error('Only disposable QA users can be removed');
  await db.query('delete from private.admin_users where user_id=$1',[user.id]);
  await db.query('delete from neon_auth."user" where id=$1 and email=$2',[user.id,user.email]);
}
