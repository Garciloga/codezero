#!/usr/bin/env node
/**
 * REAL PostgreSQL QA for supabase/migrations/20261103120000_garciloga_evolution_skillproof.sql.
 * Opt-in, localhost-only disposable database; NEVER targets Supabase or production.
 *   SKILLPROOF_DISPOSABLE_CONFIRM=1 SKILLPROOF_LOCAL_PG_URL='postgresql://postgres@127.0.0.1:55432/garciloga_skillproof_disposable' node scripts/skillproof-db-check.mjs
 */
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = {suite: 'skillproof-postgres', sha: spawnSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).stdout.trim(), status: 'BLOCKED', checks: []};
const done = code => { process.stdout.write(JSON.stringify(out, null, 2) + '\n'); process.exitCode = code; };
let url; try { url = new URL(process.env.SKILLPROOF_LOCAL_PG_URL ?? ''); } catch {}
if (process.env.SKILLPROOF_DISPOSABLE_CONFIRM !== '1' || !url || !['127.0.0.1', 'localhost'].includes(url.hostname) || !/^\/garciloga_skillproof_disposable[a-z0-9_]*$/.test(url.pathname)) {
  out.reason = 'REQUIRES_LOCAL_DISPOSABLE_DATABASE'; done(2);
} else {
  const env = {PATH: process.env.PATH ?? '', PGCONNECT_TIMEOUT: '3', PGSSLMODE: 'disable', PGPASSWORD: decodeURIComponent(url.password)};
  const args = ['-X', '-w', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', url.hostname, '-p', url.port || '5432', '-U', decodeURIComponent(url.username) || 'postgres', '-d', url.pathname.slice(1)];
  const psql = sql => spawnSync('psql', args, {input: sql, env, encoding: 'utf8'});
  const check = (name, ok, detail) => out.checks.push({name, result: ok ? 'PASS' : 'FAIL', ...(ok ? {} : {detail})});
  const expectError = (name, sql, code) => { const r = psql(sql); check(name, r.status !== 0 && r.stderr.includes(code), r.stderr.trim() || r.stdout.trim()); };
  const value = sql => { const r = psql(sql); if (r.status !== 0) throw Error(r.stderr); return r.stdout.trim(); };
  const migration = readFileSync(resolve(root, 'supabase/migrations/20261103120000_garciloga_evolution_skillproof.sql'), 'utf8');
  const rollback = readFileSync(resolve(root, 'supabase/rollbacks/20261103120000_garciloga_evolution_skillproof.down.sql'), 'utf8');
  const [ORG, OTHER] = ['00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000a2'];
  const [OWNER, MGR, ALICE, BOB, OUT, MGR2] = [1, 2, 3, 4, 5, 6].map(i => '00000000-0000-4000-8000-00000000000' + i);
  const ev = i => '00000000-0000-4000-8000-0000000001' + String(i).padStart(2, '0');
  const stub = psql(rollback + `
    drop schema if exists codezero_private cascade; drop schema if exists auth cascade;
    drop table if exists public.learning_evidence_history, public.organization_memberships, public.organizations, public.profiles cascade;
    do $$ begin
      if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
      if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
      if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
    end $$;
    alter role service_role bypassrls; -- as in Supabase
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated, service_role; grant execute on function auth.uid() to authenticated, service_role;
    create schema codezero_private; grant usage on schema codezero_private to authenticated, service_role;
    create table public.profiles(id uuid primary key, status text not null default 'active');
    create table public.organizations(id uuid primary key, name text, active boolean not null default true);
    create table public.organization_memberships(organization_id uuid references public.organizations(id), user_id uuid, role text, display_name text, active boolean not null default true, primary key(organization_id,user_id));
    create table codezero_private.organization_access(organization_id uuid, viewer_id uuid, target_id uuid, can_manage boolean not null default false, primary key(organization_id,viewer_id,target_id));
    grant select on codezero_private.organization_access to authenticated, service_role;
    create table public.learning_evidence_history(id uuid primary key, user_id uuid, organization_id uuid, independent_key text, competency_scores jsonb, review_source text, reviewed_by uuid, critical_errors text[] not null default '{}');
    grant select on public.profiles, public.organizations, public.organization_memberships, public.learning_evidence_history to authenticated, service_role;
    insert into public.profiles(id) values ('${OWNER}'),('${MGR}'),('${ALICE}'),('${BOB}'),('${OUT}'),('${MGR2}');
    insert into public.organizations values ('${ORG}','Acme',true),('${OTHER}','Otra',true);
    insert into public.organization_memberships values ('${ORG}','${OWNER}','owner','Dueña',true),('${ORG}','${MGR}','manager','Manager',true),('${ORG}','${ALICE}','learner','Alice',true),('${ORG}','${BOB}','learner','Bob',true),('${ORG}','${MGR2}','manager','Manager 2',true),('${OTHER}','${OUT}','owner','Fuera',true);
    insert into codezero_private.organization_access values ('${ORG}','${MGR}','${ALICE}',false);
    insert into public.learning_evidence_history values
      ('${ev(1)}','${ALICE}','${ORG}','case-a','{"negotiation":3}','manager','${MGR}','{}'),
      ('${ev(2)}','${ALICE}','${ORG}','case-b','{"negotiation":3}','admin','${OWNER}','{}'),
      ('${ev(3)}','${ALICE}','${ORG}','case-a','{"negotiation":3}','manager','${MGR}','{}'),
      ('${ev(4)}','${ALICE}','${ORG}','case-c','{"negotiation":3}','self',null,'{}'),
      ('${ev(5)}','${ALICE}','${ORG}','case-d','{"negotiation":3}','manager','${MGR}','{"omitted risk"}'),
      ('${ev(6)}','${BOB}','${ORG}','case-a','{"negotiation":3}','manager','${OWNER}','{}'),
      ('${ev(7)}','${ALICE}','${ORG}','case-e','{"data":3}','admin','${OWNER}','{}'),
      ('${ev(8)}','${ALICE}','${ORG}','case-f','{"data":3}','manager','${MGR2}','{}'),
      ('${ev(9)}','${ALICE}','${ORG}','case-g','{"negotiation":4}','manager','${MGR2}','{}');`);
  if (stub.status !== 0) { out.reason = 'STUB_FAILED'; out.detail = stub.stderr; done(1); }
  else {
    const applied = psql(migration);
    check('migration applies', applied.status === 0, applied.stderr);
    const sr = sql => `set role service_role; ${sql}`;
    const asUser = (u, sql) => `set role authenticated; set request.jwt.claim.sub = '${u}'; ${sql}`;
    const req = (actor, ids, comp = 'negotiation') => sr(`select public.request_skillproof('${actor}','${ORG}','${comp}',array[${ids.map(i => `'${ev(i)}'`).join(',')}]::uuid[]);`);
    expectError('one evidence is not enough', req(ALICE, [1]), 'INVALID_EVIDENCE');
    expectError('same independent case twice is not diverse', req(ALICE, [1, 3]), 'INVALID_EVIDENCE');
    expectError('self-reviewed evidence rejected', req(ALICE, [1, 4]), 'INVALID_EVIDENCE');
    expectError('evidence with critical errors rejected', req(ALICE, [1, 5]), 'INVALID_EVIDENCE');
    expectError('another person evidence rejected', req(ALICE, [1, 6]), 'INVALID_EVIDENCE');
    expectError('competency must be in every evidence', req(ALICE, [1, 2], 'data'), 'INVALID_EVIDENCE');
    expectError('non-member cannot request', req(OUT, [1, 2]), 'FORBIDDEN');
    const proof = value(req(ALICE, [9, 1]));
    check('subject requests a proof with 2 validated, diverse cases', /^[0-9a-f-]{36}$/.test(proof), proof);
    expectError('only one active proof per competency', req(ALICE, [1, 2]), 'PROOF_EXISTS');
    const pinnedByOwner = value(req(ALICE, [7, 8], 'data'));
    const review = (actor, rev, d, reason = 'independent-review') => sr(`select public.review_skillproof('${actor}','${proof}',${rev},'${d}','${reason}');`);
    expectError('subject cannot approve own proof', review(ALICE, 1, 'approve'), 'FORBIDDEN');
    expectError('leader outside the access graph cannot review', review(MGR2, 1, 'approve'), 'FORBIDDEN');
    expectError('other organization cannot review', review(OUT, 1, 'approve'), 'FORBIDDEN');
    expectError('reviewer of pinned evidence cannot approve', review(MGR, 1, 'approve'), 'FORBIDDEN');
    expectError('stale revision rejected', review(OWNER, 9, 'approve'), 'STALE_REVISION');
    expectError('free-text reasons rejected', review(OWNER, 1, 'approve', 'Muy bien!'), 'INVALID_INPUT');
    expectError('cannot revoke a pending proof', review(OWNER, 1, 'revoke'), 'INVALID_TRANSITION');
    expectError('owner who reviewed a pinned evidence cannot approve it', sr(`select public.review_skillproof('${OWNER}','${pinnedByOwner}',1,'approve','x');`), 'FORBIDDEN');
    check('independent owner approves', value(review(OWNER, 1, 'approve')) === '2');
    check('subject sees own proofs', value(asUser(ALICE, `select count(*) from public.skillproof_proofs;`)) === '2');
    check('manager with access sees them', value(asUser(MGR, `select count(*) from public.skillproof_proofs;`)) === '2');
    check('manager without access does not', value(asUser(MGR2, `select count(*) from public.skillproof_proofs;`)) === '0');
    check('other organization does not', value(asUser(OUT, `select count(*) from public.skillproof_proofs;`)) === '0');
    const hash = n => `decode(lpad('${n}',64,'0'),'hex')`;
    expectError('only the subject creates links', sr(`select public.create_skillproof_link('${OWNER}','${proof}',${hash(1)},30);`), 'NOT_FOUND');
    expectError('link lifetime bounded to 90 days', sr(`select public.create_skillproof_link('${ALICE}','${proof}',${hash(1)},91);`), 'INVALID_INPUT');
    const link = value(sr(`select public.create_skillproof_link('${ALICE}','${proof}',${hash(1)},30);`));
    check('subject creates expiring link', /^[0-9a-f-]{36}$/.test(link), link);
    const verify = n => value(sr(`select public.verify_skillproof_link(${hash(n)})->>'state';`));
    check('valid link verifies', verify(1) === 'valid');
    check('unknown token not found', verify(9) === 'not_found');
    check('verification exposes no ids', !value(sr(`select public.verify_skillproof_link(${hash(1)})::text;`)).includes(ALICE));
    check('links invisible to others', value(asUser(MGR, `select count(*) from public.skillproof_links;`)) === '0');
    value(sr(`select public.create_skillproof_link('${ALICE}','${proof}',${hash(2)},30);`));
    value(sr(`select public.revoke_skillproof_link('${ALICE}','${link}');`));
    check('revoked link reports revoked', verify(1) === 'revoked');
    psql(`reset role; update public.skillproof_links set created_at=now()-interval '10 days', expires_at=now()-interval '1 day' where token_hash=${hash(2)};`);
    check('expired link reports expired', verify(2) === 'expired');
    value(sr(`select public.create_skillproof_link('${ALICE}','${proof}',${hash(3)},30);`));
    check('approved proof revoked by owner', value(review(OWNER, 2, 'revoke', 'evidence-withdrawn')) === '3');
    check('revoking the proof revokes its links', verify(3) === 'revoked');
    expectError('cannot share a revoked proof', sr(`select public.create_skillproof_link('${ALICE}','${proof}',${hash(4)},30);`), 'INVALID_TRANSITION');
    check('new request allowed after revocation', /^[0-9a-f-]{36}$/.test(value(req(ALICE, [1, 2]))));
    expectError('authenticated cannot call functions', asUser(ALICE, `select public.verify_skillproof_link(${hash(1)});`), 'permission denied');
    expectError('authenticated cannot write tables', asUser(ALICE, `update public.skillproof_proofs set status='approved';`), 'permission denied');
    check('audit trail recorded', Number(value(sr(`select count(*) from public.skillproof_events;`))) >= 7);
    const down = psql('reset role; ' + rollback);
    check('rollback applies cleanly', down.status === 0 && value(`reset role; select to_regclass('public.skillproof_proofs') is null;`) === 't', down.stderr);
    out.status = out.checks.every(c => c.result === 'PASS') ? 'PASS' : 'FAIL';
    done(out.status === 'PASS' ? 0 : 1);
  }
}
