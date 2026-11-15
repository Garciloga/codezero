#!/usr/bin/env node
/**
 * REAL PostgreSQL QA for supabase/migrations/20261114140000_commercial_recompute_preserve_manual_grants.sql (DRAFT).
 * Opt-in, localhost-only disposable database; NEVER targets Supabase or production.
 *   RECOMPUTE_DISPOSABLE_CONFIRM=1 \
 *   RECOMPUTE_LOCAL_PG_URL='postgresql://postgres@127.0.0.1:55432/garciloga_recompute_disposable' \
 *   node scripts/commercial-recompute-db-check.mjs
 * Order: the REAL commercial migration, then the CURRENT recompute (owner migration), then the draft fix.
 * It first proves the defect exists WITHOUT the fix, so a passing run cannot be a test that never looked.
 */
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = {suite: 'commercial-recompute-postgres', sha: spawnSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).stdout.trim(), status: 'BLOCKED', checks: []};
const done = code => { out.status = code === 0 ? (out.checks.every(c => c.result === 'PASS') ? 'PASS' : 'FAIL') : out.status; if (out.status === 'FAIL') code = 1; process.stdout.write(JSON.stringify(out, null, 2) + '\n'); process.exitCode = code; };
let url; try { url = new URL(process.env.RECOMPUTE_LOCAL_PG_URL ?? ''); } catch {}
if (process.env.RECOMPUTE_DISPOSABLE_CONFIRM !== '1' || !url || !['127.0.0.1', 'localhost'].includes(url.hostname) || !/^\/garciloga_recompute_disposable[a-z0-9_]*$/.test(url.pathname)) {
  out.reason = 'REQUIRES_LOCAL_DISPOSABLE_DATABASE'; done(2);
} else {
  const env = {PATH: process.env.PATH ?? '', PGCONNECT_TIMEOUT: '3', PGSSLMODE: 'disable', PGPASSWORD: decodeURIComponent(url.password)};
  const args = ['-X', '-w', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', url.hostname, '-p', url.port || '5432', '-U', decodeURIComponent(url.username) || 'postgres', '-d', url.pathname.slice(1)];
  const psql = sql => spawnSync('psql', args, {input: sql, env, encoding: 'utf8'});
  const check = (name, ok, detail) => out.checks.push({name, result: ok ? 'PASS' : 'FAIL', ...(ok ? {} : {detail})});
  const value = sql => { const r = psql(sql); if (r.status !== 0) throw Error(r.stderr); return r.stdout.trim(); };
  const read = p => readFileSync(resolve(root, p), 'utf8');
  const commercial = read('supabase/migrations/20261107090000_commercial_modules_entitlements.sql');
  const owner = read('supabase/migrations/20261108130000_platform_internal_owner_unrestricted.sql');
  const currentRecompute = owner.match(/CREATE OR REPLACE FUNCTION public\.commercial_recompute_entitlements[\s\S]*?\$function\$;/)?.[0] ?? '';
  const fix = read('supabase/migrations/20261114140000_commercial_recompute_preserve_manual_grants.sql');
  const fixDown = read('supabase/rollbacks/20261114140000_commercial_recompute_preserve_manual_grants.down.sql');
  const id = n => '00000000-0000-4000-8000-0000000000' + String(n).padStart(2, '0');
  const OWNER = id(99), U2 = id(98);
  const HAND = ['launch_included_unbilled_20261104'];
  const sig = 'public.commercial_recompute_entitlements(uuid,text)';

  const reset = psql(`
    drop table if exists public.commercial_stripe_events, public.commercial_audit_log, public.organization_module_seats, public.organization_module_entitlements,
      public.organization_module_subscriptions, public.commercial_modules, public.organization_contracts, public.crm_accounts, public.platform_internal_organizations,
      public.organization_memberships, public.organizations, public.profiles cascade;
    do $$ declare f record; begin
      for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and (p.proname like 'commercial\\_%' or p.proname='has_module_access')
      loop execute 'drop function if exists '||f.sig||' cascade'; end loop;
    end $$;
    drop schema if exists codezero_private cascade; drop schema if exists auth cascade;
    do $$ begin
      if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
      if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
      if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
    end $$;
    alter role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key, email_confirmed_at timestamptz default now());
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated, service_role; grant execute on function auth.uid() to authenticated, service_role;
    create schema codezero_private; grant usage on schema codezero_private to authenticated, service_role;
    create table public.profiles(id uuid primary key, status text not null default 'active', role text not null default 'learner');
    create table public.organizations(id uuid primary key, active boolean not null default true);
    create table public.organization_memberships(organization_id uuid references public.organizations(id), user_id uuid, role text, active boolean not null default true, primary key(organization_id,user_id));
    create table public.crm_accounts(organization_id uuid, stage text, closed_at timestamptz, lost_reason text, updated_at timestamptz default now());
    create table public.organization_contracts(organization_id uuid primary key references public.organizations(id), reference text, seat_limit int not null default 5, valid_until timestamptz not null, active boolean not null default true, plan_name text, recorded_by uuid);
    create table public.platform_internal_organizations(organization_id uuid primary key, platform_owner_id uuid, internal_key text, enabled boolean not null default true);
    create function codezero_private.platform_internal_org(p_org uuid) returns boolean language sql stable security definer set search_path to '' as $f$
     select exists(select 1 from public.platform_internal_organizations i join public.organizations o on o.id=i.organization_id and o.active
      join public.profiles p on p.id=i.platform_owner_id and p.status='active' and p.role='owner' join auth.users u on u.id=p.id and u.email_confirmed_at is not null
      where i.organization_id=p_org and i.internal_key='garciloga_platform' and i.enabled) $f$;
    insert into auth.users(id) values ('${OWNER}'),('${U2}');
    insert into public.profiles(id,role) values ('${OWNER}','owner'),('${U2}','learner');`);
  if (reset.status !== 0) { out.reason = 'STUB_FAILED'; out.detail = reset.stderr; done(1); }
  else {
    const c = psql(commercial); check('REAL commercial migration applies', c.status === 0, c.stderr);
    check('the CURRENT recompute definition was found in the owner migration', currentRecompute.includes('platform_internal_org'));
    const cr = psql(currentRecompute); check('CURRENT recompute (internal-org guard) applies', cr.status === 0, cr.stderr);
    const org = (n, extra = '') => value(`insert into public.organizations(id) values('${id(n)}') on conflict do nothing; ${extra} select 1;`);
    const hand = (n, key = 'performance_reviews', sources = HAND) => value(`insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,active,sources) values('${id(n)}','${key}',0,'infinity',true,'{${sources.join(',')}}'::text[]) on conflict do nothing; select 1;`);
    const stripeSub = (n, key = 'ai_tutor', status = 'active') => value(`insert into public.organization_module_subscriptions(organization_id,module_key,source,status,quantity,current_period_end) values('${id(n)}','${key}','stripe','${status}',1,now()+interval '20 days') on conflict(organization_id,module_key,source) do update set status=excluded.status; select 1;`);
    const active = (n, key) => value(`select coalesce((select active::text from public.organization_module_entitlements where organization_id='${id(n)}' and entitlement_key='${key}'),'absent');`);
    const recompute = n => value(`select ${sig.replace('(uuid,text)', '')}('${id(n)}','test');`);
    const attrs = () => value(`select prosecdef::text||'|'||coalesce(proconfig::text,'')||'|'||has_function_privilege('service_role','${sig}','execute')::text||'|'||has_function_privilege('authenticated','${sig}','execute')::text||'|'||has_function_privilege('anon','${sig}','execute')::text from pg_proc where oid='${sig}'::regprocedure;`);
    const attrsBefore = attrs();

    // ── Baseline: the defect exists WITHOUT the fix ───────────────────────────
    org(1); hand(1); stripeSub(1); recompute(1);
    check('BASELINE (without the fix): a Stripe event revokes a hand-granted right', active(1, 'performance_reviews') === 'false');

    // ── Apply the draft fix ────────────────────────────────────────────────────
    const f = psql(fix); check('fix migration applies', f.status === 0, f.stderr);
    check('signature, SECURITY DEFINER, search_path and privileges are unchanged', attrs() === attrsBefore, attrsBefore + ' -> ' + attrs());
    check('service_role keeps execute; authenticated and anon still cannot call it', /\|true\|false\|false$/.test(attrs()), attrs());

    // A1: Stripe event · A2: expiry cron · A3: control · A4: internal org
    org(11); hand(11); stripeSub(11); const n11 = recompute(11);
    check('Stripe event: the hand-granted right survives', active(11, 'performance_reviews') === 'true');
    check('Stripe event: the derived right is granted as before', active(11, 'ai_tutor') === 'true' && n11 === '1', n11);
    org(12, `insert into public.organization_memberships values('${id(12)}','${U2}','learner',true) on conflict do nothing;`);
    hand(12);
    value(`insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,active,sources) values('${id(12)}','technical_teams',3,now()-interval '1 day',true,'{technical_teams:stripe}');
           insert into public.organization_module_seats(organization_id,entitlement_key,user_id,assigned_by) values('${id(12)}','technical_teams','${U2}','${U2}'); select 1;`);
    const expired = value(`select public.commercial_expire_entitlements();`);
    check('expiry cron: the hand-granted right survives', active(12, 'performance_reviews') === 'true');
    check('expiry cron: the expired DERIVED right is still revoked', active(12, 'technical_teams') === 'false' && Number(expired) >= 1, expired);
    check('revoking a derived right still releases its seats', value(`select count(*) from public.organization_module_seats where organization_id='${id(12)}';`) === '0');
    check('the revocation is still audited', value(`select count(*) from public.commercial_audit_log where organization_id='${id(12)}' and action='entitlement_revoked' and subject='technical_teams';`) === '1');
    check('the hand-granted right was never audited as revoked', value(`select count(*) from public.commercial_audit_log where action='entitlement_revoked' and subject='performance_reviews' and organization_id in ('${id(11)}','${id(12)}');`) === '0');
    org(13); hand(13); check('control org without events is untouched', active(13, 'performance_reviews') === 'true');
    org(14); hand(14); hand(14, 'time_tracking', ['platform_internal_no_charge']);
    value(`insert into public.platform_internal_organizations values('${id(14)}','${OWNER}','garciloga_platform',true); select 1;`);
    check('internal org: recompute still returns 0 and changes nothing', recompute(14) === '0' && active(14, 'performance_reviews') === 'true' && active(14, 'time_tracking') === 'true');

    // Only hand-granted rights, and idempotence
    org(15); hand(15); hand(15, 'company_workspace', ['platform_no_charge']);
    check('an org with only hand-granted rights: recompute changes nothing', recompute(15) === '0' && active(15, 'performance_reviews') === 'true' && active(15, 'company_workspace') === 'true');
    check('recompute is idempotent', recompute(11) === '0');

    // Mixed sources: hand-granted AND derived
    org(16); hand(16, 'ai_tutor', ['manual_grant_20261115']); stripeSub(16); recompute(16);
    const mixed = value(`select sources::text from public.organization_module_entitlements where organization_id='${id(16)}' and entitlement_key='ai_tutor';`);
    check('mixed sources keep the manual marker next to the derived one', mixed.includes('manual_grant_20261115') && mixed.includes('ai_tutor:stripe'), mixed);
    value(`update public.organization_module_subscriptions set status='canceled' where organization_id='${id(16)}' and module_key='ai_tutor'; select 1;`);
    recompute(16);
    check('when the subscription lapses a manually granted right stays active', active(16, 'ai_tutor') === 'true');

    // Derived-only rights are revoked exactly as before
    org(17); stripeSub(17); recompute(17);
    value(`update public.organization_module_subscriptions set status='canceled' where organization_id='${id(17)}' and module_key='ai_tutor'; select 1;`);
    const n17 = recompute(17);
    check('a purely derived right is still revoked when its subscription ends', active(17, 'ai_tutor') === 'false' && n17 === '1', n17);
    org(18); stripeSub(18); recompute(18);
    check('the grant keeps the exact period end of the subscription', value(`select (e.valid_until=s.current_period_end)::text from public.organization_module_entitlements e join public.organization_module_subscriptions s on s.organization_id=e.organization_id where e.organization_id='${id(18)}' and e.entitlement_key='ai_tutor';`) === 'true');

    // ── Rollback and re-apply ─────────────────────────────────────────────────
    const rb = psql(fixDown); check('rollback applies', rb.status === 0, rb.stderr);
    check('rollback restores the previous attributes exactly', attrs() === attrsBefore);
    org(21); hand(21); stripeSub(21); recompute(21);
    check('after rollback the previous behavior is back (manual right revoked)', active(21, 'performance_reviews') === 'false');
    const again = psql(fix); check('fix re-applies after rollback', again.status === 0, again.stderr);
    org(22); hand(22); stripeSub(22); recompute(22);
    check('after re-applying, manual rights are protected again', active(22, 'performance_reviews') === 'true');
    psql(fixDown);
    done(0);
  }
}
