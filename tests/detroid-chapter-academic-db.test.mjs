import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {academicDatabase,owner,reviewer,outsider} from './helpers/detroid-academic-db.mjs';
import {CHAPTER_RUBRICS} from '../lib/detroid/chapter-rubrics.ts';
import {runtimeChapter} from '../lib/detroid/chapter-runtime.ts';
import {learnerView,decide} from '../lib/detroid/engine.ts';
const migration=new URL('../supabase/migrations/20261028100918_detroid_chapter_rubrics.sql',import.meta.url);
const REQUEST='44444444-4444-4444-8444-444444444444',draft='La propuesta distingue hechos comprobados de hipótesis, identifica riesgos y responsables, explica alternativas y establece una comprobación verificable sin inventar compromisos.';
async function store(db,scenario,complete=true){
 const attempt={id:'chapter-attempt',ownerId:owner,organizationId:null,scenarioId:scenario.id,scenarioVersion:scenario.version,company:'Empresa ficticia',revision:0,commands:[]};
 const call=async(action,expected,next)=>(await db.query('select public.detroid_attempt_store($1,$2,$3,$4,$5::jsonb)',[owner,action,attempt.id,expected,next])).rows;
 await call('insert',null,attempt);
 while(complete&&!learnerView(scenario,attempt.commands).finished){const v=learnerView(scenario,attempt.commands),command={requestId:'r'+attempt.commands.length,node:v.node,choice:v.choices[0].id,reason:'Documento evidencia, alternativas y riesgos antes de comprometer el resultado.',confidence:50,assistance:'independent'};decide(scenario,attempt.commands,command);const old=attempt.revision;attempt.commands.push(command);attempt.revision++;await call('compare_and_swap',old,attempt);}
 return attempt;
}
test('canonical academic writer supports exact approved chapter binding, preserves idempotency/version and denies all client roles',async()=>{
 const db=await academicDatabase();try{
  await db.exec('reset role');await db.exec(await readFile(migration,'utf8'));
  assert.equal((await db.query('select count(*)::int n from codezero_private.detroid_chapter_rubrics where approved')).rows[0].n,0);
  const r=CHAPTER_RUBRICS[0],s=runtimeChapter(r.mapping.scenarioId,2);
  await db.query("update profiles set plan_name='pro' where id=$1",[owner]);
  await db.exec('set role service_role');const attempt=await store(db,s);
  const submit=(hash=r.bindingHash,text=draft)=>(db.query('select public.submit_detroid_chapter_evidence($1,$2,$3,$4,$5,$6,$7) r',[owner,attempt.id,attempt.revision,REQUEST,text,'independent',hash])).then(v=>v.rows[0].r);
  await db.exec('reset role');await db.query("update profiles set plan_name='starter',role='owner' where id=$1",[owner]);await db.exec('set role service_role');
  await assert.rejects(submit(),/FORBIDDEN/);
  await db.exec('reset role');await db.query("update profiles set plan_name='pro',role='learner' where id=$1",[owner]);await db.exec('set role service_role');
  await assert.rejects(submit(),/DETROID_ACTIVITY_UNAVAILABLE/);
  await assert.rejects(db.exec('update codezero_private.detroid_chapter_rubrics set approved=true'),/permission denied/);
  await db.exec('reset role');await db.query('update codezero_private.detroid_chapter_rubrics set approved=true,approved_by=$1,approved_at=now() where scenario_id=$2',[reviewer,s.id]);await db.query('update learning_activity_catalog set active=true where content_key=$1',[r.activityKey]);
  await db.exec('set role service_role');await assert.rejects(submit('0'.repeat(64)),/DETROID_ACTIVITY_UNAVAILABLE/);
  const first=await submit();assert.equal(first.activityKey,r.activityKey);assert.equal(first.reviewState,'pending_human_review');assert.deepEqual(await submit(),first);
  await assert.rejects(submit(r.bindingHash,draft+' Cambio de contenido.'),/REQUEST_CONFLICT/);
  const link=(await db.query('select scenario_version,observation_mapping_version from codezero_private.detroid_academic_submissions')).rows[0];assert.equal(link.scenario_version,2);assert.equal(link.observation_mapping_version,r.mapping.rubricVersion);
  const self=(await db.query('select rubric_version,review_source,competency_scores from learning_evidence_history where submission_id=$1',[REQUEST])).rows[0];assert.equal(self.rubric_version,r.mapping.rubricVersion);assert.equal(self.review_source,'self');assert.ok(Object.values(self.competency_scores).every(v=>v===0));
  const scores=Object.fromEntries(r.mapping.links[0].competencies.map(k=>[k,3]));
  await db.query('select public.review_training_practice($1,$2,$3,$4,$5,$6,$7,$8,$9)',[reviewer,REQUEST,scores,'La propuesta conserva evidencia auténtica, limita hipótesis y establece una comprobación verificable con responsables.',[],null,'independent',null,'approve']);
  const reviewed=(await db.query("select rubric_version from learning_evidence_history where submission_id=$1 and review_source='admin'",[REQUEST])).rows[0];assert.equal(reviewed.rubric_version,r.mapping.rubricVersion);
  await assert.rejects(db.query('select public.read_detroid_case_evidence($1,$2)',[outsider,attempt.id]),/FORBIDDEN/);
  for(const role of ['anon','authenticated']){await db.exec('set role '+role);await assert.rejects(submit(),/permission denied/);await assert.rejects(db.exec('select * from codezero_private.detroid_chapter_rubrics'),/permission denied/);await db.exec('reset role');}
 }finally{await db.close();}
});
