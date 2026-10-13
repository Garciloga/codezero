#!/usr/bin/env node
/**
 * Explicit opt-in: apply account foundation ONLY inside the named local Docker
 * Supabase Postgres container. No cloud client, URL, credentials or DB migrations.
 * Refuses existing account tables or auth.users. One transaction, fail closed.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync, execFileSync } from 'node:child_process';
import { inspectDockerPorts } from './garciloga-local-port-audit.mjs';
import { inspectCheckout } from './garciloga-local-baseline-crosswalk.mjs';

const CONTAINER='supabase_db_codezero-workspace-sandbox';
const BRANCH='draft/garciloga-local-qa-windows-20261012';
const ROOT=fileURLToPath(new URL('..', import.meta.url));
const ACCOUNT_SQL=resolve(ROOT,'supabase/local_qa_drafts/010_account_foundation.sql');
const FORBIDDEN_ENV=/^(DATABASE_URL|DIRECT_URL|SUPABASE_DB_URL|SUPABASE_ACCESS_TOKEN|SUPABASE_PROJECT_REF|SUPABASE_SERVICE_ROLE_KEY|STRIPE_|VERCEL_|GARCILOGA_PRODUCTION_)/;

function out(code,extra={}) {
  return {kind:'LOCAL_ACCOUNT_CONVERSION_ONLY',code,...extra,
    local_db_changed:code==='LOCAL_ACCOUNT_BASELINE_APPLIED',
    auth_e2e_certified:false,e2e_certified:false,production_approved:false};
}
function command(exe,args,input) {
  const result=spawnSync(exe,args,{cwd:ROOT,encoding:'utf8',input,
    timeout:45000,maxBuffer:2_000_000,windowsHide:true,
    env:{...process.env,PGPASSWORD:''}});
  if(result.error || result.status!==0) throw new Error('LOCAL_COMMAND_FAILED');
  return (result.stdout??'').trim();
}

export function buildGuardedSql(sql) {
  if(typeof sql!=='string'||!sql.includes('LOCAL_QA_EXPLICIT_GUARD_REQUIRED') ||
     !sql.includes('LOCAL_ACCOUNT_BASELINE_NOT_EMPTY') ||
     /\b(?:COMMIT|ROLLBACK)\s*;/i.test(sql)) throw Error('INVALID_LOCAL_SQL_SOURCE');
  const postflight = `
DO $postflight$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_trigger t
      JOIN pg_catalog.pg_class c ON c.oid=t.tgrelid
      JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='auth' AND c.relname='users'
        AND t.tgname='on_auth_user_created' AND NOT t.tgisinternal)
    OR NOT (SELECT relrowsecurity FROM pg_catalog.pg_class
      WHERE oid='public.profiles'::regclass)
    OR has_column_privilege('authenticated','public.profiles','role','UPDATE')
    OR has_column_privilege('authenticated','public.profiles','status','UPDATE')
    OR has_column_privilege('authenticated','public.profiles','plan_name','UPDATE')
    OR has_column_privilege('authenticated','public.profiles','stripe_customer_id','UPDATE')
    OR has_column_privilege('authenticated','public.profiles','stripe_subscription_id','UPDATE')
    OR NOT has_column_privilege('authenticated','public.profiles','full_name','UPDATE')
    OR has_table_privilege('anon','public.profiles','SELECT')
    OR has_table_privilege('authenticated','public.usage_monthly','INSERT')
  THEN
    RAISE EXCEPTION 'LOCAL_ACCOUNT_POSTFLIGHT_SECURITY_GATE_FAILED';
  END IF;
END
$postflight$;
`;
  return 'BEGIN;\\nSET LOCAL garciloga.local_qa_explicit = \\'garciloga-codezero-workspace-sandbox\\';\\n' +
    sql + '\\n' + postflight + '\\nCOMMIT;\\n';
}

export function validateHost(host) {
  const bad=Object.entries(host).some(([name,value])=>FORBIDDEN_ENV.test(name)&&Boolean(value));
  return !bad;
}

export function inspectDockerIdentity(nameAndState) {
  return nameAndState.trim()==='/'+CONTAINER+'|running';
}

function inspectLocalOnly() {
  if(!validateHost(process.env)) throw Error('CLOUD_ENV_PRESENT');
  const branch=command('git',['branch','--show-current']);
  if(branch!==BRANCH)throw Error('WRONG_GIT_BRANCH');
  if(command('git',['status','--porcelain']).trim())throw Error('WORKTREE_NOT_CLEAN');
  const report=inspectCheckout(ROOT);
  if(!report.ready_for_manual_reconciliation || !report.migrations_disabled)
    throw Error('LOCAL_BASELINE_PREFLIGHT_FAILED');
  const ports=inspectDockerPorts();
  if(!ports.safe_local_bindings)throw Error('UNSAFE_LOCAL_PORTS');
  const id=command('docker',['inspect','--format','{{.Name}}|{{.State.Status}}',CONTAINER]);
  if(!inspectDockerIdentity(id))throw Error('WRONG_DOCKER_CONTAINER');
  // No shell/URL interpolation; query exclusively in named local Docker container.
  const authCount=command('docker',['exec',CONTAINER,'psql','-X','-A','-t','-v','ON_ERROR_STOP=1',
    '-U','postgres','-d','postgres','-c','select count(*) from auth.users']);
  if(authCount!=='0')throw Error('LOCAL_AUTH_USERS_NOT_EMPTY');
  const existing=command('docker',['exec',CONTAINER,'psql','-X','-A','-t','-v','ON_ERROR_STOP=1',
    '-U','postgres','-d','postgres','-c',
    "select count(*) from (values ('public.profiles'),('public.plans'),('public.usage_monthly'),('public.progress')) t(n) where to_regclass(t.n) is not null"]);
  if(existing!=='0')throw Error('LOCAL_ACCOUNT_BASELINE_NOT_EMPTY');
  return {port_bindings:ports.published_bindings};
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const flag=process.argv[2]??'';
  if(process.argv.length!==3||!['--check-local-only','--apply-local-account'].includes(flag)){
    console.log(JSON.stringify(out('EXPLICIT_LOCAL_FLAG_REQUIRED')));process.exitCode=2;
  } else {
    try {
      const pre=inspectLocalOnly();
      if(flag==='--check-local-only') {
        console.log(JSON.stringify(out('LOCAL_ACCOUNT_PREFLIGHT_PASSED',{...pre}),null,2));
      } else {
        const sql=buildGuardedSql(readFileSync(ACCOUNT_SQL,'utf8'));
        command('docker',['exec','-i',CONTAINER,'psql','-X','-v','ON_ERROR_STOP=1',
          '-U','postgres','-d','postgres'],sql);
        console.log(JSON.stringify(out('LOCAL_ACCOUNT_BASELINE_APPLIED',{...pre,
          next:'RUN_LOCAL_DB_READINESS_AND_EFFECTIVE_PRIVILEGES_SQL_IN_LOCAL_STUDIO'}),null,2));
      }
    }catch(error) {
      const codes=new Set(['CLOUD_ENV_PRESENT','WRONG_GIT_BRANCH','WORKTREE_NOT_CLEAN',
       'LOCAL_BASELINE_PREFLIGHT_FAILED','UNSAFE_LOCAL_PORTS','WRONG_DOCKER_CONTAINER',
       'LOCAL_AUTH_USERS_NOT_EMPTY','LOCAL_ACCOUNT_BASELINE_NOT_EMPTY']);
      const code=codes.has(error?.message)?error.message:'LOCAL_ACCOUNT_CONVERSION_BLOCKED';
      console.log(JSON.stringify(out(code),null,2));
      process.exitCode=2;
    }
  }
}
