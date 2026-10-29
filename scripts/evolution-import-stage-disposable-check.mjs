#!/usr/bin/env node
/**
 * F4-03 TEST AGAINST LOCAL POSTGRES 17 ONLY.
 * Run AFTER evolution-import-batch-parallel-postgres-check.mjs in the SAME
 * disposable database. It provisions a MINIMAL CANONICAL STUB: these tests
 * prove the Evolution bridge but NOT the full real company-import subsystem.
 * Every operation stays in the local throwaway database; no email/plan/Auth
 * user, membership or remote Supabase resources are changed.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const raw=process.env.EVOLUTION_IMPORT_DISPOSABLE_DB_URL;
let db;
try{db=new URL(raw??'')}catch{throw Error('DISPOSABLE_URL_REQUIRED')}
if(!['postgres:','postgresql:'].includes(db.protocol)||
   !['localhost','127.0.0.1','[::1]'].includes(db.hostname)||
   !/^\/evolution_import_disposable_[a-z0-9_]{1,40}$/.test(db.pathname)||
   db.search||db.hash)
 throw Error('LOCAL_THROWAWAY_DATABASE_REQUIRED');
const args=['-X','-A','-t','-v','ON_ERROR_STOP=1','-v','VERBOSITY=sqlstate','-d',raw];
const env={...process.env,PGCONNECT_TIMEOUT:'5'};
async function exec(sql){
 return new Promise((resolve,reject)=>{
   const cp=spawn('psql',[...args,'-c',sql],{env,stdio:['ignore','pipe','pipe']});
   let stdout='',stderr='';
   cp.stdout.on('data',x=>stdout+=String(x));
   cp.stderr.on('data',x=>stderr+=String(x));
   cp.on('error',reject);
   cp.on('close',code=>resolve({code,stdout,stderr}));
 });
}
async function success(sql){
 const r=await exec(sql);assert.equal(r.code,0,r.stderr);return r.stdout.trim();
}
async function denied(sql,code){
 const r=await exec(sql);assert.notEqual(r.code,0,'Operation unexpectedly succeeded');
 assert.match(r.stderr,new RegExp(code),r.stderr);
}
function quote(s){return "'"+s.replaceAll("'","''")+"'";}
function uuid(value,label){
 // Fail BEFORE making any SQL request when a fixture ID is malformed.
 assert.match(value,/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
   'INVALID_FIXTURE_UUID '+label+': '+value);
 return quote(value);
}
function parsed(result){
 const line=result.split(/\r?\n/).findLast(x=>x.trim().startsWith('{'));
 assert.ok(line,'Missing JSON receipt: '+result);
 return JSON.parse(line);
}
const OWNER='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const STAFF='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ORG='11111111-1111-4111-8111-111111111111';
const BATCH='88888888-8888-4888-8888-888888888888';
const BATCH2='99999999-9999-4999-8999-999999999999';
const STAGE='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab';
const ROLLBACK='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbc';
const OTHER_ACTION='cccccccc-cccc-4ccc-8ccc-cccccccccccd';
const approvedPayload=JSON.stringify({version:1,organizationId:ORG,rows:[
  [0,'e001','a@example.com','SALES','account_manager'],
  [1,'e002','b@example.com','SUPPORT','customer_success'],
]});
const hash=createHash('sha256').update(approvedPayload).digest('hex');
const expire=new Date(Date.now()+3600000).toISOString();
const asOwner=q=>"set role authenticated; set request.jwt.claim.sub='"+OWNER+"'; "+q;
const asService=q=>"set role service_role; "+q;
const qPrepare=batch=>"select public.evolution_import_batch_prepare("+[uuid(ORG,'org'),uuid(batch,'batch'),quote(hash),2,quote(expire)].join(',')+");";
const qApprove=(batch,action)=>"select public.evolution_import_batch_decide("+[uuid(ORG,'org'),uuid(batch,'batch'),uuid(action,'action'),'\'approve\'',1,quote(hash)].join(',')+");";
const qStage=(batch,action,actor=OWNER,payload=approvedPayload)=>"select public.evolution_import_stage("+[uuid(ORG,'org'),uuid(actor,'actor'),uuid(batch,'batch'),uuid(action,'action'),quote(payload)].join(',')+");";
const qRollback=(batch,action,actor=OWNER)=>"select public.evolution_import_rollback_stage("+[uuid(ORG,'org'),uuid(actor,'actor'),uuid(batch,'batch'),uuid(action,'action')].join(',')+");";

// Prior F4 test must already have created its base schema.
assert.equal((await success("select count(*) from pg_catalog.pg_class where relname='evolution_import_batches'")).trim(),'1');
await success([
 "create table public.organization_teams(organization_id uuid not null,id uuid not null default gen_random_uuid(),name text not null,primary key(organization_id,id),unique(organization_id,name));",
 "create table codezero_private.position_programs(position_key text primary key);",
 "insert into codezero_private.position_programs values('account_manager'),('customer_success');",
 "insert into public.organization_teams(organization_id,name) values('"+ORG+"','SALES'),('"+ORG+"','SUPPORT');",
 "create table public.organization_contracts(organization_id uuid primary key,seat_limit integer not null,active boolean not null,valid_until timestamptz not null);",
 "insert into public.organization_contracts values('"+ORG+"',5, true,now()+interval '1 year');",
 "create table public.organization_audit_log(organization_id uuid,actor_id uuid,action text,metadata jsonb);",
 "create table public.company_import_staging(id uuid primary key default gen_random_uuid(),organization_id uuid not null,actor_id uuid not null,request_id uuid not null,fingerprint text not null,unique(organization_id,actor_id,request_id));",
 "create table public.company_import_rows(id uuid primary key default gen_random_uuid(),batch_id uuid references public.company_import_staging(id),organization_id uuid not null,created_by uuid not null,email text not null,role text not null,team_id uuid references public.organization_teams(id),state text not null default 'pending',invitation_id uuid);",
 "create function public.company_seat_usage(p_org uuid) returns integer language sql stable security invoker set search_path='' as $$select 0::integer$$;",
 // TEST FIXTURE, not a copy of Garciloga's real canonical import function.
 "create function public.stage_company_import(p_org uuid,p_actor uuid,p_request uuid,p_fingerprint text,p_file text,p_rows jsonb) returns uuid language plpgsql security invoker set search_path='' as $canonical$ declare v_batch uuid;v_row jsonb;v_team uuid;begin if not exists(select 1 from public.organization_memberships where organization_id=p_org and user_id=p_actor and active and role in ('owner','admin')) then raise exception 'FORBIDDEN' using errcode='42501';end if; insert into public.company_import_staging(organization_id,actor_id,request_id,fingerprint) values(p_org,p_actor,p_request,p_fingerprint) returning id into v_batch;for v_row in select value from pg_catalog.jsonb_array_elements(p_rows) loop if v_row->>'role'<>'learner' then raise exception 'ROLE_ESCALATION';end if; select id into v_team from public.organization_teams where organization_id=p_org and name=v_row->>'team';if v_team is null then raise exception 'UNKNOWN_TEAM';end if;insert into public.company_import_rows(batch_id,organization_id,created_by,email,role,team_id)values(v_batch,p_org,p_actor,v_row->>'email',v_row->>'role',v_team);end loop;return v_batch;end $canonical$;",
 "revoke all on function public.stage_company_import(uuid,uuid,uuid,text,text,jsonb) from public,anon,authenticated;",
 "grant execute on function public.stage_company_import(uuid,uuid,uuid,text,text,jsonb) to service_role;"
].join('\n'));

const migration=resolve(fileURLToPath(new URL('../docs/garciloga-evolution/sql/import_stage_bridge_staging.sql',import.meta.url)));
const applied=spawnSync('psql',[...args,'-f',migration],{env,encoding:'utf8',timeout:15000});
assert.equal(applied.status,0,applied.stderr);
const privateFnPerm=await success("select has_function_privilege('authenticated','public.evolution_import_stage(uuid,uuid,uuid,uuid,text)','EXECUTE')");
assert.equal(privateFnPerm.trim(),'f','Browser role must not execute stage RPC directly');
await success(asOwner(qPrepare(BATCH)));
await success(asOwner(qApprove(BATCH,'dddddddd-dddd-4ddd-8ddd-ddddddddddda')));
await denied(asService(qStage(BATCH,STAGE,STAFF)),'42501');
await denied(asService(qStage(BATCH,STAGE,OWNER,approvedPayload+' ')),'22023');
const [a,b]=await Promise.all([
 exec(asService(qStage(BATCH,STAGE))),
 exec(asService(qStage(BATCH,STAGE))),
]);
for(const r of [a,b]){assert.equal(r.code,0,r.stderr);assert.equal(parsed(r.stdout).status,'staged')}
const current=await success("select count(*) from public.company_import_rows where organization_id="+quote(ORG));
assert.equal(current.trim(),'2','stage must write all two rows exactly once');
const mappings=await success(
 "select l.external_employee_id||':'||l.position_key||':'||t.name from codezero_private.evolution_import_row_links l join public.organization_teams t on t.id=l.team_id and t.organization_id=l.organization_id where l.organization_id="+quote(ORG)+" and l.batch_id="+quote(BATCH)+" order by l.external_employee_id"
);
assert.deepEqual(mappings.trim().split(/\r?\n/),[
 'e001:account_manager:SALES','e002:customer_success:SUPPORT'
]);
const summary=parsed(await success(
 "select public.evolution_import_stage_summary("+[ORG,OWNER,BATCH].map(quote).join(',')+");"
));
assert.equal(summary.mappedRows,2);
assert.deepEqual(summary.groups,[],'small team/position cohorts must be suppressed');
const roles=await success("select string_agg(distinct role,',') from public.company_import_rows");
assert.equal(roles.trim(),'learner','no elevated roles');
await denied(asService(qStage(BATCH,OTHER_ACTION)),'40001');
await success(asService(qRollback(BATCH,ROLLBACK)));
await success(asService(qRollback(BATCH,ROLLBACK)));
assert.equal((await success("select count(*) from public.company_import_rows")).trim(),'0');
assert.equal((await success("select count(*) from codezero_private.evolution_import_row_links")).trim(),'0',
 'private mapping rows must cascade on rollback');
const journal=await success("select string_agg(action||':'||revision,',' order by revision) from codezero_private.evolution_import_audit where batch_id="+quote(BATCH));
assert.equal(journal.trim(),'prepare:1,approve:2,stage:3,rollback:4');
await denied(asService(qStage(BATCH,OTHER_ACTION)),'40001');
await success(asOwner(qPrepare(BATCH2)));
await success(asOwner(qApprove(BATCH2,'dddddddd-dddd-4ddd-8ddd-dddddddddddb')));
await success(asService(qStage(BATCH2,'dddddddd-dddd-4ddd-8ddd-dddddddddddc')));
const id=await success("select canonical_batch_id::text from codezero_private.evolution_import_batches where batch_id="+quote(BATCH2));
await success("update public.company_import_rows set state='queued' where batch_id="+quote(id.trim()));
await denied(asService(qRollback(BATCH2,'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee')),'42501');
console.log('EVOLUTION_F4_STAGE_BRIDGE: PASS (canonical staged exactly once, learner only, prequeue rollback, no privileged RPC access)');
console.log('NOTE: Canonical importer is a local TEST STUB; full actual migration integration/RLS remains NOT TESTED.');
