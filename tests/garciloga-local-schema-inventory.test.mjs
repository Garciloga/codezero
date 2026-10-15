import test from 'node:test';
import assert from 'node:assert/strict';
import { declaredTables, inventoryFromSources, readLocalSources } from '../scripts/garciloga-local-schema-inventory.mjs';

test('ignores SQL comments and the auth schema', () => {
  const sql = [
    '-- create table public.fictitious(id uuid);',
    '/* create table public.hidden(id uuid); */',
    'create table public.profiles(id uuid);',
    'CREATE TABLE IF NOT EXISTS "public"."plans"(id uuid);',
    'create table auth.users(id uuid);',
    'create table auth.profiles(id uuid);',
    'create table lesson_progress(id uuid);'
  ].join('\n');
  assert.deepEqual(declaredTables(sql), ['lesson_progress', 'plans', 'profiles']);
});
test('partial MVP never unlocks QA gates', () => {
  const report = inventoryFromSources([{ path: '001_initial.sql', sql: [
    'create table public.profiles(id uuid);',
    'create table public.plans(id uuid);',
    'create table public.usage_monthly(id uuid);',
    'create table public.progress(id uuid);'
  ].join(' ') }]);
  assert.equal(report.minimum_indicators.accounts.not_observed.length, 0);
  assert.ok(report.minimum_indicators.academy.not_observed.includes('lessons'));
  assert.ok(report.minimum_indicators.organizations.not_observed.includes('organization_memberships'));
  assert.ok(report.minimum_indicators.support.not_observed.includes('support_tickets'));
  assert.equal(report.safe_to_apply_migrations, false);
  assert.equal(report.local_e2e_certified, false);
  assert.equal(report.production_approved, false);
});
test('merges duplicate declarations without counting duplicate tables', () => {
  const report = inventoryFromSources([
    { path: 'a.sql', sql: 'create table public.profiles(id uuid);' },
    { path: 'b.sql', sql: 'create table if not exists public.profiles(id uuid); create table public.lessons(id uuid);' }
  ]);
  assert.deepEqual(report.observed_public_table_names, ['lessons', 'profiles']);
  assert.deepEqual(report.table_source_paths.profiles, ['a.sql', 'b.sql']);
});
test('repository inventory is read-only and cannot certify production', () => {
  const report = inventoryFromSources(readLocalSources(process.cwd()));
  assert.equal(report.inventory_kind, 'STATIC_SQL_DECLARATIONS_ONLY');
  assert.equal(report.safe_to_apply_migrations, false);
  assert.equal(report.local_e2e_certified, false);
  assert.equal(report.production_approved, false);
  assert.ok(report.scanned_files.every(path => path.endsWith('.sql')));
});

test('IF NOT EXISTS on private schemas never becomes a fictitious public if table', () => {
  assert.deepEqual(declaredTables('create table if not exists codezero_private.learning_resets(id uuid); create table if not exists auth.users(id uuid);'), []);
});
