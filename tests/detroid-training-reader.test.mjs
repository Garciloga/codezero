import test from 'node:test';
import assert from 'node:assert/strict';
import {readTrainingPerson} from '../lib/role-training-reader.ts';
import {COMPETENCIES, competencyProfile} from '../lib/competency-matrix.ts';
const now = new Date('2026-10-26T12:00:00Z');
const keys=Object.keys(COMPETENCIES);
const profile=(version)=>({position_key:'customer_success',version,weights:Object.fromEntries(keys.map(k=>[k,'high'])),expected:Object.fromEntries(keys.map(k=>[k,3]))});
const evidence=(id,patch={})=>({id,user_id:'u',organization_id:'o',activity_key:id,independent_key:id,kind:'deliverable',competency_scores:{communication:3},assistance:'independent',review_source:'manager',observed_at:'2026-10-01T12:00:00Z',critical_errors:[],...patch});

// Query transport fixture only. It implements row filters, ordering, pagination
// and injected provider errors; it does not certify Postgres/RLS or real Auth.
function fixture(){
 const tables={
  organization_memberships:[{organization_id:'o',user_id:'u',active:true,learning_position_key:'customer_success'},{organization_id:'o',user_id:'target',active:true,learning_position_key:'customer_success'}],
  organizations:[{id:'o',active:true}],profiles:[{id:'u',learning_position_key:'customer_success'}],
  learning_evidence_history:['a','b','c'].map(id=>evidence(id)),learning_job_profiles:[profile(1),profile(4)],
 };
 const calls=[],errors=new Set();
 const supabase={from(table){
  const call={table,filters:[],orders:[],range:null};calls.push(call);
  const execute=()=>{
   if(errors.has(table))return {data:null,error:Error('provider failure')};
   let rows=tables[table].filter(row=>call.filters.every(([key,value])=>row[key]===value));
   rows=[...rows].sort((a,b)=>{for(const [key,ascending]of call.orders){if(a[key]===b[key])continue;return (a[key]<b[key]?-1:1)*(ascending?1:-1);}return 0;});
   if(call.range)rows=rows.slice(call.range[0],call.range[1]+1);
   return {data:structuredClone(rows),error:null};
  };
  const q={select(){return q;},eq(key,value){call.filters.push([key,value]);return q;},is(key,value){return q.eq(key,value);},
   order(key,{ascending=true}={}){call.orders.push([key,ascending]);return q;},range(a,b){call.range=[a,b];return q;},
   async maybeSingle(){const r=execute();return {...r,data:r.data?.[0]??null};},
   then(resolve,reject){return Promise.resolve(execute()).then(resolve,reject);}};
  return q;
 }};
 const session={supabase,user:{id:'u'},profile:{id:'u',status:'active'}};
 return {tables,calls,errors,session,read:(user='u',org='o')=>readTrainingPerson(session,user,org,now)};
}
test('real reader returns legacy summary and canonical view from same profile, evidence and clock',async()=>{
 const f=fixture(),r=await f.read();assert.ok(r);
 assert.deepEqual(r.summary,competencyProfile(r.evidence,r.profile,now));assert.equal(r.profile.version,4);
 assert.equal(r.competencyView.profileVersion,4);assert.equal(r.competencyView.readAt,now.toISOString());
 assert.equal(r.competencyView.competencies[0].validatedLevel,r.summary.competencies[0].level);
 assert.equal(r.competencyView.competencies[0].validatedLevel,3);
 assert.deepEqual(r.competencyView.competencies[0].sourceRefs,r.summary.competencies[0].evidence.map(e=>e.id));
});
test('individual reads exclude corporate evidence and reject another personal subject without queries',async()=>{
 const f=fixture();f.tables.learning_evidence_history.push(evidence('personal',{organization_id:null}));
 const r=await f.read('u',null);assert.deepEqual(r.evidence.map(e=>e.id),['personal']);
 assert.equal(r.competencyView.context.kind,'individual');assert.equal(r.competencyView.context.id,null);
 const count=f.calls.length;assert.equal(await f.read('target',null),null);assert.equal(f.calls.length,count);
});
test('organization and subject filters apply to all evidence pages',async()=>{
 const f=fixture();f.tables.learning_evidence_history.push(evidence('foreign',{organization_id:'other'}),evidence('other-user',{user_id:'other'}));
 const r=await f.read();assert.equal(r.evidence.length,3);
 const q=f.calls.find(c=>c.table==='learning_evidence_history');
 assert.deepEqual(q.filters,[['user_id','u'],['organization_id','o']]);assert.deepEqual(q.orders,[['observed_at',true],['id',true]]);
});
test('inactive actor, organization or subject prevents history reads',async()=>{
 for(const revoke of [f=>{f.tables.organization_memberships[0].active=false;},f=>{f.tables.organizations[0].active=false;},f=>{f.tables.organization_memberships[1].active=false;}]){
  const f=fixture();revoke(f);assert.equal(await f.read('target'),null);assert.ok(!f.calls.some(c=>c.table==='learning_evidence_history'));
 }
});
test('rechecks memberships on next call after a successful read',async()=>{
 const f=fixture();assert.ok(await f.read());f.tables.organization_memberships[0].active=false;
 f.calls.length=0;assert.equal(await f.read(),null);assert.equal(f.calls.length,1);
});
test('provider failure never appears as an empty skill profile',async()=>{
 for(const table of ['organization_memberships','organizations','profiles','learning_evidence_history','learning_job_profiles']){
  const f=fixture();f.errors.add(table);
  await assert.rejects(()=>f.read('u',table==='profiles'?null:'o'),/TRAINING_DATA_UNAVAILABLE/);
 }
});
test('pagination includes evidence beyond first 500 and uses same profile version',async()=>{
 const f=fixture();f.tables.learning_evidence_history=Array.from({length:501},(_,i)=>evidence(String(i).padStart(4,'0')));
 const r=await f.read();assert.equal(r.evidence.length,501);assert.equal(r.competencyView.competencies[0].independentCaseCount,501);
 assert.deepEqual(f.calls.filter(c=>c.table==='learning_evidence_history').map(c=>c.range),[[0,499],[500,999]]);
});
test('error on a later page rejects the entire snapshot',async()=>{
 const f=fixture();f.tables.learning_evidence_history=Array.from({length:500},(_,i)=>evidence(String(i)));
 const original=f.session.supabase.from;f.session.supabase.from=(table)=>{
  const q=original(table),range=q.range;
  q.range=(a,b)=>{if(table==='learning_evidence_history'&&a===500)f.errors.add(table);return range(a,b);};return q;
 };
 await assert.rejects(()=>f.read(),/TRAINING_DATA_UNAVAILABLE/);
});
test('future records and retries are identical across evidence, legacy and canonical contracts',async()=>{
 const f=fixture();f.tables.learning_evidence_history.push(evidence('a'),evidence('future',{observed_at:'2030-01-01'}));
 const r=await f.read();assert.equal(r.evidence.length,3);assert.equal(r.summary.competencies[0].count,3);assert.equal(r.competencyView.competencies[0].independentCaseCount,3);
});
test('unselected profile does not invent a role target',async()=>{
 const f=fixture();f.tables.organization_memberships[0].learning_position_key=null;
 const r=await f.read();assert.equal(r.profile,null);assert.equal(r.position,null);
 assert.equal(r.competencyView.profileVersion,null);assert.ok(r.competencyView.competencies.every(c=>c.requiredLevel===null));
});
test('other member history is read through session client and subject filter, never an admin client',async()=>{
 const f=fixture();f.tables.learning_evidence_history=[evidence('target',{user_id:'target'})];
 const r=await f.read('target');assert.deepEqual(r.evidence.map(e=>e.id),['target']);assert.equal(r.session,f.session);
 assert.equal(f.calls.find(c=>c.table==='learning_evidence_history').filters[0][1],'target');
});
test('missing personal profile denies access before loading evidence',async()=>{
 const f=fixture();f.tables.profiles=[];assert.equal(await f.read('u',null),null);
 assert.ok(!f.calls.some(c=>c.table==='learning_evidence_history'));
});
