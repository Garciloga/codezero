#!/usr/bin/env node
/**
 * Read-only SQL generator: effective UPDATE privileges on sensitive profile
 * columns in disposable LOCAL Supabase only. Never contacts database/network.
 * SQL reads system catalogs only, not profile rows. NOT a certification.
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const SENSITIVE_PROFILE_COLUMNS = Object.freeze([
  'role', 'status', 'plan_name', 'stripe_customer_id', 'stripe_subscription_id'
]);

export function buildLocalEffectivePrivilegesSql() {
  const values = SENSITIVE_PROFILE_COLUMNS.map(name => "    ('" + name + "')").join(',\n');
  return [
    '-- GARCILOGA LOCAL QA ONLY: read-only catalog query, not a migration.',
    '-- Paste ONLY in verified local Studio: http://127.0.0.1:54323.',
    '-- Never examines customer rows or accesses external services.',
    '-- A clean result DOES NOT certify RLS, definer functions, E2E or production.',
    'with sensitive_columns(column_name) as (',
    '  values',
    values,
    '),',
    'target as (',
    '  select r.oid as actor_oid, c.oid as profile_oid, c.relrowsecurity as rls_enabled',
    '  from (select 1) seed',
    "  left join pg_catalog.pg_roles r on r.rolname = 'authenticated'",
    "  left join pg_catalog.pg_namespace n on n.nspname = 'public'",
    '  left join pg_catalog.pg_class c on c.relnamespace = n.oid',
    "    and c.relname = 'profiles' and c.relkind in ('r', 'p')",
    '),',
    'detail as (',
    '  select s.column_name, (t.actor_oid is not null) as authenticated_role_exists,',
    '    (t.profile_oid is not null) as profiles_table_exists,',
    '    coalesce(t.rls_enabled, false) as rls_enabled,',
    '    (a.attnum is not null) as column_exists,',
    '    case when t.actor_oid is null or t.profile_oid is null or a.attnum is null then null',
    "      else pg_catalog.has_column_privilege(t.actor_oid, t.profile_oid, a.attnum, 'UPDATE')",
    '    end as authenticated_may_update',
    '  from sensitive_columns s',
    '  cross join target t',
    '  left join pg_catalog.pg_attribute a on a.attrelid = t.profile_oid',
    '    and a.attname = s.column_name and a.attnum > 0 and not a.attisdropped',
    ')',
    "select 'ACC-01' as gate, 'public.profiles' as resource, column_name,",
    '  authenticated_role_exists, profiles_table_exists, rls_enabled,',
    '  column_exists, authenticated_may_update,',
    "  case when not authenticated_role_exists then 'MISSING_AUTHENTICATED_ROLE'",
    "       when not profiles_table_exists then 'MISSING_PROFILE_TABLE'",
    "       when not column_exists then 'MISSING_SENSITIVE_COLUMN'",
    "       when authenticated_may_update then 'SENSITIVE_COLUMN_UPDATE_EXPOSED'",
    "       when not rls_enabled then 'RLS_DISABLED'",
    "       else 'NO_DIRECT_UPDATE_GRANT_NEEDS_E2E' end as diagnostic,",
    '  false as e2e_certified, false as production_approved',
    'from detail order by column_name;'
  ].join('\n') + '\n';
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  if (process.argv.length !== 2) {
    process.stderr.write('USAGE: node scripts/garciloga-local-effective-privileges.mjs\n');
    process.exitCode = 2;
  } else {
    process.stdout.write(buildLocalEffectivePrivilegesSql());
  }
}
