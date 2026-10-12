#!/usr/bin/env node
/**
 * Offline generator of read-only catalog checks for the isolated Supabase QA stack.
 * Prints SQL; never creates a DB connection, changes settings, or executes SQL.
 */
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

// These indicators deliberately DO NOT certify policies, role isolation, E2E or deployment.
export const LOCAL_DB_REQUIREMENTS = Object.freeze([
  ['ACC-01', 'public', 'profiles', true, true],
  ['ACC-01', 'public', 'usage_monthly', true, true],
  ['ACC-01', 'public', 'plans', true, true],
  ['ACC-05', 'public', 'api_rate_limits', true, false],
  ['ACA-01', 'public', 'levels', true, true],
  ['ACA-01', 'public', 'lessons', true, true],
  ['ACA-01', 'public', 'lesson_progress', true, true],
  ['ACA-01', 'public', 'exam_attempts', true, true],
  ['ACA-01', 'public', 'project_submissions', true, true],
  ['ACA-02', 'public', 'organizations', true, true],
  ['ACA-02', 'public', 'organization_memberships', true, true],
  ['ACA-02', 'codezero_private', 'organization_access', true, false],
  ['SUP-01', 'public', 'support_tickets', true, true],
  ['SUP-01', 'public', 'support_ticket_messages', true, true],
]);

function quote(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(value)) throw new Error('UNSAFE_DIAGNOSTIC_IDENTIFIER');
  return `'${value.replaceAll("'", "''")}'`;
}

export function buildLocalDbReadinessSql(requirements = LOCAL_DB_REQUIREMENTS) {
  if (!Array.isArray(requirements) || !requirements.length) throw new Error('EMPTY_LOCAL_DB_CONTRACT');
  const unique = new Set();
  const rows = requirements.map(([gate, schema, relation, rls, policy]) => {
    const key = `${gate}:${schema}.${relation}`;
    if (unique.has(key)) throw new Error('DUPLICATE_LOCAL_DB_CHECK');
    unique.add(key);
    if (typeof rls !== 'boolean' || typeof policy !== 'boolean') throw new Error('INVALID_LOCAL_DB_CHECK');
    return `    (${quote(gate)}, ${quote(schema)}, ${quote(relation)}, ${rls}, ${policy})`;
  }).join(',\n');
  return `-- Garciloga QA: catalog inspection ONLY. Never run against hosted/cloud DB.\n` +
`-- Run manually in LOCAL Supabase Studio (127.0.0.1:54323) after verifying your environment.\n` +
`-- No account rows, credentials, email addresses or tenant data are selected.\n` +
`-- PRESENT_NEEDS_E2E is NOT approval: test real RLS and app flows before launch.\n` +
`with required(gate, schema_name, table_name, require_rls, require_policy) as (\n` +
`  values\n${rows}\n` +
`), inspected as (\n` +
`  select r.*, c.oid as relation_oid, c.relrowsecurity as rls_enabled,\n` +
`         (select count(*) from pg_catalog.pg_policies p\n` +
`           where p.schemaname = r.schema_name and p.tablename = r.table_name) as policy_count\n` +
`  from required r\n` +
`  left join pg_catalog.pg_namespace n on n.nspname = r.schema_name\n` +
`  left join pg_catalog.pg_class c on c.relnamespace = n.oid\n` +
`    and c.relname = r.table_name and c.relkind in ('r','p')\n` +
`), checks as (\n` +
`  select gate, schema_name || '.' || table_name as resource,\n` +
`         relation_oid is not null as exists_in_local_db,\n` +
`         coalesce(rls_enabled, false) as rls_enabled, policy_count,\n` +
`         case when relation_oid is null then 'MISSING_TABLE'\n` +
`              when require_rls and not coalesce(rls_enabled,false) then 'MISSING_RLS'\n` +
`              when require_policy and policy_count = 0 then 'NO_POLICY_FOUND'\n` +
`              else 'PRESENT_NEEDS_E2E' end as diagnostic\n` +
`  from inspected\n` +
`  union all\n` +
`  select 'ACC-01', 'auth.users:on_auth_user_created',\n` +
`         exists(select 1 from pg_catalog.pg_trigger t\n` +
`                join pg_catalog.pg_class c on c.oid=t.tgrelid\n` +
`                join pg_catalog.pg_namespace n on n.oid=c.relnamespace\n` +
`                where n.nspname='auth' and c.relname='users'\n` +
`                  and t.tgname='on_auth_user_created' and not t.tgisinternal),\n` +
`         null::boolean, null::bigint,\n` +
`         case when exists(select 1 from pg_catalog.pg_trigger t\n` +
`                join pg_catalog.pg_class c on c.oid=t.tgrelid\n` +
`                join pg_catalog.pg_namespace n on n.oid=c.relnamespace\n` +
`                where n.nspname='auth' and c.relname='users'\n` +
`                  and t.tgname='on_auth_user_created' and not t.tgisinternal)\n` +
`              then 'PRESENT_NEEDS_E2E' else 'MISSING_TRIGGER' end\n` +
`), final as (\n` +
`  select gate, resource, exists_in_local_db, rls_enabled, policy_count, diagnostic,\n` +
`         false as e2e_certified, false as production_approved\n` +
`  from checks\n` +
`) select * from final order by gate, resource;\n`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) {
    process.stderr.write('USAGE: node scripts/garciloga-local-db-readiness.mjs (read-only SQL to stdout)\n');
    process.exitCode = 2;
  } else {
    process.stdout.write(buildLocalDbReadinessSql());
  }
}
