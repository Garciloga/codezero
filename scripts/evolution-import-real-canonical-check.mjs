#!/usr/bin/env node
// Local disposable only: execute the EXACT checked-in real company import
// migration (not a mock). Org/Auth prerequisite tables are synthetic.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const raw=process.env.EVOLUTION_IMPORT_DISPOSABLE_DB_URL;
let base;
try{base=new URL(raw??'')}catch{throw Error('DISPOSABLE_DB_URL_REQUIRED');}
if(!['postgres:','postgresql:'].includes(base.protocol)||
  !['localhost','127.0.0.1','[::1]'].includes(base.hostname)||
  !/^\/evolution_import_disposable_[a-z0-9_]{1,35}$/.test(base.pathname)||
  base.search||base.hash)throw Error('LOCAL_DISPOSABLE_DATABASE_REQUIRED');
const name='evolution_import_disposable_canonical';
if(base.pathname==='/'+name)throw Error('BASE_DATABASE_REQUIRED');
const target=new URL(raw);target.pathname='/'+name;
const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
const file=p=>resolve(root,p),env={...process.env,PGCONNECT_TIMEOUT:'5'};
const opts=['-X','-A','-t','-v','ON_ERROR_STOP=1','-v','VERBOSITY=sqlstate'];
function call(sql,conn=target.toString(),fromFile=false){
  const args=[...opts,'-d',conn,fromFile?'-f':'-c',sql];
  const r=spawnSync('psql',args,{encoding:'utf8',env,timeout:30000,maxBuffer:4_000_000});
  if(r.error)throw r.error;
  return {code:r.status,out:r.stdout??'',err:r.stderr??''};
}
function ok(sql,label){
  const r=call(sql);assert.equal(r.code,0,label+': '+r.err);return r.out.trim();
}
function denied(sql,code,label){
  const r=call(sql);assert.notEqual(r.code,0,label+' unexpectedly passed');
  assert.match(r.err,new RegExp(code),label+': '+r.err);
}
function load(path){const r=call(file(path),target.toString(),true);assert.equal(r.code,0,path+': '+r.err);}
const quote=s=>"'"+String(s).replaceAll("'","''")+"'";
const OWNER='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MANAGER='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const OTHER='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const ORG='11111111-1111-4111-8111-111111111111';
const BATCH='88888888-8888-4888-8888-888888888888';
const BATCH2='99999999-9999-4999-8999-999999999999';
const ACTION='aaaaaaab-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ROLLBACK='bbbbbbbc-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const STAGE2='cccccccd-cccc-4ccc-8ccc-cccccccccccc';
const HANDOFF_PREP='12345678-1234-4234-8234-123456789012';
const HANDOFF_APPROVE='12345679-1234-4234-8234-123456789012';
const HANDOFF_VOID='1234567a-1234-4234-8234-123456789012';
const APPROVE2='ddddddde-dddd-4ddd-8ddd-dddddddddddd';
// Fail before creating a database if any hardcoded test action is malformed.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
for(const [key,value] of Object.entries({OWNER,MANAGER,OTHER,ORG,BATCH,BATCH2,ACTION,ROLLBACK,STAGE2,APPROVE2,HANDOFF_PREP,HANDOFF_APPROVE,HANDOFF_VOID}))
 assert.match(value,UUID,'INVALID_CANONICAL_FIXTURE_UUID '+key);
