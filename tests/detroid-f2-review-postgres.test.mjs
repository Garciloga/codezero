import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
const container=process.env.DETROID_F2_REVIEW_POSTGRES_CONTAINER;
if(container&&!/^detroid-f2-[a-z0-9-]+$/.test(container))throw Error('LOCAL_CONTAINER_REQUIRED');
function connection(){
 const child=spawn('docker',['exec','-i',container,'psql','-X','-qAt','-U','postgres','-v','ON_ERROR_STOP=1'],{stdio:['pipe','pipe','pipe']});
 let output='',errors='';child.stdout.on('data',data=>output+=data);child.stderr.on('data',data=>errors+=data);
 const done=new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',code=>code===0?resolve(output):reject(Error(errors)));});done.catch(()=>{});
 return {write:sql=>child.stdin.write(sql+'\n'),end:()=>child.stdin.end(),done,output:()=>output,kill:()=>child.kill()};
}
async function sql(query){const c=connection();c.write(query);c.end();return c.done;}
async function until(predicate){for(let i=0;i<100;i++){if(await predicate())return;await delay(50);}throw Error('LOCK_ASSERTION_TIMEOUT');}
const owner='11111111-1111-4111-8111-111111111111',reviewer='22222222-2222-4222-8222-222222222222',submission='77777777-7777-4777-8777-777777777777';
const session='88888888-8888-4888-8888-888888888888',otherSession='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const json=value=>`'${JSON.stringify(value).replaceAll("'","''")}'::jsonb`;
const review=(request,expected=null,sid=session)=>`set role service_role;select public.detroid_session_dispatch('${reviewer}','${sid}','review_detroid_case_evidence',${json({p_actor:reviewer,p_request:request,p_submission:submission,p_expected:expected,p_scores:{diagnosis:3,planning:3,communication:3},p_feedback:'La propuesta distingue hechos y riesgos e identifica responsables y una comprobación adecuada.',p_errors:[],p_assistance:'independent'})});`;
// Independent transactions with REAL PostgreSQL and the unmodified academic
// migration, but fixture Auth tables. Does not certify remote JWT/Auth/RLS.
test('independent review transactions serialize stale corrections, lost responses and concrete-session revocation',{skip:!container,timeout:30000},async()=>{
 for(const path of ['tests/helpers/detroid-f2-review-foundation.sql','supabase/migrations/20261008044128_production_role_training_and_project_approval.sql','supabase/local_qa_drafts/detroid_attempt_store.DRAFT.sql','supabase/local_qa_drafts/detroid_academic_evidence.DRAFT.sql','supabase/local_qa_drafts/detroid_human_review.DRAFT.sql','supabase/local_qa_drafts/detroid_session_dispatch.DRAFT.sql'])await sql(await readFile(new URL('../'+path,import.meta.url),'utf8'));
 const commands=[['request','promise'],['commitment','check'],['review','recover']].map(([node,choice],i)=>({node,choice,requestId:'r'+i,reason:'Reviso datos y capacidad antes de asumir un compromiso.',confidence:70,assistance:'independent'}));
 await sql(`insert into codezero_private.detroid_attempts(id,owner_id,scenario_id,scenario_version,company,revision,commands) values('independent-review','${owner}','account-in-risk',1,'Faro',3,${json(commands)});
  set role service_role;select public.submit_detroid_case_evidence('${owner}','independent-review',3,'${submission}','La propuesta distingue hechos e hipótesis. Confirmaré objetivos y capacidad antes de asumir fechas, registraré riesgos y responsables y verificaré los resultados acordados.','guided');`);
 const first='99999999-9999-4999-8999-999999999999',a=connection(),b=connection();let receipt;
 try{
  a.write('begin;'+review(first)+"select 'REVIEW_HELD';");await until(()=>a.output().includes('REVIEW_HELD'));
  b.write("set application_name='detroid-f2-review-race';"+review('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'));b.end();
  await until(async()=>Number((await sql("select count(*) from pg_stat_activity where application_name='detroid-f2-review-race' and wait_event_type='Lock';")).trim())===1);
  a.write('commit;');a.end();receipt=JSON.parse((await a.done).trim().split('\n')[0]);
  await assert.rejects(b.done,/REVIEW_CONFLICT/);
 }finally{a.kill();b.kill();}
 assert.deepEqual(JSON.parse((await sql(review(first))).trim()),receipt);
 assert.equal((await sql('select count(*) from codezero_private.detroid_review_requests;')).trim(),'1');
 const c=connection(),revoke=connection(),correction='cccccccc-cccc-4ccc-8ccc-cccccccccccc';let corrected;
 try{
  c.write('begin;'+review(correction,receipt.reviewId)+"select 'CORRECTION_HELD';");await until(()=>c.output().includes('CORRECTION_HELD'));
  revoke.write(`set application_name='detroid-f2-review-revoke';delete from auth.sessions where id='${session}';`);revoke.end();
  await until(async()=>Number((await sql("select count(*) from pg_stat_activity where application_name='detroid-f2-review-revoke' and wait_event_type='Lock';")).trim())===1);
  c.write('commit;');c.end();corrected=JSON.parse((await c.done).trim().split('\n')[0]);await revoke.done;
 }finally{c.kill();revoke.kill();}
 await assert.rejects(sql(review(correction,receipt.reviewId)),/FORBIDDEN/);
 assert.deepEqual(JSON.parse((await sql(review(correction,receipt.reviewId,otherSession))).trim()),corrected);
 assert.equal(corrected.supersedesReviewId,receipt.reviewId);
 assert.equal((await sql("select count(*) from public.learning_evidence_history where review_source='admin';")).trim(),'2');
});
