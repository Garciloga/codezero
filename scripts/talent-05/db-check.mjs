import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {BASELINE_STUB,seedSql,users as u,ids,ORG_A,ORG_B,uuid} from '../../tests/fixtures/talent-foundation.mjs';
const directory=mkdtempSync(join(tmpdir(),'talent05-db-'));
let db=new PGlite(directory);
let passed=0;
const ok=m=>{passed++;console.log('PASS '+m);};
const as=async(user,fn)=>{
  await db.exec(`reset role; select set_config('request.jwt.claim.sub','${user??''}',false); set role ${user?'authenticated':'anon'}`);
  try{return await fn();}finally{await db.exec('reset role');}
};
const q=(user,sql,params=[])=>as(user,()=>db.query(sql,params));
const reject=async(p,pattern)=>assert.rejects(p,e=>pattern.test(String(e.message)),String(pattern));
const table=t=>'public.talent05_'+t;
const all=async(user,t)=>q(user,'select * from '+table(t));
const json=x=>JSON.stringify(x);
const rubric=JSON.parse(readFileSync('lib/talent/assessment/official-templates.json','utf8'))[0];
const definition={...rubric,criteria:rubric.criteria.slice(0,2)};
const rA=uuid(501),rB=uuid(502),runA=uuid(511),runA2=uuid(512),runB=uuid(513),docA=uuid(521),revA=uuid(531);
async function publish(user,org,id,def=definition){
  return q(user,'insert into public.talent05_rubrics(id,organization_id,program,version,definition) values($1,$2,$3,$4,$5)',
    [id,org,def.program,def.version,json(def)]);
}
async function run(user,org,id,app,rubricId){
  return q(user,'insert into public.talent05_runs(id,organization_id,application_id,rubric_id) values($1,$2,$3,$4)',[id,org,app,rubricId]);
}
const observations=definition.criteria.map(c=>({criterionId:c.id,response:'Respuesta registrada',notes:'Nota interna',
  justification:'Evidencia observable documentada',score:3,evidenceIds:[]}));