const EXPIRES=new Date(Date.now()+3_600_000).toISOString();
const payload=JSON.stringify({version:1,organizationId:ORG,rows:[
  [0,'e001','a@example.com','SALES','account_manager'],
  [1,'e002','b@example.com','SUPPORT','customer_success']
]});
const hash=createHash('sha256').update(payload).digest('hex');
const owner=q=>"set role authenticated; set request.jwt.claim.sub="+quote(OWNER)+"; "+q;
const service=q=>'set role service_role; '+q;
function receipt(text){
 const line=text.split(/\r?\n/).map(s=>s.trim()).findLast(s=>s.startsWith('{'));
 assert.ok(line,'JSON receipt missing');return JSON.parse(line);
}
function prepare(b){
 return 'select public.evolution_import_batch_prepare('+[ORG,b,hash,2,EXPIRES].map((x,i)=>i===3?String(x):quote(x)).join(',')+');';
}
function approve(b,action){
 return 'select public.evolution_import_batch_decide('+[ORG,b,action].map(quote).join(',')+",'approve',1,"+quote(hash)+');';
}
function stage(b,action,actor=OWNER,bytes=payload){
 return 'select public.evolution_import_stage('+[ORG,actor,b,action,bytes].map(quote).join(',')+');';
}
function rollback(b,action){
 return 'select public.evolution_import_rollback_stage('+[ORG,OWNER,b,action].map(quote).join(',')+');';
}
const existing=call('select 1 from pg_database where datname='+quote(name),raw);
assert.equal(existing.code,0,existing.err);
assert.equal(existing.out.trim(),'','Existing test database must never be overwritten');
const created=call('create database '+name,raw);
assert.equal(created.code,0,created.err);
load('scripts/evolution-import-real-canonical-fixture.sql');
const original=readFileSync(file('supabase/migrations/20261008062034_company_teams_entitlements.sql'),'utf8');
// Use real checked-in entitlement helpers; no stand-ins for seats or permissions.
for(const functionName of [
 'codezero_private.company_verified_email',
 'public.company_seat_usage',
 'public.company_can_invite'
]){
 const pattern=new RegExp('create function '+functionName.replaceAll('.','\\.')+'\\([\\s\\S]*?\\$\\$;','i');
 const match=original.match(pattern);
 assert.ok(match,'Missing real dependency: '+functionName);
 ok(match[0],functionName);
}
load('supabase/migrations/20261021113000_deferred_company_import.sql');
const cols=ok("select column_name from information_schema.columns where table_schema='public' and table_name='company_import_rows' order by column_name",'columns');
assert.match(cols,/\bteam_id\b/);
assert.doesNotMatch(cols,/(^|\n)team(\n|$)/);
load('docs/garciloga-evolution/sql/import_batch_staging.sql');
load('docs/garciloga-evolution/sql/import_stage_bridge_staging.sql');
load('docs/garciloga-evolution/sql/import_handoff_review_staging.sql');
load('docs/garciloga-evolution/sql/import_activation_preview_staging.sql');
assert.equal(ok("select has_function_privilege('authenticated','public.evolution_import_stage(uuid,uuid,uuid,uuid,text)','EXECUTE')",'browser RPC'),'f');
assert.equal(ok("select has_table_privilege('authenticated','public.company_import_rows','INSERT')",'browser INSERT'),'f');
assert.equal(receipt(ok(owner(prepare(BATCH)),'prepare')).status,'prepared');
assert.equal(receipt(ok(owner(approve(BATCH,'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee')),'approve')).status,'approved');
denied(service(stage(BATCH,ACTION,MANAGER)),'42501','manager');
denied(service(stage(BATCH,ACTION,OTHER)),'42501','other tenant');
denied(service(stage(BATCH,ACTION,OWNER,payload+' ')),'22023','mutated fingerprint');
const result=receipt(ok(service(stage(BATCH,ACTION)),'actual stage'));
assert.equal(result.status,'staged');
const replay=receipt(ok(service(stage(BATCH,ACTION)),'idempotent stage'));
assert.equal(replay.canonicalBatchId,result.canonicalBatchId);
const rows=ok("select r.email||':'||r.role||':'||coalesce(t.name,'') from public.company_import_rows r left join public.organization_teams t on t.id=r.team_id and t.organization_id=r.organization_id order by r.email",'real canonical rows');
assert.deepEqual(rows.split(/\r?\n/),['a@example.com:learner:SALES','b@example.com:learner:SUPPORT']);
const positionLinks=ok(
 "select l.external_employee_id||':'||l.position_key||':'||t.name from codezero_private.evolution_import_row_links l join public.organization_teams t on t.id=l.team_id and t.organization_id=l.organization_id where l.batch_id="+quote(BATCH)+" and l.organization_id="+quote(ORG)+" order by l.external_employee_id",
 'canonical team/position links');
assert.deepEqual(positionLinks.split(/\r?\n/),[
 'e001:account_manager:SALES','e002:customer_success:SUPPORT'
]);
const summary=receipt(ok(
 "select public.evolution_import_stage_summary("+[ORG,OWNER,BATCH].map(quote).join(',')+");",
 'private aggregate summary'));
assert.equal(summary.mappedRows,2);
assert.deepEqual(summary.groups,[],'groups under five persons must be hidden');
assert.equal(ok('select count(*) from public.company_import_rows','rows'),'2');
assert.equal(ok('select count(*) from public.organization_invitations','invitations'),'0');
assert.equal(ok('select count(*) from auth.users','Auth users'),'4');
assert.equal(ok('select count(*) from public.organization_memberships','memberships'),'4');
const handoffPrepare=(actor,action)=>
 'select public.evolution_import_handoff_prepare('+[ORG,actor,BATCH,action].map(quote).join(',')+');';
const handoffDecide=(action,decision,rev)=>
 'select public.evolution_import_handoff_decide('+[ORG,OWNER,BATCH,action].map(quote).join(',')+
 ','+quote(decision)+','+rev+');';
const previewRead=(actor=OWNER)=>
 'select public.evolution_import_activation_preview('+
 [ORG,actor,BATCH].map(quote).join(',')+');';
const handoffRead=()=>'select public.evolution_import_handoff_read('+
 [ORG,OWNER,BATCH].map(quote).join(',')+');';
