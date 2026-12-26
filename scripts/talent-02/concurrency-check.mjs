// Real PostgreSQL 17, two independent psql sessions. No published ports or remote databases.
import {execFileSync,spawn} from 'node:child_process';import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';import {BASELINE_STUB,seedSql,uuid,users as u,ids,ORG_A} from '../../tests/fixtures/talent-foundation.mjs';
const name='talent02-qa-'+process.pid;
const docker=(args,input)=>execFileSync('docker',['--host=unix:///var/run/docker.sock',...args],{input,encoding:'utf8',maxBuffer:10_000_000,env:{...process.env,DOCKER_HOST:'unix:///var/run/docker.sock',DOCKER_CONTEXT:'default'}});
const sql=s=>docker(['exec','-i',name,'psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-Atq'],s);
const session=s=>`select set_config('request.jwt.claim.sub','${u.recruiterA}',false);set role authenticated;\n${s}`;
const literal=x=>"'"+JSON.stringify(x).replace(/'/g,"''")+"'::jsonb";
const payload={title:'Concurrency vacancy',openings:1,currency:'MXN',salary_min_cents:null,salary_max_cents:null,program_key:'customer_support',spec:{requirements:['Experience'],competencies:['Skill'],responsibilities:['Responsibility'],observableCriteria:['Observable result']}};
const account=uuid(1500),client=uuid(1501),vac=uuid(1502);let app;
let started=false;
function parallel(s){return new Promise(resolve=>{const child=spawn('docker',['--host=unix:///var/run/docker.sock','exec','-i',name,'psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-Atq']);let out='',err='';child.stdout.on('data',b=>out+=b);child.stderr.on('data',b=>err+=b);child.on('error',e=>resolve({code:1,out,err:e.message}));child.on('close',code=>resolve({code,out,err}));child.stdin.end(s);});}
try{
 docker(['run','--rm','--detach','--network=none','--name',name,'-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:17']);started=true;
 let ready=false;for(let n=0;n<40;n++){try{docker(['exec',name,'sh','-c','[ "$(cat /proc/1/comm)" = postgres ] && pg_isready -U postgres']);ready=true;break;}catch{await new Promise(r=>setTimeout(r,200));}}
 assert.ok(ready,'local disposable PostgreSQL ready');
 const crm=readFileSync('supabase/migrations/20261021120000_operations_crm_seats_retention_beta.sql','utf8');
 sql(BASELINE_STUB+"create schema codezero_private;alter table profiles add column role text default 'user';"+
  crm.slice(crm.indexOf('create function codezero_private.is_platform_staff'),crm.indexOf('-- ───────────── ENT-IMPORT'))+
  crm.match(/alter table public\.crm_(?:accounts|contacts|activities) enable row level security;/g).join('\n')+
  readFileSync('supabase/migrations/20261105090000_talent_foundation.sql','utf8')+seedSql()+"update talent_vacancies set status='draft';"+
  readFileSync('scripts/talent-02/schema.sql','utf8'));
 sql(`insert into crm_accounts(id,name,source,owner_id) values('${account}','Concurrency client','web','${u.recruiterA}');
 insert into talent02_private.crm_scopes values('${ORG_A}','${account}','${u.ownerA}','QA authorization reference');
 insert into talent02_private.account_grants values('${ORG_A}','${account}','${u.recruiterA}',true,true,true);
 insert into talent_feature_flags(organization_id,flag,enabled) values('${ORG_A}','talent.core',true),('${ORG_A}','talent.pipeline',true);
 select set_config('request.jwt.claim.sub','${u.recruiterA}',false);set role authenticated;
 insert into talent_clients(id,organization_id,name,created_by,crm_account_id) values('${client}','${ORG_A}','Concurrency client','${u.recruiterA}','${account}');
 select talent02_vacancy_v1('${ORG_A}','${client}','${vac}',0,'${uuid(1510)}','create',${literal(payload)});`);
 let v=1;for(const action of ['submit','review','authorize','publish']){
  const r=sql(session(`select talent02_vacancy_v1('${ORG_A}','${client}','${vac}',${v},'${uuid(1520+v)}','${action}',${literal(action==='authorize'?{evidence:'Enterprise authorization concurrency'}:{})});`));
  v=JSON.parse(r.trim().split('\n').at(-1)).version;
 }
 sql(`insert into talent02_private.candidate_assignments values('${ORG_A}','${client}','${ids.candA}');`+
  session(`insert into talent_applications(organization_id,vacancy_id,candidate_id,created_by) values('${ORG_A}','${vac}','${ids.candA}','${u.recruiterA}');`));
 app=sql("select id from talent_applications where vacancy_id='"+vac+"';").trim();
 const statements=[uuid(1551),uuid(1552)].map(request=>session(`begin;select talent_move_application_v1('${app}',1,'screening','${request}');select pg_sleep(0.2);commit;`));
 const runs=await Promise.all(statements.map(parallel));assert.equal(runs.filter(r=>r.code===0).length,1);assert.equal(runs.filter(r=>r.err.includes('TALENT_VERSION_CONFLICT')).length,1);
 const winner=runs.findIndex(r=>r.code===0),request=[uuid(1551),uuid(1552)][winner];
 const replay=JSON.parse(sql(session(`select talent_move_application_v1('${app}',1,'screening','${request}');`)).trim().split('\n').at(-1));assert.equal(replay.replay,true);
 const results={runtime:sql('select version();').trim(),pipeline:{status:'PASS',sessions:2,winners:1,versionConflicts:1,replay:true},scope:'Real PostgreSQL 17 local fixture; not hosted Supabase baseline or auth'};
 const folder='docs/talent/operations-02/executed';mkdirSync(folder,{recursive:true});writeFileSync(folder+'/concurrency.json',JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify(results));
}finally{if(started)docker(['rm','--force',name]);}
