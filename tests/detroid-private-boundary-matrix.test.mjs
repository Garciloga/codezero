import test from 'node:test';
import assert from 'node:assert/strict';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {savedComparisonService} from '../lib/detroid/saved-comparison-service.ts';
import {causalAuditService} from '../lib/detroid/causal-audit-service.ts';
import {explorationPresentationService} from '../lib/detroid/exploration-presentation-service.ts';

const attempt=(id,revision)=>({id,ownerId:'owner',organizationId:null,scenarioId:'account-in-risk',scenarioVersion:1,company:'Fictional organization',revision,commands:[{requestId:'r1',node:'request',choice:'promise',reason:'Private reflection on customer priorities.',confidence:72,assistance:'independent'},{requestId:'r2',node:'commitment',choice:'check',reason:'Private reflection on customer priorities.',confidence:72,assistance:'independent'},{requestId:'r3',node:'review',choice:'recover',reason:'Private reflection on customer priorities.',confidence:72,assistance:'independent'}]});
const compareRequest={leftId:'left',rightId:'right',expectedLeftRevision:3,expectedRightRevision:4};
const auditRequest={attemptId:'left',expectedRevision:3};
const explorationRequest={attemptId:'left',expectedRevision:3,exploration:{forkSequence:1,commands:[]}};
const actor=()=>({id:'owner',active:true});
function fixture(){
 const rows=new Map([['left',attempt('left',3)],['right',attempt('right',4)]]);
 const access={read:true,decide:true};
 const policy={comparison:true,audit:true,exploration:true};
 let policyHits={comparison:0,audit:0,exploration:0};let accesses=0,reads=0,writes=0;
 let onPolicy=()=>{},onAccess=()=>{};
 let clone=true;
 const deps={
  repository:{async read(id){reads++;return clone?structuredClone(rows.get(id)??null):rows.get(id)??null;}},
  async access(ident,row){accesses++;onAccess({ident,row,accesses,policyHits});return {read:access.read,decide:access.decide,configure:false}},
  async scenario(id,version){return id==='account-in-risk'&&version===1?FIRST_CHAPTER:null},
  async allowSavedComparison(ident,left,right){policyHits.comparison++;onPolicy({service:'comparison',count:policyHits.comparison,ident,left,right,access,policy});return policy.comparison},
  async allowCausalAudit(ident,row){policyHits.audit++;onPolicy({service:'audit',count:policyHits.audit,ident,row,access,policy});return policy.audit},
  async allowExploration(ident,row){policyHits.exploration++;onPolicy({service:'exploration',count:policyHits.exploration,ident,row,access,policy});return policy.exploration},
 };
 const c=savedComparisonService(deps),a=causalAuditService(deps),e=explorationPresentationService(deps);
 return {rows,access,policy,deps,compare:c.compare,audit:a.audit,explore:e.explore,
  hooks:{policy:fn=>onPolicy=fn,access:fn=>onAccess=fn,reuse:()=>clone=false},
  counts:()=>({reads,accesses,policyHits:structuredClone(policyHits),writes})};
}
const actions=f=>({comparison:user=>f.compare(user,compareRequest),audit:user=>f.audit(user,auditRequest),exploration:user=>f.explore(user,explorationRequest)});

