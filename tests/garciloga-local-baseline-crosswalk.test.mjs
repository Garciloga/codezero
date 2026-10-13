import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  contractSources, inspectCheckout, buildCrosswalkReport, SOURCE_BY_GATE
} from '../scripts/garciloga-local-baseline-crosswalk.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const config = `project_id = "codezero-workspace-sandbox"
[db.migrations]
enabled = false
[db.seed]
enabled = false
`;

test('historical sources contain all 15 scoped local-gate definitions', () => {
  const result = inspectCheckout(root);
  assert.equal(result.kind, 'OFFLINE_SOURCE_REFERENCE_ONLY');
  assert.equal(result.checks_total, 15);
  assert.equal(result.checks.length, 15);
  assert.equal(result.source_declarations_found, 15);
  assert.equal(result.source_declarations_missing, 0);
  assert.equal(result.migrations_disabled, true);
  assert.equal(result.ready_for_manual_reconciliation, true);
  assert.equal(result.safe_to_apply_migrations, false);
  assert.equal(result.production_approved, false);
  assert.equal(result.e2e_certified, false);
});

test('gate count, exact source references and kinds cannot drift silently', () => {
  const items = contractSources();
  const expected = {'ACA-01':5, 'ACA-02':3, 'ACC-01':4, 'ACC-05':1, 'SUP-01':2};
  assert.deepEqual(Object.fromEntries(Object.keys(expected).map(g => [
    g, items.filter(x => x.gate===g).length
  ])),expected);
  for(const row of items){
    assert.equal(row.reference, SOURCE_BY_GATE[row.gate]);
    assert.equal(row.kind, row.object.startsWith('auth.users:') ? 'trigger' : 'table');
  }
});

test('missing source and commented-out CREATE TABLE fail closed', () => {
  const fixture = {};
  for(const row of contractSources()){
    const declaration = row.kind === 'trigger'
      ? 'create trigger on_auth_user_created after insert on auth.users execute function public.handle_new_user();'
      : 'create table ' + row.object + ' (id int);';
    fixture[row.reference] = (fixture[row.reference] ?? '') + '\n' + declaration;
  }
  const complete = buildCrosswalkReport(fixture,config);
  assert.equal(complete.source_declarations_found,15);
  assert.equal(complete.ready_for_manual_reconciliation,true);
  const missing = {...fixture,[SOURCE_BY_GATE['ACC-05']]:'-- create table public.api_rate_limits (id int);'};
  const report = buildCrosswalkReport(missing,config);
  assert.equal(report.ready_for_manual_reconciliation,false);
  assert.ok(report.checks.some(x => x.object==='public.api_rate_limits' &&
    x.source_declaration_found===false));
});

test('enabled or unparseable migrations prohibit manual reconciliation', () => {
  const fixture = {};
  for (const row of contractSources()) {
    fixture[row.reference] = (fixture[row.reference] ?? '') +
      (row.kind === 'trigger'
        ? '\ncreate trigger on_auth_user_created after insert on auth.users execute function public.handle_new_user();'
        : '\ncreate table ' + row.object + ' (id integer);');
  }
  assert.equal(buildCrosswalkReport(fixture,config.replace('enabled = false','enabled = true'))
    .ready_for_manual_reconciliation,false);
  assert.equal(buildCrosswalkReport(fixture,'').ready_for_manual_reconciliation,false);
  assert.equal(buildCrosswalkReport(fixture,config + '[db.migrations]\nenabled = true')
    .safe_to_apply_migrations,false);
});

test('CLI only reports references and cannot execute database changes', () => {
  const path = fileURLToPath(new URL('../scripts/garciloga-local-baseline-crosswalk.mjs',import.meta.url));
  const stdout = execFileSync(process.execPath,[path],{encoding:'utf8'});
  const report=JSON.parse(stdout);
  assert.equal(report.checks_total,15);
  assert.equal(report.safe_to_apply_migrations,false);
  assert.ok(report.warnings.includes('HISTORICAL_MIGRATIONS_NOT_VALIDATED_AS_ORDERED_LOCAL_BASELINE'));
  assert.doesNotMatch(stdout, /(?:sb_secret_|password=|authorization:|http:\/\/\S+\.supabase\.co)/i);
});
