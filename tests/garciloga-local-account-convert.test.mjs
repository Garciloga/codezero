import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildGuardedSql, validateHost, inspectDockerIdentity } from '../scripts/garciloga-local-account-convert.mjs';

const file=fileURLToPath(new URL('../supabase/local_qa_drafts/010_account_foundation.sql',import.meta.url));
const sql=readFileSync(file,'utf8');

test('explicit one-transaction guarded sandbox SQL and three account gate relations',()=>{
  const wrapped=buildGuardedSql(sql);
  assert.ok(wrapped.startsWith('BEGIN;\nSET LOCAL garciloga.local_qa_explicit'));
  assert.ok(wrapped.endsWith('COMMIT;\n'));
  assert.match(wrapped,/LOCAL_AUTH_USERS_NOT_EMPTY/);
  for(const rel of ['plans','profiles','usage_monthly','progress']){
    assert.match(wrapped,new RegExp('CREATE TABLE public\\.'+rel+'\\s*\\(','i'));
  }
  assert.match(wrapped,/CREATE TRIGGER on_auth_user_created/);
  assert.match(wrapped,/SECURITY DEFINER\s+SET search_path = ''/);
});

test('no client UPDATE on privileged profile fields',()=>{
  assert.match(sql,/GRANT UPDATE \(full_name\) ON public\.profiles TO authenticated;/);
  assert.doesNotMatch(sql,/GRANT (?:ALL|UPDATE)(?:\s|,)\s*ON\s+public\.profiles\s+TO authenticated/i);
  assert.match(sql,/REVOKE ALL ON public\.plans,public\.profiles,public\.usage_monthly,public\.progress FROM PUBLIC,anon,authenticated/);
  assert.match(sql,/GRANT SELECT ON public\.plans,public\.profiles,public\.usage_monthly,public\.progress TO authenticated/);
  assert.match(sql,/account_entitlements\s+WITH \(security_invoker = true\)/);
  for(const column of ['role','status','plan_name','stripe_customer_id','stripe_subscription_id']){
    assert.match(sql,new RegExp('\\b'+column+'\\b'));
  }
});

test('local runner refuses remote and payment shell settings',()=>{
  assert.equal(validateHost({}),true);
  for(const x of ['DATABASE_URL','SUPABASE_PROJECT_REF','SUPABASE_SERVICE_ROLE_KEY','STRIPE_SECRET_KEY','VERCEL_TOKEN']){
    assert.equal(validateHost({[x]:'value'}),false,x);
  }
  assert.equal(inspectDockerIdentity('/supabase_db_codezero-workspace-sandbox|running'),true);
  assert.equal(inspectDockerIdentity('/supabase_db_codezero-workspace-sandbox|exited'),false);
  assert.equal(inspectDockerIdentity('/supabase_db_other|running'),false);
  assert.throws(()=>buildGuardedSql('COMMIT;'),/INVALID/);
});

test('without opt-in the runner cannot alter local DB',()=>{
  const p=fileURLToPath(new URL('../scripts/garciloga-local-account-convert.mjs',import.meta.url));
  assert.throws(()=>execFileSync(process.execPath,[p],{encoding:'utf8'}),(error)=>{
    const status=JSON.parse(error.stdout);
    return error.status===2 && status.code==='EXPLICIT_LOCAL_FLAG_REQUIRED' &&
      status.local_db_changed===false;
  });
});

test('conversion source stays outside automatic Supabase migrations',()=>{
  assert.match(file,/supabase[/\\]local_qa_drafts[/\\]/);
  assert.doesNotMatch(sql,/\b(?:supabase link|db push|drop table|truncate|create extension|stripe checkout)\b/i);
});
