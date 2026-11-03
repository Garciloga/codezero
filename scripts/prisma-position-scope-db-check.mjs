#!/usr/bin/env node
/**
 * REAL PostgreSQL QA for supabase/migrations/20261104130000_prisma_position_progress_scope.sql.
 * Opt-in, localhost-only disposable database; NEVER targets Supabase or production.
 *   PRISMA_POSITION_DISPOSABLE_CONFIRM=1 \
 *   PRISMA_POSITION_LOCAL_PG_URL='postgresql://postgres@127.0.0.1:5432/garciloga_prisma_disposable_position' \
 *   node scripts/prisma-position-scope-db-check.mjs
 */
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = {suite: 'prisma-position-scope-postgres', sha: spawnSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).stdout.trim(), status: 'BLOCKED', checks: []};
const done = code => { process.stdout.write(JSON.stringify(out, null, 2) + '\n'); process.exitCode = code; };
let url; try { url = new URL(process.env.PRISMA_POSITION_LOCAL_PG_URL ?? ''); } catch {}
if (process.env.PRISMA_POSITION_DISPOSABLE_CONFIRM !== '1' || !url || !['127.0.0.1', 'localhost'].includes(url.hostname) || !/^\/garciloga_prisma_disposable_[a-z0-9_]+$/.test(url.pathname)) {
  out.reason = 'REQUIRES_LOCAL_DISPOSABLE_DATABASE'; done(2);
} else {
  const env = {PATH: process.env.PATH ?? '', PGCONNECT_TIMEOUT: '3', PGSSLMODE: 'disable', PGPASSWORD: decodeURIComponent(url.password)};
  const args = ['-X', '-w', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', url.hostname, '-p', url.port || '5432', '-U', decodeURIComponent(url.username) || 'postgres', '-d', url.pathname.slice(1)];
  const psql = sql => spawnSync('psql', args, {input: sql, env, encoding: 'utf8'});
  const check = (name, ok, detail) => out.checks.push({name, result: ok ? 'PASS' : 'FAIL', ...(ok ? {} : {detail})});
  const file = f => readFileSync(resolve(root, f), 'utf8');
  const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
  const ORG = id(100), ORG2 = id(200), ADMIN = id(1), MGR = id(2), L1 = id(3), L2 = id(4), L3 = id(5), OUT = id(6);
  const runs = JSON.stringify([{chapterKey: 'position-developer-s1', scenarioId: 'x', version: 1, commands: [{requestId: 'r1', node: 'brief', choice: 'verify', reason: 'SECRETO PRIVADO DEL EMPLEADO', confidence: 50, assistance: 'independent'}]}]);
  const ins = (aid, owner) => `insert into codezero_private.prisma_season_attempts(id,owner_id,role,experience,comparison_authorized,revision,runs) values('${aid}','${owner}','employee','new',false,1,'${runs}');`;
  const reset = psql(`drop schema if exists public cascade; drop schema if exists codezero_private cascade; drop schema if exists auth cascade; create schema public;`);
  check('reset disposable database', reset.status === 0, reset.stderr);
  const stub = psql(`
    do $$ begin
      if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
      if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
      if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
    end $$;
    create schema auth; create schema codezero_private;
    grant usage on schema public, codezero_private to service_role;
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
    grant select on all tables in schema public, codezero_private to service_role;`);
  check('stub schema', stub.status === 0, stub.stderr);
  for (const m of ['20261031080000_prisma_season_attempts', '20261031090000_prisma_analytics_scope', '20261101000000_prisma_season_team_shares']) {
    const r = psql(file('supabase/migrations/' + m + '.sql')); check('prerequisite ' + m, r.status === 0, r.stderr);
  }
  const mig = file('supabase/migrations/20261104130000_prisma_position_progress_scope.sql');
  const applied = psql(mig); check('migration applies', applied.status === 0, applied.stderr);
  const again = psql(mig); check('re-apply is refused (reconcile guard)', again.status !== 0 && /PREEXISTS/.test(again.stderr), again.stderr);
  const seed = psql(`
    insert into public.profiles(id) values ('${ADMIN}'),('${MGR}'),('${L1}'),('${L2}'),('${L3}'),('${OUT}');
    insert into public.organizations(id) values ('${ORG}'),('${ORG2}');
    insert into public.organization_memberships(organization_id,user_id,display_name,role) values
      ('${ORG}','${ADMIN}','Admin','admin'),('${ORG}','${MGR}','Manager','manager'),('${ORG}','${L1}','Ana','employee'),
      ('${ORG}','${L2}','Beto','employee'),('${ORG}','${L3}','Caro','employee'),('${ORG2}','${OUT}','Externo','admin'),('${ORG2}','${L1}','Ana','employee');
    insert into codezero_private.organization_access values ('${ORG}','${MGR}','${L1}',true),('${ORG}','${MGR}','${L2}',true);
    ${ins('pt-developer-aaaaaa', L1)} ${ins('pt-developer-bbbbbb', L2)} ${ins('pt-developer-cccccc', L3)} ${ins('pe-s01-dddddd', L1)} ${ins('pt-developer-eeeeee', L1)}
    insert into codezero_private.prisma_season_team_shares(organization_id,owner_id,attempt_id,revoked_at) values
      ('${ORG}','${L1}','pt-developer-aaaaaa',null),('${ORG}','${L3}','pt-developer-cccccc',null),
      ('${ORG}','${L1}','pe-s01-dddddd',null),('${ORG}','${L1}','pt-developer-eeeeee',now()),('${ORG2}','${L2}','pt-developer-bbbbbb',null);`);
  check('seed', seed.status === 0, seed.stderr);
  const call = (actor, org, level, role = 'service_role') => psql(`set role ${role}; select public.prisma_position_progress_scope('${actor}','${org}','${level}');`);
  const ids = r => { try { return JSON.parse(r.stdout).rows.map(x => x.attempt.attemptId).sort(); } catch { return null; } };
  const mgr = call(MGR, ORG, 'team');
  check('team leader sees only shared position attempts of people in their access scope', JSON.stringify(ids(mgr)) === '["pt-developer-aaaaaa"]', mgr.stdout + mgr.stderr);
  check('free-text reasons never leave the database', mgr.status === 0 && !mgr.stdout.includes('SECRETO') && !mgr.stdout.includes('"reason"'), mgr.stdout);
  check('choices remain for deterministic replay', mgr.stdout.includes('"choice": "verify"') || mgr.stdout.includes('"choice":"verify"'), mgr.stdout);
  const mgrOrg = call(MGR, ORG, 'organization');
  check('team leader cannot open organization level', mgrOrg.status !== 0 && /FORBIDDEN/.test(mgrOrg.stderr), mgrOrg.stderr);
  const adm = call(ADMIN, ORG, 'organization');
  check('admin sees shared attempts org-wide; revoked, non-position and other-org shares excluded', JSON.stringify(ids(adm)) === '["pt-developer-aaaaaa","pt-developer-cccccc"]', adm.stdout + adm.stderr);
  const outsider = call(OUT, ORG, 'organization');
  check('member of another organization is refused', outsider.status !== 0 && /FORBIDDEN/.test(outsider.stderr), outsider.stderr);
  const emp = call(L2, ORG, 'team');
  check('employee without manager role is refused', emp.status !== 0 && /FORBIDDEN/.test(emp.stderr), emp.stderr);
  for (const role of ['anon', 'authenticated']) {
    const r = call(ADMIN, ORG, 'organization', role);
    check(role + ' cannot execute', r.status !== 0 && /permission denied/.test(r.stderr), r.stderr);
  }
  const down = psql(file('supabase/rollbacks/20261104130000_prisma_position_progress_scope.down.sql') + `select to_regprocedure('public.prisma_position_progress_scope(uuid,uuid,text)') is null; select count(*) from codezero_private.prisma_season_team_shares;`);
  check('rollback removes only the function; data untouched', down.status === 0 && down.stdout.trim().split('\n').join(',') === 't,5', down.stdout + down.stderr);
  out.status = out.checks.every(c => c.result === 'PASS') ? 'PASS' : 'FAIL';
  done(out.status === 'PASS' ? 0 : 1);
}
