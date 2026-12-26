import test from 'node:test';
import assert from 'node:assert/strict';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {editorialService,editorialHash} from '../lib/detroid/enterprise/versioning.ts';

function fixture(){
 const org='org-a', scenarioId='case';
 const actors=new Map([['author',{role:'owner',active:true}],['reviewer',{role:'admin',active:true}],['publisher',{role:'admin',active:true}],['guest',{role:'learner',active:true}],['other',{role:'owner',active:true}]]);
 const access={async loadAccessSnapshot(userId,organizationId){const a=actors.get(userId);return {
  profile:a?{id:userId,status:a.active?'active':'disabled'}:null,organization:{id:organizationId,active:true},
  membership:organizationId===org&&a?{organizationId,userId,role:a.role,active:a.active}:null,
  laboratoryGrants:[],
 };}};
 const template={id:'approved',version:1,status:'approved',scope:{kind:'global'},scenario:structuredClone(FIRST_CHAPTER)};
 const templates={async getApprovedTemplate(id,v){return id==='approved'&&v===1?structuredClone(template):null;}};
 const input={organizationId:org,teamId:null,id:scenarioId,version:1,templateId:'approved',templateVersion:1,
  scenario:{...structuredClone(FIRST_CHAPTER),id:scenarioId},sourceDeclaration:'synthetic',
  actors:[{id:'leader',fictionalRole:'Equipo simulado',goal:'Resolver una decisión difícil'}],
  constraints:[],rubrics:[{id:'review_reasoning',criterion:'Análisis de escenarios',evidenceToReview:'Contrastar alternativas y consecuencias',requiresHumanReview:true}],
  bindings:{nodeActors:{request:['leader']},choiceConstraints:{}}};
 const rows=new Map(),queues=new Map();
 const key=x=>x.organizationId+'/'+(x.scenarioId??x.id);
 const repository={
  async read(scope){return structuredClone(rows.get(key(scope))??null);},
  async transaction(scope,work){
   const k=key(scope),previous=queues.get(k)??Promise.resolve();let unlock;
   const gate=new Promise(resolve=>unlock=resolve);queues.set(k,previous.then(()=>gate));
   await previous;
   try{
    const current=structuredClone(rows.get(k)??null);
    const {next,receipt}=await work(current);
    // The test adapter models the database-side compare-and-swap and atomic commit.
    assert.equal(next.organizationId,scope.organizationId);
    assert.equal(next.scenarioId,scope.scenarioId);
    // Exact retries are no-op; fresh commands increment the aggregate once.
    assert.ok(next.revision === (current?.revision??0) || next.revision === (current?.revision??0)+1);
    rows.set(k,structuredClone(next));return structuredClone(receipt);
   }finally{unlock();}
  },
 };
 const service=editorialService({repository,access,templates,clock:()=> '2026-10-27T05:00:00.000Z'});
 let sequence=0;
 const req=(revision,version=1,orgId=org)=>({organizationId:orgId,teamId:null,scenarioId,version,expectedRevision:revision,requestId:'req_'+(++sequence)});
 return {service,req,input,rows,repository,key,access,templates,actors,org,scenarioId};
}
async function approve(f){
 const saved=await f.service.save('author',f.req(0),f.input);
 const validated=await f.service.validate('author',f.req(saved.aggregateRevision));
 const submitted=await f.service.submitForReview('author',f.req(validated.aggregateRevision));
 const reviewed=await f.service.review('reviewer',f.req(submitted.aggregateRevision),'approve','Los datos fueron revisados; el escenario es sintético.',true);
 const published=await f.service.publish('publisher',f.req(reviewed.aggregateRevision));
 return {saved,validated,submitted,reviewed,published};
}

