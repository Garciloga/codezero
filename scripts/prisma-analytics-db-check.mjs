#!/usr/bin/env node
/**
 * REAL PostgreSQL permission QA for supabase/migrations/20261031090000_prisma_analytics_scope.sql.
 * Opt-in, localhost-only disposable database; NEVER targets Supabase or production.
 *   PRISMA_F3_DISPOSABLE_CONFIRM=1 \
 *   PRISMA_F3_LOCAL_PG_URL='postgresql://postgres@127.0.0.1:55432/garciloga_prisma_disposable_f3' \
 *   node scripts/prisma-analytics-db-check.mjs
 */
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = {suite: 'prisma-f3-analytics-postgres', sha: spawnSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).stdout.trim(), status: 'BLOCKED', checks: []};
const done = code => { process.stdout.write(JSON.stringify(out, null, 2) + '\n'); process.exitCode = code; };
let url; try { url = new URL(process.env.PRISMA_F3_LOCAL_PG_URL ?? ''); } catch {}
if (process.env.PRISMA_F3_DISPOSABLE_CONFIRM !== '1' || !url || !['127.0.0.1', 'localhost'].includes(url.hostname) || !/^\/garciloga_prisma_disposable_[a-z0-9_]+$/.test(url.pathname)) {
  out.reason = 'REQUIRES_LOCAL_DISPOSABLE_DATABASE'; done(2);
} else {
  const env = {PATH: process.env.PATH ?? '', PGCONNECT_TIMEOUT: '3', PGSSLMODE: 'disable', PGPASSWORD: decodeURIComponent(url.password)};
  const args = ['-X', '-w', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', url.hostname, '-p', url.port || '5432', '-U', decodeURIComponent(url.username) || 'postgres', '-d', url.pathname.slice(1)];
  const psql = sql => spawnSync('psql', args, {input: sql, env, encoding: 'utf8'});
  const J = r => { try { const i = r.stdout.search(/[[{]/); return JSON.parse(r.stdout.slice(i)); } catch { return null; } };
  const check = (name, ok, detail) => out.checks.push({name, result: ok ? 'PASS' : 'FAIL', ...(ok ? {} : {detail})});
  const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const ORG = id(900), ORG2 = id(901), DEAD = id(902);
  // People: owner(1) admin(2) manager(3) supervisor(4, reports to 3) learners 5,6 (report to 4), 7 (reports to 3),
  // 8 (reports to 9: other manager), 9 manager2, 10 learner with team grant, 11 inactive admin, 12 member of ORG2 only, 13 member of inactive org.
  const OWNER = id(1), ADMIN = id(2), MGR = id(3), SUP = id(4), L5 = id(5), L6 = id(6), L7 = id(7), L8 = id(8), MGR2 = id(9), GRANT = id(10), GONE = id(11), OTHER = id(12), DEADM = id(13);
  const stub = psql(`
    do $$ begin
      if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
      if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
      if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
    end $$;
    create schema if not exists auth; create schema if not exists codezero_private;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $f$;
    grant usage on schema auth to authenticated, service_role; grant execute on function auth.uid() to authenticated, service_role;
    create table public.profiles(id uuid primary key, status text not null default 'active');
    create table public.organizations(id uuid primary key, active boolean not null default true);
    create table public.organization_memberships(organization_id uuid references public.organizations(id), user_id uuid, display_name text not null, role text not null,
      reports_to uuid, active boolean not null default true, learning_position_key text, primary key(organization_id,user_id));
    create table public.organization_teams(id uuid primary key, organization_id uuid not null, name text not null);
    create table public.organization_team_members(organization_id uuid, team_id uuid, user_id uuid, primary key(organization_id,team_id,user_id));
    create table public.organization_team_grants(organization_id uuid, team_id uuid, user_id uuid, can_view boolean not null default false, can_invite boolean not null default false, primary key(organization_id,team_id,user_id));
    create table codezero_private.organization_access(organization_id uuid not null, viewer_id uuid not null, target_id uuid not null, can_manage boolean not null, primary key(organization_id,viewer_id,target_id));
    create table public.organization_audit_log(id uuid primary key default gen_random_uuid(), organization_id uuid not null, actor_id uuid not null, target_id uuid, action text not null, metadata jsonb not null default '{}', created_at timestamptz not null default now());
    create table public.learning_evidence_history(id uuid primary key default gen_random_uuid(), user_id uuid not null, organization_id uuid, observed_at timestamptz not null default now());
    -- Verbatim production RLS (20261008044128_production_role_training_and_project_approval.sql).
    alter table public.learning_evidence_history enable row level security;
    grant usage on schema public, codezero_private to authenticated, service_role;
    grant select on public.learning_evidence_history to authenticated;
    grant select on codezero_private.organization_access to authenticated;
    create policy training_history_read on public.learning_evidence_history for select to authenticated using(
     user_id=(select auth.uid()) or exists(select 1 from codezero_private.organization_access a where a.organization_id=learning_evidence_history.organization_id and a.target_id=user_id and a.viewer_id=(select auth.uid())));
    grant select on all tables in schema public to service_role; grant select on codezero_private.organization_access to service_role; grant insert on public.organization_audit_log to service_role;
    insert into public.profiles(id,status) select x, case when x='${GONE}' then 'active' else 'active' end from unnest(array['${OWNER}','${ADMIN}','${MGR}','${SUP}','${L5}','${L6}','${L7}','${L8}','${MGR2}','${GRANT}','${GONE}','${OTHER}','${DEADM}']::uuid[]) x;
    insert into public.organizations values ('${ORG}',true),('${ORG2}',true),('${DEAD}',false);
    insert into public.organization_memberships(organization_id,user_id,display_name,role,reports_to,active,learning_position_key) values
      ('${ORG}','${OWNER}','Owner','owner',null,true,null),('${ORG}','${ADMIN}','Admin','admin',null,true,null),
      ('${ORG}','${MGR}','Manager','manager',null,true,'manager_team_lead'),('${ORG}','${SUP}','Supervisor','supervisor','${MGR}',true,null),
      ('${ORG}','${L5}','Ana','learner','${SUP}',true,'customer_success'),('${ORG}','${L6}','Beto','learner','${SUP}',true,null),
      ('${ORG}','${L7}','Ciro','learner','${MGR}',true,null),('${ORG}','${L8}','Dora','learner','${MGR2}',true,null),
      ('${ORG}','${MGR2}','Manager 2','manager',null,true,null),('${ORG}','${GRANT}','Eva','learner',null,true,null),
      ('${ORG}','${GONE}','Inactiva','admin',null,false,null),('${ORG2}','${OTHER}','Otra','admin',null,true,null),('${DEAD}','${DEADM}','Muerta','admin',null,true,null);
    insert into public.organization_teams values ('${id(500)}','${ORG}','Ventas'),('${id(501)}','${ORG}','Soporte'),('${id(502)}','${ORG2}','Ajeno');
    insert into public.organization_team_members values ('${ORG}','${id(500)}','${L5}'),('${ORG}','${id(500)}','${L6}'),('${ORG}','${id(501)}','${L8}');
    insert into public.organization_team_grants values ('${ORG}','${id(501)}','${GRANT}',true,false);
    -- organization_access exactly as rebuild_organization_access derives it for this hierarchy.
    insert into codezero_private.organization_access
      select '${ORG}', v, t, v in ('${OWNER}','${ADMIN}') from unnest(array['${OWNER}','${ADMIN}']::uuid[]) v, unnest(array['${OWNER}','${ADMIN}','${MGR}','${SUP}','${L5}','${L6}','${L7}','${L8}','${MGR2}','${GRANT}']::uuid[]) t;
    insert into codezero_private.organization_access values
      ('${ORG}','${MGR}','${MGR}',false),('${ORG}','${MGR}','${SUP}',false),('${ORG}','${MGR}','${L5}',false),('${ORG}','${MGR}','${L6}',false),('${ORG}','${MGR}','${L7}',false),
      ('${ORG}','${SUP}','${SUP}',false),('${ORG}','${SUP}','${L5}',false),('${ORG}','${SUP}','${L6}',false),
      ('${ORG}','${MGR2}','${MGR2}',false),('${ORG}','${MGR2}','${L8}',false),
      ('${ORG}','${GRANT}','${GRANT}',false),('${ORG}','${GRANT}','${L8}',false),
      ('${ORG}','${L5}','${L5}',false),('${ORG}','${L7}','${L7}',false);
    insert into public.learning_evidence_history(user_id,organization_id) select x,'${ORG}' from unnest(array['${L5}','${L6}','${L7}','${L8}']::uuid[]) x;`);
  if (stub.status !== 0) { out.reason = stub.stderr.trim(); done(2); }
  else {
    const mig = readFileSync(resolve(root, 'supabase/migrations/20261031090000_prisma_analytics_scope.sql'), 'utf8');
    const ap = psql(mig); check('migration applies on clean database', ap.status === 0, ap.stderr);
    const again = psql(mig); check('re-apply refuses with RECONCILE guard', again.status !== 0 && /PREEXISTS_RECONCILE_FIRST/.test(again.stderr), again.stderr);
    const idx = psql(`select count(*) from pg_indexes where indexname='learning_history_org_user_date_idx';`);
    check('optimized org/user/date index created', idx.stdout.trim() === '1', idx.stdout);
    const scope = (actor, level, org = ORG) => psql(`set role service_role; select public.prisma_analytics_scope('${actor}','${org}','${level}');`);
    const users = r => (J(r)?.members ?? []).map(m => m.userId).sort();
    const forbidden = r => r.status !== 0 && /FORBIDDEN/.test(r.stderr);

    const mgr = scope(MGR, 'team');
    check('manager: transitive chain only, excluding self', JSON.stringify(users(mgr)) === JSON.stringify([SUP, L5, L6, L7].sort()), users(mgr));
    check('manager: teams limited to those with accessible members', JSON.stringify((J(mgr)?.teams ?? []).map(t => t.name)) === '["Ventas"]', J(mgr)?.teams);
    const sup = scope(SUP, 'team');
    check('supervisor: direct reports only', JSON.stringify(users(sup)) === JSON.stringify([L5, L6].sort()), users(sup));
    const g = scope(GRANT, 'team');
    check('learner with explicit team view grant: granted team only', JSON.stringify(users(g)) === JSON.stringify([L8]), users(g));
    check('learner without grant cannot open team level', forbidden(scope(L7, 'team')));
    const mgr2 = scope(MGR2, 'team');
    check('another manager never sees a foreign chain', JSON.stringify(users(mgr2)) === JSON.stringify([L8]) && !users(mgr2).includes(L5), users(mgr2));
    const adm = scope(ADMIN, 'organization');
    check('admin organization level: every active member', users(adm).length === 10 && !users(adm).includes(GONE), users(adm).length);
    check('owner organization level allowed', scope(OWNER, 'organization').status === 0);
    check('manager cannot open organization level', forbidden(scope(MGR, 'organization')));
    check('member of another organization is FORBIDDEN', forbidden(scope(OTHER, 'organization')));
    check('inactive membership is FORBIDDEN', forbidden(scope(GONE, 'organization')));
    check('inactive organization is FORBIDDEN', forbidden(scope(DEADM, 'organization', DEAD)));
    const bad = scope(ADMIN, 'everything'); check('unknown level rejected', bad.status !== 0 && /INVALID_LEVEL/.test(bad.stderr), bad.stderr);
    check('scope returns no evidence or decisions', !/observed_at|competency|choice|commands/.test(adm.stdout), adm.stdout.slice(0, 200));

    const exp = psql(`set role service_role; select public.prisma_analytics_record_export('${ADMIN}','${ORG}','2026-10','csv');`);
    const audit = psql(`select action||':'||(metadata->>'month') from public.organization_audit_log where actor_id='${ADMIN}';`);
    check('admin export is audited', exp.status === 0 && audit.stdout.trim() === 'prisma_analytics_export:2026-10', exp.stderr || audit.stdout);
    check('manager cannot export', forbidden(psql(`set role service_role; select public.prisma_analytics_record_export('${MGR}','${ORG}','2026-10','csv');`)));
    const inv = psql(`set role service_role; select public.prisma_analytics_record_export('${ADMIN}','${ORG}','2026-13','csv');`);
    check('invalid export month rejected', inv.status !== 0 && /INVALID_EXPORT/.test(inv.stderr), inv.stderr);
    const cl1 = psql(`set role authenticated; select public.prisma_analytics_scope('${ADMIN}','${ORG}','organization');`);
    const cl2 = psql(`set role authenticated; select public.prisma_analytics_record_export('${ADMIN}','${ORG}','2026-10','csv');`);
    check('authenticated role cannot execute scope or export', /permission denied/.test(cl1.stderr) && /permission denied/.test(cl2.stderr), cl1.stderr + cl2.stderr);

    // Second gate: evidence read with the user's own session is filtered by production RLS.
    const asUser = (u, target) => psql(`set role authenticated; select set_config('request.jwt.claim.sub','${u}',false); select count(*) from public.learning_evidence_history where organization_id='${ORG}' and user_id='${target}';`).stdout.trim().split('\n').at(-1);
    check('RLS: manager reads in-scope evidence', asUser(MGR, L5) === '1');
    check('RLS: manager cannot read out-of-scope evidence even if requested', asUser(MGR, L8) === '0');
    check('RLS: supervisor cannot read skip-level evidence', asUser(SUP, L7) === '0');
    check('RLS: learner cannot read a colleague evidence', asUser(L7, L5) === '0');

    out.status = out.checks.every(c => c.result === 'PASS') ? 'PASS' : 'FAIL';
    done(out.status === 'PASS' ? 0 : 1);
  }
}
