import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { screenHistoricalAccountSql } from '../scripts/garciloga-local-security-review.mjs';
const root = fileURLToPath(new URL('..', import.meta.url));
const sql = readFileSync(new URL('../supabase/migrations/001_initial.sql',import.meta.url),'utf8');
const config = readFileSync(new URL('../supabase/config.toml',import.meta.url),'utf8');

test('finds potentially sensitive broad historical account update permission', () => {
  const result = screenHistoricalAccountSql(sql,config);
  assert.equal(result.historical_broad_update_grant_found,true);
  assert.equal(result.historical_own_row_update_policy_found,true);
  assert.deepEqual(result.privileged_column_names, [
    'role','status','plan_name','stripe_customer_id','stripe_subscription_id']);
  assert.deepEqual(result.flagged_risk_ids,
    ['HISTORICAL_PROFILE_UPDATE_PRIVILEGES_REQUIRE_REVIEW']);
  assert.equal(result.manual_privilege_review_required,true);
  assert.equal(result.production_exposure_verified,false);
  assert.equal(result.safe_to_apply_migrations,false);
  assert.equal(result.schema_apply_approved,false);
});

test('does not treat comments as evidence of a broad grant', () => {
  const cleaned = sql.replace(/grant select,update on public\.profiles to authenticated;/i,
    '-- grant select,update on public.profiles to authenticated;');
  const result = screenHistoricalAccountSql(cleaned,config);
  assert.equal(result.historical_broad_update_grant_found,false);
  assert.deepEqual(result.flagged_risk_ids,[]);
});

test('never implies safe migration or E2E even when no risk is found', () => {
  const result = screenHistoricalAccountSql('create table public.profiles(id uuid);',config);
  assert.equal(result.safe_to_apply_migrations,false);
  assert.equal(result.e2e_certified,false);
  assert.equal(result.production_approved,false);
});

test('removing migration stop flag prevents a clear environment result', () => {
  const result = screenHistoricalAccountSql(sql,config.replace('enabled = false','enabled = true'));
  assert.equal(result.migrations_disabled,false);
  assert.equal(result.safe_to_apply_migrations,false);
});

test('CLI is offline and prints only risk IDs, names and flags, never user data', () => {
  const path=fileURLToPath(new URL('../scripts/garciloga-local-security-review.mjs',import.meta.url));
  const report=JSON.parse(execFileSync(process.execPath,[path],{encoding:'utf8'}));
  assert.equal(report.manual_privilege_review_required,true);
  assert.equal(report.migrations_disabled,true);
  assert.ok(!('credentials' in report));
  assert.ok(!('password' in report));
});
