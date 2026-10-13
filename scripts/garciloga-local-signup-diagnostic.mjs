#!/usr/bin/env node
/**
 * Read-only, LOCAL-only Supabase Auth signup diagnostics for Windows QA.
 * Consumes Docker Auth logs in memory; never prints raw logs, request bodies,
 * email addresses, passwords, tokens, database records or exception details.
 * No HTTP requests, SQL, writes, migrations, container changes or cloud access.
 */
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {inspectDockerPorts} from './garciloga-local-port-audit.mjs';

const AUTH_CONTAINER='supabase_auth_codezero-workspace-sandbox';
const BRANCH='draft/garciloga-local-qa-windows-20261012';

const PATTERNS=Object.freeze([
  ['SIGNUP_DISABLED',/(?:signup[s_\s-]*(?:disabled|not allowed)|signups? not allowed|email_provider_disabled)/i],
  ['EMAIL_ADDRESS_REJECTED',/(?:email_address_invalid|invalid email|email.*(?:invalid|not allowed|not permitted|disallowed)|invalid.*(?:email|address)|email.*domain.*(?:invalid|blocked|forbidden))/i],
  ['EMAIL_SEND_FAILED',/(?:error sending (?:email|mail)|failed to send (?:email|mail)|smtp.*(?:error|failed)|mailer.*(?:error|failed))/i],
  ['RATE_LIMITED',/(?:over_email_send_rate_limit|over_request_rate_limit|email_rate_limit_exceeded|too many requests|rate limit exceeded)/i],
  ['ALREADY_REGISTERED',/(?:email_exists|user_already_exists|already registered|duplicate email)/i],
  ['PROFILE_TRIGGER_OR_DATABASE_ERROR',/(?:database error saving new user|error saving new user|failed to create user|sqlstate\s*(?:23503|23505|23514|42501|P0001)|violates .* constraint|permission denied for (?:table|schema|relation)|on_auth_user_created|handle_new_user)/i],
  ['PASSWORD_REJECTED',/(?:weak_password|password.*(?:too short|weak|invalid)|password.*requirements?)/i],
  ['AUTH_INTERNAL_ERROR',/(?:unexpected_failure|internal_server_error|signup.*(?:status|code)[^\n]{0,60}500)/i]
]);

export function classifySignupLogs(raw) {
  if(typeof raw!=='string')throw Error('INVALID_LOG_INPUT');
  // All captured logs are untrusted and may include sensitive request data.
  // Outputs can only contain these fixed enum identifiers, never matched text.
  const classes=new Set();
  for(const [code,re] of PATTERNS)if(re.test(raw))classes.add(code);
  return [...classes].sort();
}

function run(exe,args){
  const p=spawnSync(exe,args,{encoding:'utf8',windowsHide:true,timeout:15000,
    maxBuffer:3_000_000,stdio:['ignore','pipe','pipe']});
  if(p.error || p.status!==0)throw Error('LOCAL_DIAGNOSTIC_COMMAND_FAILED');
  return (p.stdout??'')+(p.stderr??'');
}

export function report(code,classes=[],extras={}){
  return {kind:'GARCILOGA_LOCAL_SIGNUP_DIAGNOSTIC_READ_ONLY',code,
    observed_error_classes:classes,
    ...extras,
    possible_multiple_attempts_in_window:true,
    raw_logs_exposed:false,
    credentials_exposed:false,
    users_created:false,
    database_modified:false,
    e2e_certified:false,
    production_approved:false};
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv.length!==3||process.argv[2]!=='--run'){
    process.stdout.write(JSON.stringify(report('EXPLICIT_READ_ONLY_RUN_REQUIRED'))+'\n');
    process.exitCode=2;
  }else{
    try{
      if(run('git',['branch','--show-current']).trim()!==BRANCH)throw Error('WRONG_GIT_BRANCH');
      const ports=inspectDockerPorts();
      if(!ports.safe_local_bindings)throw Error('UNSAFE_LOCAL_PORTS');
      const container=run('docker',['inspect','--format','{{.Name}}|{{.State.Status}}',AUTH_CONTAINER]).trim();
      if(container!=='/'+AUTH_CONTAINER+'|running')throw Error('WRONG_AUTH_CONTAINER');
      const logs=run('docker',['logs','--since','25m','--tail','500',AUTH_CONTAINER]);
      const classes=classifySignupLogs(logs);
      process.stdout.write(JSON.stringify(report('LOCAL_AUTH_LOGS_CLASSIFIED',classes,{
        recognizable_error_found:classes.length>0,
        next_step:classes.length?'REVIEW_CLASS_AND_CORRELATE_WITH_ATTEMPT':'INSPECT_BROWSER_AUTH_RESPONSE_STATUS_AND_CODE_ONLY'
      }),null,2)+'\n');
    }catch(e){
      const known=new Set(['WRONG_GIT_BRANCH','UNSAFE_LOCAL_PORTS','WRONG_AUTH_CONTAINER']);
      process.stdout.write(JSON.stringify(report(known.has(e?.message)?e.message:'LOCAL_DIAGNOSTIC_UNAVAILABLE'),null,2)+'\n');
      process.exitCode=2;
    }
  }
}
