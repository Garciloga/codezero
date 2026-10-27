import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';

// Opt-in disposable local PostgreSQL only. No remote URL or production support.
// Auth rows are fixtures: independent PostgreSQL transactions, NOT Supabase Auth.
const container=process.env.DETROID_F2_POSTGRES_CONTAINER;
if(container&&!/^detroid-f2-[a-z0-9-]+$/.test(container))throw Error('LOCAL_CONTAINER_REQUIRED');
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const first='33333333-3333-4333-8333-333333333333',second='44444444-4444-4444-8444-444444444444',foreign='55555555-5555-4555-8555-555555555555';
function connection(){
 const child=spawn('docker',['exec','-i',container,'psql','-X','-qAt','-U','postgres','-v','ON_ERROR_STOP=1'],{stdio:['pipe','pipe','pipe']});
 let stdout='',stderr='';child.stdout.on('data',data=>stdout+=data);child.stderr.on('data',data=>stderr+=data);
 const done=new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',code=>code===0?resolve(stdout):reject(Error(stderr)));});
 // Avoid unhandled rejection while a deliberately blocked connection is held.
 done.catch(()=>{});
 return {write:sql=>child.stdin.write(sql+'\n'),end:()=>child.stdin.end(),done,output:()=>stdout,kill:()=>child.kill()};
}
async function sql(query){const c=connection();c.write(query);c.end();return c.done;}
async function until(predicate){for(let i=0;i<100;i++){if(await predicate())return;await delay(50);}throw Error('LOCK_ASSERTION_TIMEOUT');}
const args=(value)=>`'${JSON.stringify(value).replaceAll("'","''")}'::jsonb`;
const dispatch=(session,op,payload,actor=owner)=>`select public.detroid_session_dispatch('${actor}','${session}','${op}',${args({p_actor:actor,...payload})});`;
const initial={id:'concurrent',ownerId:owner,organizationId:null,scenarioId:'account-in-risk',scenarioVersion:1,company:'Faro',revision:0,commands:[]};

test('independent PostgreSQL transactions serialize revocation and CAS; deny both corporate contexts and foreign profiles',{skip:!container,timeout:30000},async()=>{
 await sql(`create role anon;create role authenticated;create role service_role bypassrls;
  create schema auth;create schema codezero_private;
  create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz);
  create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
  create table public.profiles(id uuid primary key,status text);
  insert into auth.users(id) values('${owner}'),('${other}');
  insert into auth.sessions values('${first}','${owner}',null),('${second}','${owner}',null),('${foreign}','${other}',null);
  insert into public.profiles values('${owner}','active'),('${other}','active');
  grant select,update on public.profiles to service_role;`);
 for(const name of ['detroid_attempt_store','detroid_session_dispatch'])await sql(await readFile(new URL(`../supabase/local_qa_drafts/${name}.DRAFT.sql`,import.meta.url),'utf8'));
 const prefix='set role service_role;';
 await sql(prefix+dispatch(first,'detroid_attempt_store',{p_action:'insert',p_id:initial.id,p_attempt:initial}));
 const reader=connection(),revoke=connection();
 try{
  reader.write('begin;'+prefix+dispatch(first,'list_detroid_attempts',{})+"select 'READ_HELD';");
  await until(()=>reader.output().includes('READ_HELD'));
  revoke.write(`set application_name='detroid-f2-revoke';delete from auth.sessions where id='${first}';`);revoke.end();
  await until(async()=>Number((await sql("select count(*) from pg_stat_activity where application_name='detroid-f2-revoke' and wait_event_type='Lock';")).trim())===1);
  reader.write('commit;');reader.end();await reader.done;await revoke.done;
  await assert.rejects(sql(prefix+dispatch(first,'list_detroid_attempts',{})),/FORBIDDEN/);
  assert.match(await sql(prefix+dispatch(second,'list_detroid_attempts',{})),/concurrent/);
 }finally{reader.kill();revoke.kill();}
 const a=connection(),b=connection(),next={...initial,company:'Nueva',revision:1};
 try{
  a.write('begin;'+prefix+dispatch(second,'detroid_attempt_store',{p_action:'compare_and_swap',p_id:initial.id,p_expected:0,p_attempt:next})+"select 'CAS_HELD';");
  await until(()=>a.output().includes('CAS_HELD'));
  b.write("set application_name='detroid-f2-cas';"+prefix+dispatch(second,'detroid_attempt_store',{p_action:'compare_and_swap',p_id:initial.id,p_expected:0,p_attempt:{...next,company:'Otra'}}));b.end();
  await until(async()=>Number((await sql("select count(*) from pg_stat_activity where application_name='detroid-f2-cas' and wait_event_type='Lock';")).trim())===1);
  a.write('commit;');a.end();await a.done;
  assert.equal(JSON.parse((await b.done).trim()).applied,false);
 }finally{a.kill();b.kill();}
 const saved=JSON.parse((await sql(prefix+dispatch(second,'detroid_attempt_store',{p_action:'read',p_id:initial.id}))).trim()).attempt;
 assert.equal(saved.company,'Nueva');assert.equal(saved.revision,1);
 await sql(prefix+dispatch(second,'detroid_attempt_store',{p_action:'insert',p_id:'second-attempt',p_attempt:{...initial,id:'second-attempt'}}));
 const pair=JSON.parse((await sql(prefix+dispatch(second,'read_detroid_comparison_pair',{p_left:initial.id,p_right:'second-attempt'}))).trim());
 assert.deepEqual(pair.map(row=>[row.id,row.revision]),[['concurrent',1],['second-attempt',0]]);
 await assert.rejects(sql(prefix+dispatch(foreign,'read_detroid_comparison_pair',{p_left:initial.id,p_right:'second-attempt'},other)),/NOT_FOUND/);
 assert.equal(JSON.parse((await sql(prefix+dispatch(foreign,'detroid_attempt_store',{p_action:'read',p_id:initial.id},other))).trim()).attempt,null);
 for(const org of ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'])await assert.rejects(sql(prefix+dispatch(second,'detroid_attempt_store',{p_action:'insert',p_id:'org-'+org,p_attempt:{...initial,id:'org-'+org,organizationId:org}})),/INVALID_ATTEMPT/);
 await assert.rejects(sql('set role authenticated;'+dispatch(second,'list_detroid_attempts',{})),/permission denied/);
});
