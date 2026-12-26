#!/usr/bin/env node
/**
 * REAL PostgreSQL QA for supabase/migrations/20261031080000_prisma_season_attempts.sql.
 * Opt-in, localhost-only disposable database; NEVER targets Supabase or production.
 *   PRISMA_F4_DISPOSABLE_CONFIRM=1 \
 *   PRISMA_F4_LOCAL_PG_URL='postgresql://postgres@127.0.0.1:55432/garciloga_prisma_disposable_f4' \
 *   node scripts/prisma-season-db-check.mjs
 */
import {spawn,spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = {suite: 'prisma-f4-season-postgres', sha: spawnSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).stdout.trim(), status: 'BLOCKED', checks: []};
const done = code => { process.stdout.write(JSON.stringify(out, null, 2) + '\n'); process.exitCode = code; };
let url; try { url = new URL(process.env.PRISMA_F4_LOCAL_PG_URL ?? ''); } catch {}
if (process.env.PRISMA_F4_DISPOSABLE_CONFIRM !== '1' || !url || !['127.0.0.1', 'localhost'].includes(url.hostname) || !/^\/garciloga_prisma_disposable_[a-z0-9_]+$/.test(url.pathname)) {
  out.reason = 'REQUIRES_LOCAL_DISPOSABLE_DATABASE'; done(2);
} else {
  const env = {PATH: process.env.PATH ?? '', PGCONNECT_TIMEOUT: '3', PGSSLMODE: 'disable', PGPASSWORD: decodeURIComponent(url.password)};
  const args = ['-X', '-w', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', url.hostname, '-p', url.port || '5432', '-U', decodeURIComponent(url.username) || 'postgres', '-d', url.pathname.slice(1)];
  const psql = sql => spawnSync('psql', args, {input: sql, env, encoding: 'utf8'});
  const psqlAsync = sql => new Promise(res => { const p = spawn('psql', args, {env}); let o = ''; p.stdout.on('data', d => o += d); p.on('close', code => res({code, stdout: o})); p.stdin.end(sql); });
  const check = (name, ok, detail) => out.checks.push({name, result: ok ? 'PASS' : 'FAIL', ...(ok ? {} : {detail})});
  const migration = readFileSync(resolve(root, 'supabase/migrations/20261031080000_prisma_season_attempts.sql'), 'utf8');
  const rollback = readFileSync(resolve(root, 'supabase/rollbacks/20261031080000_prisma_season_attempts.down.sql'), 'utf8');
  const listing = readFileSync(resolve(root, 'supabase/migrations/20261031100000_prisma_season_attempts_owner_list.sql'), 'utf8');
  const listingDown = readFileSync(resolve(root, 'supabase/rollbacks/20261031100000_prisma_season_attempts_owner_list.down.sql'), 'utf8');
  const A = '00000000-0000-4000-8000-000000000001', B = '00000000-0000-4000-8000-000000000002';
  const attempt = (id, owner, revision) => JSON.stringify({attemptId: id, ownerId: owner, role: 'employee', experience: 'new', comparisonAuthorized: false, revision, runs: [{chapterKey: 'pe-s01-c1', scenarioId: 'x', version: 1, commands: []}]});
  const store = (actor, action, id, expected, att) => `select public.prisma_season_attempt_store('${actor}','${action}','${id}',${expected ?? 'null'},${att ? `'${att}'::jsonb` : 'null'});`;
  const stub = psql(`
    drop schema if exists codezero_private cascade; drop table if exists public.profiles cascade;
    do $$ begin
      if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
      if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
      if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
    end $$;
    create table public.profiles(id uuid primary key);
    insert into public.profiles values('${A}'),('${B}');`);
  check('disposable stub schema', stub.status === 0, stub.stderr);
  const first = psql(migration); check('migration applies on empty schema', first.status === 0, first.stderr);
  const again = psql(migration); check('migration is idempotent (re-apply over existing production table)', again.status === 0, again.stderr);
  const rls = psql(`select relrowsecurity from pg_class where oid='codezero_private.prisma_season_attempts'::regclass;`);
  check('RLS enabled on attempts table', rls.stdout.trim() === 't', rls.stdout);
  for (const role of ['anon', 'authenticated']) {
    const r = psql(`set role ${role}; ${store(A, 'read', 'a1')}`);
    check(`${role} cannot execute the store RPC`, r.status !== 0 && /permission denied/.test(r.stderr), r.stderr);
    const t = psql(`set role ${role}; select count(*) from codezero_private.prisma_season_attempts;`);
    check(`${role} cannot read the attempts table`, t.status !== 0, t.stdout);
  }
  const ins = psql(`set role service_role; ${store(A, 'save', 'a1', null, attempt('a1', A, 1))}`);
  check('service_role creates an attempt', /"applied": true/.test(ins.stdout), ins.stdout + ins.stderr);
  const dup = psql(`set role service_role; ${store(A, 'save', 'a1', null, attempt('a1', A, 1))}`);
  check('duplicate create is not applied', /"applied": false/.test(dup.stdout), dup.stdout);
  const foreign = psql(`set role service_role; ${store(B, 'read', 'a1')}`);
  check('another user cannot read the attempt', /"attempt": null/.test(foreign.stdout), foreign.stdout);
  const steal = psql(`set role service_role; ${store(B, 'save', 'a1', 1, attempt('a1', B, 2))}`);
  check('another user cannot overwrite the attempt', /"applied": false/.test(steal.stdout), steal.stdout + steal.stderr);
  const spoof = psql(`set role service_role; ${store(B, 'save', 'a1', 1, attempt('a1', A, 2))}`);
  check('ownerId spoofing is rejected', spoof.status !== 0 && /INVALID_ATTEMPT/.test(spoof.stderr), spoof.stderr);
  const skip = psql(`set role service_role; ${store(A, 'save', 'a1', 1, attempt('a1', A, 5))}`);
  check('revision must advance by exactly one', /"applied": false/.test(skip.stdout), skip.stdout);
  // Concurrency: 12 parallel sessions race the same expected revision; exactly one may win.
  const race = await Promise.all(Array.from({length: 12}, () => psqlAsync(`set role service_role; ${store(A, 'save', 'a1', 1, attempt('a1', A, 2))}`)));
  const wins = race.filter(r => /"applied": true/.test(r.stdout)).length;
  check('concurrent saves: exactly one of 12 applies (optimistic concurrency)', wins === 1, {wins});
  const final = psql(`select revision from codezero_private.prisma_season_attempts where id='a1';`);
  check('stored revision advanced once', final.stdout.trim() === '2', final.stdout);
  const fk = psql(`set role service_role; ${store('00000000-0000-4000-8000-000000000099', 'save', 'a2', null, attempt('a2', '00000000-0000-4000-8000-000000000099', 1))}`);
  check('unknown profile cannot own an attempt', fk.status !== 0, fk.stdout);
  const lm = psql(listing + listing); check('owner-list migration applies idempotently', lm.status === 0, lm.stderr);
  const mine = psql(`set role service_role; select jsonb_array_length(public.prisma_season_attempts_for_owner('${A}',10));`);
  check('owner lists own attempts', mine.stdout.trim() === '1', mine.stdout + mine.stderr);
  const theirs = psql(`set role service_role; select jsonb_array_length(public.prisma_season_attempts_for_owner('${B}',10));`);
  check('another user lists none of them', theirs.stdout.trim() === '0', theirs.stdout);
  for (const role of ['anon', 'authenticated']) {
    const r = psql(`set role ${role}; select public.prisma_season_attempts_for_owner('${A}',10);`);
    check(`${role} cannot list attempts`, r.status !== 0 && /permission denied/.test(r.stderr), r.stderr);
  }
  const ld = psql(listingDown); check('owner-list rollback applies', ld.status === 0, ld.stderr);
  const down = psql(rollback); check('rollback script applies', down.status === 0, down.stderr);
  const gone = psql(`select to_regclass('codezero_private.prisma_season_attempts') is null;`);
  check('rollback removes table', gone.stdout.trim() === 't', gone.stdout);
  const reapply = psql(migration + listing); check('migrations re-apply after rollback', reapply.status === 0, reapply.stderr);
  out.status = out.checks.every(c => c.result === 'PASS') ? 'PASS' : 'FAIL';
  done(out.status === 'PASS' ? 0 : 1);
}
