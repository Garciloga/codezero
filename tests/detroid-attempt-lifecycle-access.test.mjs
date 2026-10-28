import test from 'node:test';
import assert from 'node:assert/strict';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {FIRST_CHAPTER as scenario} from '../lib/detroid/campaign.ts';

const basic={id:'personal01',ownerId:'learner',organizationId:null,scenarioId:scenario.id,scenarioVersion:scenario.version,company:'Example',revision:2,
  commands:[{requestId:'r1',node:'request',choice:'promise',reason:'Evaluate effects and constraints.',confidence:66,assistance:'independent'}]};
const actor=()=>({id:'learner',active:true});
function setup(){
 const rows=new Map([[basic.id,structuredClone(basic)]]);
 let read=true,decide=true,configure=true,scenarioHandler=async()=>{},rightsHandler=async()=>{},reads=0,checks=0,inserts=0;
 const deps={
  repository:{async read(id){reads++;return rows.get(id)??null;},async insert(a){inserts++;rows.set(a.id,structuredClone(a));return true;},async compareAndSwap(){throw Error('NOT_USED');}},
  async access(user,row){checks++;await rightsHandler(user,row,checks);return {read,decide,configure};},
  async scenario(){await scenarioHandler();return scenario;},
 };
 return {rows,deps,actor:actor(),service:attemptService(deps),onScenario:fn=>scenarioHandler=fn,onAccess:fn=>rightsHandler=fn,
   revoke:()=>read=false,changeDecide:val=>decide=val,changeConfigure:val=>configure=val,counts:()=>({reads,checks,inserts})};
}
const start={id:'newid',organizationId:null,scenarioId:scenario.id,scenarioVersion:scenario.version,company:'New company'};

test('authorized resume remains read-only and performs final live access recheck',async()=>{
 const f=setup(),before=JSON.stringify([...f.rows.values()]);const result=await f.service.resume(f.actor,basic.id);
 assert.equal(result.id,basic.id);assert.equal(result.revision,2);assert.equal(f.counts().checks,2);
 assert.equal(JSON.stringify([...f.rows.values()]),before);
});
test('resume is denied when membership read permission is revoked during scenario resolution',async()=>{
 const f=setup();f.onScenario(()=>f.revoke());
 await assert.rejects(f.service.resume(f.actor,basic.id),/NOT_FOUND/);
});
test('history read denies revoked scope across asynchronous scenario load',async()=>{
 const f=setup();f.onScenario(()=>f.revoke());
 await assert.rejects(f.service.history(f.actor,basic.id),/NOT_FOUND/);
});
test('journey read denies a revoked organization membership during scenario resolution',async()=>{
 const f=setup();f.onScenario(()=>f.revoke());
 await assert.rejects(f.service.journey(f.actor,basic.id),/NOT_FOUND/);
});
test('actor deactivation and identity change while scenario loads deny subsequent projection',async()=>{
 for(const cb of [a=>a.active=false,a=>a.id='intruder',a=>a.active='yes']){
  const f=setup();f.onScenario(()=>cb(f.actor));
  await assert.rejects(f.service.resume(f.actor,basic.id),/FORBIDDEN/);
 }
});
test('strict active=true and read=true required before an initial data read',async()=>{
 for(const value of [false,'yes',1,null,undefined]){
  const f=setup();f.actor.active=value;
  await assert.rejects(f.service.resume(f.actor,basic.id),/FORBIDDEN/);
  assert.equal(f.counts().reads,0);
 }
 const f=setup();f.onAccess(()=>{f.revoke();});
 await assert.rejects(f.service.resume(f.actor,basic.id),/NOT_FOUND/);
});
test('mutable attempt reference cannot change owner, commands or revision during await',async()=>{
 for(const mutate of [a=>a.ownerId='intruder',a=>a.commands[0].confidence=21,a=>a.revision=4]){
  const f=setup();f.onScenario(()=>mutate(f.rows.get(basic.id)));
  await assert.rejects(f.service.resume(f.actor,basic.id),/REVISION_CONFLICT/);
 }
});
test('revocation while final access promise runs fails closed',async()=>{
 const f=setup();f.onAccess((_a,_row,count)=>{if(count===2)f.revoke();});
 await assert.rejects(f.service.resume(f.actor,basic.id),/NOT_FOUND/);
});
test('actor identity mutation in final access does not return a history',async()=>{
 const f=setup();f.onAccess((_a,_row,count)=>{if(count===2)f.actor.id='intruder';});
 await assert.rejects(f.service.resume(f.actor,basic.id),/FORBIDDEN/);
});
test('start rechecks actor and configure/decide rights immediately before insert',async()=>{
 for(const revoke of [f=>f.revoke(),f=>f.changeDecide(false),f=>f.changeConfigure(false),f=>f.actor.active=false]){
  const f=setup();f.onScenario(()=>revoke(f));
  await assert.rejects(f.service.start(f.actor,start),/FORBIDDEN/);
  assert.equal(f.counts().inserts,0);
 }
});
test('start with authorized actor still inserts once and preserves source identity',async()=>{
 const f=setup(),out=await f.service.start(f.actor,start);
 assert.equal(out.id,start.id);assert.equal(f.counts().inserts,1);assert.equal(f.counts().checks,2);
 assert.equal(f.rows.get(start.id).ownerId,'learner');
});
test('start rejects a nonboolean active actor before any DB access or scenario loading',async()=>{
 for(const value of ['yes',1,null,undefined]){
  const f=setup();f.actor.active=value;
  await assert.rejects(f.service.start(f.actor,start),/FORBIDDEN/);
  assert.equal(f.counts().checks,0);assert.equal(f.counts().inserts,0);
 }
});

// A corrupt registry entry must fail closed with a contract error on every
// load()-based operation, never as a TypeError from the engine, and never write.
test('corrupt registry scenario fails closed on every load-based operation without writes',async()=>{
 const corrupt=[{id:scenario.id,version:scenario.version},{...scenario,initial:null},{...scenario,nodes:[]},{...scenario,start:'missing'},
  {...scenario,nodes:scenario.nodes.map(n=>({...n,choices:n.choices.map(c=>({...c,next:'nowhere'}))}))}];
 for(const bad of corrupt){
  const f=setup();f.deps.scenario=async()=>bad;const s=attemptService(f.deps);
  const before=JSON.stringify([...f.rows.values()]);
  const ops=[()=>s.resume(f.actor,basic.id),()=>s.history(f.actor,basic.id),()=>s.journey(f.actor,basic.id),
   ()=>s.submit(f.actor,basic.id,2,{requestId:'r9',node:'commitment',choice:'check',reason:'Checking the plan before acting.',confidence:50,assistance:'independent'})];
  for(const op of ops)await assert.rejects(op(),/SCENARIO_UNAVAILABLE/);
  assert.equal(JSON.stringify([...f.rows.values()]),before);assert.equal(f.counts().inserts,0);
 }
});
