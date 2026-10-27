import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {decodeControl,writeControl,readControls,recommendationControlsEnabled} from '../lib/learning-recommendation-controls.ts';

const me='11111111-1111-4111-8111-111111111111',peer='22222222-2222-4222-8222-222222222222',leader='33333333-3333-4333-8333-333333333333';
const org='44444444-4444-4444-8444-444444444444',other='55555555-5555-4555-8555-555555555555';
const req=n=>`aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12,'0')}`;
const sql=await readFile(new URL('../supabase/local_qa_drafts/learning_recommendation_controls.DRAFT.sql',import.meta.url),'utf8');
// Local PGlite with the real DRAFT; certifies SQL/RLS semantics locally, not remote Supabase/Auth.
async function fixture(){
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create schema auth;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
  create table public.profiles(id uuid primary key,status text not null);
  create table public.organizations(id uuid primary key,active boolean not null);
  create table public.organization_memberships(organization_id uuid,user_id uuid,active boolean,primary key(organization_id,user_id));
  insert into public.profiles values('${me}','active'),('${peer}','active'),('${leader}','active');
  insert into public.organizations values('${org}',true),('${other}',true);
  insert into public.organization_memberships values('${org}','${me}',true),('${org}','${peer}',true),('${org}','${leader}',true);`);
 await db.exec(sql);
 const as=async(user,fn)=>{await db.exec(`reset role;select set_config('request.jwt.claim.sub','${user??''}',false);set role authenticated`);try{return await fn();}finally{await db.exec('reset role');}};
 const client=user=>({rpc:(name,args)=>as(user,async()=>{try{
   const q=name==='set_recommendation_control'?['select public.set_recommendation_control($1,$2,$3,$4,$5,$6) r',[args.p_org,args.p_activity,args.p_version,args.p_state,args.p_until,args.p_request]]
    :['select public.clear_recommendation_control($1,$2) r',[args.p_org,args.p_activity]];
   return {data:(await db.query(...q)).rows[0].r,error:null};}catch(e){return {data:null,error:{code:e.code,message:e.message}};}}),
  from:()=>({select:()=>{const f=[];const q={eq:(k,v)=>{f.push([k,v]);return q;},is:(k)=>{f.push([k,null]);return q;},
   then:(res,rej)=>as(user,async()=>{const where=f.map(([k,v],i)=>v===null?`${k} is null`:`${k}=$${i+1}`).join(' and ');
    try{return {data:(await db.query(`select activity_key,state,until from public.learning_recommendation_controls where ${where} order by activity_key`,f.filter(([,v])=>v!==null).map(([,v])=>v))).rows,error:null};}
    catch(e){return {data:null,error:e};}}).then(res,rej)};return q;}})});
 return {db,client,as};
}
const later=new Date(Date.now()+7*86400000).toISOString();
const input=(p={})=>({organizationId:org,activityKey:'cs-kickoff',state:'dismissed',until:null,requestId:req(1),...p});

test('C1 own controls persist per context; the same request is idempotent and a changed payload conflicts',async()=>{
 const f=await fixture();try{
  assert.equal((await writeControl(f.client(me),input())).applied,true);
  assert.equal((await writeControl(f.client(me),input())).applied,false,'retry');
  await assert.rejects(writeControl(f.client(me),input({activityKey:'cs-health'})),/REQUEST_CONFLICT/);
  await writeControl(f.client(me),input({organizationId:null,state:'snoozed',until:later,requestId:req(2)}));
  assert.deepEqual((await readControls(f.client(me),org)).map(c=>[c.activityKey,c.state]),[['cs-kickoff','dismissed']]);
  const personal=await readControls(f.client(me),null);assert.equal(personal[0].state,'snoozed');
  await writeControl(f.client(me),input({state:'snoozed',until:later,requestId:req(3)}));
  assert.equal((await readControls(f.client(me),org))[0].state,'snoozed','latest decision replaces the previous one');
  assert.equal((await writeControl(f.client(me),input({state:'cleared',requestId:req(4)}))).applied,true);
  assert.deepEqual(await readControls(f.client(me),org),[]);
 }finally{await f.db.close();}
});
test('C1 peers and leaders never see a person\'s controls; direct writes are denied',async()=>{
 const f=await fixture();try{
  await writeControl(f.client(me),input());
  assert.deepEqual(await readControls(f.client(peer),org),[]);assert.deepEqual(await readControls(f.client(leader),org),[]);
  await assert.rejects(f.as(me,()=>f.db.query(`insert into public.learning_recommendation_controls(user_id,activity_key,recommender_version,state,request_id) values('${peer}','x','v','dismissed','${req(9)}')`)));
  await assert.rejects(f.as(me,()=>f.db.query(`update public.learning_recommendation_controls set state='snoozed'`)));
 }finally{await f.db.close();}
});
test('C1 organization change, inactive membership/profile and missing session are denied or hidden',async()=>{
 const f=await fixture();try{
  await writeControl(f.client(me),input());
  await assert.rejects(writeControl(f.client(me),input({organizationId:other,requestId:req(5)})),/FORBIDDEN/,'not a member');
  await f.db.exec(`update public.organization_memberships set active=false where user_id='${me}'`);
  assert.deepEqual(await readControls(f.client(me),org),[],'lost context hides rows');
  await assert.rejects(writeControl(f.client(me),input({requestId:req(6)})),/FORBIDDEN/);
  await f.db.exec(`update public.profiles set status='inactive' where id='${me}'`);
  await assert.rejects(writeControl(f.client(me),input({organizationId:null,requestId:req(7)})),/FORBIDDEN/);
  await assert.rejects(writeControl(f.client(null),input({organizationId:null,requestId:req(8)})),/FORBIDDEN/);
 }finally{await f.db.close();}
});
test('C1 database rejects invalid snoozes even if the adapter is bypassed',async()=>{
 const f=await fixture();try{
  const far=new Date(Date.now()+200*86400000).toISOString();
  await assert.rejects(writeControl(f.client(me),input({state:'snoozed',until:far,requestId:req(10)})),/CONTROLS_UNAVAILABLE/);
  await assert.rejects(writeControl(f.client(me),input({state:'snoozed',until:null,requestId:req(11)})),/CONTROLS_UNAVAILABLE/);
 }finally{await f.db.close();}
});
test('C1 request decoding is strict and the feature is off by default',()=>{
 const now=Date.now();
 assert.ok(decodeControl(input(),now));assert.ok(decodeControl(input({state:'snoozed',until:later}),now));
 for(const bad of [input({extra:1}),input({organizationId:'x'}),input({activityKey:'a b'}),input({requestId:'1'}),input({state:'snoozed',until:null}),
  input({state:'snoozed',until:new Date(now-1).toISOString()}),input({state:'dismissed',until:later}),input({state:'assigned'}),null,[]])assert.equal(decodeControl(bad,now),null);
 assert.equal(recommendationControlsEnabled({}),false);assert.equal(recommendationControlsEnabled({GARCILOGA_RECOMMENDATION_CONTROLS:'1'}),true);
});
