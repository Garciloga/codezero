import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const alice='00000000-0000-4000-8000-000000000002';
const bob='00000000-0000-4000-8000-000000000003';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

async function setup(){
 const db=new PGlite();
 await db.exec(`create role authenticated;create role anon;create role service_role bypassrls;
 create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 grant usage on schema auth,public to authenticated;
 create table auth.users(id uuid primary key);
 insert into auth.users values('${alice}'),('${bob}');`);
 await db.exec(read('supabase/migrations/20261103125656_master_suite_communications.sql'));
 return db;
}
async function asUser(db,id,fn){
 await db.exec(`begin;set local role authenticated;set local "test.uid"='${id}';`);
 try{const result=await fn();await db.exec('commit');return result;}
 catch(error){await db.exec('rollback');throw error;}
}

test('welcome preferences persist under per-user RLS without platform announcement schema changes',async()=>{
 const db=await setup();
 try{
  await asUser(db,alice,()=>db.query('insert into public.welcome_preferences(user_id,hidden,completed) values($1,true,false)',[alice]));
  assert.equal((await asUser(db,alice,()=>db.query('select hidden from public.welcome_preferences'))).rows[0].hidden,true);
  assert.equal((await asUser(db,bob,()=>db.query('select * from public.welcome_preferences'))).rows.length,0);
  await assert.rejects(()=>asUser(db,bob,()=>db.query('insert into public.welcome_preferences(user_id,hidden) values($1,true)',[alice])));
  await assert.rejects(()=>asUser(db,bob,()=>db.query('update public.welcome_preferences set completed=true where user_id=$1 returning user_id',[alice])).then(r=>{if(!r.rows.length)throw Error('denied by RLS');}));
  await asUser(db,alice,()=>db.query('update public.welcome_preferences set completed=true where user_id=$1',[alice]));
  assert.equal((await asUser(db,alice,()=>db.query('select completed from public.welcome_preferences'))).rows[0].completed,true);
 }finally{await db.close();}
});

test('release migration defers announcements to existing canonical global center',()=>{
 const migration=read('supabase/migrations/20261103125656_master_suite_communications.sql');
 const legacyPrivacy=read('supabase/migrations/20261103131630_master_suite_audience_privacy.sql');
 const globalCenter=read('supabase/migrations/20261106090000_global_announcements.sql');
 const redirect=read('app/admin/announcements/page.tsx');
 const legacyApi=read('app/api/announcements/route.ts');
 assert.ok(!/create table.*platform_announcements/i.test(migration));
 assert.ok(!/grant select.*platform_announcements/i.test(legacyPrivacy));
 assert.match(globalCenter,/platform_announcements/);
 assert.match(redirect,/redirect\('\/admin\/communications'\)/);
 assert.match(legacyApi,/status:410/);
});
