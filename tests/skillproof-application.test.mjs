import test from 'node:test';
import assert from 'node:assert/strict';
import { openPendingSkillProof, decideSkillProof } from '../lib/future-modules/skillproof-application.ts';
const org='org_1',user='user_1',manager='reviewer_2';
const ev=(id)=>({evidenceId:id,organizationId:org,subjectUserId:user,competencyId:'communication',createdAt:'2026-10-20T10:00:00Z',verifiedAt:'2026-10-22T10:00:00Z',verifiedByUserId:'reviewer_1',status:'verified',revision:1});
const principal=id=>({userId:id,authenticated:true});
const openInput={organizationId:org,subjectUserId:user,competencyId:'communication',proofId:'proof_1',evidenceIds:['ev_1','ev_2'],now:'2026-10-27T12:00:00Z'};
const decision=(kind='approve',overrides={})=>({organizationId:org,proofId:'proof_1',actionId:'action_1',kind,expectedRevision:1,reasonCode:'review-complete',now:'2026-10-28T12:00:00Z',...overrides});
const db=()=>{
 let record=null, writes=0;const fact=[ev('ev_1'),ev('ev_2')];
 return {
  fact,
  get writes(){return writes},
  get record(){return record},
  async membership(id,o){if(o!==org)return null;return {organizationId:org,userId:id,active:true,role:id===user?'employee':id===manager?'manager':id==='owner_1'?'owner':'employee'};},
  async evidence(o,u,ids){return o===org&&u===user?fact.filter(x=>ids.includes(x.evidenceId)):[];},
  async read(o,id){return o===org&&id==='proof_1'?record:null;},
  async insert(next){if(record)return 'exists';record=next;writes++;return 'written';},
  async compareAndAppend(before,after){if(!record||record.revision!==before.revision)return 'conflict';record=after;writes++;return 'written';},
 };
};
test('subject opens a pending review with pinned, verified evidence',async()=>{
 const store=db();const r=await openPendingSkillProof(store,principal(user),openInput);
 assert.equal(r.ok,true);assert.equal(r.value.isCredential,false);
 assert.equal(store.writes,1);assert.equal(r.value.status,'pending');
});
test('cross-tenant and arbitrary subject creation forbidden',async()=>{
 const store=db();
 assert.equal((await openPendingSkillProof(store,principal(manager),openInput)).reason,'FORBIDDEN');
 assert.equal((await openPendingSkillProof(store,principal(user),{...openInput,organizationId:'org_2'})).reason,'FORBIDDEN');
 assert.equal(store.writes,0);
});
test('manager review and exact idempotent replay never duplicate audit',async()=>{
 const store=db();await openPendingSkillProof(store,principal(user),openInput);
 const a=await decideSkillProof(store,principal(manager),decision());
 assert.equal(a.ok,true);assert.equal(store.record.revision,2);assert.equal(store.record.events.length,1);
 const b=await decideSkillProof(store,principal(manager),decision('approve',{now:'2026-10-28T12:00:12Z'}));
 assert.equal(b.ok,true);assert.equal(store.writes,2);
});
test('concurrent decisions lose CAS (one winner)',async()=>{
 const store=db();await openPendingSkillProof(store,principal(user),openInput);
 const [a,b]=await Promise.all([
   decideSkillProof(store,principal(manager),decision('approve',{actionId:'one'})),
   decideSkillProof(store,principal(manager),decision('reject',{actionId:'two'})),
 ]);
 assert.equal([a,b].filter(x=>x.ok).length,1);
 assert.equal(store.record.events.length,1);
});
test('revoke restricted to owner/admin and requires prior approval',async()=>{
 const store=db();await openPendingSkillProof(store,principal(user),openInput);
 await decideSkillProof(store,principal(manager),decision());
 const r=decision('revoke',{actionId:'action_2',expectedRevision:2});
 assert.equal((await decideSkillProof(store,principal(manager),r)).reason,'FORBIDDEN');
 assert.equal((await decideSkillProof(store,principal('owner_1'),r)).ok,true);
 assert.equal(store.record.status,'revoked');
});
test('changed evidence revision invalidates approval before write',async()=>{
 const store=db();await openPendingSkillProof(store,principal(user),openInput);
 store.fact[0]={...store.fact[0],revision:2};
 const r=await decideSkillProof(store,principal(manager),decision());
 assert.equal(r.reason,'INVALID_EVIDENCE');assert.equal(store.writes,1);
});