denied(service(handoffPrepare(MANAGER,HANDOFF_PREP)),'42501','manager cannot review handoff');
assert.equal(receipt(ok(service(handoffPrepare(OWNER,HANDOFF_PREP)),'handoff prepare')).status,'pending_review');
assert.equal(receipt(ok(service(handoffPrepare(OWNER,HANDOFF_PREP)),'handoff idempotent prepare')).revision,1);
assert.equal(receipt(ok(service(handoffDecide(HANDOFF_APPROVE,'approve',1)),'handoff approval')).status,
 'approved_for_future_activation');
assert.equal(receipt(ok(service(handoffRead()),'handoff freshness')).reviewValid,true);
denied(service(previewRead(MANAGER)),'42501','manager preview denied');
denied(service(previewRead(OTHER)),'42501','other tenant preview denied');
assert.equal(ok("select has_function_privilege('authenticated','public.evolution_import_activation_preview(uuid,uuid,uuid)','EXECUTE')",'preview browser privilege'),'f');
const future=receipt(ok(service(previewRead()),'future readiness preview'));
assert.equal(future.reviewApproved,true);
assert.equal(future.reviewValid,true);
assert.equal(future.capacitySufficient,true);
assert.equal(future.readyForFutureWorkflow,true);
assert.equal(future.activationEnabled,false);
assert.equal(future.invitationsSent,0);
assert.equal(future.accountsCreated,0);
assert.equal(future.positionsAssigned,0);
assert.equal(future.seatsReserved,0);
assert.deepEqual(future.positionGroups,[],'position cohorts under five must be hidden');
assert.ok(future.blockers.includes('ACCOUNT_ACCEPTANCE_REQUIRED'));
assert.ok(future.blockers.includes('ACTIVATION_WORKER_DISABLED'));
// A temporary contract reduction must remove planning readiness without
// writing invitations, reserving seats, or invalidating the handoff itself.
ok('update public.organization_contracts set seat_limit=4 where organization_id='+quote(ORG),'reduce planning capacity');
const tight=receipt(ok(service(previewRead()),'future preview with insufficient seats'));
assert.equal(tight.capacitySufficient,false);
assert.equal(tight.readyForFutureWorkflow,false);
assert.ok(tight.blockers.includes('CAPACITY_CHANGED'));
ok('update public.organization_contracts set seat_limit=6 where organization_id='+quote(ORG),'restore planning capacity');
assert.equal(receipt(ok(service(handoffDecide(HANDOFF_APPROVE,'approve',1)),'handoff approval retry')).revision,2);
assert.equal(receipt(ok(service(handoffDecide(HANDOFF_VOID,'void',2)),'handoff void')).status,'voided');
assert.equal(receipt(ok(service(previewRead()),'future preview voided')).reviewApproved,false);
assert.equal(ok('select count(*) from public.organization_invitations','no handoff invitations'),'0');
assert.equal(ok('select count(*) from auth.users','no handoff Auth activation'),'4');
assert.equal(ok('select count(*) from public.organization_memberships','no handoff membership writes'),'4');
assert.equal(receipt(ok(service(rollback(BATCH,ROLLBACK)),'rollback')).status,'rolled_back');
assert.equal(receipt(ok(service(rollback(BATCH,ROLLBACK)),'rollback replay')).revision,4);
assert.equal(ok('select count(*) from public.company_import_rows','rows after rollback'),'0');
assert.equal(receipt(ok(service(handoffRead()),'invalidated after rollback')).reviewValid,false);
const stalePreview=receipt(ok(service(previewRead()),'future preview after rollback'));
assert.equal(stalePreview.reviewValid,false);
assert.equal(stalePreview.readyForFutureWorkflow,false);
assert.ok(stalePreview.blockers.includes('STAGING_CHANGED'));
assert.equal(ok('select count(*) from codezero_private.evolution_import_row_links','no orphan links'),'0');
assert.equal(ok("select string_agg(action||':'||revision,',' order by revision) from codezero_private.evolution_import_audit where batch_id="+quote(BATCH),'audit'),'prepare:1,approve:2,stage:3,rollback:4');
// Synthetic entitlement usage = three active org members. Two new rows need
// five seats; after reducing limit to four, the whole stage must fail.
ok('update public.organization_contracts set seat_limit=4 where organization_id='+quote(ORG),'capacity setup');
ok(owner(prepare(BATCH2)),'prepare capacity');
ok(owner(approve(BATCH2,APPROVE2)),'approve capacity');
denied(service(stage(BATCH2,STAGE2)),'23514','capacity fail closed');
assert.equal(ok('select count(*) from public.company_import_rows','no partial rows'),'0');
assert.equal(ok('select status from codezero_private.evolution_import_batches where batch_id='+quote(BATCH2),'still approved'),'approved');
console.log('EVOLUTION_F4_REAL_CANONICAL: PASS (real canonical SQL, SHA256, tenants, seats, learner-only, staging, idempotent rollback)');
console.log('LIMIT: synthetic Auth/org prerequisites, not the entire migration history or deployed Supabase QA.');
