#!/usr/bin/env node
/**
 * REAL PostgreSQL QA for supabase/migrations/20261030200000_prisma_campaign_runs.sql.
 * Opt-in, localhost-only disposable database; NEVER targets Supabase or production.
 * Usage:
 *   PRISMA_F1_DISPOSABLE_CONFIRM=1 \
 *   PRISMA_F1_LOCAL_PG_URL='postgresql://postgres@127.0.0.1:55432/garciloga_prisma_disposable_f1' \
 *   node scripts/prisma-campaign-db-check.mjs
 * Prints PASS/FAIL/BLOCKED per check as JSON. Never drops databases.
 */
import {spawn, spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {replayCampaign, stateDigest} from '../lib/detroid/causal-campaign.ts';
import {PRISMA_SUPPLIER_CAMPAIGN as def} from '../lib/detroid/scenarios/prisma-supplier-campaign.ts';

const root = resolve(import.meta.dirname, '..');
const out = {suite: 'prisma-f1-campaign-runs-postgres', sha: spawnSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).stdout.trim(), status: 'BLOCKED', checks: []};
const done = code => { process.stdout.write(JSON.stringify(out, null, 2) + '\n'); process.exitCode = code; };
let url;
try { url = new URL(process.env.PRISMA_F1_LOCAL_PG_URL ?? ''); } catch {}
if (process.env.PRISMA_F1_DISPOSABLE_CONFIRM !== '1' || !url || !['127.0.0.1', 'localhost'].includes(url.hostname) || !/^\/garciloga_prisma_disposable_[a-z0-9_]+$/.test(url.pathname)) {
  out.reason = 'REQUIRES_LOCAL_DISPOSABLE_DATABASE'; done(2);
} else {
  const env = {PATH: process.env.PATH ?? '', PGCONNECT_TIMEOUT: '3', PGSSLMODE: 'disable', PGPASSWORD: decodeURIComponent(url.password)};
  const args = ['-X', '-w', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', url.hostname, '-p', url.port || '5432', '-U', decodeURIComponent(url.username) || 'postgres', '-d', url.pathname.slice(1)];
  const psql = sql => spawnSync('psql', args, {input: sql, env, encoding: 'utf8'});
  const psqlAsync = sql => new Promise(res => { const p = spawn('psql', args, {env}); let o = '', e = ''; p.stdout.on('data', d => o += d); p.stderr.on('data', d => e += d); p.on('close', status => res({status, stdout: o, stderr: e})); p.stdin.end(sql); });
  const J = r => { try { return JSON.parse(r.stdout.slice(r.stdout.indexOf("{"))); } catch { return {}; } };
  const check = (name, ok, detail) => out.checks.push({name, result: ok ? 'PASS' : 'FAIL', ...(ok ? {} : {detail})});
  const ORG1 = '00000000-0000-4000-8000-000000000101', ORG2 = '00000000-0000-4000-8000-000000000102';
  const U1 = '00000000-0000-4000-8000-000000000001', U2 = '00000000-0000-4000-8000-000000000002', U3 = '00000000-0000-4000-8000-000000000003';
  const LEAD = '00000000-0000-4000-8000-000000000010', SUP = '00000000-0000-4000-8000-000000000011', PEER = '00000000-0000-4000-8000-000000000012', ADMIN = '00000000-0000-4000-8000-000000000013', LEAD2 = '00000000-0000-4000-8000-000000000014';
  const cmd = (node, choice, requestId) => ({requestId, node, choice, reason: 'Comparé costos, riesgos y relaciones antes de decidir.', confidence: 60, assistance: 'independent'});
  const digest = cmds => stateDigest(replayCampaign(def, cmds));
  const progress = cmds => { const st = replayCampaign(def, cmds); return {chapter: st.chapter, month: st.month, decisions: st.decisions.length, finished: st.finished}; };
  const run = (org, owner, revision, commands) => ({id: 'run1', organizationId: org, ownerId: owner, campaignId: def.id, campaignVersion: def.version, revision, commands, stateDigest: digest(commands), progress: progress(commands)});
  const q = v => `'${JSON.stringify(v).replaceAll("'", "''")}'`;
  const store = (actor, org, action, expected, value) => `set role service_role; select public.prisma_campaign_run_store('${actor}','${org}','${action}','run1',${expected ?? 'null'},${value ? q(value) + '::jsonb' : 'null'});`;

  // Minimal Supabase-shaped prerequisites for an isolated database.
  const stub = psql(`
    do $$ begin
      if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
      if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
      if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
    end $$;
    create table if not exists public.profiles(id uuid primary key, status text not null default 'active');
    create table if not exists public.organizations(id uuid primary key);
    create table if not exists public.organization_memberships(organization_id uuid references public.organizations(id), user_id uuid, active boolean not null default true, role text not null default 'learner', reports_to uuid, display_name text not null default 'Persona', primary key(organization_id,user_id));
    grant usage on schema public to service_role, authenticated;
    grant select on public.profiles, public.organization_memberships to service_role;
    grant update on public.profiles, public.organization_memberships to service_role;
    insert into public.profiles values ('${U1}','active'),('${U2}','active'),('${U3}','active'),('${LEAD}','active'),('${SUP}','active'),('${PEER}','active'),('${ADMIN}','active'),('${LEAD2}','active') on conflict do nothing;
    insert into public.organizations values ('${ORG1}'),('${ORG2}') on conflict do nothing;
    insert into public.organization_memberships(organization_id,user_id,active,role,reports_to,display_name) values
      ('${ORG1}','${LEAD}',true,'manager',null,'Líder'),('${ORG1}','${SUP}',true,'supervisor','${LEAD}','Supervisora'),
      ('${ORG1}','${U1}',true,'learner','${SUP}','Empleado'),('${ORG1}','${PEER}',true,'learner','${LEAD2}','Compañera'),
      ('${ORG1}','${LEAD2}',true,'manager',null,'Líder 2'),('${ORG1}','${ADMIN}',true,'admin',null,'Admin'),
      ('${ORG2}','${U2}',true,'admin',null,'Admin org 2'),('${ORG1}','${U3}',false,'admin',null,'Inactivo') on conflict do nothing;`);
  if (stub.status !== 0) { out.reason = stub.stderr.trim(); done(2); }
  else {
    const mig = readFileSync(resolve(root, 'supabase/migrations/20261030200000_prisma_campaign_runs.sql'), 'utf8');
    const applied = psql(mig);
    check('migration applies on clean database', applied.status === 0, applied.stderr);
    const again = psql(mig);
    check('re-apply refuses with RECONCILE guard', again.status !== 0 && /PREEXISTS_RECONCILE_FIRST/.test(again.stderr), again.stderr);

    const ins = psql(store(U1, ORG1, 'insert', null, run(ORG1, U1, 0, [])));
    check('insert initial run', ins.status === 0 && J(ins).applied === true, ins.stderr || ins.stdout);
    const dup = psql(store(U1, ORG1, 'insert', null, run(ORG1, U1, 0, [])));
    check('duplicate insert is not applied', dup.status === 0 && J(dup).applied === false, dup.stderr);
    const c1 = [cmd('c1-supplier', 'exclusive', 'a1')];
    const cas = psql(store(U1, ORG1, 'compare_and_swap', 0, run(ORG1, U1, 1, c1)));
    check('CAS appends one command', cas.status === 0 && J(cas).run?.revision === 1, cas.stderr);
    const stale = psql(store(U1, ORG1, 'compare_and_swap', 0, run(ORG1, U1, 1, c1)));
    check('stale CAS is not applied', stale.status === 0 && J(stale).applied === false, stale.stderr);
    const rewrite = psql(store(U1, ORG1, 'compare_and_swap', 1, run(ORG1, U1, 2, [cmd('c1-supplier', 'diversify', 'a1'), cmd('c1-team', 'hire', 'a2')])));
    check('history rewrite rejected (HISTORY_CONFLICT)', rewrite.status !== 0 && /HISTORY_CONFLICT/.test(rewrite.stderr), rewrite.stderr);
    const twoAtOnce = psql(store(U1, ORG1, 'compare_and_swap', 1, run(ORG1, U1, 2, [...c1, cmd('c1-team', 'hire', 'a2'), cmd('c2-renewal', 'accept_renewal', 'a3')])));
    check('appending two commands rejected', twoAtOnce.status !== 0 && /HISTORY_CONFLICT/.test(twoAtOnce.stderr), twoAtOnce.stderr);
    const other = psql(store(U2, ORG2, 'read', null, null));
    check('other organization reads nothing', other.status === 0 && J(other).run === null, other.stderr);
    const crossOrg = psql(store(U2, ORG1, 'read', null, null));
    check('non-member of org is FORBIDDEN (42501)', crossOrg.status !== 0 && /FORBIDDEN/.test(crossOrg.stderr), crossOrg.stderr);
    const inactive = psql(store(U3, ORG1, 'read', null, null));
    check('inactive membership is FORBIDDEN', inactive.status !== 0 && /FORBIDDEN/.test(inactive.stderr), inactive.stderr);
    const spoof = psql(store(U2, ORG2, 'insert', null, run(ORG1, U1, 0, [])));
    check('payload org/owner spoofing rejected', spoof.status !== 0 && /INVALID_RUN/.test(spoof.stderr), spoof.stderr);
    const client = psql(`set role authenticated; select count(*) from codezero_private.prisma_campaign_runs;`);
    check('authenticated role cannot read table', client.status !== 0 && /permission denied/.test(client.stderr), client.stderr);
    const clientFn = psql(`set role authenticated; select public.prisma_campaign_run_store('${U1}','${ORG1}','read','run1');`);
    check('authenticated role cannot execute store', clientFn.status !== 0 && /permission denied/.test(clientFn.stderr), clientFn.stderr);
    const del = psql(`set role service_role; delete from codezero_private.prisma_campaign_runs;`);
    check('service_role cannot delete history', del.status !== 0 && /permission denied/.test(del.stderr), del.stderr);

    // 20 concurrent clients race the same revision with distinct commands: exactly one wins.
    const racers = await Promise.all(Array.from({length: 20}, (_, i) =>
      psqlAsync(store(U1, ORG1, 'compare_and_swap', 1, run(ORG1, U1, 2, [...c1, cmd('c1-team', i % 2 ? 'hire' : 'crunch', `race${i}`)])))));
    const wins = racers.filter(r => r.status === 0 && J(r).applied === true).length;
    const unexpected = racers.filter(r => r.status !== 0).length;
    const final = J(psql(store(U1, ORG1, 'read', null, null))).run;
    check('20 parallel CAS: exactly one applied, no errors, no lost update', wins === 1 && unexpected === 0 && final.revision === 2 && final.commands.length === 2, {wins, unexpected, revision: final.revision});
    check('stored digest equals deterministic replay of stored commands', final.state_digest === digest(final.commands), final.state_digest);

    // Recovery: tampered digest is detected by replay and repaired via CAS without changing history.
    psql(`update codezero_private.prisma_campaign_runs set state_digest=repeat('0',64) where id='run1';`);
    const tampered = J(psql(store(U1, ORG1, 'read', null, null))).run;
    const repaired = psql(store(U1, ORG1, 'compare_and_swap', 2, {...run(ORG1, U1, 3, tampered.commands)}));
    const after = J(repaired).run;
    check('recovery repairs digest with history unchanged', tampered.state_digest !== digest(tampered.commands) && after?.state_digest === digest(tampered.commands) && JSON.stringify(after.commands) === JSON.stringify(tampered.commands), repaired.stderr);

    // Oversight: progress for all members, content only for admins and the reporting chain.
    const ov = (actor, org, action, owner) => psql(`set role service_role; select public.prisma_campaign_oversight('${actor}','${org}','${action}',${owner ? `'${owner}'` : 'null'},${owner ? "'run1'" : 'null'});`);
    const board = ov(PEER, ORG1, 'progress');
    const rows = (() => { try { return JSON.parse(board.stdout.slice(board.stdout.indexOf('['))); } catch { return null; } })();
    check('peer sees progress summary of colleague', board.status === 0 && rows?.length === 1 && rows[0].progress.decisions === 2 && rows[0].displayName === 'Empleado', board.stderr || board.stdout);
    check('progress board never exposes commands or digest', board.status === 0 && !/commands|state_digest|reason|exclusive/.test(board.stdout), board.stdout);
    const peerRead = ov(PEER, ORG1, 'read', U1);
    check('learner cannot read a colleague campaign (FORBIDDEN)', peerRead.status !== 0 && /FORBIDDEN/.test(peerRead.stderr), peerRead.stderr);
    const supRead = ov(SUP, ORG1, 'read', U1), leadRead = ov(LEAD, ORG1, 'read', U1), adminRead = ov(ADMIN, ORG1, 'read', U1);
    check('direct supervisor reads report campaign', supRead.status === 0 && J(supRead).owner_id === U1, supRead.stderr);
    check('manager reads transitive report campaign', leadRead.status === 0 && J(leadRead).owner_id === U1, leadRead.stderr);
    check('admin reads any campaign in org', adminRead.status === 0 && J(adminRead).owner_id === U1, adminRead.stderr);
    const lead2Read = ov(LEAD2, ORG1, 'read', U1);
    check('manager outside the chain is FORBIDDEN', lead2Read.status !== 0 && /FORBIDDEN/.test(lead2Read.stderr), lead2Read.stderr);
    const foreignAdmin = ov(U2, ORG1, 'progress');
    check('admin of another org sees no progress (FORBIDDEN)', foreignAdmin.status !== 0 && /FORBIDDEN/.test(foreignAdmin.stderr), foreignAdmin.stderr);
    const inactiveAdmin = ov(U3, ORG1, 'read', U1);
    check('inactive admin is FORBIDDEN', inactiveAdmin.status !== 0 && /FORBIDDEN/.test(inactiveAdmin.stderr), inactiveAdmin.stderr);
    const leadWrite = psql(store(LEAD, ORG1, 'compare_and_swap', 3, {...run(ORG1, U1, 4, [...final.commands, cmd('c2-renewal', 'accept_renewal', 'x9')])}));
    check('leader cannot write a report campaign', leadWrite.status !== 0 && /INVALID_RUN/.test(leadWrite.stderr), leadWrite.stderr);
    const clientOv = psql(`set role authenticated; select public.prisma_campaign_oversight('${PEER}','${ORG1}','progress');`);
    check('authenticated role cannot execute oversight', clientOv.status !== 0 && /permission denied/.test(clientOv.stderr), clientOv.stderr);

    out.status = out.checks.every(c => c.result === 'PASS') ? 'PASS' : 'FAIL';
    done(out.status === 'PASS' ? 0 : 1);
  }
}