const review={status:'human_validated',observations,recommendation:'Revisar con el comité'};
async function revision(user,org,runId,version,payload=review,id=crypto.randomUUID()){
  return q(user,'insert into public.talent05_revisions(id,organization_id,run_id,version,review) values($1,$2,$3,$4,$5)',[id,org,runId,version,json(payload)]);
}
try{
  await db.exec(BASELINE_STUB);
  await db.exec(readFileSync('supabase/migrations/20261105090000_talent_foundation.sql','utf8'));
  await db.exec(seedSql());
  await db.exec(readFileSync('scripts/talent-05/schema.sql','utf8'));
  ok('extension applies over the exact front 01 schema');
  const tables=['rubrics','runs','documents','revisions','committee','exports'];
  const rls=await db.query("select relname from pg_class where relname like 'talent05_%' and relkind='r' and not relrowsecurity");
  assert.deepEqual(rls.rows,[]);
  for(const t of tables) await reject(all(null,t),/permission denied/);
  ok('RLS enabled on all six tables; anonymous access denied');
  await publish(u.ownerA,ORG_A,rA);
  await publish(u.ownerB,ORG_B,rB);
  await reject(publish(u.hmA,ORG_A,uuid(503)),/row-level security/);
  assert.equal((await all(u.ownerB,'rubrics')).rows.length,1);
  assert.equal((await all(u.candidateA,'rubrics')).rows.length,0);
  ok('rubric authoring restricted to owner/recruiter and tenant isolated');
  for(const def of [{...definition,criteria:[definition.criteria[0],definition.criteria[0]]},
    {...definition,criteria:[{...definition.criteria[0],weight:0}]}])
    await reject(publish(u.ownerA,ORG_A,uuid(504),{...def,version:'bad'}),/TALENT_INVALID_INPUT/);
  ok('invalid weights and duplicate rubric criteria rejected by database');
  await run(u.recruiterA,ORG_A,runA,ids.appA,rA);
  await run(u.recruiterA,ORG_A,runA2,ids.appA2,rA);
  await run(u.ownerB,ORG_B,runB,ids.appB,rB);
  await reject(run(u.ownerA,ORG_A,uuid(514),ids.appA,rB),/foreign key/);
  assert.equal((await all(u.hmA,'runs')).rows.length,1);
  assert.equal((await all(u.hmA2,'runs')).rows.length,1);
  assert.equal((await all(u.candidateA,'runs')).rows.length,0);
  await reject(revision(u.hmA2,ORG_A,runA,1),/TALENT_FORBIDDEN|row-level security/);
  ok('composite tenant FKs and assigned-vacancy scopes prevent cross-access');
  await reject(q(u.ownerA,"insert into public.talent05_runs(organization_id,application_id,rubric_id,created_by) values($1,$2,$3,$4)",[ORG_A,ids.appA,rA,u.ownerB]),/row-level security|TALENT_FORBIDDEN/);
  ok('forged evaluation actors rejected');
  await revision(u.hmA,ORG_A,runA,1,{...review,status:'preliminary'},revA);
  assert.equal((await all(u.hmA,'revisions')).rows[0].version,1);
  await reject(revision(u.recruiterA,ORG_A,runA,1),/TALENT_VERSION_CONFLICT/);
  await reject(revision(u.recruiterA,ORG_A,runA,3),/TALENT_VERSION_CONFLICT/);
  ok('persistent revisions fence stale and skipped versions');
  for(const payload of [
    {...review,observations:[observations[0],observations[0]]},
    {...review,observations:[{...observations[0],score:5},observations[1]]},
    {...review,observations:[{...observations[0],score:2.5},observations[1]]},
    {...review,observations:[{...observations[0],justification:''},observations[1]]},
    {...review,observations:[observations[0]]},
    {...review,status:'rejected'},
    {...review,observations:[{...observations[0],criterionId:'invented'},observations[1]]},
  ]) await reject(revision(u.recruiterA,ORG_A,runA,2,payload),/TALENT_INVALID_INPUT|check constraint/);
  ok('scores, evidence justification, human completeness and status validated in SQL');
  const file=Buffer.from('evidencia de prueba');
  const sha=Buffer.from(await crypto.subtle.digest('SHA-256',file)).toString('hex');
  await q(u.hmA,'insert into public.talent05_documents(id,organization_id,application_id,name,mime,content_base64,byte_size,sha256) values($1,$2,$3,$4,$5,$6,$7,$8)',
    [docA,ORG_A,ids.appA,'evidencia.txt','text/plain',file.toString('base64'),file.length,sha]);
  assert.equal((await all(u.hmA,'documents')).rows[0].sha256,sha);
  assert.equal((await all(u.ownerB,'documents')).rows.length,0);
  assert.equal((await all(u.candidateA,'documents')).rows.length,0);
  assert.equal((await all(u.hmA2,'documents')).rows.length,0);
  await reject(q(u.ownerA,'insert into public.talent05_documents(organization_id,application_id,name,mime,content_base64,byte_size,sha256) values($1,$2,$3,$4,$5,$6,$7)',
    [ORG_A,ids.appA,'wrong.txt','text/plain',file.toString('base64'),file.length,'0'.repeat(64)]),/check constraint/);
  ok('protected documents persist with integrity and strict tenancy');
  await reject(revision(u.hmA2,ORG_A,runA2,1,{...review,observations:[{...observations[0],evidenceIds:[docA]},observations[1]]}),/TALENT_INVALID_INPUT/);
  await revision(u.recruiterA,ORG_A,runA,2,{...review,observations:[{...observations[0],evidenceIds:[docA]},observations[1]]});
  ok('evidence references must belong to the same application');
  await reject(q(u.hmA,"insert into public.talent05_committee(organization_id,revision_id,recommendation,rationale) values($1,$2,'advance','Revisión humana')",[ORG_A,revA]),/row-level security/);
  const validated=(await q(u.hmA,'select id from public.talent05_revisions where version=2')).rows[0].id;
  await q(u.hmA,"insert into public.talent05_committee(organization_id,revision_id,recommendation,rationale) values($1,$2,'hold','Solicitar más evidencia')",[ORG_A,validated]);
  assert.equal((await all(u.ownerB,'committee')).rows.length,0);
  ok('committee decisions are human, version-bound and isolated');
  const exportSql='insert into public.talent05_exports(organization_id,revision_id,client_id) values($1,$2,$3)';
  await reject(q(u.recruiterA,exportSql,[ORG_A,validated,ids.clientA]),/row-level security/);
  await q(u.recruiterA,"insert into public.talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by) values($1,$2,'sharing_with_client',true,'1',$3)",[ORG_A,ids.candA,u.recruiterA]);
  await q(u.recruiterA,exportSql,[ORG_A,validated,ids.clientA]);
  await reject(q(u.hmA,exportSql,[ORG_A,validated,ids.clientA]),/row-level security/);
  await reject(q(u.ownerA,exportSql,[ORG_A,validated,ids.clientB]),/row-level security|foreign key/);
  await q(u.recruiterA,"insert into public.talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by,recorded_at) values($1,$2,'sharing_with_client',false,'1',$3,now()+interval '1 second')",[ORG_A,ids.candA,u.recruiterA]);
  await reject(q(u.recruiterA,exportSql,[ORG_A,validated,ids.clientA]),/row-level security/);
  assert.equal((await all(u.ownerA,'exports')).rows.length,1);
  ok('export requires current consent, correct client, validation and staff permission; revocation takes effect');
  for(const t of tables){
    await reject(q(u.ownerA,'update '+table(t)+' set created_at=now()'),/permission denied/);
    await reject(q(u.ownerA,'delete from '+table(t)),/permission denied/);
  }
  ok('history, rubrics, documents and audit are append-only for every staff role');
  assert.equal((await q(u.ownerA,'select stage from public.talent_applications where id=$1',[ids.appA])).rows[0].stage,'sourced');
  ok('neither preliminary scores nor committee opinions reject or move a candidate');
  await db.exec("update public.profiles set status='suspended' where id='"+u.hmA+"'");
  for(const t of ['runs','documents','revisions','committee']) assert.equal((await all(u.hmA,t)).rows.length,0);
  ok('profile suspension revokes assessment and document access');
  await db.close();db=new PGlite(directory);
  assert.equal((await db.query('select count(*)::int n from public.talent05_revisions')).rows[0].n,2);
  assert.equal((await db.query('select sha256 from public.talent05_documents')).rows[0].sha256,sha);
  ok('evaluation versions and document bytes survive a database restart');
  await db.exec(readFileSync('scripts/talent-05/rollback.sql','utf8'));
  assert.equal((await db.query('select count(*)::int n from public.talent_applications')).rows[0].n,3);
  await db.exec(readFileSync('scripts/talent-05/schema.sql','utf8'));
  ok('extension rollback preserves foundation and re-applies cleanly');
  console.log('Talent 05: '+passed+' database checks passed');
}finally{await db.close();rmSync(directory,{recursive:true,force:true});}
