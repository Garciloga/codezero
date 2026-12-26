import test from 'node:test';
import assert from 'node:assert/strict';
import {readPersonalPrismaLearning} from '../lib/detroid/personal-learning-reader.ts';
import {presentPersonalLearning} from '../lib/detroid/personal-learning-view.ts';
import {TRAINING_ACTIVITIES,ROLE_TRAINING_VERSION} from '../lib/role-training-content.ts';
import {DEFAULT_JOB_PROFILES} from '../lib/competency-matrix.ts';
const U='00000000-0000-4000-8000-000000000001',OTHER='00000000-0000-4000-8000-000000000002';
const NOW=new Date('2026-10-28T12:00:00.000Z');
const row=(id,key)=>{const a=TRAINING_ACTIVITIES.find(a=>a.key===key);return {id,content_key:key,route_key:a.route,kind:a.kind,competencies:[...a.competencies],version:ROLE_TRAINING_VERSION,active:true};};
function fixture(){
 const tables={organization_memberships:[],profiles:[{id:U,learning_position_key:'customer_success'}],
  learning_job_profiles:DEFAULT_JOB_PROFILES,learning_evidence_history:[],learning_activity_catalog:[row(1,'common-diagnosis'),row(2,'common-communication')],learning_practice_submissions:[]};
 const calls=[],errors=new Set();let authorizations=0,leakSubmissionScope=false,afterCatalog=null;
 const db={from(table){const c={table,filters:[],orders:[],columns:null,bounds:null};calls.push(c);
  const q={select(columns){c.columns=columns;return q;},eq(k,v){c.filters.push([k,v]);return q;},is(k,v){return q.eq(k,v);},order(k,{ascending=true}={}){c.orders.push([k,ascending]);return q;},range(a,b){c.bounds=[a,b];return q;},async maybeSingle(){const r=execute();return {...r,data:r.data?.[0]??null};},then(resolve,reject){return Promise.resolve(execute()).then(resolve,reject);}};
  function execute(){if(errors.has(table))return {data:null,error:Error('database unavailable')};
   let data=tables[table].filter(r=>leakSubmissionScope&&table==='learning_practice_submissions'||c.filters.every(([k,v])=>r[k]===v));
   data=[...data].sort((a,b)=>{for(const [k,asc]of c.orders){if(a[k]!==b[k])return (a[k]<b[k]?-1:1)*(asc?1:-1);}return 0;});
   if(c.bounds)data=data.slice(c.bounds[0],c.bounds[1]+1);
   if(table==='learning_activity_catalog')afterCatalog?.();
   return {data:structuredClone(data),error:null};}
  return q;
 }};
 const session={user:{id:U},profile:{id:U,status:'active',role:'learner',plan_name:'starter'},supabase:db};
 return {tables,calls,errors,session,set leak(v){leakSubmissionScope=v;},set afterCatalog(fn){afterCatalog=fn;},
  read:authorize=>readPersonalPrismaLearning(session,{now:NOW,authorize:authorize??(async()=>{authorizations++;return true;})})};
}
test('real D/E composition suggests only registered published practices and never invents strength or a reviewed gap',async()=>{
 const f=fixture(),r=await f.read(),v=presentPersonalLearning(r);
 assert.equal(r.academy.nextSteps.length,2);assert.ok(r.academy.nextSteps.every(s=>s.awardsCompetency===false&&s.enrollsUser===false));
 assert.deepEqual(v.strengths,[]);assert.deepEqual(v.gaps,[]);
 assert.equal(v.awardsCertificate,false);assert.equal(v.changesLearningRecords,false);
 assert.ok(v.academy.next.every(s=>s.href.startsWith('/role-training?')&&s.action==='start'));
 assert.equal(v.evolution[0].points.length,6);assert.equal(v.evolution[0].points[0].level,null);
 assert.ok(!JSON.stringify(v).includes(U));
});
test('pending submission is withheld from navigation; metadata query never reads draft or self-scores',async()=>{
 const f=fixture();f.tables.learning_practice_submissions=[{id:'private-submission-id',user_id:U,organization_id:null,activity_id:1,created_at:'2026-10-20T00:00:00Z',draft:'PRIVATE ANSWER'}];
 const r=await f.read(),v=presentPersonalLearning(r);
 assert.ok(!v.academy.next.some(s=>s.activityId==='common-diagnosis'));
 assert.equal(r.academy.withheldForHumanReview,1);
 const selected=f.calls.filter(c=>c.table==='learning_practice_submissions');
 assert.ok(selected.every(c=>!c.columns.includes('draft')&&!c.columns.includes('self_scores')));
 assert.ok(!JSON.stringify(v).includes('private-submission-id'));
 assert.ok(selected.every(c=>c.filters.some(([k,v])=>k==='user_id'&&v===U)&&c.filters.some(([k,v])=>k==='organization_id'&&v===null)));
});
test('human review links to the real submission; self review never marks completion',async()=>{
 const f=fixture();f.tables.learning_practice_submissions=[{id:'s',user_id:U,organization_id:null,activity_id:1,created_at:'2026-10-10T00:00:00Z'}];
 const evidence={id:'private-evidence',submission_id:'s',user_id:U,organization_id:null,activity_key:'common-diagnosis',independent_key:'case-one',kind:'deliverable',competency_scores:{diagnosis:3},assistance:'independent',review_source:'self',observed_at:'2026-10-15T00:00:00Z',critical_errors:[],feedback:'PRIVATE REVIEW'};
 f.tables.learning_evidence_history=[evidence];
 assert.equal((await f.read()).academy.nextSteps.some(s=>s.activityId==='common-diagnosis'),false);
 f.tables.learning_evidence_history[0].review_source='manager';
 const r=await f.read(),v=presentPersonalLearning(r);
 assert.ok(!r.academy.nextSteps.some(s=>s.activityId==='common-diagnosis'));
 assert.ok(!JSON.stringify(v).includes('private-evidence'));assert.ok(!JSON.stringify(v).includes('PRIVATE REVIEW'));
 assert.deepEqual(v.gaps,[]); // A single reviewed case is not sufficient mastery evidence.
});
test('Starter cannot discover Pro routes, unknown versions, disabled or unknown activities',async()=>{
 const f=fixture();f.tables.learning_activity_catalog.push(row(3,'cs-portfolio'),{...row(4,'common-data'),version:'unapproved-v2'}, {...row(5,'common-priority'),active:false}, {...row(6,'common-planning'),content_key:'unpublished-scenario'});
 const r=await f.read();assert.deepEqual(new Set(r.academy.nextSteps.map(s=>s.activityId)),new Set(['common-communication','common-diagnosis']));
});
test('assigned position and learner membership suppress generic academy and preserve private evolution',async()=>{
 for(const membership of [{role:'learner',learning_position_key:null},{role:'manager',learning_position_key:'customer_success'}]){
  const f=fixture();f.tables.organization_memberships=[{...membership,user_id:U,organization_id:'org',active:true}];
  const r=await f.read();assert.equal(r.positionOnly,true);assert.equal(r.academy,null);assert.equal(r.evolution.series.length,10);
  assert.equal(f.calls.some(c=>c.table==='learning_practice_submissions'),false);
 }
});
test('revocation during reads and newly assigned organizational scope fail closed',async()=>{
 const f=fixture();let n=0;await assert.rejects(f.read(async()=>++n===1),/FORBIDDEN/);
 const g=fixture();g.afterCatalog=()=>g.tables.organization_memberships.push({role:'learner',learning_position_key:null,user_id:U,organization_id:'org',active:true});
 await assert.rejects(g.read(),/FORBIDDEN/);
});
test('query errors never become empty history or no evidence; a foreign or future record cannot be used',async()=>{
 for(const table of ['organization_memberships','learning_activity_catalog','learning_practice_submissions','learning_evidence_history']){
  const f=fixture();f.errors.add(table);await assert.rejects(f.read(),/UNAVAILABLE/);
 }
 for(const patch of [{user_id:OTHER},{organization_id:'other-org'},{created_at:'2027-01-01T00:00:00Z'}]){
  const f=fixture();f.leak=true;f.tables.learning_practice_submissions=[{id:'s',activity_id:1,user_id:U,organization_id:null,created_at:'2026-10-01T00:00:00Z',...patch}];
  await assert.rejects(f.read(),/ACADEMY_DATA_UNAVAILABLE/);
 }
});
test('canonical registered metadata mismatch fails closed instead of fabricating compatible competencies',async()=>{
 const f=fixture();f.tables.learning_activity_catalog[0].competencies=['negotiation'];
 await assert.rejects(f.read(),/ACADEMY_CATALOG_MISMATCH/);
});
test('submission history is fully paginated before computing recommendations',async()=>{
 const f=fixture();f.tables.learning_practice_submissions=Array.from({length:500},(_,i)=>({id:'s'+String(i).padStart(4,'0'),user_id:U,organization_id:null,activity_id:999,created_at:'2026-10-01T00:00:00Z'}));
 f.tables.learning_practice_submissions.push({id:'z-last',user_id:U,organization_id:null,activity_id:1,created_at:'2026-10-02T00:00:00Z'});
 const r=await f.read();assert.ok(!r.academy.nextSteps.some(s=>s.activityId==='common-diagnosis'));
 assert.deepEqual(f.calls.filter(c=>c.table==='learning_practice_submissions').map(c=>c.bounds),[[0,499],[500,999]]);
});
test('corrupt membership metadata cannot silently enable generic academic routes',async()=>{
 const f=fixture();f.tables.organization_memberships=[{role:'unknown-role',learning_position_key:null,user_id:U,organization_id:'org',active:true}];
 await assert.rejects(f.read(),/ACADEMY_DATA_UNAVAILABLE/);
});
