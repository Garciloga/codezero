import test from 'node:test';
import assert from 'node:assert/strict';
import {causalAuditService} from '../lib/detroid/causal-audit-service.ts';
import {auditObservedCausality} from '../lib/detroid/causal-audit.ts';
import {replay} from '../lib/detroid/engine.ts';
import {FIRST_CHAPTER as scenario} from '../lib/detroid/campaign.ts';

const cmd=(node,choice)=>({requestId:node,node,choice,reason:'PRIVADO: verifiqué capacidad, riesgos y responsables del proceso.',confidence:61,assistance:'independent'});
const commands=[cmd('request','promise'),cmd('commitment','check'),cmd('review','recover')];
const actor={id:'owner',active:true};
const request={attemptId:'personal_1',expectedRevision:3};
const original=()=>({id:'personal_1',ownerId:'owner',organizationId:null,scenarioId:scenario.id,scenarioVersion:1,
 company:'Compañía ficticia',revision:3,commands:structuredClone(commands)});
function fixture(){
 const rows=new Map([['personal_1',original()]]);
 let reads=0,accessChecks=0,policyChecks=0;
 let readFn=id=>structuredClone(rows.get(id)??null);
 let accessFn=async()=>({read:true,decide:false,configure:false});
 let policyFn=async()=>true;
 let scenarioFn=async()=>scenario;
 const deps={
  repository:{async read(id){reads++;return readFn(id,reads);}},
  async access(...args){accessChecks++;return accessFn(...args,accessChecks);},
  async scenario(...args){return scenarioFn(...args);},
  async allowCausalAudit(...args){policyChecks++;return policyFn(...args,policyChecks);},
 };
 return {rows,deps,service:causalAuditService(deps),read:fn=>readFn=fn,access:fn=>accessFn=fn,
  policy:fn=>policyFn=fn,scenario:fn=>scenarioFn=fn,
  counts:()=>({reads,accessChecks,policyChecks})};
}

test('authorized private audit equals pure deterministic replay and excludes free-text reasoning',async()=>{
 const f=fixture(),before=JSON.stringify([...f.rows.values()]);
 const audit=await f.service.audit(actor,request);
 assert.deepEqual(audit,auditObservedCausality(scenario,commands));
 assert.deepEqual(audit.finalMetrics,replay(scenario,commands).metrics);
 assert.equal(audit.schemaVersion,1);
 assert.equal(audit.consistency,'exact_replay');
 assert.equal(audit.grantsIndependentEvidence,false);
 assert.deepEqual(audit.sources[0].observedAt,[1,2]);
 assert.ok(!JSON.stringify(audit).includes('PRIVADO:'));
 assert.ok(!JSON.stringify(audit).includes('requestId'));
 assert.deepEqual(f.counts(),{reads:2,accessChecks:3,policyChecks:2});
 assert.equal(JSON.stringify([...f.rows.values()]),before);
});

test('missing policy denies even the owner of a finished attempt',async()=>{
 const f=fixture();delete f.deps.allowCausalAudit;
 await assert.rejects(f.service.audit(actor,request),/CAUSAL_AUDIT_FORBIDDEN/);
});

test('untrusted truthy policy values are rejected at both authorization checks',async()=>{
 for(const value of ['yes',1,{},[]]){
  const f=fixture();f.policy(async()=>value);
  await assert.rejects(f.service.audit(actor,request),/CAUSAL_AUDIT_FORBIDDEN/);
  const g=fixture();g.policy(async(_actor,_attempt,call)=>call===1?true:value);
  await assert.rejects(g.service.audit(actor,request),/CAUSAL_AUDIT_FORBIDDEN/);
 }
});

test('foreign, missing, corporate and inactive attempts fail closed',async()=>{
 for(const patch of [{ownerId:'intruder'},{organizationId:'org_a'}]){
  const f=fixture();f.rows.set('personal_1',{...f.rows.get('personal_1'),...patch});
  await assert.rejects(f.service.audit(actor,request),/NOT_FOUND/);
 }
 const f=fixture();f.rows.clear();
 await assert.rejects(f.service.audit(actor,request),/NOT_FOUND/);
 const g=fixture();await assert.rejects(g.service.audit({...actor,active:false},request),/FORBIDDEN/);
});

test('permissions require explicit true; final access revocation fails after policy approval',async()=>{
 const f=fixture();f.access(async()=>({read:'yes'}));
 await assert.rejects(f.service.audit(actor,request),/NOT_FOUND/);
 const g=fixture();g.access(async(_actor,_attempt,call)=>({read:call!==3}));
 await assert.rejects(g.service.audit(actor,request),/NOT_FOUND/);
});

test('strict input shape and expected revisions reject noncurrent or malformed selections',async()=>{
 const f=fixture();
 for(const bad of [null,{}, {attemptId:'abc/evil',expectedRevision:3},{attemptId:'personal_1',expectedRevision:-1},
 {attemptId:'personal_1',expectedRevision:1.5},{attemptId:'personal_1',expectedRevision:Number.MAX_SAFE_INTEGER+1}])
  await assert.rejects(f.service.audit(actor,bad),/INVALID_CAUSAL_AUDIT/);
 await assert.rejects(f.service.audit(actor,{...request,expectedRevision:2}),/REVISION_CONFLICT/);
});

test('incomplete stored route does not generate simulated causal certification',async()=>{
 const f=fixture();f.rows.set('personal_1',{...original(),commands:commands.slice(0,2)});
 await assert.rejects(f.service.audit(actor,request),/ATTEMPT_NOT_FINISHED/);
});

test('scenario identity and version are checked against trusted source',async()=>{
 const f=fixture();f.scenario(async()=>({...scenario,id:'unexpected'}));
 await assert.rejects(f.service.audit(actor,request),/SCENARIO_UNAVAILABLE/);
});

test('mutable reused reference changed during scenario load is detected',async()=>{
 const f=fixture();f.read(id=>f.rows.get(id));
 f.scenario(async()=>{f.rows.get('personal_1').commands[0].reason='ALTERACIÓN';return scenario;});
 await assert.rejects(f.service.audit(actor,request),/REVISION_CONFLICT/);
});

test('final policy mutation of decisions under the same revision is rejected',async()=>{
 const f=fixture();f.read(id=>f.rows.get(id));
 f.policy(async(_actor,row,call)=>{if(call===2)row.commands[0].confidence=19;return true;});
 await assert.rejects(f.service.audit(actor,request),/REVISION_CONFLICT/);
});

test('actor deactivation during final policy evaluation fails closed',async()=>{
 const f=fixture();const user={...actor};
 f.policy(async(_actor,_attempt,call)=>{if(call===2)user.active=false;return true;});
 await assert.rejects(f.service.audit(user,request),/FORBIDDEN/);
});

test('parallel read-only audits are deterministic and never write stored attempts',async()=>{
 const f=fixture(),before=JSON.stringify([...f.rows.values()]);
 const reports=await Promise.all(Array.from({length:16},()=>f.service.audit(actor,request)));
 assert.ok(reports.every(report=>JSON.stringify(report)===JSON.stringify(reports[0])));
 assert.equal(JSON.stringify([...f.rows.values()]),before);
});
