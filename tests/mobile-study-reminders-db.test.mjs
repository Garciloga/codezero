import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {STUDY_SETTINGS} from '../lib/mobile-study.ts';
const A='00000000-0000-4000-8000-000000000001';
test('study producer reuses the inbox, deduplicates, honors goals, mute, consent, timezone and revocation',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create table public.profiles(id uuid primary key,status text);create table public.organizations(id uuid primary key,active boolean);
   create table public.organization_memberships(user_id uuid,organization_id uuid,active boolean);
   create table public.mobile_devices(user_id uuid,platform text,push_token text,revoked_at timestamptz,push_categories text[]);
   create table public.notice_preferences(user_id uuid,disabled_types text[]);
   create table public.user_inbox_notifications(user_id uuid,dedupe_key text,category text,title text,href text,unique(user_id,dedupe_key));
   grant usage on schema public,auth to authenticated,service_role;grant select on all tables in schema public to authenticated,service_role;
   insert into public.profiles values('${A}','active');insert into public.mobile_devices values('${A}','android','device-token',null,array['study']);`);
  await db.exec(readFileSync(new URL('../supabase/drafts/android-engagement/account_state.sql',import.meta.url),'utf8'));
  await db.exec(readFileSync(new URL('../supabase/drafts/android-engagement/study_reminders.sql',import.meta.url),'utf8'));
  const settings={...STUDY_SETTINGS,enabled:true,timeZone:'America/Mexico_City',goal:2};
  await db.query('insert into mobile_study_accounts(user_id,settings) values($1,$2)',[A,JSON.stringify(settings)]);
  const now='2026-10-26T00:05:00Z'; // 18:05 in Mexico City, 25 Oct.
  const produce=async()=>Number((await db.query('select mobile_study_reminders($1) n',[now])).rows[0].n);
  assert.equal(await produce(),1);assert.equal(await produce(),0);
  assert.equal((await db.query('select href from user_inbox_notifications')).rows[0].href,'/mobile?studyKind=daily');
  await db.exec('delete from user_inbox_notifications');
  await db.query('update mobile_study_accounts set settings=$1',[JSON.stringify({...settings,mutedUntil:Date.parse(now)+10000})]);assert.equal(await produce(),0);
  await db.query('update mobile_study_accounts set settings=$1',[JSON.stringify(settings)]);
  await db.exec(`insert into notice_preferences values('${A}',array['study'])`);assert.equal(await produce(),0);await db.exec('delete from notice_preferences');
  await db.exec("update mobile_devices set revoked_at=now()");assert.equal(await produce(),0);await db.exec('update mobile_devices set revoked_at=null');
  assert.equal((await db.query('select mobile_study_due($1,$2,$3) ok',[A,'risk',now])).rows[0].ok,false);
  for(let n=10;n<12;n++)await db.query("insert into mobile_study_journal(user_id,id,kind,scope,day,occurred_at,body,outcome) values($1,$2,'study','personal','2026-10-25',$3,'{\"item\":\"lesson\"}','applied')",[A,`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,now]);
  assert.equal(await produce(),0,'goal complete');
  await db.exec('delete from mobile_study_journal');
  await db.query("insert into mobile_study_journal(user_id,id,kind,scope,day,occurred_at,body,outcome) values($1,'00000000-0000-4000-8000-000000000020','study','personal','2026-10-24',$2,'{\"item\":\"lesson\"}','applied')",[A,now]);
  assert.equal((await db.query('select mobile_study_due($1,$2,$3) ok',[A,'risk','2026-10-26T03:05:00Z'])).rows[0].ok,true);
  assert.equal((await db.query('select mobile_study_due($1,$2,$3) ok',[A,'daily','2026-10-26T04:00:00Z'])).rows[0].ok,false,'late notices do not send');
  await db.exec("update profiles set status='suspended'");assert.equal(await produce(),0);
  await db.exec('set role authenticated');await assert.rejects(db.query('select mobile_study_reminders($1)',[now]));
 }finally{await db.close();}
});
