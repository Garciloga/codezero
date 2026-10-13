#!/usr/bin/env node
/**
 * Read-only static threat screen of a HISTORICAL migration.
 * It never executes SQL, opens a connection, or declares production vulnerable.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const columns = Object.freeze(['role', 'status', 'plan_name', 'stripe_customer_id', 'stripe_subscription_id']);
const riskId = 'HISTORICAL_PROFILE_UPDATE_PRIVILEGES_REQUIRE_REVIEW';

export function screenHistoricalAccountSql(sql, config) {
  if (typeof sql !== 'string' || typeof config !== 'string') throw new Error('INVALID_SOURCE');
  const stripped = sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
  const broadUpdateGrant = /\bgrant\s+select\s*,\s*update\s+on\s+(?:table\s+)?public\.profiles\s+to\s+authenticated\s*;/i.test(stripped);
  const privilegedColumns = columns.filter(col => new RegExp('\\b' + col + '\\s+(?:text|public\\.[a-z_]+)', 'i').test(stripped));
  const ownRowPolicy = /create\s+policy\s+"users update own profile"\s+on\s+public\.profiles\s+for\s+update\s+to\s+authenticated/i.test(stripped);
  const migrationSection = config.split('[db.migrations]')[1]?.split(/^\[/m)[0] ?? '';
  const autoMigrationsOff = /^\s*enabled\s*=\s*false\s*$/m.test(migrationSection);
  const needsReview = broadUpdateGrant && ownRowPolicy && privilegedColumns.length > 0;
  return {
    kind: 'HISTORICAL_SQL_STATIC_SECURITY_SCREEN',
    source: 'supabase/migrations/001_initial.sql',
    privileged_column_names: privilegedColumns,
    historical_broad_update_grant_found: broadUpdateGrant,
    historical_own_row_update_policy_found: ownRowPolicy,
    migrations_disabled: autoMigrationsOff,
    flagged_risk_ids: needsReview ? [riskId] : [],
    manual_privilege_review_required: needsReview,
    // Presence of a historical risk is not proof about the final prod schema.
    production_exposure_verified: false,
    schema_apply_approved: false,
    safe_to_apply_migrations: false,
    e2e_certified: false,
    production_approved: false,
    next_review: 'Compare final effective table/column grants, trigger behavior, RLS and later migrations in disposable local QA before applying any historical schema.'
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) {
    process.stderr.write('USAGE: node scripts/garciloga-local-security-review.mjs\n');
    process.exitCode = 2;
  } else {
    try {
      const root = fileURLToPath(new URL('..', import.meta.url));
      const result = screenHistoricalAccountSql(
        readFileSync(resolve(root, 'supabase/migrations/001_initial.sql'), 'utf8'),
        readFileSync(resolve(root, 'supabase/config.toml'), 'utf8')
      );
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
      if (!result.migrations_disabled) process.exitCode = 2;
    } catch {
      process.stdout.write(JSON.stringify({
        kind: 'HISTORICAL_SQL_STATIC_SECURITY_SCREEN',
        error_codes: ['LOCAL_SOURCE_READ_FAILED'],
        safe_to_apply_migrations: false, production_approved: false
      }) + '\n');
      process.exitCode = 2;
    }
  }
}
