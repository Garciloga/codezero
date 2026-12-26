#!/usr/bin/env node
/**
 * REAL PostgreSQL QA for supabase/migrations/20261103110000_garciloga_evolution_challenge_bank.sql.
 * Opt-in, localhost-only disposable database; NEVER targets Supabase or production.
 *   CHALLENGE_BANK_DISPOSABLE_CONFIRM=1 \
 *   CHALLENGE_BANK_LOCAL_PG_URL='postgresql://postgres@127.0.0.1:55432/garciloga_challenge_disposable' \
 *   node scripts/challenge-bank-db-check.mjs
 */
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = {suite: 'challenge-bank-postgres', sha: spawnSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).stdout.trim(), status: 'BLOCKED', checks: []};
const done = code => { process.stdout.write(JSON.stringify(out, null, 2) + '\n'); process.exitCode = code; };
let url; try { url = new URL(process.env.CHALLENGE_BANK_LOCAL_PG_URL ?? ''); } catch {}
if (process.env.CHALLENGE_BANK_DISPOSABLE_CONFIRM !== '1' || !url || !['127.0.0.1', 'localhost'].includes(url.hostname) || !/^\/garciloga_challenge_disposable[a-z0-9_]*$/.test(url.pathname)) {
  out.reason = 'REQUIRES_LOCAL_DISPOSABLE_DATABASE'; done(2);
} else {
  const env = {PATH: process.env.PATH ?? '', PGCONNECT_TIMEOUT: '3', PGSSLMODE: 'disable', PGPASSWORD: decodeURIComponent(url.password)};
  const args = ['-X', '-w', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', url.hostname, '-p', url.port || '5432', '-U', decodeURIComponent(url.username) || 'postgres', '-d', url.pathname.slice(1)];
  const psql = sql => spawnSync('psql', args, {input: sql, env, encoding: 'utf8'});
  const check = (name, ok, detail) => out.checks.push({name, result: ok ? 'PASS' : 'FAIL', ...(ok ? {} : {detail})});
  const expectError = (name, sql, code) => { const r = psql(sql); check(name, r.status !== 0 && r.stderr.includes(code), r.stderr.trim() || r.stdout.trim()); };
  const value = sql => { const r = psql(sql); if (r.status !== 0) throw Error(r.stderr); return r.stdout.trim(); };
  const migration = readFileSync(resolve(root, 'supabase/migrations/20261103110000_garciloga_evolution_challenge_bank.sql'), 'utf8');
  const rollback = readFileSync(resolve(root, 'supabase/rollbacks/20261103110000_garciloga_evolution_challenge_bank.down.sql'), 'utf8');
  const [ORG, OTHER] = ['00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000a2'];
  const [OWNER, MGR, ALICE, BOB, OUT] = [1, 2, 3, 4, 5].map(i => '00000000-0000-4000-8000-00000000000' + i);
  // Minimal stand-ins for the existing schema the migration depends on (same names and keys).
  const stub = psql(rollback + `
    drop schema if exists codezero_private cascade; drop schema if exists auth cascade;
    drop table if exists public.organization_challenge_audit, public.organization_challenge_participants, public.organization_challenges,
      public.organization_memberships, public.organizations, public.profiles, public.learning_activity_catalog cascade;
    do $$ begin
      if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
      if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
      if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
    end $$;
    alter role service_role bypassrls; -- as in Supabase
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated, service_role; grant execute on function auth.uid() to authenticated, service_role;
    create schema codezero_private; grant usage on schema codezero_private to authenticated, service_role;
    create table public.profiles(id uuid primary key, status text not null default 'active');
    create table public.organizations(id uuid primary key, active boolean not null default true);
    create table public.organization_memberships(organization_id uuid references public.organizations(id), user_id uuid, role text, active boolean not null default true, primary key(organization_id,user_id));
    create table codezero_private.organization_access(organization_id uuid, viewer_id uuid, target_id uuid, can_manage boolean not null default false, primary key(organization_id,viewer_id,target_id));
    grant select on codezero_private.organization_access to authenticated, service_role;
    create table public.learning_activity_catalog(id bigint generated always as identity primary key, content_key text unique, kind text, competencies text[], active boolean not null default true);
    grant select on public.profiles, public.organizations, public.organization_memberships, public.learning_activity_catalog to authenticated, service_role;
    insert into auth.users values ('${OWNER}'),('${MGR}'),('${ALICE}'),('${BOB}'),('${OUT}');
    insert into public.profiles(id) values ('${OWNER}'),('${MGR}'),('${ALICE}'),('${BOB}'),('${OUT}');
    insert into public.organizations(id) values ('${ORG}'),('${OTHER}');
    insert into public.organization_memberships values ('${ORG}','${OWNER}','owner',true),('${ORG}','${MGR}','manager',true),('${ORG}','${ALICE}','learner',true),('${ORG}','${BOB}','learner',true),('${OTHER}','${OUT}','owner',true);
    insert into codezero_private.organization_access values ('${ORG}','${MGR}','${ALICE}',false);
    insert into public.learning_activity_catalog(content_key,kind,competencies) values ('proj-1','project',array['planning','communication']),('ex-1','exercise',array['data']);`);
  if (stub.status !== 0) { out.reason = 'STUB_FAILED'; out.detail = stub.stderr; done(1); }
  else {
    const applied = psql(migration);
    check('migration applies', applied.status === 0, applied.stderr);
    const save = (actor, org, extra = {}) => `set role service_role; select public.save_organization_challenge('${actor}','${org}',${extra.id ? `'${extra.id}'` : 'null'},${extra.rev ?? 0},'Reto trimestral','Mejorar el seguimiento de clientes clave','Entregar plan','${extra.activity ?? 'proj-1'}',array[${(extra.comps ?? ['planning']).map(c => `'${c}'`).join(',')}],${extra.max ?? 3},false,null);`;
    const id = value(save(OWNER, ORG));
    check('owner creates draft challenge', /^[0-9a-f-]{36}$/.test(id), id);
    expectError('learner cannot create', save(ALICE, ORG), 'FORBIDDEN');
    expectError('member of another org cannot create', save(OUT, ORG), 'FORBIDDEN');
    expectError('exercise activities are rejected', save(OWNER, ORG, {activity: 'ex-1', comps: ['data']}), 'INVALID_CHALLENGE_ACTIVITY');
    expectError('competencies must belong to the activity', save(OWNER, ORG, {comps: ['data']}), 'INVALID_CHALLENGE_COMPETENCIES');
    expectError('stale revision rejected', save(OWNER, ORG, {id, rev: 9}), 'REVISION_CONFLICT');
    const asUser = (u, sql) => `set role authenticated; set request.jwt.claim.sub = '${u}'; ${sql}`;
    check('learners do not see drafts', value(asUser(ALICE, `select count(*) from public.organization_challenges;`)) === '0');
    check('manager sees drafts', value(asUser(MGR, `select count(*) from public.organization_challenges;`)) === '1');
    expectError('cannot invite before opening', `set role service_role; select public.invite_organization_challenge('${OWNER}','${ORG}','${id}',array['${ALICE}']::uuid[],null);`, 'CHALLENGE_NOT_OPEN');
    check('open challenge', value(`set role service_role; select public.set_organization_challenge_status('${OWNER}','${ORG}','${id}',1,'open');`) === '2');
    check('learners see open challenges', value(asUser(ALICE, `select count(*) from public.organization_challenges;`)) === '1');
    check('other organizations see nothing', value(asUser(OUT, `select count(*) from public.organization_challenges;`)) === '0');
    expectError('manager cannot invite people outside the access graph', `set role service_role; select public.invite_organization_challenge('${MGR}','${ORG}','${id}',array['${BOB}']::uuid[],null);`, 'FORBIDDEN');
    check('manager invites a visible report', value(`set role service_role; select public.invite_organization_challenge('${MGR}','${ORG}','${id}',array['${ALICE}']::uuid[],'Equipo A');`) === '1');
    expectError('cannot invite non-members', `set role service_role; select public.invite_organization_challenge('${OWNER}','${ORG}','${id}',array['${OUT}']::uuid[],null);`, 'INVALID_CHALLENGE_INVITE');
    check('owner invites; duplicates ignored', value(`set role service_role; select public.invite_organization_challenge('${OWNER}','${ORG}','${id}',array['${ALICE}','${BOB}']::uuid[],null);`) === '1');
    const small = value(save(OWNER, ORG, {max: 1}));
    value(`set role service_role; select public.set_organization_challenge_status('${OWNER}','${ORG}','${small}',1,'open');`);
    check('capacity: first invite fits', value(`set role service_role; select public.invite_organization_challenge('${OWNER}','${ORG}','${small}',array['${BOB}']::uuid[],null);`) === '1');
    expectError('capacity enforced on invite', `set role service_role; select public.invite_organization_challenge('${OWNER}','${ORG}','${small}',array['${MGR}']::uuid[],null);`, 'CHALLENGE_FULL');
    expectError('capacity cannot shrink below participants', save(OWNER, ORG, {id, rev: 2, max: 1}), 'CHALLENGE_FULL');
    check('participant sees own rows only', value(asUser(BOB, `select count(*) from public.organization_challenge_participants where user_id<>'${BOB}';`)) === '0' && value(asUser(BOB, `select count(*) from public.organization_challenge_participants;`)) === '2');
    check('manager sees only rows of people they may see', value(asUser(MGR, `select string_agg(user_id::text,',') from public.organization_challenge_participants;`)) === ALICE);
    expectError('only the invitee answers', `set role service_role; select public.respond_organization_challenge('${MGR}','${ORG}','${id}','accepted');`, 'NOT_FOUND');
    check('invitee accepts', value(`set role service_role; select public.respond_organization_challenge('${ALICE}','${ORG}','${id}','accepted');`) === 'accepted');
    expectError('invalid transition', `set role service_role; select public.respond_organization_challenge('${ALICE}','${ORG}','${id}','declined');`, 'INVALID_CHALLENGE_TRANSITION');
    expectError('authenticated cannot call write functions', asUser(OWNER, `select public.set_organization_challenge_status('${OWNER}','${ORG}','${id}',2,'closed');`), 'permission denied');
    expectError('authenticated cannot write tables directly', asUser(OWNER, `update public.organization_challenges set status='closed';`), 'permission denied');
    check('audit trail recorded', Number(value(`set role service_role; select count(*) from public.organization_challenge_audit where challenge_id='${id}';`)) >= 5);
    const down = psql('reset role; ' + rollback);
    check('rollback applies cleanly', down.status === 0 && value(`reset role; select to_regclass('public.organization_challenges') is null;`) === 't', down.stderr);
    out.status = out.checks.every(c => c.result === 'PASS') ? 'PASS' : 'FAIL';
    done(out.status === 'PASS' ? 0 : 1);
  }
}
