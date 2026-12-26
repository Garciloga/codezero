import test from 'node:test';
import assert from 'node:assert/strict';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {editorialHash} from '../lib/detroid/enterprise/versioning.ts';
import {corporateEvaluationService} from '../lib/detroid/enterprise/evaluation.ts';

function fixture(){
 const scope={organizationId:'org-a',teamId:'team-1',assignmentId:'assignment-1'};
 const users=new Map([['lead',{role:'learner',active:true}],['analyst',{role:'learner',active:true}],['reviewer',{role:'admin',active:true}],['other',{role:'learner',active:true}],['revoked',{role:'admin',active:false}]]);
 const access={async loadAccessSnapshot(userId,org){const u=users.get(userId);return {
  profile:u?{id:userId,status:u.active?'active':'disabled'}:null,organization:{id:org,active:true},
  membership:u&&org===scope.organizationId?{organizationId:org,userId,role:u.role,active:u.active}:null,laboratoryGrants:[],
 };}};
 const roster={async member(id,org,team){const u=users.get(id);return u?{userId:id,organizationId:org,teamId:team,
  profileActive:u.active,organizationActive:true,membershipActive:u.active,teamActive:true,teamMemberActive:u.active}:null;}};
 const content={organizationId:scope.organizationId,teamId:scope.teamId,id:'corp_case',version:1,
  scenario:{...structuredClone(FIRST_CHAPTER),id:'corp_case'},state:'draft',template:{id:'approved',version:1,approved:true},
  actors:[{id:'lead',fictionalRole:'Responsable',goal:'Coordinar'},{id:'analyst',fictionalRole:'Analista',goal:'Investigar'}],
  constraints:[],rubrics:[{id:'reasoning',criterion:'Justificación',evidenceToReview:'Explicar decisiones',requiresHumanReview:true},
   {id:'followup',criterion:'Seguimiento',evidenceToReview:'Proponer control',requiresHumanReview:true}],
  bindings:{nodeActors:{request:['lead']},choiceConstraints:{}},syntheticAttestation:{claimedBy:'reviewer',verified:false,humanReviewRequired:true}};
 const published={version:1,state:'published',content,contentHash:editorialHash(content),
  createdBy:'reviewer',lastEditedBy:'reviewer',publishedAt:'2026-10-27T08:00:00.000Z',archivedAt:null,
  review:{reviewerId:'another_reviewer',privacyReviewed:true,decision:'approve',rationale:'Material ficticio',at:'2026-10-27T08:00:00.000Z'}};
 const scenarios={async version(s,id,version){return id==='corp_case'&&version===1?structuredClone(published):null;}};
 const closed={...scope,scenarioId:'corp_case',scenarioVersion:1,scenarioHash:published.contentHash,
  status:'closed',revision:5,seats:[{userId:'lead',fictionalActorId:'lead'},{userId:'analyst',fictionalActorId:'analyst'}],
  decisions:[{userId:'lead',command:{requestId:'decision1',node:'request',choice:'investigate',reason:'Averiguar',confidence:70,assistance:'independent'}},
    {userId:'analyst',command:{requestId:'decision2',node:'findings',choice:'ask',reason:'Consultar',confidence:70,assistance:'independent'}}],
  audit:[],requests:{}};
 const team={async read(){return structuredClone(closed);}};
 const training={async findActivity(key){return key==='common-communication'?{key,active:true}:key==='retired'?{key,active:false}:null;}};
 const rows=new Map(),queues=new Map();
 const key=s=>s.organizationId+'/'+s.teamId+'/'+s.assignmentId;
 const repository={
  async read(s){return structuredClone(rows.get(key(s))??null);},
  async transaction(s,work){const k=key(s),prior=queues.get(k)??Promise.resolve();let release;
   const gate=new Promise(resolve=>release=resolve);queues.set(k,prior.then(()=>gate));await prior;
   try{const current=structuredClone(rows.get(k)??null);const {next,receipt}=await work(current);
    assert.equal(next.organizationId,s.organizationId);assert.equal(next.teamId,s.teamId);
    assert.equal(next.assignmentId,s.assignmentId);
    rows.set(k,structuredClone(next));return structuredClone(receipt);
   }finally{release();}
  },
 };
 const service=corporateEvaluationService({repository,team,roster,scenarios,access,training,clock:()=> '2026-10-27T11:00:00.000Z'});
 let n=0;const request=(revision,participantId='lead',requestId)=>({expectedRevision:revision,participantId,requestId:requestId??'r'+(++n)});
 const deliverables=[{id:'evidence1',kind:'analysis',body:'Analicé alternativas en un entorno completamente ficticio.',decisionSequences:[1]},
  {id:'evidence2',kind:'action_plan',body:'La siguiente decisión se verificará con un control posterior.',decisionSequences:[]}];
 const review=(outcome='reviewed')=>({outcome,notes:'Análisis revisado por una persona autorizada.',rubricFindings:[
  {rubricId:'reasoning',finding:'supported',observation:'Hay argumentos suficientes en la entrega.'},
  {rubricId:'followup',finding:'partial',observation:'Hace falta especificar un plazo ficticio.'}],
  learningNotes:['Practicar la comunicación estructurada.'],
  developmentActions:[{activityKey:'common-communication',rationale:'Practicar la comunicación de compromisos.'}]});
 return {scope,users,access,roster,closed,published,service,team,scenarios,training,repository,rows,key,request,deliverables,review};
}
test('participant submits own deliverables linked to own native decisions',async()=>{
 const f=fixture(),r=await f.service.submit('lead',f.scope,f.request(0),f.deliverables);
 assert.equal(r.status,'submitted');assert.equal(r.revision,1);assert.equal(r.submissionRevision,1);
 const view=await f.service.view('lead',f.scope,'lead');assert.deepEqual(view.deliverables,f.deliverables);
 assert.equal(view.review,null);assert.equal((await f.repository.read(f.scope)).audit.length,1);
});
test('human reviewer evaluates approved rubrics and recommends existing catalog only',async()=>{
 const f=fixture();await f.service.submit('lead',f.scope,f.request(0),f.deliverables);
 const r=await f.service.review('reviewer',f.scope,f.request(1),f.review());
 assert.equal(r.status,'reviewed');assert.equal(r.submissionRevision,2);
 const view=await f.service.view('reviewer',f.scope,'lead');
 assert.equal(view.review.developmentActions[0].activityKey,'common-communication');
 for(const forbidden of ['certificate','competencyLevel','awardedLevel','ranking'])assert.ok(!JSON.stringify(view).includes(forbidden));
});
test('changes requested enables resubmission, clears stale review and increments submission revision',async()=>{
 const f=fixture();await f.service.submit('lead',f.scope,f.request(0),f.deliverables);
 await f.service.review('reviewer',f.scope,f.request(1),f.review('needs_changes'));
 const revised=structuredClone(f.deliverables);revised[0].body='Revisé nuevamente decisiones y restricciones del caso ficticio.';
 const r=await f.service.submit('lead',f.scope,f.request(2),revised);
 assert.equal(r.status,'submitted');assert.equal(r.submissionRevision,3);
 assert.equal((await f.service.view('lead',f.scope,'lead')).review,null);
});
test('accepted review cannot be rewritten or silently overwritten',async()=>{
 const f=fixture();await f.service.submit('lead',f.scope,f.request(0),f.deliverables);
 await f.service.review('reviewer',f.scope,f.request(1),f.review());
 await assert.rejects(f.service.submit('lead',f.scope,f.request(2),f.deliverables),/EVALUATION_ALREADY_SUBMITTED/);
 await assert.rejects(f.service.review('reviewer',f.scope,f.request(2),f.review()),/EVALUATION_REVIEW_DENIED/);
 assert.equal((await f.repository.read(f.scope)).audit.length,2);
});
test('reviewer cannot evaluate own evidence, nor learner evaluate peer evidence',async()=>{
 const f=fixture();await f.service.submit('lead',f.scope,f.request(0),f.deliverables);
 await assert.rejects(f.service.review('lead',f.scope,f.request(1),f.review()),/NOT_FOUND/);
 await assert.rejects(f.service.review('reviewer',f.scope,f.request(1,'reviewer'),f.review()),/NOT_FOUND|EVALUATION_REVIEW_DENIED/);
 await assert.rejects(f.service.view('analyst',f.scope,'lead'),/NOT_FOUND/);
});
test('retries are idempotent; changing payload with same requestId fails',async()=>{
 const f=fixture(),req=f.request(0,'lead','idemp');
 const a=await f.service.submit('lead',f.scope,req,f.deliverables),b=await f.service.submit('lead',f.scope,req,structuredClone(f.deliverables));
 assert.deepEqual(a,b);assert.equal((await f.repository.read(f.scope)).audit.length,1);
 await assert.rejects(f.service.submit('lead',f.scope,req,[{...f.deliverables[0],body:'Texto adicional para modificar un reintento anterior.'}]),/IDEMPOTENCY_CONFLICT/);
});
test('a revoked participant loses access to read and retry immediately',async()=>{
 const f=fixture(),req=f.request(0);await f.service.submit('lead',f.scope,req,f.deliverables);
 f.users.get('lead').active=false;
 await assert.rejects(f.service.submit('lead',f.scope,req,f.deliverables),/NOT_FOUND/);
 await assert.rejects(f.service.view('lead',f.scope,'lead'),/NOT_FOUND/);
});
test('disabled reviewer is denied even if review authorization was previously valid',async()=>{
 const f=fixture();await f.service.submit('lead',f.scope,f.request(0),f.deliverables);
 f.users.get('reviewer').active=false;
 await assert.rejects(f.service.review('reviewer',f.scope,f.request(1),f.review()),/NOT_FOUND/);
});
test('foreign organization and foreign team cannot reveal evaluation data',async()=>{
 const f=fixture();await f.service.submit('lead',f.scope,f.request(0),f.deliverables);
 await assert.rejects(f.service.view('lead',{...f.scope,organizationId:'org-b'},'lead'),/NOT_FOUND|TEAM_EVALUATION_UNAVAILABLE/);
 await assert.rejects(f.service.view('lead',{...f.scope,teamId:'team-b'},'lead'),/NOT_FOUND|TEAM_EVALUATION_UNAVAILABLE/);
 await assert.rejects(f.service.submit('lead',{...f.scope,organizationId:'org-b'},f.request(0),f.deliverables),/NOT_FOUND|TEAM_EVALUATION_UNAVAILABLE/);
});
test('only closed assignments with intact published/archived snapshot can be evaluated',async()=>{
 const f=fixture();f.closed.status='active';
 await assert.rejects(f.service.submit('lead',f.scope,f.request(0),f.deliverables),/TEAM_EVALUATION_UNAVAILABLE/);
 f.closed.status='closed';f.published.content.scenario.nodes[0].title='Tampered';
 await assert.rejects(f.service.submit('lead',f.scope,f.request(0),f.deliverables),/TEAM_EVALUATION_UNAVAILABLE/);
});
test('participants cannot claim another person’s decision sequence',async()=>{
 const f=fixture(),altered=structuredClone(f.deliverables);altered[0].decisionSequences=[2];
 await assert.rejects(f.service.submit('lead',f.scope,f.request(0),altered),/INVALID_EVALUATION_INPUT/);
 assert.equal(await f.repository.read(f.scope),null);
});
test('review must cover every approved rubric and reject invented or disabled training',async()=>{
 const f=fixture();await f.service.submit('lead',f.scope,f.request(0),f.deliverables);
 let r=f.review();r.rubricFindings.pop();
 await assert.rejects(f.service.review('reviewer',f.scope,f.request(1),r),/INVALID_EVALUATION_RUBRIC/);
 r=f.review();r.developmentActions=[{activityKey:'retired',rationale:'Actividad ya fuera del catálogo vigente.'}];
 await assert.rejects(f.service.review('reviewer',f.scope,f.request(1),r),/INVALID_TRAINING_REFERENCE/);
 r=f.review();r.developmentActions=[{activityKey:'invented-competency',rationale:'Crear competencia inventada unilateralmente.'}];
 await assert.rejects(f.service.review('reviewer',f.scope,f.request(1),r),/INVALID_TRAINING_REFERENCE/);
});
test('PII-like text, URLs and markup are rejected from deliverables and review notes',async()=>{
 const f=fixture();for(const body of ['Contactar correo persona@example.com','Revisar https://datos.local','<script>acceso</script>']){
  const bad=structuredClone(f.deliverables);bad[0].body=body;
  await assert.rejects(f.service.submit('lead',f.scope,f.request(0),bad),/INVALID_EVALUATION_INPUT/);
 }
 await f.service.submit('lead',f.scope,f.request(0),f.deliverables);
 const bad=f.review();bad.notes='Enviar correo a someone@example.com para revisión';
 await assert.rejects(f.service.review('reviewer',f.scope,f.request(1),bad),/INVALID_EVALUATION_INPUT/);
});
test('two concurrent submissions share one optimistic revision; only one can commit',async()=>{
 const f=fixture();const a=f.service.submit('lead',f.scope,f.request(0,'lead','race1'),f.deliverables);
 const b=f.service.submit('analyst',f.scope,f.request(0,'analyst','race2'),[{id:'other_evidence',kind:'reflection',body:'Se evalúa participación ficticia de analista.',decisionSequences:[2]}]);
 const res=await Promise.allSettled([a,b]);assert.equal(res.filter(x=>x.status==='fulfilled').length,1);
 assert.match(String(res.find(x=>x.status==='rejected').reason),/REVISION_CONFLICT/);
 assert.equal((await f.repository.read(f.scope)).audit.length,1);
});
test('the journal audit stores no raw deliverable content or human feedback',async()=>{
 const f=fixture();await f.service.submit('lead',f.scope,f.request(0),f.deliverables);
 await f.service.review('reviewer',f.scope,f.request(1),f.review());
 const journal=await f.repository.read(f.scope),audit=JSON.stringify(journal.audit);
 assert.equal(journal.audit.length,2);assert.ok(!audit.includes('Analicé alternativas'));
 assert.ok(!audit.includes('Análisis revisado'));
 assert.equal(new Set(journal.audit.map(e=>e.requestId)).size,2);
});
test('corrupted evaluation journal is denied rather than returned',async()=>{
 const f=fixture();await f.service.submit('lead',f.scope,f.request(0),f.deliverables);
 f.rows.get(f.key(f.scope)).organizationId='org-b';
 await assert.rejects(f.service.view('lead',f.scope,'lead'),/EVALUATION_STORE_CORRUPT/);
});

