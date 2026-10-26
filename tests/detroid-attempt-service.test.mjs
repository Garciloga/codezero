import test from 'node:test';
import assert from 'node:assert/strict';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
function fixture(){
 const rows=new Map(),actor={id:'learner',active:true};let membership=true;
 const repository={
  async read(id){return structuredClone(rows.get(id)??null);},
  async insert(a){if(rows.has(a.id))return false;rows.set(a.id,structuredClone(a));return true;},
  async compareAndSwap(id,revision,next){if(rows.get(id)?.revision!==revision)return false;rows.set(id,structuredClone(next));return true;},
 };
 const deps={repository,scenario:async(id,v)=>id===FIRST_CHAPTER.id&&v===1?FIRST_CHAPTER:null,
  access:async(actor,a)=>{
   const own=actor.id===a.ownerId,scope=a.organizationId==='org-a'&&membership;
   const read=(!a.organizationId&&own)||(scope&&(own||actor.id==='leader'));
   return {read,decide:read&&own,configure:read&&own};
  }};
 const input={id:'attempt-1',organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,company:'Horizonte'};
 const command={requestId:'r1',node:'request',choice:'promise',reason:'Considero el impacto y el compromiso.',confidence:70,assistance:'independent'};
 return {actor,input,command,rows,deps,service:attemptService(deps),revoke:()=>membership=false};
}
test('resume from a fresh service instance rebuilds committed decisions',async()=>{
 const f=fixture();await f.service.start(f.actor,f.input);await f.service.submit(f.actor,f.input.id,0,f.command);
 const resumed=await attemptService(f.deps).resume(f.actor,f.input.id);
 assert.equal(resumed.node,'commitment');assert.equal(resumed.revision,1);assert.equal(resumed.metrics.trust,60);
 assert.equal(f.rows.get(f.input.id).commands[0].after,undefined);
});
test('concurrent submissions commit exactly once and matching retry is safe',async()=>{
 const f=fixture();await f.service.start(f.actor,f.input);
 const results=await Promise.allSettled([f.service.submit(f.actor,f.input.id,0,f.command),f.service.submit(f.actor,f.input.id,0,{...f.command,requestId:'r2',choice:'investigate'})]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(f.rows.get(f.input.id).commands.length,1);
 const saved=f.rows.get(f.input.id).commands[0];assert.equal((await f.service.submit(f.actor,f.input.id,0,saved)).revision,1);
});
test('personal history stays private; inactive actors cannot resume',async()=>{
 const f=fixture();await f.service.start(f.actor,f.input);
 await assert.rejects(f.service.resume({id:'leader',active:true},f.input.id),/NOT_FOUND/);
 await assert.rejects(f.service.resume({...f.actor,active:false},f.input.id),/FORBIDDEN/);
});
test('leader reads scoped history but cannot decide; revocation is checked again',async()=>{
 const f=fixture(),input={...f.input,organizationId:'org-a'};await f.service.start(f.actor,input);
 const leader={id:'leader',active:true};assert.equal((await f.service.resume(leader,input.id)).company,'Horizonte');
 await assert.rejects(f.service.submit(leader,input.id,0,f.command),/FORBIDDEN/);
 await assert.rejects(f.service.rename(leader,input.id,0,'Otra'),/FORBIDDEN/);
 f.revoke();await assert.rejects(f.service.resume(leader,input.id),/NOT_FOUND/);await assert.rejects(f.service.resume(f.actor,input.id),/NOT_FOUND/);
});
test('rename preserves commands, invalidates stale updates and keeps snapshot data isolated',async()=>{
 const f=fixture();await f.service.start(f.actor,f.input);await f.service.submit(f.actor,f.input.id,0,f.command);
 const renamed=await f.service.rename(f.actor,f.input.id,1,'Compañía Nueva');assert.equal(renamed.node,'commitment');assert.equal(renamed.revision,2);
 await assert.rejects(f.service.rename(f.actor,f.input.id,1,'Otra'),/REVISION_CONFLICT/);
 assert.equal((await f.service.history(f.actor,f.input.id)).events.length,1);
});
test('reject unknown versions and cross-organization starts',async()=>{
 const f=fixture();await assert.rejects(f.service.start(f.actor,{...f.input,scenarioVersion:2}),/SCENARIO_UNAVAILABLE/);
 await assert.rejects(f.service.start(f.actor,{...f.input,organizationId:'org-b'}),/FORBIDDEN/);assert.equal(f.rows.size,0);
});
test('journey, debrief and exploration preserve the record and recheck live access',async()=>{
 const f=fixture(),input={...f.input,organizationId:'org-a'};
 f.deps.allowExploration=async()=>true;
 await f.service.start(f.actor,input);
 await assert.rejects(f.service.debrief(f.actor,input.id),/ATTEMPT_NOT_FINISHED/);
 for(const [revision,command] of [f.command,{...f.command,requestId:'r2',node:'commitment',choice:'check'},{...f.command,requestId:'r3',node:'review',choice:'recover'}].entries())await f.service.submit(f.actor,input.id,revision,command);
 const saved=structuredClone(f.rows.get(input.id)),leader={id:'leader',active:true};
 assert.equal((await f.service.debrief(leader,input.id)).observedEffects[0].causeSequence,1);
 await assert.rejects(f.service.explore(leader,input.id,{forkSequence:1,commands:[]}),/FORBIDDEN/);
 const branch=await f.service.explore(f.actor,input.id,{forkSequence:1,commands:[]});
 assert.equal(branch.kind,'exploration');assert.equal(branch.revision,3);assert.equal(branch.grantsIndependentEvidence,false);
 assert.deepEqual(f.rows.get(input.id),saved);
 f.revoke();
 for(const method of ['journey','debrief'])await assert.rejects(f.service[method](leader,input.id),/NOT_FOUND/);
 await assert.rejects(f.service.explore(f.actor,input.id,{forkSequence:1,commands:[]}),/NOT_FOUND/);
});
test('exploration policy defaults to deny even for the owner of a finished attempt',async()=>{
 const f=fixture();await f.service.start(f.actor,f.input);
 for(const [revision,command] of [f.command,{...f.command,requestId:'r2',node:'commitment',choice:'check'},{...f.command,requestId:'r3',node:'review',choice:'recover'}].entries())await f.service.submit(f.actor,f.input.id,revision,command);
 await assert.rejects(f.service.explore(f.actor,f.input.id,{forkSequence:1,commands:[]}),/EXPLORATION_FORBIDDEN/);
});
