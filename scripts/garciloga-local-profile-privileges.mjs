#!/usr/bin/env node
/**
 * Read-only SQL report for EFFECTIVE client UPDATE privileges on profiles.
 * Deliberately only PRINTS SQL; use it exclusively in disposable LOCAL Studio.
 * A historical GRANT is not proof of the permissions in production.
 */
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

/**
 * Uses PostgreSQL has_column_privilege rather than counting policies.
 * has_column_privilege also takes inherited privileges and table-wide grants
 * into account. Audits ALL columns found in the effective local table.
 */
export function buildLocalProfilePrivilegeSql() {
  return `-- Garciloga LOCAL QA only. Generated OFFLINE; execute solely in 127.0.0.1:54323 Studio.
-- Read-only PostgreSQL catalogs and permission predicates; no customer rows.
-- Any CLIENT_UPDATE_REQUIRES_REVIEW or missing role/table blocks ACC-01.
-- Even all DENIED rows are NOT E2E approval.
with target as (
  select to_regclass('public.profiles') as relation_oid,
         to_regrole('authenticated') as authenticated_oid,
         to_regrole('anon') as anon_oid
), columns_found as (
  select a.attname::text as column_name
  from target t
  join pg_catalog.pg_attribute a on a.attrelid = t.relation_oid
  where a.attnum > 0 and not a.attisdropped
), checked as (
  select c.column_name,
         coalesce(pg_catalog.has_column_privilege(
           t.authenticated_oid, t.relation_oid, c.column_name, 'UPDATE'), false)
           as authenticated_can_update,
         coalesce(pg_catalog.has_column_privilege(
           t.anon_oid, t.relation_oid, c.column_name, 'UPDATE'), false)
           as anon_can_update
  from target t cross join columns_found c
), results as (
  select column_name, authenticated_can_update, anon_can_update,
         case when authenticated_can_update or anon_can_update
              then 'CLIENT_UPDATE_REQUIRES_REVIEW'
              else 'CLIENT_UPDATE_DENIED' end as diagnostic
  from checked
  union all
  select '[local catalog precondition missing]',false,false,
         case when relation_oid is null then 'MISSING_PROFILE_TABLE'
              when authenticated_oid is null or anon_oid is null
              then 'MISSING_LOCAL_ROLE'
              else 'MISSING_PROFILE_COLUMNS' end
  from target
  where relation_oid is null or authenticated_oid is null
     or anon_oid is null or not exists(select 1 from columns_found)
)
select column_name, authenticated_can_update, anon_can_update, diagnostic,
       false as e2e_certified, false as production_approved
from results
order by diagnostic, column_name;
`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) {
    process.stderr.write('USAGE: node scripts/garciloga-local-profile-privileges.mjs (SQL to stdout)\n');
    process.exitCode = 2;
  } else {
    process.stdout.write(buildLocalProfilePrivilegeSql());
  }
}