// Run the same invariant across three private boundaries rather than duplicating
// a second fake authorization implementation in the tests.
test('authorized personal user can access three distinct private read-only interfaces',async()=>{
 const f=fixture(),before=JSON.stringify([...f.rows.values()]);const a=actions(f),user=actor();
 const result=await Promise.all([a.comparison(user),a.audit(user),a.exploration(user)]);
 assert.equal(result[0].kind,'saved_attempt_comparison');
 assert.equal(result[1].kind,'observed_causal_audit');
 assert.equal(result[2].kind,'exploration_presentation');
 assert.equal(result[0].left.revision,3);
 assert.equal(result[2].revision,3);
 assert.equal(JSON.stringify([...f.rows.values()]),before);
 assert.deepEqual(f.counts().policyHits,{comparison:2,audit:2,exploration:2});
 assert.equal(f.counts().writes,0);
});
test('inactive actors are rejected at every boundary before any repository access',async()=>{
 for(const active of [false,null,undefined,0,'yes',1]){
  const f=fixture(),a=actions(f),u={id:'owner',active};
  for(const fn of Object.values(a))await assert.rejects(fn(u),/FORBIDDEN/);
  assert.equal(f.counts().reads,0);
 }
});
test('foreign ownership is indistinguishable from missing attempts for all services',async()=>{
 for(const invalid of [{ownerId:'intruder'},{organizationId:'org_a'}]){
  const f=fixture();f.rows.set('left',{...f.rows.get('left'),...invalid});
  for(const fn of Object.values(actions(f)))await assert.rejects(fn(actor()),/NOT_FOUND/);
 }
 const f=fixture();for(const fn of Object.values(actions(f)))await assert.rejects(fn({id:'someone',active:true}),/NOT_FOUND/);
});
test('missing or disabled service-specific policy fails closed without enabling other services',async()=>{
 for(const service of ['comparison','audit','exploration']){
  const f=fixture(),user=actor(),a=actions(f);f.policy[service]=false;
  const code=service==='comparison'?'COMPARISON_FORBIDDEN':service==='audit'?'CAUSAL_AUDIT_FORBIDDEN':'EXPLORATION_FORBIDDEN';
  await assert.rejects(a[service](user),new RegExp(code));
  for(const [name,fn] of Object.entries(a))if(name!==service)assert.ok((await fn(user)).kind);
 }
});
test('strict true policy is required by all services on both calls',async()=>{
 for(const service of ['comparison','audit','exploration'])for(const value of ['yes',1,{},[]]){
  const f=fixture();f.policy[service]=value;
  await assert.rejects(actions(f)[service](actor()),/FORBIDDEN/);
  const g=fixture();g.hooks.policy(p=>{if(p.service===service&&p.count===2)g.policy[service]=value;});
  await assert.rejects(actions(g)[service](actor()),/FORBIDDEN/);
 }
});
test('midpolicy read revocation before final access is denied at all boundaries',async()=>{
 for(const service of ['comparison','audit','exploration']){
  const f=fixture();f.hooks.policy(({service:name,count,access})=>{if(name===service&&count===2)access.read=false});
  await assert.rejects(actions(f)[service](actor()),/NOT_FOUND/);
 }
});
test('decide revocation blocks exploration but leaves independently authorized audit/compare unchanged',async()=>{
 const f=fixture(),a=actions(f),user=actor();f.access.decide=false;
 await assert.rejects(a.exploration(user),/NOT_FOUND/);
 assert.ok((await a.audit(user)).kind);
 assert.ok((await a.comparison(user)).kind);
});
test('stale saved revisions are rejected identically on all three boundaries',async()=>{
 const f=fixture(),u=actor();f.rows.get('left').revision=9;
 for(const fn of Object.values(actions(f)))await assert.rejects(fn(u),/REVISION_CONFLICT/);
});
test('policy-side in-place mutation of stored command fails for all three boundaries',async()=>{
 for(const service of ['comparison','audit','exploration']){
  const f=fixture();f.hooks.reuse();f.hooks.policy(({service:name,count,right,row,left})=>{
   if(name===service&&count===2)(right??row??left).commands[0].confidence=1;
  });
  await assert.rejects(actions(f)[service](actor()),/REVISION_CONFLICT/);
 }
});
test('actor session id mutation during final policy is rejected across services',async()=>{
 for(const service of ['comparison','audit','exploration']){
  const f=fixture(),user=actor();f.hooks.policy(({service:name,count})=>{if(name===service&&count===2)user.id='intruder'});
  await assert.rejects(actions(f)[service](user),/FORBIDDEN/);
 }
});
test('concurrent cross-service authorized reads never write or leak records',async()=>{
 const f=fixture(),a=actions(f),u=actor(),before=JSON.stringify([...f.rows.values()]);
 const results=await Promise.all(Array.from({length:8},()=>Promise.all(Object.values(a).map(fn=>fn(u)))));
 assert.ok(results.every(row=>JSON.stringify(row)===JSON.stringify(results[0])));
 assert.equal(JSON.stringify([...f.rows.values()]),before);
 assert.equal(f.counts().writes,0);
});

// Corrupted registry entries must fail closed with a contract error at every
// boundary: no TypeError, no partial projection, no repository writes.
test('structurally corrupt registry scenarios fail closed as SCENARIO_UNAVAILABLE',async()=>{
 const corrupt=[
  {id:'account-in-risk',version:1},
  {...FIRST_CHAPTER,initial:null},
  {...FIRST_CHAPTER,nodes:[]},
  {...FIRST_CHAPTER,start:'missing-node'},
  {...FIRST_CHAPTER,initial:{trust:Infinity}},
  {...FIRST_CHAPTER,nodes:FIRST_CHAPTER.nodes.map(n=>({...n,choices:n.choices.map(c=>({...c,next:'nowhere'}))}))},
 ];
 for(const bad of corrupt){
  const f=fixture();f.deps.scenario=async()=>bad;
  const before=JSON.stringify([...f.rows.values()]);
  for(const fn of Object.values(actions(f)))await assert.rejects(fn(actor()),/SCENARIO_UNAVAILABLE/);
  assert.equal(JSON.stringify([...f.rows.values()]),before);
  assert.equal(f.counts().writes,0);
 }
});
test('valid registry scenario yields deterministic, identical projections on repeated reads',async()=>{
 const f=fixture(),a=actions(f);
 const one=await Promise.all([a.comparison(actor()),a.audit(actor()),a.exploration(actor())]);
 const two=await Promise.all([a.comparison(actor()),a.audit(actor()),a.exploration(actor())]);
 assert.equal(JSON.stringify(one),JSON.stringify(two));
});
