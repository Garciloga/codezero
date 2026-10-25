import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {STUDY_SETTINGS} from '../lib/mobile-study.ts';
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
test('durable account state: isolated PostgreSQL RLS, exact replay, conflicts, retention and two devices',async()=>{
 const db=new PGlite();const A=id(1),B=id(2),ORG=id(3);
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create table public.profiles(id uuid primary key,status text,deleted_at timestamptz);create table public.organizations(id uuid primary key,active boolean);
   create table public.organization_memberships(user_id uuid,organization_id uuid,active boolean);
   grant usage on schema public,auth to authenticated,service_role;grant select on public.profiles,public.organizations,public.organization_memberships to authenticated,service_role;
   insert into public.profiles(id,status) values('${A}','active'),('${B}','active');insert into public.organizations values('${ORG}',true);insert into public.organization_memberships values('${A}','${ORG}',true);`);
  await db.exec(readFileSync(new URL('../supabase/migrations/20261025214327_android_engagement_account_state.sql',import.meta.url),'utf8'));
  async function as(role,user,sql,args=[]){
   await db.exec(`begin;set local role ${role};set local "request.jwt.claim.sub"='${user}';`);
   try{const result=await db.query(sql,args);await db.exec('commit');return result.rows;}catch(e){await db.exec('rollback');throw e;}
  }
  const event=(n,kind,body,scope='personal')=>({id:id(n),kind,scope,day:'2010-01-01',at:1262304000000,body});
  const apply=events=>as('service_role',A,'select public.mobile_study_apply($1,$2) result',[A,JSON.stringify(events)]);
  const snap=async(user=A)=>(await as('authenticated',user,'select public.mobile_study_snapshot() state'))[0].state;
  const reflection=event(10,'reflection',{text:'My preserved 30 second reflection'});
  const study=event(11,'study',{item:'position-cs-l1-1'});
  await apply([reflection,study]);await apply([reflection,study]);
  assert.equal((await snap()).microAnswers.length,1);assert.equal((await snap()).days['2010-01-01'],2,'no TTL or duplicate count');
  assert.deepEqual(await snap(),await snap(),'another device receives exactly the same canonical snapshot');
  assert.equal((await snap(B)).microAnswers.length,0);
  await assert.rejects(as('authenticated',B,'select public.mobile_study_apply($1,$2)',[A,JSON.stringify([reflection])]));
  await assert.rejects(apply([{...reflection,body:{text:'changed replay'}}]),/REQUEST_CONFLICT/);
  const settings=event(12,'settings',{baseRevision:0,settings:{...STUDY_SETTINGS,goal:3,timeZone:'America/Mexico_City'}});
  await apply([settings]);assert.equal((await snap()).settings.goal,3);
  const stale=event(13,'settings',{baseRevision:0,settings:{...STUDY_SETTINGS,goal:5}});
  assert.equal((await apply([stale]))[0].result[0].outcome,'conflict');assert.equal((await snap()).settings.goal,3);
  const body={item:'position-cs-l1-1',baseRevision:0,contentRevision:'a'.repeat(64),draft:'First draft',answers:[-1],scroll:35};
  await apply([event(14,'checkpoint',body)]);
  assert.equal((await apply([event(15,'checkpoint',{...body,draft:'Other device stale draft'})]))[0].result[0].outcome,'conflict');
  assert.equal((await snap()).checkpoints[0].body.draft,'First draft');
  assert.equal((await db.query("select count(*)::int n from mobile_study_journal where kind='checkpoint'")).rows[0].n,2,'conflicting work retained in immutable history');
  await apply([event(16,'reflection',{text:'Organization-only reflection'},ORG)]);
  assert.equal((await snap()).microAnswers.length,2);
  await db.exec(`update public.organization_memberships set active=false where organization_id='${ORG}'`);
  assert.equal((await snap()).microAnswers.length,1,'revoked organization content hidden');
  assert.equal((await db.query('select count(*)::int n from mobile_study_journal where scope=$1',[ORG])).rows[0].n,1,'revocation does not erase retained account history');
  await assert.rejects(apply([event(17,'reflection',{text:'Forbidden after revocation'},ORG)]),/INVALID_EVENT/);
  assert.equal((await as('authenticated',B,'select * from mobile_study_journal')).length,0);
  await assert.rejects(as('authenticated',A,'delete from mobile_study_journal'));
  await assert.rejects(as('anon',A,'select public.mobile_study_snapshot()'));
  await db.exec(`update profiles set deleted_at=now() where id='${A}'`);
  await assert.rejects(snap(),/FORBIDDEN/);await assert.rejects(apply([event(18,'reflection',{text:'Blocked after soft deletion'})]),/FORBIDDEN/);
 }finally{await db.close();}
});
