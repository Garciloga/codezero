#!/usr/bin/env node
/**
 * Garciloga Windows QA baseline crosswalk. Offline, read-only, no SQL execution.
 * Historical migration references are NOT a safe ordered restore plan.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCAL_DB_REQUIREMENTS } from './garciloga-local-db-readiness.mjs';

export const SOURCE_BY_GATE = Object.freeze({
  'ACC-01': 'supabase/migrations/001_initial.sql',
  'ACC-05': 'supabase/migrations/034_add_api_rate_limits.sql',
  'ACA-01': 'supabase/migrations/002_learning_schema.sql',
  'ACA-02': 'supabase/migrations/20261007170319_production_workspace_activation.sql',
  'SUP-01': 'supabase/migrations/040_add_support_system_s1.sql'
});

export function contractSources() {
  return [
    ...LOCAL_DB_REQUIREMENTS.map(([gate, schema, relation]) => ({
      gate, object: schema + '.' + relation, kind: 'table',
      reference: SOURCE_BY_GATE[gate]
    })),
    {gate: 'ACC-01', object: 'auth.users:on_auth_user_created', kind: 'trigger',
      reference: SOURCE_BY_GATE['ACC-01']}
  ];
}

function sourceDefines(sql, item) {
  if (typeof sql !== 'string') return false;
  const clean = sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
  if (item.kind === 'trigger') {
    return /\bcreate\s+trigger\s+"?on_auth_user_created"?(?![a-z0-9_])/i.test(clean);
  }
  const [schema, table] = item.object.split('.');
  if (!/^[a-z_]+$/.test(schema) || !/^[a-z_]+$/.test(table)) return false;
  const q = x => '(?:"' + x + '"|' + x + ')';
  const re = new RegExp('\\bcreate\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?' +
    q(schema) + '\\s*\\.\\s*' + q(table) + '(?![a-z0-9_])', 'i');
  return re.test(clean);
}

function migrationsDisabled(config) {
  if (typeof config !== 'string') return false;
  const body = config.split('[db.migrations]')[1]?.split(/^\[/m)[0];
  const directives = body?.split(/\r?\n/).map(x => x.trim())
    .filter(x => /^enabled\s*=/.test(x)) ?? [];
  return directives.length === 1 && /^enabled\s*=\s*false$/.test(directives[0]);
}

export function buildCrosswalkReport(sources, config) {
  const items = contractSources();
  const checks = items.map(item => ({
    gate: item.gate,
    object: item.object,
    reference: item.reference,
    source_declaration_found: sourceDefines(sources[item.reference], item),
    application_verified: false
  }));
  const allFound = checks.length === 15 && checks.every(x => x.source_declaration_found);
  return {
    kind: 'OFFLINE_SOURCE_REFERENCE_ONLY',
    checks_total: checks.length,
    source_declarations_found: checks.filter(x=>x.source_declaration_found).length,
    source_declarations_missing: checks.filter(x=>!x.source_declaration_found).length,
    migrations_disabled: migrationsDisabled(config),
    ready_for_manual_reconciliation: allFound && migrationsDisabled(config),
    safe_to_apply_migrations: false,
    e2e_certified: false,
    production_approved: false,
    warnings: [
      'DECLARATION_IS_NOT_AN_APPLIED_DATABASE_OBJECT',
      'HISTORICAL_MIGRATIONS_NOT_VALIDATED_AS_ORDERED_LOCAL_BASELINE',
      'NO_SYNTHETIC_FIXTURES_OR_RLS_E2E_VALIDATED'
    ],
    checks
  };
}

export function inspectCheckout(root) {
  const sources = {};
  for (const path of new Set(Object.values(SOURCE_BY_GATE))) {
    sources[path] = readFileSync(resolve(root, path), 'utf8');
  }
  return buildCrosswalkReport(sources, readFileSync(resolve(root,'supabase/config.toml'), 'utf8'));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) {
    process.stdout.write(JSON.stringify({ kind: 'OFFLINE_SOURCE_REFERENCE_ONLY',
      error_codes:['UNEXPECTED_CLI_ARGUMENT'], safe_to_apply_migrations:false })+'\n');
    process.exitCode=2;
  } else {
    try {
      const root = fileURLToPath(new URL('..', import.meta.url));
      const report = inspectCheckout(root);
      process.stdout.write(JSON.stringify(report,null,2)+'\n');
      if (!report.ready_for_manual_reconciliation) process.exitCode=2;
    } catch {
      process.stdout.write(JSON.stringify({kind:'OFFLINE_SOURCE_REFERENCE_ONLY',
        error_codes:['LOCAL_SOURCE_READ_FAILED'],
        safe_to_apply_migrations:false,e2e_certified:false,production_approved:false})+'\n');
      process.exitCode=2;
    }
  }
}
