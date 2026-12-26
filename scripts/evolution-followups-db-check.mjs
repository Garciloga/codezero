#!/usr/bin/env node
/**
 * REAL PostgreSQL QA for supabase/migrations/20261103130000_garciloga_evolution_followups.sql (applied on top of
 * 20261103110000 and 20261103120000). Opt-in, localhost-only disposable database; NEVER targets Supabase or production.
 *   FOLLOWUPS_DISPOSABLE_CONFIRM=1 FOLLOWUPS_LOCAL_PG_URL='postgresql://postgres@127.0.0.1:55432/garciloga_followups_disposable' node scripts/evolution-followups-db-check.mjs
 */
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = {suite: 'evolution-followups-postgres', sha: spawnSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).stdout.trim(), status: 'BLOCKED', checks: []};
const done = code => { process.stdout.write(JSON.stringify(out, null, 2) + '\n'); process.exitCode = code; };
let url; try { url = new URL(process.env.FOLLOWUPS_LOCAL_PG_URL ?? ''); } catch {}
if (process.env.FOLLOWUPS_DISPOSABLE_CONFIRM !== '1' || !url || !['127.0.0.1', 'localhost'].includes(url.hostname) || !/^\/garciloga_followups_disposable[a-z0-9_]*$/.test(url.pathname)) {
  out.reason = 'REQUIRES_LOCAL_DISPOSABLE_DATABASE'; done(2);
} else {
  const env = {PATH: process.env.PATH ?? '', PGCONNECT_TIMEOUT: '3', PGSSLMODE: 'disable', PGPASSWORD: decodeURIComponent(url.password)};
  const args = ['-X', '-w', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', url.hostname, '-p', url.port || '5432', '-U', decodeURIComponent(url.username) || 'postgres', '-d', url.pathname.slice(1)];
  const psql = sql => spawnSync('psql', args, {input: sql, env, encoding: 'utf8'});
  const check = (name, ok, detail) => out.checks.push({name, result: ok ? 'PASS' : 'FAIL', ...(ok ? {} : {detail})});
  const expectError = (name, sql, code) => { const r = psql(sql); check(name, r.status !== 0 && r.stderr.includes(code), r.stderr.trim() || r.stdout.trim()); };
  const value = sql => { const r = psql(sql); if (r.status !== 0) throw Error(r.stderr); return r.stdout.trim(); };
  const read = f => readFileSync(resolve(root, f), 'utf8');
  const [bank, proof, followups] = ['20261103110000_garciloga_evolution_challenge_bank', '20261103120000_garciloga_evolution_skillproof', '20261103130000_garciloga_evolution_followups']
    .map(n => ({up: read(`supabase/migrations/${n}.sql`), down: read(`supabase/rollbacks/${n}.down.sql`)}));
  const ORG = '00000000-0000-4000-8000-0000000000a1';
  const [OWNER, MGR, ALICE, BOB] = [1, 2, 3, 4].map(i => '00000000-0000-4000-8000-00000000000' + i);
  const stub = psql(`
    drop schema if exists codezero_private cascade; drop schema if exists auth cascade;
    drop table if exists public.prisma_conversation_attempts, public.evolution_share_cards, public.skillproof_links, public.skillproof_events, public.skillproof_proofs,
      public.organization_challenge_audit, public.organization_challenge_participants, public.organization_challenges,
      public.learning_evidence_history, public.learning_activity_catalog, public.organization_memberships, public.organizations, public.profiles cascade;
    do $$ declare f record; begin for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' loop execute 'drop function if exists '||f.sig||' cascade'; end loop; end $$;
    do $$ begin
      if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
      if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
      if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
    end $$;
    alter role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated, service_role; grant execute on function auth.uid() to authenticated, service_role;
    create schema codezero_private; grant usage on schema codezero_private to authenticated, service_role;
    create table public.profiles(id uuid primary key, status text not null default 'active', full_name text);
    create table public.organizations(id uuid primary key, name text, active boolean not null default true);
    create table public.organization_memberships(organization_id uuid references public.organizations(id), user_id uuid, role text, display_name text, active boolean not null default true, primary key(organization_id,user_id));
    create table codezero_private.organization_access(organization_id uuid, viewer_id uuid, target_id uuid, can_manage boolean not null default false, primary key(organization_id,viewer_id,target_id));
    grant select on codezero_private.organization_access to authenticated, service_role;
    create table public.learning_activity_catalog(id bigint generated always as identity primary key, content_key text unique, kind text, competencies text[], active boolean not null default true);
    create table public.learning_evidence_history(id uuid primary key, user_id uuid, organization_id uuid, independent_key text, competency_scores jsonb, review_source text, reviewed_by uuid, critical_errors text[] not null default '{}');
    grant select on public.profiles, public.organizations, public.organization_memberships, public.learning_activity_catalog, public.learning_evidence_history to authenticated, service_role;
    insert into auth.users values ('${OWNER}'),('${MGR}'),('${ALICE}'),('${BOB}');
    insert into public.profiles(id,full_name) values ('${OWNER}','Dueña'),('${MGR}','Manager'),('${ALICE}','Alice Pérez'),('${BOB}','Bob');
    insert into public.organizations values ('${ORG}','Acme',true);
    insert into public.organization_memberships values ('${ORG}','${OWNER}','owner','Dueña',true),('${ORG}','${MGR}','manager','Manager',true),('${ORG}','${ALICE}','learner','Alice',true),('${ORG}','${BOB}','learner','Bob',true);
    insert into codezero_private.organization_access values ('${ORG}','${MGR}','${ALICE}',false);
    insert into public.learning_activity_catalog(content_key,kind,competencies) values ('proj-1','project',array['planning']);
    insert into public.learning_evidence_history values ('00000000-0000-4000-8000-000000000101','${ALICE}','${ORG}','c1','{"planning":3}','manager','${BOB}','{}'),('00000000-0000-4000-8000-000000000102','${ALICE}','${ORG}','c2','{"planning":3}','manager','${BOB}','{}');`);
  if (stub.status !== 0) { out.reason = 'STUB_FAILED'; out.detail = stub.stderr; done(1); }
  else {
    for (const [n, m] of [['challenge bank', bank], ['skillproof', proof], ['followups', followups]]) { const r = psql(m.up); check(`migration applies: ${n}`, r.status === 0, r.stderr); }
    const sr = s => `set role service_role; ${s}`, asUser = (u, s) => `set role authenticated; set request.jwt.claim.sub = '${u}'; ${s}`;
    // F1
    const cmd = i => `{"requestId":"r${i}","node":"n${i}","choice":"c","reason":"razón suficiente","confidence":50,"assistance":"guided"}`;
    const save = (actor, id, rev, cmds, fin = false) => sr(`select public.save_conversation_attempt('${actor}',${id ? `'${id}'` : 'null'},${rev},'conv_renewal_at_risk',1,'guided','[${cmds.map(cmd).join(',')}]'::jsonb,${fin},'{"trust":60}'::jsonb,1,0)->>'id';`);
    const att = value(save(ALICE, null, 0, [1]));
    check('F1 owner saves attempt', /^[0-9a-f-]{36}$/.test(att), att);
    check('F1 append decisions', value(save(ALICE, att, 1, [1, 2])) === att);
    expectError('F1 history cannot be rewritten', save(ALICE, att, 2, [9, 2, 3]), 'HISTORY_REWRITE');
    expectError('F1 stale revision rejected', save(ALICE, att, 1, [1, 2, 3]), 'STALE_REVISION');
    expectError('F1 another person cannot write', save(BOB, att, 2, [1, 2, 3]), 'NOT_FOUND');
    value(save(ALICE, att, 2, [1, 2, 3], true));
    expectError('F1 finished attempts are immutable', save(ALICE, att, 3, [1, 2, 3, 4]), 'ATTEMPT_FINISHED');
    check('F1 owner reads own attempts', value(asUser(ALICE, 'select count(*) from public.prisma_conversation_attempts;')) === '1');
    check('F1 leaders cannot read attempts', value(asUser(MGR, 'select count(*) from public.prisma_conversation_attempts;')) === '0' && value(asUser(OWNER, 'select count(*) from public.prisma_conversation_attempts;')) === '0');
    expectError('F1 only owner deletes', sr(`select public.delete_conversation_attempt('${BOB}','${att}');`), 'NOT_FOUND');
    check('F1 owner deletes', value(sr(`select public.delete_conversation_attempt('${ALICE}','${att}');`)) === 't');
    // F6
    const h = n => `decode(lpad('${n}',64,'0'),'hex')`;
    value(sr(`select public.create_evolution_share('${ALICE}',${h(1)},'{"evidence":7}'::jsonb,30,false);`));
    value(sr(`select public.create_evolution_share('${ALICE}',${h(2)},'{"evidence":7}'::jsonb,30,true);`));
    check('F6 name hidden by default', value(sr(`select public.verify_evolution_share(${h(1)})->>'holder';`)) === '');
    check('F6 name only when chosen', value(sr(`select public.verify_evolution_share(${h(2)})->>'holder';`)) === 'Alice Pérez');
    check('F6 snapshot shown while valid', value(sr(`select public.verify_evolution_share(${h(1)})->'snapshot'->>'evidence';`)) === '7');
    expectError('F6 lifetime bounded', sr(`select public.create_evolution_share('${ALICE}',${h(3)},'{}'::jsonb,91,false);`), 'INVALID_INPUT');
    const card = value(sr(`select id from public.evolution_share_cards where token_hash=${h(1)};`));
    expectError('F6 only owner revokes', sr(`select public.revoke_evolution_share('${BOB}','${card}');`), 'NOT_FOUND');
    value(sr(`select public.revoke_evolution_share('${ALICE}','${card}');`));
    check('F6 revoked card hides snapshot', value(sr(`select coalesce(public.verify_evolution_share(${h(1)})->>'snapshot','none')||'/'||(public.verify_evolution_share(${h(1)})->>'state');`)) === 'none/revoked');
    check('F6 cards private to owner', value(asUser(MGR, 'select count(*) from public.evolution_share_cards;')) === '0' && value(asUser(ALICE, 'select count(*) from public.evolution_share_cards;')) === '2');
    // F9
    const pf = value(sr(`select public.request_skillproof('${ALICE}','${ORG}','planning',array['00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000102']::uuid[]);`));
    value(sr(`select public.review_skillproof('${OWNER}','${pf}',1,'approve','independent-review');`));
    value(sr(`select public.create_skillproof_link('${ALICE}','${pf}',${h(5)},30,false);`));
    value(sr(`select public.create_skillproof_link('${ALICE}','${pf}',${h(6)},30,true);`));
    check('F9 holder hidden by default', value(sr(`select coalesce(public.verify_skillproof_link(${h(5)})->>'holder','none');`)) === 'none');
    check('F9 holder shown when chosen', value(sr(`select public.verify_skillproof_link(${h(6)})->>'holder';`)) === 'Alice');
    // F10
    const ch = value(sr(`select public.save_organization_challenge('${OWNER}','${ORG}',null,0,'Reto','Descripción del reto','','proj-1',array['planning'],5,false,null);`));
    value(sr(`select public.set_organization_challenge_status('${OWNER}','${ORG}','${ch}',1,'open'); select public.invite_organization_challenge('${OWNER}','${ORG}','${ch}',array['${ALICE}','${BOB}']::uuid[],null);`));
    value(sr(`select public.respond_organization_challenge('${ALICE}','${ORG}','${ch}','accepted');`));
    const rec = (actor, u, r = 'completed') => sr(`select public.recognize_organization_challenge('${actor}','${ORG}','${ch}','${u}','${r}');`);
    expectError('F10 only accepted participants', rec(OWNER, BOB), 'INVALID_CHALLENGE_TRANSITION');
    expectError('F10 closed list of recognitions', rec(OWNER, ALICE, 'genius'), 'INVALID_INPUT');
    expectError('F10 learners cannot recognize', rec(BOB, ALICE), 'FORBIDDEN');
    check('F10 manager with access recognizes', value(rec(MGR, ALICE, 'quality_deliverable')) === 'quality_deliverable');
    expectError('F10 manager outside access graph cannot', sr(`select public.recognize_organization_challenge('${MGR}','${ORG}','${ch}','${BOB}','completed');`), 'FORBIDDEN');
    check('F10 audit records recognition', value(sr(`select count(*) from public.organization_challenge_audit where action='recognize';`)) === '1');
    // grants
    for (const fn of [`save_conversation_attempt('${ALICE}',null,0,'x',1,'guided','[]'::jsonb,false,'{}'::jsonb,0,0)`, `verify_evolution_share(${h(2)})`, `recognize_organization_challenge('${OWNER}','${ORG}','${ch}','${ALICE}','completed')`])
      expectError('authenticated cannot call ' + fn.split('(')[0], asUser(ALICE, `select public.${fn};`), 'permission denied');
    const down = psql('reset role; ' + followups.down);
    check('rollback applies and restores previous contracts', down.status === 0 && value(`reset role; select to_regclass('public.prisma_conversation_attempts') is null and to_regclass('public.evolution_share_cards') is null and to_regprocedure('public.create_skillproof_link(uuid,uuid,bytea,integer)') is not null;`) === 't', down.stderr);
    out.status = out.checks.every(c => c.result === 'PASS') ? 'PASS' : 'FAIL';
    done(out.status === 'PASS' ? 0 : 1);
  }
}
