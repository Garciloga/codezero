#!/usr/bin/env node
/**
 * REAL PostgreSQL QA for supabase/migrations/20261103140000_garciloga_evolution_org_templates.sql.
 * Opt-in, localhost-only disposable database; NEVER targets Supabase or production.
 *   ORG_TEMPLATES_DISPOSABLE_CONFIRM=1 ORG_TEMPLATES_LOCAL_PG_URL='postgresql://postgres@127.0.0.1:55432/garciloga_templates_disposable' node scripts/org-templates-db-check.mjs
 */
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const root = resolve(import.meta.dirname, '..');
const out = {suite: 'org-templates-postgres', sha: spawnSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).stdout.trim(), status: 'BLOCKED', checks: []};
const done = code => { process.stdout.write(JSON.stringify(out, null, 2) + '\n'); process.exitCode = code; };
let url; try { url = new URL(process.env.ORG_TEMPLATES_LOCAL_PG_URL ?? ''); } catch {}
if (process.env.ORG_TEMPLATES_DISPOSABLE_CONFIRM !== '1' || !url || !['127.0.0.1', 'localhost'].includes(url.hostname) || !/^\/garciloga_templates_disposable[a-z0-9_]*$/.test(url.pathname)) {
  out.reason = 'REQUIRES_LOCAL_DISPOSABLE_DATABASE'; done(2);
} else {
  const env = {PATH: process.env.PATH ?? '', PGCONNECT_TIMEOUT: '3', PGSSLMODE: 'disable', PGPASSWORD: decodeURIComponent(url.password)};
  const args = ['-X', '-w', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', url.hostname, '-p', url.port || '5432', '-U', decodeURIComponent(url.username) || 'postgres', '-d', url.pathname.slice(1)];
  const psql = sql => spawnSync('psql', args, {input: sql, env, encoding: 'utf8'});
  const check = (name, ok, detail) => out.checks.push({name, result: ok ? 'PASS' : 'FAIL', ...(ok ? {} : {detail})});
  const expectError = (name, sql, code) => { const r = psql(sql); check(name, r.status !== 0 && r.stderr.includes(code), r.stderr.trim() || r.stdout.trim()); };
  const value = sql => { const r = psql(sql); if (r.status !== 0) throw Error(r.stderr); return r.stdout.trim(); };
  const up = readFileSync(resolve(root, 'supabase/migrations/20261103140000_garciloga_evolution_org_templates.sql'), 'utf8');
  const down = readFileSync(resolve(root, 'supabase/rollbacks/20261103140000_garciloga_evolution_org_templates.down.sql'), 'utf8');
  const [A, B] = ['00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000a2'];
  const [OWNER, EDITOR, PUB, OUT, LEARN] = [1, 2, 3, 4, 5].map(i => '00000000-0000-4000-8000-00000000000' + i);
  const scen = `'{"id":"case","version":1,"start":"s","initial":{"trust":1},"nodes":[{"id":"s","title":"t","terminal":true,"choices":[]}]}'::jsonb`;
  const stub = psql(down + `
    drop schema if exists codezero_private cascade; drop schema if exists auth cascade;
    drop table if exists public.detroid_editorial_versions, public.detroid_editorial_scenarios, public.organization_memberships, public.organizations, public.profiles cascade;
    do $$ begin
      if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
      if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
      if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
    end $$;
    alter role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated, service_role; grant execute on function auth.uid() to authenticated, service_role;
    create schema codezero_private; grant usage on schema codezero_private to authenticated, service_role;
    create table public.profiles(id uuid primary key, status text not null default 'active');
    create table public.organizations(id uuid primary key, active boolean not null default true);
    create table public.organization_memberships(organization_id uuid, user_id uuid, role text, active boolean not null default true, primary key(organization_id,user_id));
    create table codezero_private.laboratory_grants(organization_id uuid, user_id uuid, team_id uuid, permission text, active boolean not null default true);
    grant select on codezero_private.laboratory_grants to service_role;
    create function codezero_private.lab_may(p_org uuid, p_team uuid, p_permission text) returns boolean language sql stable security definer set search_path='' as $$
      select exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=auth.uid() and m.active and (m.role in ('owner','admin')
        or exists(select 1 from codezero_private.laboratory_grants g where g.organization_id=p_org and g.user_id=auth.uid() and g.active and g.permission=p_permission)))
    $$;
    grant execute on function codezero_private.lab_may(uuid,uuid,text) to authenticated;
    create table public.detroid_editorial_scenarios(organization_id uuid, scenario_id text, team_id uuid, revision int, aggregate jsonb, primary key(organization_id,scenario_id));
    create table public.detroid_editorial_versions(organization_id uuid, scenario_id text, version int, state text, decision text, privacy_reviewed boolean, primary key(organization_id,scenario_id,version));
    grant select on public.profiles, public.organizations, public.organization_memberships, public.detroid_editorial_scenarios, public.detroid_editorial_versions to authenticated, service_role;
    insert into public.profiles(id) values ('${OWNER}'),('${EDITOR}'),('${PUB}'),('${OUT}'),('${LEARN}');
    insert into public.organizations values ('${A}',true),('${B}',true);
    insert into public.organization_memberships values ('${A}','${OWNER}','owner',true),('${A}','${EDITOR}','manager',true),('${A}','${PUB}','manager',true),('${A}','${LEARN}','learner',true),('${B}','${OUT}','owner',true);
    insert into codezero_private.laboratory_grants values ('${A}','${EDITOR}',null,'edit',true),('${A}','${PUB}',null,'publish',true);
    insert into public.detroid_editorial_scenarios values
      ('${A}','case',null,3,jsonb_build_object('versions',jsonb_build_array(jsonb_build_object('version',1,'content',jsonb_build_object('scenario',${scen})),jsonb_build_object('version',2,'content',jsonb_build_object('scenario',${scen}))))),
      ('${A}','team-case','00000000-0000-4000-8000-0000000000f1',1,jsonb_build_object('versions',jsonb_build_array(jsonb_build_object('version',1,'content',jsonb_build_object('scenario',${scen})))));
    insert into public.detroid_editorial_versions values ('${A}','case',1,'published','approve',true),('${A}','case',2,'in_review',null,null),('${A}','team-case',1,'published','approve',true);`);
  if (stub.status !== 0) { out.reason = 'STUB_FAILED'; out.detail = stub.stderr; done(1); }
  else {
    const applied = psql(up); check('migration applies', applied.status === 0, applied.stderr);
    const sr = s => `set role service_role; ${s}`, asUser = (u, s) => `set role authenticated; set request.jwt.claim.sub = '${u}'; ${s}`;
    const promote = (actor, org, sc, v) => sr(`select public.promote_prisma_template('${actor}','${org}','${sc}',${v});`);
    expectError('learner cannot promote', promote(LEARN, A, 'case', 1), 'FORBIDDEN');
    expectError('editor without publish grant cannot promote', promote(EDITOR, A, 'case', 1), 'FORBIDDEN');
    expectError('other organization cannot promote', promote(OUT, A, 'case', 1), 'FORBIDDEN');
    expectError('unpublished version rejected', promote(OWNER, A, 'case', 2), 'NOT_PUBLISHED');
    expectError('team-scoped scenario cannot become organization template', promote(OWNER, A, 'team-case', 1), 'NOT_FOUND');
    const t = value(promote(PUB, A, 'case', 1));
    check('publisher promotes a published version', /^org-[0-9a-f]{12}-case:1$/.test(t), t);
    expectError('same source cannot be promoted twice', promote(OWNER, A, 'case', 1), 'ALREADY_PROMOTED');
    check('editors of the organization read it', value(asUser(EDITOR, 'select count(*) from public.prisma_organization_templates;')) === '1');
    check('learners do not read it', value(asUser(LEARN, 'select count(*) from public.prisma_organization_templates;')) === '0');
    check('other organizations do not read it', value(asUser(OUT, 'select count(*) from public.prisma_organization_templates;')) === '0');
    const [tid] = t.split(':');
    expectError('other organization cannot retire', sr(`select public.retire_prisma_template('${OUT}','${tid}',1);`), 'FORBIDDEN');
    check('publisher retires', value(sr(`select public.retire_prisma_template('${PUB}','${tid}',1);`)) === 't' && value(sr(`select active from public.prisma_organization_templates;`)) === 'f');
    expectError('authenticated cannot call functions', asUser(OWNER, `select public.promote_prisma_template('${OWNER}','${A}','case',1);`), 'permission denied');
    expectError('authenticated cannot write', asUser(OWNER, `update public.prisma_organization_templates set active=true;`), 'permission denied');
    const r = psql('reset role; ' + down);
    check('rollback applies', r.status === 0 && value(`reset role; select to_regclass('public.prisma_organization_templates') is null;`) === 't', r.stderr);
    out.status = out.checks.every(c => c.result === 'PASS') ? 'PASS' : 'FAIL'; done(out.status === 'PASS' ? 0 : 1);
  }
}
