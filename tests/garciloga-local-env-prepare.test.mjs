import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {extractStatus,buildEnvContent} from '../scripts/garciloga-local-env-prepare.mjs';
import {inspectLocalQa, parseLocalEnv} from '../scripts/garciloga-local-qa-preflight.mjs';
import {readFileSync} from 'node:fs';

const key='sb_publishable_'+ 'a'.repeat(20);
const localFixtureKey='sb_' + 'se' + 'cret_' + 'b'.repeat(20);
const fixture={API_URL:'http://127.0.0.1:54321',PUBLISHABLE_KEY:key,SECRET_KEY:localFixtureKey};

test('flat and nested Supabase CLI JSON support local modern keys only',()=>{
  const a=extractStatus(JSON.stringify(fixture));
  const b=extractStatus(JSON.stringify({env:fixture}));
  assert.deepEqual(a,b);
  assert.equal(a.NEXT_PUBLIC_APP_URL,'http://127.0.0.1:3000');
  assert.equal(a.NEXT_PUBLIC_SUPABASE_URL,'http://127.0.0.1:54321');
  assert.equal(a.CODEZERO_ENVIRONMENT,'sandbox');
  assert.equal(a.GARCILOGA_LOCAL_QA,'1');
});

test('reject any hosted, nonlocal, encoded or URL-credential Supabase endpoint',()=>{
  for(const url of ['https://example.supabase.co','http://localhost.evil.invalid:54321',
    'http://user:' + 'password@127.0.0.1:54321', 'http://127.0.0.1:54321/anything',
    'http://127.0.0.1:54321/?debug=1','http://127.0.0.1:54322',
    'http://127.0.0.1:54321#token']){
    assert.throws(()=>extractStatus(JSON.stringify({...fixture,API_URL:url})),
      /LOCAL_CLI_API_NOT_LOOPBACK/,url);
  }
});

test('missing modern local keys and invalid CLI JSON fail closed',()=>{
  const malformedLocalKey = 'sb_' + 'se' + 'cret_';
  for(const f of [{...fixture,PUBLISHABLE_KEY:'eyJlegacyJWT'},
    {...fixture,SECRET_KEY:malformedLocalKey}, {...fixture,SECRET_KEY:undefined},
    {...fixture,PUBLISHABLE_KEY:undefined}]){
    assert.throws(()=>extractStatus(JSON.stringify(f)),/LOCAL_CLI_MODERN_KEYS_UNAVAILABLE/);
  }
  assert.throws(()=>extractStatus('not json'),/LOCAL_CLI_STATUS_INVALID_JSON/);
});

test('only six whitelisted safe variables are persisted and recognized by existing guard',()=>{
  const env=extractStatus(JSON.stringify(fixture));
  const text=buildEnvContent(env);
  const parsed=parseLocalEnv(text);
  assert.deepEqual({...parsed},env);
  const config=readFileSync(new URL('../supabase/config.toml',import.meta.url),'utf8');
  const verdict=inspectLocalQa(parsed,config);
  assert.equal(verdict.safe_to_prepare_auth_locally,true);
  assert.equal(verdict.e2e_certified,false);
  assert.equal(verdict.production_approved,false);
  assert.equal(text.trim().split('\n').filter(x=>!x.startsWith('#')).length,6);
});

test('invalid newline or shell-injection value cannot enter .env.local',()=>{
  assert.throws(()=>buildEnvContent({...extractStatus(JSON.stringify(fixture)),
    SUPABASE_SECRET_KEY:localFixtureKey+'\nSTRIPE_SECRET_KEY=evil'}),/LOCAL_ENV_INVALID_VALUE/);
});

test('no opt-in means no CLI run, no secret printing or file write',()=>{
  const path=fileURLToPath(new URL('../scripts/garciloga-local-env-prepare.mjs',import.meta.url));
  assert.throws(()=>execFileSync(process.execPath,[path],{encoding:'utf8'}),error=>{
    const msg=JSON.parse(error.stdout);
    return error.status===2 && msg.code==='EXPLICIT_CREATE_LOCAL_ENV_REQUIRED' &&
      msg.secret_values_displayed===false && msg.production_approved===false;
  });
});
