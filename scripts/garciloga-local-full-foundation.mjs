#!/usr/bin/env node
/**
 * Opt-in atomic LOCAL-only structural foundation (14 scoped relations + trigger).
 * Builds from curated draft SQL modules, never from production migrations.
 * No hosted DB URL is accepted. E2E remains blocked pending user journey tests.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { buildGuardedSql, validateHost, inspectDockerIdentity } from './garciloga-local-account-convert.mjs';
import { inspectDockerPorts } from './garciloga-local-port-audit.mjs';
import { inspectCheckout } from './garciloga-local-baseline-crosswalk.mjs';
import { LOCAL_DB_REQUIREMENTS } from './garciloga-local-db-readiness.mjs';

const ROOT=fileURLToPath(new URL('..',import.meta.url));
const CONTAINER='supabase_db_codezero-workspace-sandbox';
const BRANCH='draft/garciloga-local-qa-windows-20261012';
const SQL_FILES=Object.freeze([
 'supabase/local_qa_drafts/010_account_foundation.sql',
 'supabase/local_qa_drafts/020_academy_foundation.sql',
 'supabase/local_qa_drafts/030_rate_limit_foundation.sql',
 'supabase/local_qa_drafts/040_support_foundation.sql',
 'supabase/local_qa_drafts/050_organization_foundation.sql'
]);
function command(exe,args,input){
  const res=spawnSync(exe,args,{cwd:ROOT,encoding:'utf8',input,
    maxBuffer:3_000_000,timeout:90000,windowsHide:true});
  if(res.error || res.status!==0)throw Error('LOCAL_COMMAND_FAILED');
  return (res.stdout??'').trim();
}
export function buildFullFoundationSql(modules){
  if(!Array.isArray(modules)||modules.length!==SQL_FILES.length ||
     modules.some(x=>typeof x!=='string'||x.length<300))throw Error('MISSING_LOCAL_SQL_MODULE');
  const scoped=LOCAL_DB_REQUIREMENTS.map(row=>row[1]+'.'+row[2]);
  if(scoped.length!==14 || new Set(scoped).size!==14)throw Error('SCHEMA_CONTRACT_CHANGED');
  const q=scoped.map(x=>"'"+x+"'").join(',');
  const full=buildGuardedSql(modules.join('\n\n'));
  const post= `
DO $postflight_all$
DECLARE v_relation text;
BEGIN
 FOREACH v_relation IN ARRAY ARRAY[${q}] LOOP
   IF to_regclass(v_relation) IS NULL
      OR NOT (SELECT c.relrowsecurity FROM pg_catalog.pg_class c
              WHERE c.oid=to_regclass(v_relation))
      OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policies p
           WHERE p.schemaname=split_part(v_relation,'.',1)
             AND p.tablename=split_part(v_relation,'.',2))
   THEN RAISE EXCEPTION 'LOCAL_CONVERSION_TABLE_RLS_MISSING: %',v_relation; END IF;
 END LOOP;
 IF has_table_privilege('anon','public.profiles','SELECT')
 OR has_table_privilege('authenticated','public.support_tickets','INSERT')
 OR has_table_privilege('authenticated','public.support_ticket_messages','INSERT')
 OR has_table_privilege('authenticated','public.exam_attempts','INSERT')
 OR has_table_privilege('authenticated','public.api_rate_limits','SELECT')
 OR has_table_privilege('authenticated','public.organizations','INSERT')
 OR has_table_privilege('authenticated','public.organization_memberships','UPDATE')
 OR has_table_privilege('authenticated','public.lesson_progress','INSERT')
 OR has_table_privilege('authenticated','public.project_submissions','INSERT')
 THEN RAISE EXCEPTION 'LOCAL_CONVERSION_UNSAFE_GRANTS'; END IF;
END
$postflight_all$;`;
  if(!full.endsWith('COMMIT;\n'))throw Error('TRANSACTION_BOUNDARY_MISSING');
  return full.slice(0,-'COMMIT;\n'.length)+post+'\nCOMMIT;\n';
}
function report(code,meta={}){
  return {kind:'GARCILOGA_LOCAL_FOUNDATION_CONVERSION',code,...meta,
   scoped_objects_total:15, e2e_certified:false,production_approved:false};
}
function preflight(){
  if(!validateHost(process.env))throw Error('CLOUD_ENV_PRESENT');
  if(command('git',['branch','--show-current'])!==BRANCH)throw Error('WRONG_GIT_BRANCH');
  if(command('git',['status','--porcelain']))throw Error('WORKTREE_NOT_CLEAN');
  const manifest=inspectCheckout(ROOT);
  if(!manifest.migrations_disabled || !manifest.ready_for_manual_reconciliation)
   throw Error('LOCAL_MIGRATIONS_NOT_DISABLED');
  const ports=inspectDockerPorts();
  if(!ports.safe_local_bindings)throw Error('UNSAFE_LOCAL_PORTS');
  if(!inspectDockerIdentity(command('docker',['inspect','--format',
    '{{.Name}}|{{.State.Status}}',CONTAINER])))throw Error('WRONG_DOCKER_CONTAINER');
  const authCount=command('docker',['exec',CONTAINER,'psql','-X','-A','-t',
    '-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres','-c','select count(*) from auth.users']);
  if(authCount!=='0')throw Error('LOCAL_AUTH_USERS_NOT_EMPTY');
  const names=LOCAL_DB_REQUIREMENTS.map(x=>"'"+x[1]+'.'+x[2]+"'");
  const exists=command('docker',['exec',CONTAINER,'psql','-X','-A','-t',
    '-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres','-c',
    'select count(*) from (values '+names.map(n=>'('+n+')').join(',')+
    ') as v(name) where to_regclass(v.name) is not null']);
  if(exists!=='0')throw Error('LOCAL_FOUNDATION_ALREADY_EXISTS');
  return {published_bindings:ports.published_bindings,inspected_containers:ports.inspected_containers};
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const mode=process.argv[2];
 if(process.argv.length!==3||!['--check-local-only','--apply-local-foundation'].includes(mode)){
  console.log(JSON.stringify(report('EXPLICIT_LOCAL_FLAG_REQUIRED')));process.exitCode=2;
 }else{
  try{
   const sql=buildFullFoundationSql(SQL_FILES.map(f=>readFileSync(resolve(ROOT,f),'utf8')));
   const meta=preflight();
   if(mode==='--check-local-only'){
    console.log(JSON.stringify(report('LOCAL_FULL_FOUNDATION_PREFLIGHT_PASSED',meta),null,2));
   }else{
    command('docker',['exec','-i',CONTAINER,'psql','-X','-v','ON_ERROR_STOP=1',
      '-U','postgres','-d','postgres'],sql);
    console.log(JSON.stringify(report('LOCAL_FULL_FOUNDATION_APPLIED',meta),null,2));
   }
  }catch(err){
   const known=['CLOUD_ENV_PRESENT','WRONG_GIT_BRANCH','WORKTREE_NOT_CLEAN',
    'LOCAL_MIGRATIONS_NOT_DISABLED','UNSAFE_LOCAL_PORTS','WRONG_DOCKER_CONTAINER',
    'LOCAL_AUTH_USERS_NOT_EMPTY','LOCAL_FOUNDATION_ALREADY_EXISTS'];
   console.log(JSON.stringify(report(known.includes(err?.message)?err.message:'LOCAL_FOUNDATION_BLOCKED'),null,2));
   process.exitCode=2;
  }
 }
}