test('persists a decision outcome on each human review event',async()=>{
 const f=fixture();
 await f.service.submit('lead',f.scope,f.request(0),f.deliverables);
 await f.service.review('reviewer',f.scope,f.request(1),f.review('reviewed'));
 const row=await f.repository.read(f.scope);
 assert.deepEqual(row.audit.map(event=>event.reviewOutcome),[null,'reviewed']);
});
test('preserves historical needs_changes outcome after a corrected submission',async()=>{
 const f=fixture();
 await f.service.submit('lead',f.scope,f.request(0),f.deliverables);
 await f.service.review('reviewer',f.scope,f.request(1),f.review('needs_changes'));
 await f.service.submit('lead',f.scope,f.request(2),f.deliverables);
 const row=await f.repository.read(f.scope);
 assert.deepEqual(row.audit.map(event=>event.reviewOutcome),[null,'needs_changes',null]);
});

test('reviewer revoked while evaluation journal loads cannot receive deliverables',async()=>{
 const f=fixture();await f.service.submit('lead',f.scope,f.request(0),f.deliverables);
 const read=f.repository.read.bind(f.repository);
 f.repository.read=async scope=>{const result=await read(scope);f.users.get('reviewer').active=false;return result;};
 await assert.rejects(f.service.view('reviewer',f.scope,'lead'),/NOT_FOUND/);
});
test('participant revoked while evaluation journal loads cannot receive own deliverables',async()=>{
 const f=fixture();await f.service.submit('lead',f.scope,f.request(0),f.deliverables);
 const read=f.repository.read.bind(f.repository);
 f.repository.read=async scope=>{const result=await read(scope);f.users.get('lead').active=false;return result;};
 await assert.rejects(f.service.view('lead',f.scope,'lead'),/NOT_FOUND/);
});
test('unauthorized evaluation reviewer is rejected before loading team scenario',async()=>{
 const f=fixture();f.users.get('reviewer').active=false;
 let loaded=0;const read=f.team.read.bind(f.team);
 f.team.read=async (...args)=>{loaded++;return read(...args);};
 await assert.rejects(f.service.view('reviewer',f.scope,'lead'),/NOT_FOUND/);
 assert.equal(loaded,0);
});

test('reviewer revoked during the training catalog lookup must roll back the transaction',async()=>{
 const f=fixture();
 await f.service.submit('lead',f.scope,f.request(0),f.deliverables);
 const original=f.training.findActivity.bind(f.training);
 f.training.findActivity=async key=>{
  const item=await original(key);
  f.users.get('reviewer').active=false;
  return item;
 };
 await assert.rejects(f.service.review('reviewer',f.scope,f.request(1),f.review()),/NOT_FOUND/);
 const journal=await f.repository.read(f.scope);
 assert.equal(journal.revision,1);
 assert.equal(journal.audit.length,1);
 assert.equal(journal.submissions[0].status,'submitted');
 assert.equal(journal.submissions[0].review,null);
});
