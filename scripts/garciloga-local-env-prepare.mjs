#!/usr/bin/env node
/**
 * Create .env.local from the already-running Supabase LOCAL stack.
 * Explicit opt-in, no overwrites, no cloud endpoints, no secrets printed.
 * Never logs the output of "supabase status --output json".
 */
import { openSync, writeSync, closeSync, unlinkSync, existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { inspectDockerPorts } from './garciloga-local-port-audit.mjs';
import { inspectLocalQa, hasUnsafeShellOverride } from './garciloga-local-qa-preflight.mjs';

const ROOT=fileURLToPath(new URL('..',import.meta.url));
const FILE=resolve(ROOT,'.env.local');
const CONFIG=resolve(ROOT,'supabase/config.toml');
const EXPECTED_API='http://127.0.0.1:54321';
const EXPECTED_APP='http://127.0.0.1:3000';
const BRANCH='draft/garciloga-local-qa-windows-20261012';

function urlIsLocal(value) {
  if(typeof value!=='string')return false;
  try {
    const u=new URL(value);
    return u.protocol==='http:' && ['127.0.0.1','localhost'].includes(u.hostname) &&
      u.port==='54321' && u.pathname==='/' && !u.search && !u.hash &&
      !u.username && !u.password && !value.includes('\\');
  }catch{return false;}
}

export function extractStatus(raw) {
  let parsed;
  try{parsed=JSON.parse(raw);}catch{throw Error('LOCAL_CLI_STATUS_INVALID_JSON');}
  if(!parsed || typeof parsed!=='object' || Array.isArray(parsed))
    throw Error('LOCAL_CLI_STATUS_INVALID_JSON');
  const env=parsed.env && typeof parsed.env==='object' && !Array.isArray(parsed.env)
    ? parsed.env : parsed;
  const api=env.API_URL ?? parsed.API_URL;
  if(!urlIsLocal(api))throw Error('LOCAL_CLI_API_NOT_LOOPBACK');
  const publishable=env.PUBLISHABLE_KEY ?? parsed.PUBLISHABLE_KEY;
  const secret=env.SECRET_KEY ?? parsed.SECRET_KEY;
  if(typeof publishable!=='string' || !/^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(publishable) ||
     typeof secret!=='string' || !new RegExp('^sb_' + 'secret_' + '[A-Za-z0-9_-]{10,})
    throw Error('LOCAL_CLI_MODERN_KEYS_UNAVAILABLE');
  return {
    GARCILOGA_LOCAL_QA:'1',
    CODEZERO_ENVIRONMENT:'sandbox',
    NEXT_PUBLIC_SUPABASE_URL:EXPECTED_API,
    NEXT_PUBLIC_APP_URL:EXPECTED_APP,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:publishable,
    SUPABASE_SECRET_KEY:secret
  };
}

export function buildEnvContent(env) {
  const fields=['GARCILOGA_LOCAL_QA','CODEZERO_ENVIRONMENT','NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_APP_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY'];
  if(fields.some(f=>typeof env?.[f]!=='string' ||
     !/^[A-Za-z0-9_:/.\-]+$/.test(env[f])))throw Error('LOCAL_ENV_INVALID_VALUE');
  return '# LOCAL WINDOWS QA ONLY; no hosted Supabase or payment credentials.\n' +
    fields.map(f=>f+'='+env[f]).join('\n')+'\n';
}

function call(exe,args) {
  const r=spawnSync(exe,args,{cwd:ROOT,encoding:'utf8',windowsHide:true,
    timeout:30000,maxBuffer:1000000});
  if(r.error || r.status!==0)throw Error('LOCAL_CLI_COMMAND_FAILED');
  return (r.stdout??'').trim();
}

function preflight() {
  if(existsSync(FILE))throw Error('LOCAL_ENV_ALREADY_EXISTS');
  if(call('git',['branch','--show-current'])!==BRANCH)throw Error('WRONG_GIT_BRANCH');
  if(call('git',['status','--porcelain']))throw Error('WORKTREE_NOT_CLEAN');
  const ports=inspectDockerPorts();
  if(!ports.safe_local_bindings)throw Error('UNSAFE_LOCAL_PORTS');
  const config=readFileSync(CONFIG,'utf8');
  // No APIs/keys are needed to check the TOML and stack identity.
  if(!/^project_id\s*=\s*"codezero-workspace-sandbox"/m.test(config) ||
     !/\[db\.migrations\]\s*[\s\S]*?enabled\s*=\s*false/.test(config))
    throw Error('LOCAL_PROJECT_CONFIG_INVALID');
  const env=extractStatus(call('supabase',['status','--output','json']));
  if(hasUnsafeShellOverride(process.env,env))throw Error('SHELL_ENV_OVERRIDE');
  if(!inspectLocalQa(env,config).safe_to_prepare_auth_locally)throw Error('LOCAL_AUTH_PREFLIGHT_FAILED');
  return env;
}

function report(code) {
  return {kind:'GARCILOGA_LOCAL_ENV_PREPARE',code,
    secret_values_displayed:false,production_approved:false,e2e_certified:false};
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  if(process.argv.length!==3 || process.argv[2]!=='--create-local-env'){
    process.stdout.write(JSON.stringify(report('EXPLICIT_CREATE_LOCAL_ENV_REQUIRED'))+'\n');
    process.exitCode=2;
  }else{
    let fd;
    let created=false;
    try{
      const env=preflight();
      const content=buildEnvContent(env);
      fd=openSync(FILE,'wx',0o600);
      created=true;
      writeSync(fd,content);
      closeSync(fd);fd=undefined;
      process.stdout.write(JSON.stringify(report('LOCAL_ENV_CREATED'))+'\n');
    }catch(err){
      if(fd!==undefined){try{closeSync(fd);}catch{}}
      if(created){try{unlinkSync(FILE);}catch{}}
      const allowed=new Set([
       'LOCAL_ENV_ALREADY_EXISTS','WRONG_GIT_BRANCH','WORKTREE_NOT_CLEAN',
       'UNSAFE_LOCAL_PORTS','LOCAL_PROJECT_CONFIG_INVALID','LOCAL_CLI_COMMAND_FAILED',
       'LOCAL_CLI_STATUS_INVALID_JSON','LOCAL_CLI_API_NOT_LOOPBACK',
       'LOCAL_CLI_MODERN_KEYS_UNAVAILABLE','SHELL_ENV_OVERRIDE',
       'LOCAL_AUTH_PREFLIGHT_FAILED','LOCAL_ENV_INVALID_VALUE'
      ]);
      const code=allowed.has(err?.message)?err.message:'LOCAL_ENV_PREPARATION_BLOCKED';
      process.stdout.write(JSON.stringify(report(code))+'\n');
      process.exitCode=2;
    }
  }
}
).test(secret))
    throw Error('LOCAL_CLI_MODERN_KEYS_UNAVAILABLE');
  return {
    GARCILOGA_LOCAL_QA:'1',
    CODEZERO_ENVIRONMENT:'sandbox',
    NEXT_PUBLIC_SUPABASE_URL:EXPECTED_API,
    NEXT_PUBLIC_APP_URL:EXPECTED_APP,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:publishable,
    SUPABASE_SECRET_KEY:secret
  };
}

