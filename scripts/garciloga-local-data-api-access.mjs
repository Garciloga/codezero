#!/usr/bin/env node
/**
 * Garciloga LOCAL QA — PostgreSQL Data API access inventory.
 * Generates only READ-ONLY catalog SQL. No DB connection or migration.
 * Checks effective privileges, not provenance of explicit GRANT statements.
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LOCAL_DB_REQUIREMENTS } from './garciloga-local-db-readiness.mjs';

export const CHECKED_API_ROLES = Object.freeze(['anon', 'authenticated', 'service_role']);
const IDENTIFIER = /^[a-z_][a-z0-9_]*$/;
const GATE = /^[A-Z]{3}-[0-9]{2}$/;

export function publicTablesFromRequirements(requirements = LOCAL_DB_REQUIREMENTS) {
  if (!Array.isArray(requirements) || requirements.length === 0) throw Error('EMPTY_API_CONTRACT');
  const seen = new Set(), entries = [];
  for (const entry of requirements) {
    if (!Array.isArray(entry) || entry.length < 3) throw Error('INVALID_API_CONTRACT');
    const [gate, schema, name] = entry;
    if (!GATE.test(gate) || !IDENTIFIER.test(schema) || !IDENTIFIER.test(name)) {
      throw Error('INVALID_API_CONTRACT');
    }
    if (schema !== 'public') continue; // Only public is included in Data API scope here.
    const key = schema + '.' + name;
    if (seen.has(key)) throw Error('DUPLICATE_API_RESOURCE');
    seen.add(key);
    entries.push({ gate, schema, name });
  }
  if (!entries.length) throw Error('NO_PUBLIC_API_RESOURCES');
  return entries;
}

export function buildLocalDataApiAccessSql(requirements = LOCAL_DB_REQUIREMENTS) {
  const entries = publicTablesFromRequirements(requirements);
  const rows = entries.map(({gate, schema, name}) =>
    "    ('" + gate + "', '" + schema + "', '" + name + "')").join(',\n');
  const roles = CHECKED_API_ROLES.map(role => "    ('" + role + "')").join(',\n');
  return [
    '-- Garciloga · READ ONLY · verify Studio origin is 127.0.0.1:54323.',
    '-- No hosted Supabase, SQL migrations, customer rows, or grant changes.',
    '-- After 2026-10-30 new public tables need intentional Data API grants.',
    '-- Effective access is not evidence of EXPLICIT grants or RLS correctness.',
    '-- Treat every row as NEEDS_REVIEW, never as deployment certification.',
    'with required(gate, schema_name, table_name) as (',
    '  values',
    rows,
    '), roles(role_name) as (',
    '  values',
    roles,
    '), observed as (',
    '  select req.*, roles.role_name, r.oid as role_oid, c.oid as table_oid,',
    '    coalesce(c.relrowsecurity, false) as rls_enabled',
    '  from required req cross join roles',
    '  left join pg_catalog.pg_roles r on r.rolname = roles.role_name',
    '  left join pg_catalog.pg_namespace n on n.nspname = req.schema_name',
    '  left join pg_catalog.pg_class c on c.relnamespace = n.oid',
    "    and c.relname = req.table_name and c.relkind in ('r','p')",
    '), rights as (',
    '  select *,',
    '    case when role_oid is null or table_oid is null then null',
    "      else pg_catalog.has_table_privilege(role_oid, table_oid, 'SELECT') end as can_select,",
    '    case when role_oid is null or table_oid is null then null',
    "      else pg_catalog.has_table_privilege(role_oid, table_oid, 'INSERT') end as can_insert,",
    '    case when role_oid is null or table_oid is null then null',
    "      else pg_catalog.has_table_privilege(role_oid, table_oid, 'UPDATE') end as can_update,",
    '    case when role_oid is null or table_oid is null then null',
    "      else pg_catalog.has_table_privilege(role_oid, table_oid, 'DELETE') end as can_delete",
    '  from observed',
    ')',
    'select gate, schema_name || \'.\" || table_name as resource, role_name,',
    '  role_oid is not null as role_exists, table_oid is not null as table_exists,',
    '  rls_enabled, can_select, can_insert, can_update, can_delete,',
    "  case when role_oid is null then 'MISSING_LOCAL_ROLE'",
    "       when table_oid is null then 'MISSING_LOCAL_TABLE'",
    "       when not rls_enabled then 'RLS_DISABLED_REVIEW'",
    "       else 'EFFECTIVE_ACCESS_NEEDS_REVIEW' end as diagnostic,",
    '  false as explicit_grant_verified, false as e2e_certified,',
    '  false as production_approved',
    'from rights order by gate, resource, role_name;'
  ].join('\n') + '\n';
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  if (process.argv.length !== 2) {
    process.stderr.write('USAGE: node scripts/garciloga-local-data-api-access.mjs\n');
    process.exitCode = 2;
  } else {
    process.stdout.write(buildLocalDataApiAccessSql());
  }
}
