#!/usr/bin/env node
/**
 * Run guarded additive profile schema parity ONLY in the named Docker
 * Supabase LOCAL QA DB. No cloud API/URL, payments, data prints or migrations.
 */
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {validateHost,inspectDockerIdentity} from './garciloga-local-account-convert.mjs';
import {inspectDockerPorts} from './garciloga-local-port-audit.mjs';
import {inspectCheckout} from './garciloga-local-baseline-crosswalk.mjs';

const ROOT=fileURLToPath(new URL('..',import.meta.url));
const CONTAINER='supabase_db_codezero-workspace-sandbox';
const BRANCH='draft/garciloga-local-qa-windows-20261012';
const SOURCE=resolve(ROOT,'supabase/local_qa_drafts/060_profile_parity_additive.sql');

export const EXPECTED_COLUMNS=Object.freeze({
 avatar_version:'uuid', billing_status:'text',
 learning_position_key:'text', stripe_cancel_at_period_end:'boolean'
});

export function classifyColumns(raw){
 let parsed;try{parsed=JSON.parse(raw);}catch{throw Error('INVALID_LOCAL_PROFILE_CATALOG');}
 if(!Array.isArray(parsed)||parsed.length!==4)throw Error('INVALID_LOCAL_PROFILE_CATALOG');
 const fields=new Map(parsed);
 if(fields.size!==4||Object.keys(EXPECTED_COLUMNS).some(k=>!fields.has(k)))
   throw Error('INVALID_LOCAL_PROFILE_CATALOG');
 const missing=Object.keys(EXPECTED_COLUMNS).filter(k=>fields.get(k)===null);
 if(missing.length===4)return 'LOCAL_PROFILE_PARITY_MISSING_4';
 if(missing.length===0&&Object.entries(EXPECTED_COLUMNS).every(([k,v])=>fields.get(k)===v))
   return 'LOCAL_PROFILE_PARITY_ALREADY_PRESENT';
 throw Error('LOCAL_PROFILE_PARITY_SCHEMA_DRIFT');
}

function run(exe,args,input){
 const r=spawnSync(exe,args,{cwd:ROOT,encoding:'utf8',input,
  windowsHide:true,timeout:60000,maxBuffer:2_000_000,
  stdio:['pipe','pipe','pipe']});
 if(r.error||r.status!==0)throw Error('LOCAL_COMMAND_FAILED');
 return (r.stdout??'').trim();
}
function sql(query){
 return run('docker',['exec',CONTAINER,'psql','-X','-A','-t','-v','ON_ERROR_STOP=1',
  '-U','postgres','-d','postgres','-c',query]);
}
function preflight(){
 if(!validateHost(process.env))throw Error('CLOUD_ENV_PRESENT');
 if(run('git',['branch','--show-current'])!==BRANCH)throw Error('WRONG_GIT_BRANCH');
 if(run('git',['status','--porcelain']))throw Error('WORKTREE_NOT_CLEAN');
 const checkout=inspectCheckout(ROOT);
 if(!checkout.migrations_disabled||!checkout.ready_for_manual_reconciliation)
   throw Error('MIGRATIONS_NOT_DISABLED');
 if(!inspectDockerPorts().safe_local_bindings)throw Error('UNSAFE_LOCAL_PORTS');
 if(!inspectDockerIdentity(run('docker',['inspect','--format','{{.Name}}|{{.State.Status}}',CONTAINER])))
   throw Error('WRONG_DOCKER_CONTAINER');
 const presence=sql("SELECT (EXISTS(SELECT 1 FROM auth.users)"+
   " AND EXISTS(SELECT 1 FROM public.profiles)"+
   " AND EXISTS(SELECT 1 FROM public.usage_monthly)"+
   " AND (SELECT relrowsecurity FROM pg_catalog.pg_class"+
   "  WHERE oid='public.profiles'::regclass))::text");
 if(presence!=='t'&&presence!=='true')throw Error('LOCAL_PROFILE_DATA_UNAVAILABLE');
 const q="SELECT json_agg(json_build_array(v.n,"+
   " (SELECT format_type(a.atttypid,a.atttypmod) FROM pg_catalog.pg_attribute a"+
   " WHERE a.attrelid='public.profiles'::regclass AND a.attname=v.n"+
   " AND a.attnum>0 AND NOT a.attisdropped)))"+
   " FROM (VALUES ('avatar_version'),('billing_status'),"+
   " ('learning_position_key'),('stripe_cancel_at_period_end')) v(n)";
 return classifyColumns(sql(q));
}
function report(code){
 return {kind:'GARCILOGA_LOCAL_PROFILE_PARITY',code,
  local_schema_modified:code==='LOCAL_PROFILE_PARITY_APPLIED',
  personal_values_displayed:false,
  e2e_certified:false,production_approved:false};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const mode=process.argv[2];
 if(process.argv.length!==3||!['--check-local-only','--apply-local-only'].includes(mode)){
  process.stdout.write(JSON.stringify(report('EXPLICIT_LOCAL_FLAG_REQUIRED'))+'\n');
  process.exitCode=2;
 }else{
  try{
   const before=preflight();
   if(mode==='--check-local-only'||before==='LOCAL_PROFILE_PARITY_ALREADY_PRESENT'){
    process.stdout.write(JSON.stringify(report(before),null,2)+'\n');
   }else{
    const script=readFileSync(SOURCE,'utf8');
    if(!script.includes("SET LOCAL garciloga.profile_parity_guard")||
       !script.includes("LOCAL_PROFILE_PARITY_POSTFLIGHT_FAILED")||
       !script.trimEnd().endsWith('COMMIT;'))
       throw Error('LOCAL_SQL_SOURCE_INVALID');
    run('docker',['exec','-i',CONTAINER,'psql','-X','-v','ON_ERROR_STOP=1',
      '-U','postgres','-d','postgres'],script);
    if(preflight()!=='LOCAL_PROFILE_PARITY_ALREADY_PRESENT')
      throw Error('LOCAL_POSTFLIGHT_NOT_VERIFIED');
    process.stdout.write(JSON.stringify(report('LOCAL_PROFILE_PARITY_APPLIED'),null,2)+'\n');
   }
  }catch(e){
   const allowed=new Set(['CLOUD_ENV_PRESENT','WRONG_GIT_BRANCH','WORKTREE_NOT_CLEAN',
    'MIGRATIONS_NOT_DISABLED','UNSAFE_LOCAL_PORTS','WRONG_DOCKER_CONTAINER',
    'LOCAL_PROFILE_DATA_UNAVAILABLE','LOCAL_PROFILE_PARITY_SCHEMA_DRIFT',
    'LOCAL_POSTFLIGHT_NOT_VERIFIED','LOCAL_SQL_SOURCE_INVALID']);
   process.stdout.write(JSON.stringify(report(allowed.has(e?.message)?
      e.message:'LOCAL_PROFILE_PARITY_BLOCKED'),null,2)+'\n');
   process.exitCode=2;
  }
 }
}