test('complete editorial workflow requires independent human reviewer before publishing',async()=>{
 const f=fixture();const {saved,validated,submitted,reviewed,published}=await approve(f);
 assert.deepEqual([saved.state,validated.state,submitted.state,reviewed.state,published.state],['draft','validated','in_review','in_review','published']);
 assert.equal(published.aggregateRevision,5);const row=await f.repository.read({organizationId:f.org,scenarioId:f.scenarioId});
 assert.equal(row.audit.length,5);assert.deepEqual(row.audit.map(a=>a.action),['save','validate','submit_review','review','publish']);
 assert.equal(row.versions[0].publishedAt,'2026-10-27T05:00:00.000Z');
 assert.equal(row.versions[0].contentHash,editorialHash(row.versions[0].content));
});
test('published content remains bit-identical on archive and fork into another version',async()=>{
 const f=fixture(),{published}=await approve(f);
 const before=await f.service.read('author',{organizationId:f.org,teamId:null,scenarioId:f.scenarioId,version:1});
 const archived=await f.service.archive('publisher',f.req(published.aggregateRevision));assert.equal(archived.state,'archived');
 const fork=await f.service.fork('author',f.req(archived.aggregateRevision,2));assert.equal(fork.state,'draft');
 const old=await f.service.read('author',{organizationId:f.org,teamId:null,scenarioId:f.scenarioId,version:1});
 const newer=await f.service.read('author',{organizationId:f.org,teamId:null,scenarioId:f.scenarioId,version:2});
 assert.deepEqual(old.content,before.content);assert.equal(old.contentHash,before.contentHash);
 assert.equal(newer.content.version,2);assert.equal(newer.content.scenario.version,2);assert.equal(newer.review,null);
 await assert.rejects(f.service.save('author',f.req(fork.aggregateRevision,1),f.input),/IMMUTABLE_EDITORIAL_VERSION/);
});
test('same requestId exact retry returns prior receipt, no duplicate audit or mutation',async()=>{
 const f=fixture(),r=f.req(0);
 const a=await f.service.save('author',r,f.input);const b=await f.service.save('author',r,structuredClone(f.input));
 assert.deepEqual(a,b);assert.equal((await f.repository.read(r)).audit.length,1);
 await assert.rejects(f.service.save('author',r,{...f.input,actors:[{...f.input.actors[0],goal:'Different'}]}),/IDEMPOTENCY_CONFLICT/);
 await assert.rejects(f.service.validate('author',r),/IDEMPOTENCY_CONFLICT/);
});
test('role revocation blocks idempotent retry even for a previously authorized request',async()=>{
 const f=fixture(),r=f.req(0);await f.service.save('author',r,f.input);
 f.actors.get('author').active=false;
 await assert.rejects(f.service.save('author',r,f.input),/NOT_FOUND/);
});
test('simultaneous changes with same expected revision serialize; only one can succeed',async()=>{
 const f=fixture(),first=await f.service.save('author',f.req(0),f.input);
 const [a,b]=await Promise.allSettled([
  f.service.validate('author',f.req(first.aggregateRevision)),
  f.service.validate('author',f.req(first.aggregateRevision))]);
 assert.equal([a,b].filter(x=>x.status==='fulfilled').length,1);
 assert.match(String([a,b].find(x=>x.status==='rejected').reason),/REVISION_CONFLICT/);
 assert.equal((await f.repository.read(f.input)).audit.length,2);
});
test('cannot publish without review or approve oneself',async()=>{
 const f=fixture(),saved=await f.service.save('author',f.req(0),f.input);
 await assert.rejects(f.service.publish('publisher',f.req(saved.aggregateRevision)),/HUMAN_APPROVAL_REQUIRED/);
 const v=await f.service.validate('author',f.req(1)),s=await f.service.submitForReview('author',f.req(v.aggregateRevision));
 await assert.rejects(f.service.review('author',f.req(s.aggregateRevision),'approve','Yo mismo revisé todos los datos ficticios.',true),/SEPARATION_OF_DUTIES/);
 await assert.rejects(f.service.review('reviewer',f.req(s.aggregateRevision),'approve','Escenario apto para su uso posterior.',false),/PRIVACY_REVIEW_REQUIRED/);
 await assert.rejects(f.service.publish('publisher',f.req(s.aggregateRevision)),/HUMAN_APPROVAL_REQUIRED/);
 assert.equal((await f.repository.read(f.input)).audit.length,3);
});
test('request-changes returns to draft and requires fresh review before publish',async()=>{
 const f=fixture();await f.service.save('author',f.req(0),f.input);
 await f.service.validate('author',f.req(1));await f.service.submitForReview('author',f.req(2));
 const returned=await f.service.review('reviewer',f.req(3),'request_changes','Se requieren detalles sintéticos adicionales.',false);
 assert.equal(returned.state,'draft');
 await assert.rejects(f.service.publish('publisher',f.req(4)),/HUMAN_APPROVAL_REQUIRED/);
 const next=structuredClone(f.input);next.scenario.nodes[0].title='Revisión ficticia ampliada';
 const saved=await f.service.save('author',f.req(4),next);
 assert.equal(saved.state,'draft');const row=await f.repository.read(f.input);assert.equal(row.versions[0].review,null);
});
test('cross-organization and unaffiliated users cannot read or mutate',async()=>{
 const f=fixture();await f.service.save('author',f.req(0),f.input);
 await assert.rejects(f.service.read('other',{organizationId:'org-b',teamId:null,scenarioId:f.scenarioId,version:1}),/NOT_FOUND/);
 await assert.rejects(f.service.validate('other',f.req(1,1,'org-b')),/NOT_FOUND/);
 await assert.rejects(f.service.validate('guest',f.req(1)),/NOT_FOUND/);
 assert.equal((await f.repository.read(f.input)).audit.length,1);
});
test('repeated publish and mutable operations on published snapshot are denied',async()=>{
 const f=fixture(),{published}=await approve(f);
 await assert.rejects(f.service.publish('publisher',f.req(published.aggregateRevision)),/HUMAN_APPROVAL_REQUIRED/);
 await assert.rejects(f.service.validate('author',f.req(published.aggregateRevision)),/INVALID_EDITORIAL_TRANSITION/);
 await assert.rejects(f.service.submitForReview('author',f.req(published.aggregateRevision)),/INVALID_EDITORIAL_TRANSITION/);
 await assert.rejects(f.service.fork('author',f.req(published.aggregateRevision,3)),/INVALID_FORK/);
 assert.equal((await f.repository.read(f.input)).audit.length,5);
});
test('audit records do not embed raw editor text or reviewer rationale',async()=>{
 const f=fixture();await approve(f);const row=await f.repository.read(f.input);
 const str=JSON.stringify(row.audit);assert.ok(!str.includes('Los datos fueron revisados'));
 assert.ok(!str.includes('Resolver una decisión difícil'));
 assert.equal(new Set(row.audit.map(x=>x.requestId)).size,row.audit.length);
});
test('tampered published content fails integrity checks before returning data',async()=>{
 const f=fixture();await approve(f);const row=f.rows.get(f.key(f.input));
 row.versions[0].content.scenario.nodes[0].title='Manipulación silenciosa';
 await assert.rejects(f.service.read('author',{organizationId:f.org,teamId:null,scenarioId:f.scenarioId,version:1}),/EDITORIAL_STORE_CORRUPT/);
});
test('save requires native editor validation, no direct publication, future version requires fork',async()=>{
 const f=fixture();const invalid=structuredClone(f.input);invalid.rubrics[0].requiresHumanReview=false;
 await assert.rejects(f.service.save('author',f.req(0),invalid),/INVALID_EDITOR_INPUT/);
 await assert.rejects(f.service.save('author',f.req(0,2),{...f.input,version:2,scenario:{...f.input.scenario,version:2}}),/FORK_REQUIRED/);
 assert.equal((await f.repository.read(f.input)),null);
});

test('author revoked during approved template lookup cannot commit editorial save',async()=>{
 const f=fixture();
 const previous=f.templates.getApprovedTemplate.bind(f.templates);
 f.templates.getApprovedTemplate=async(...args)=>{
  const approved=await previous(...args);
  f.actors.get('author').active=false;
  return approved;
 };
 await assert.rejects(f.service.save('author',f.req(0),f.input),/NOT_FOUND/);
 assert.equal(await f.repository.read(f.input),null);
});
test('author revoked during editorial read cannot receive private scenario',async()=>{
 const f=fixture();await f.service.save('author',f.req(0),f.input);
 const previous=f.repository.read.bind(f.repository);
 f.repository.read=async scope=>{
  const result=await previous(scope);
  f.actors.get('author').active=false;
  return result;
 };
 await assert.rejects(f.service.read('author',{organizationId:f.org,teamId:null,scenarioId:f.scenarioId,version:1}),/NOT_FOUND/);
});