export function buildEnvContent(env) {
  const fields=['GARCILOGA_LOCAL_QA','CODEZERO_ENVIRONMENT','NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_APP_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY'];
  if(fields.some(f=>typeof env?.[f]!=='string' ||
     !/^[A-Za-z0-9_:/.\-]+$/.test(env[f])))throw Error('LOCAL_ENV_INVALID_VALUE');
  return '# LOCAL WINDOWS QA ONLY; no hosted Supabase or payment credentials.\n' +
    fields.map(f=>f+'='+env[f]).join('\n')+'\n';
}

function call(exe,args) {
  const r=spawnSync(exe,args,{cwd:ROOT,encoding:'utf8',windowsHide:true,
    timeout:30000,maxBuffer:1000000});
  if(r.error || r.status!==0)throw Error('LOCAL_CLI_COMMAND_FAILED');
  return (r.stdout??'').trim();
}

function preflight() {
  if(existsSync(FILE))throw Error('LOCAL_ENV_ALREADY_EXISTS');
  if(call('git',['branch','--show-current'])!==BRANCH)throw Error('WRONG_GIT_BRANCH');
  if(call('git',['status','--porcelain']))throw Error('WORKTREE_NOT_CLEAN');
  const ports=inspectDockerPorts();
  if(!ports.safe_local_bindings)throw Error('UNSAFE_LOCAL_PORTS');
  const config=readFileSync(CONFIG,'utf8');
  // No APIs/keys are needed to check the TOML and stack identity.
  if(!/^project_id\s*=\s*"codezero-workspace-sandbox"/m.test(config) ||
     !/\[db\.migrations\]\s*[\s\S]*?enabled\s*=\s*false/.test(config))
    throw Error('LOCAL_PROJECT_CONFIG_INVALID');
  const env=extractStatus(call('supabase',['status','--output','json']));
  if(hasUnsafeShellOverride(process.env,env))throw Error('SHELL_ENV_OVERRIDE');
  if(!inspectLocalQa(env,config).safe_to_prepare_auth_locally)throw Error('LOCAL_AUTH_PREFLIGHT_FAILED');
  return env;
}

function report(code) {
  return {kind:'GARCILOGA_LOCAL_ENV_PREPARE',code,
    secret_values_displayed:false,production_approved:false,e2e_certified:false};
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  if(process.argv.length!==3 || process.argv[2]!=='--create-local-env'){
    process.stdout.write(JSON.stringify(report('EXPLICIT_CREATE_LOCAL_ENV_REQUIRED'))+'\n');
    process.exitCode=2;
  }else{
    let fd;
    let created=false;
    try{
      const env=preflight();
      const content=buildEnvContent(env);
      fd=openSync(FILE,'wx',0o600);
      created=true;
      writeSync(fd,content);
      closeSync(fd);fd=undefined;
      process.stdout.write(JSON.stringify(report('LOCAL_ENV_CREATED'))+'\n');
    }catch(err){
      if(fd!==undefined){try{closeSync(fd);}catch{}}
      if(created){try{unlinkSync(FILE);}catch{}}
      const allowed=new Set([
       'LOCAL_ENV_ALREADY_EXISTS','WRONG_GIT_BRANCH','WORKTREE_NOT_CLEAN',
       'UNSAFE_LOCAL_PORTS','LOCAL_PROJECT_CONFIG_INVALID','LOCAL_CLI_COMMAND_FAILED',
       'LOCAL_CLI_STATUS_INVALID_JSON','LOCAL_CLI_API_NOT_LOOPBACK',
       'LOCAL_CLI_MODERN_KEYS_UNAVAILABLE','SHELL_ENV_OVERRIDE',
       'LOCAL_AUTH_PREFLIGHT_FAILED','LOCAL_ENV_INVALID_VALUE'
      ]);
      const code=allowed.has(err?.message)?err.message:'LOCAL_ENV_PREPARATION_BLOCKED';
      process.stdout.write(JSON.stringify(report(code))+'\n');
      process.exitCode=2;
    }
  }
}
