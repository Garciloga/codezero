import test from 'node:test';
import assert from 'node:assert/strict';
import {privateReadServices} from '../lib/detroid/private-read-services.ts';
import {FIRST_CHAPTER as scenario} from '../lib/detroid/campaign.ts';

const command=(node,choice)=>({node,choice,requestId:node,reason:'PRIVATE_ORIGINAL_REASON Review customer evidence and long-term impact.',confidence:64,assistance:'independent'});
const leftRoute=[command('request','promise'),command('commitment','check'),command('review','recover')];
const rightRoute=[command('request','investigate'),command('findings','training'),command('commitment','check'),command('review','maintain')];
const record=(id,commands)=>({id,revision:commands.length,ownerId:'owner',organizationId:null,scenarioId:scenario.id,scenarioVersion:scenario.version,company:'Test organization',commands});
const actor={id:'owner',active:true};
const compareInput={leftId:'left',rightId:'right',expectedLeftRevision:3,expectedRightRevision:4};
const auditInput={attemptId:'left',expectedRevision:3};
const exploreInput={attemptId:'left',expectedRevision:3,exploration:{forkSequence:1,commands:[]}};
function fixture(policies={}){
 const rows=new Map([['left',record('left',leftRoute)],['right',record('right',rightRoute)]]);
 let read=true,decide=true,writes=0;
 const deps={
  repository:{async read(id){return structuredClone(rows.get(id)??null);}},
  async access(){return {read,decide,configure:false};},
  async scenario(){return scenario;},
  ...policies,
 };
 return {rows,deps,services:privateReadServices(deps),revoke:()=>read=false,revokeDecide:()=>decide=false,writes:()=>writes};
}
const grants={allowSavedComparison:async()=>true,allowCausalAudit:async()=>true,allowExploration:async()=>true};

test('factory has exactly three private operations, no raw comparator or mutable registrations',()=>{
 const {services}=fixture(grants);
 assert.deepEqual(Object.keys(services).sort(),['audit','compare','explore']);
 assert.equal(Object.isFrozen(services),true);
 assert.equal(Object.hasOwn(services,'compareSavedAttempts'),false);
 assert.equal(Object.hasOwn(services,'repository'),false);
});
test('without trusted policies, all three operations deny by default',async()=>{
 const f=fixture();
 await assert.rejects(f.services.compare(actor,compareInput),/COMPARISON_FORBIDDEN/);
 await assert.rejects(f.services.audit(actor,auditInput),/CAUSAL_AUDIT_FORBIDDEN/);
 await assert.rejects(f.services.explore(actor,exploreInput),/EXPLORATION_FORBIDDEN/);
});
test('private compare returns the redacted presentation, not raw command reasons',async()=>{
 const f=fixture(grants),before=JSON.stringify([...f.rows.values()]);
 const result=await f.services.compare(actor,compareInput);
 assert.equal(result.kind,'saved_attempt_comparison_presentation');
 assert.equal(result.reasonTextIncluded,false);
 assert.equal(result.grantsIndependentEvidence,false);
 assert.deepEqual(result.left,{id:'left',revision:3});
 assert.deepEqual(result.right,{id:'right',revision:4});
 const wire=JSON.stringify(result);
 assert.ok(!wire.includes('PRIVATE_ORIGINAL_REASON'));
 for(const key of ['"requestId"','"reason"','"commands"','"pending"'])assert.ok(!wire.includes(key));
 assert.equal(JSON.stringify([...f.rows.values()]),before);
});
test('personal owner can audit and explore; neither grants independent certification',async()=>{
 const f=fixture(grants),before=JSON.stringify([...f.rows.values()]);
 const [audit,exploration]=await Promise.all([f.services.audit(actor,auditInput),f.services.explore(actor,exploreInput)]);
 assert.equal(audit.kind,'observed_causal_audit');
 assert.equal(exploration.kind,'exploration_presentation');
 assert.equal(audit.grantsIndependentEvidence,false);
 assert.equal(exploration.grantsIndependentEvidence,false);
 assert.equal(exploration.id,'left');assert.equal(exploration.revision,3);
 assert.equal(JSON.stringify([...f.rows.values()]),before);
});
test('a revoked personal read scope denies every private operation',async()=>{
 const f=fixture(grants);f.revoke();
 await assert.rejects(f.services.compare(actor,compareInput),/NOT_FOUND/);
 await assert.rejects(f.services.audit(actor,auditInput),/NOT_FOUND/);
 await assert.rejects(f.services.explore(actor,exploreInput),/NOT_FOUND/);
});
test('read-only rights permit audit and comparison but not private exploration',async()=>{
 const f=fixture(grants);f.revokeDecide();
 await assert.rejects(f.services.explore(actor,exploreInput),/NOT_FOUND/);
 assert.equal((await f.services.audit(actor,auditInput)).kind,'observed_causal_audit');
 assert.equal((await f.services.compare(actor,compareInput)).kind,'saved_attempt_comparison_presentation');
});
test('foreign, inactive and organization attempts remain blocked behind the shared factory',async()=>{
 for(const patch of [{ownerId:'other'},{organizationId:'other-team'}]){
  const f=fixture(grants);f.rows.set('left',{...f.rows.get('left'),...patch});
  await assert.rejects(f.services.compare(actor,compareInput),/NOT_FOUND/);
  await assert.rejects(f.services.audit(actor,auditInput),/NOT_FOUND/);
  await assert.rejects(f.services.explore(actor,exploreInput),/NOT_FOUND/);
 }
 const f=fixture(grants),foreign={id:'other',active:true};
 for(const who of [foreign,{...actor,active:false}])for(const [method,input] of [['compare',compareInput],['audit',auditInput],['explore',exploreInput]])
  await assert.rejects(f.services[method](who,input),/NOT_FOUND|FORBIDDEN/);
});
test('stale expected revisions reject all three private operations',async()=>{
 const f=fixture(grants);f.rows.get('left').revision=5;
 for(const [method,input] of [['compare',compareInput],['audit',auditInput],['explore',exploreInput]])
  await assert.rejects(f.services[method](actor,input),/REVISION_CONFLICT/);
});
test('parallel mixed requests are deterministic without mutating saved attempts',async()=>{
 const f=fixture(grants),before=JSON.stringify([...f.rows.values()]);
 const results=await Promise.all(Array.from({length:8},()=>Promise.all([
  f.services.compare(actor,compareInput),f.services.audit(actor,auditInput),f.services.explore(actor,exploreInput)])));
 assert.ok(results.every(row=>JSON.stringify(row)===JSON.stringify(results[0])));
 assert.equal(JSON.stringify([...f.rows.values()]),before);
});
