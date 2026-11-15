#!/usr/bin/env node
/**
 * REAL PostgreSQL QA for supabase/migrations/20261114120000_internal_missions_market.sql (DRAFT).
 * Opt-in, localhost-only disposable database; NEVER targets Supabase or production.
 *   MISSIONS_DISPOSABLE_CONFIRM=1 \
 *   MISSIONS_LOCAL_PG_URL='postgresql://postgres@127.0.0.1:55432/garciloga_missions_disposable' \
 *   node scripts/internal-missions-db-check.mjs
 * Applies the existing challenge-bank migration first (same dependency order as production would need).
 */
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = {suite: 'internal-missions-postgres', sha: spawnSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).stdout.trim(), status: 'BLOCKED', checks: []};
const done = code => { out.status = code === 0 ? (out.checks.every(c => c.result === 'PASS') ? 'PASS' : 'FAIL') : out.status; if (out.status === 'FAIL') code = 1; process.stdout.write(JSON.stringify(out, null, 2) + '\n'); process.exitCode = code; };
let url; try { url = new URL(process.env.MISSIONS_LOCAL_PG_URL ?? ''); } catch {}
if (process.env.MISSIONS_DISPOSABLE_CONFIRM !== '1' || !url || !['127.0.0.1', 'localhost'].includes(url.hostname) || !/^\/garciloga_missions_disposable[a-z0-9_]*$/.test(url.pathname)) {
  out.reason = 'REQUIRES_LOCAL_DISPOSABLE_DATABASE'; done(2);
} else {
  const env = {PATH: process.env.PATH ?? '', PGCONNECT_TIMEOUT: '3', PGSSLMODE: 'disable', PGPASSWORD: decodeURIComponent(url.password)};
  const args = ['-X', '-w', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', url.hostname, '-p', url.port || '5432', '-U', decodeURIComponent(url.username) || 'postgres', '-d', url.pathname.slice(1)];
  const psql = sql => spawnSync('psql', args, {input: sql, env, encoding: 'utf8'});
  const check = (name, ok, detail) => out.checks.push({name, result: ok ? 'PASS' : 'FAIL', ...(ok ? {} : {detail})});
  const expectError = (name, sql, code) => { const r = psql(sql); check(name, r.status !== 0 && r.stderr.includes(code), r.stderr.trim() || r.stdout.trim()); };
  const value = sql => { const r = psql(sql); if (r.status !== 0) throw Error(r.stderr); return r.stdout.trim(); };
  const read = p => readFileSync(resolve(root, p), 'utf8');
  const base = read('supabase/migrations/20261103110000_garciloga_evolution_challenge_bank.sql');
  const baseDown = read('supabase/rollbacks/20261103110000_garciloga_evolution_challenge_bank.down.sql');
  const commercial = read('supabase/migrations/20261107090000_commercial_modules_entitlements.sql');
  // The CURRENT recompute is the CREATE OR REPLACE in the owner migration (it adds the internal-org guard); test against it, not the original.
  const currentRecompute = read('supabase/migrations/20261108130000_platform_internal_owner_unrestricted.sql').match(/CREATE OR REPLACE FUNCTION public\.commercial_recompute_entitlements[\s\S]*?\$function\$;/)?.[0] ?? '';
  const migration = read('supabase/migrations/20261114120000_internal_missions_market.sql');
  const rollback = read('supabase/rollbacks/20261114120000_internal_missions_market.down.sql');
  const enterprise = read('supabase/migrations/20261114130000_internal_missions_enterprise_base.sql');
  const recomputeFix = read('supabase/migrations/20261114140000_commercial_recompute_preserve_manual_grants.sql');
  const recomputeFixDown = read('supabase/rollbacks/20261114140000_commercial_recompute_preserve_manual_grants.down.sql');
  const enterpriseDown = read('supabase/rollbacks/20261114130000_internal_missions_enterprise_base.down.sql');
  const [ORG, OTHER] = ['00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000a2'];
  const [OWNER, MGR, ALICE, BOB, OUT, CARA, DAVE, ERIN] = [1, 2, 3, 4, 5, 6, 7, 8].map(i => '00000000-0000-4000-8000-00000000000' + i);
  const [ORG_PRE, ORG_STRIPE, ORG_NONE] = ['00000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-0000000000a4', '00000000-0000-4000-8000-0000000000a5'];
  const asUser = (u, sql) => `set role authenticated; set request.jwt.claim.sub = '${u}'; ${sql}`;
  const svc = sql => `set role service_role; ${sql}`;

  const reset = psql(`
    drop table if exists public.commercial_stripe_events, public.commercial_audit_log, public.organization_module_seats, public.organization_module_entitlements,
      public.organization_module_subscriptions, public.commercial_modules, public.organization_contracts, public.crm_accounts, public.platform_internal_organizations cascade;
    drop table if exists public.organization_challenge_applications, public.organization_challenge_audit, public.organization_challenge_participants, public.organization_challenges,
      public.learning_practice_submissions, public.learning_evidence_history, public.organization_memberships, public.organizations, public.profiles, public.learning_activity_catalog cascade;
    do $$ declare f record; begin
      for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        where n.nspname='public' and (p.proname like '%challenge%' or p.proname like 'mission_%' or p.proname='accept_mission_delivery' or p.proname like 'commercial\_%' or p.proname='has_module_access')
      loop execute 'drop function if exists '||f.sig||' cascade'; end loop;
    end $$;
    drop schema if exists codezero_private cascade; drop schema if exists auth cascade;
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
    create table public.profiles(id uuid primary key, status text not null default 'active', role text not null default 'learner');
    create table public.organizations(id uuid primary key, active boolean not null default true);
    create table public.organization_memberships(organization_id uuid references public.organizations(id), user_id uuid, role text, active boolean not null default true, primary key(organization_id,user_id));
    create table codezero_private.organization_access(organization_id uuid, viewer_id uuid, target_id uuid, can_manage boolean not null default false, primary key(organization_id,viewer_id,target_id));
    grant select on codezero_private.organization_access to authenticated, service_role;
    create table public.learning_activity_catalog(id bigint generated always as identity primary key, content_key text unique, kind text, competencies text[], active boolean not null default true);
    create table public.learning_practice_submissions(id uuid primary key default gen_random_uuid(), user_id uuid not null, organization_id uuid, activity_id bigint not null, created_at timestamptz not null default now());
    create table public.learning_evidence_history(id uuid primary key default gen_random_uuid());
    create table public.organization_contracts(organization_id uuid primary key references public.organizations(id), reference text, seat_limit int not null default 5, valid_until timestamptz not null, active boolean not null default true, plan_name text, recorded_by uuid);
    grant select,insert,update,delete on public.organization_contracts to service_role;
    create table public.platform_internal_organizations(organization_id uuid primary key, enabled boolean not null default true);
    create function codezero_private.platform_internal_org(p_org uuid) returns boolean language sql stable security definer set search_path to '' as $f$
     select exists(select 1 from public.platform_internal_organizations where organization_id=p_org and enabled) $f$;
    create table public.crm_accounts(organization_id uuid, stage text, closed_at timestamptz, lost_reason text, updated_at timestamptz default now(), id uuid default gen_random_uuid());
    grant select on public.profiles, public.organizations, public.organization_memberships, public.learning_activity_catalog, public.learning_practice_submissions to authenticated, service_role;
    grant insert on public.learning_practice_submissions to service_role;
    grant select on public.learning_evidence_history to service_role;
    insert into auth.users values ('${OWNER}'),('${MGR}'),('${ALICE}'),('${BOB}'),('${OUT}'),('${CARA}'),('${DAVE}'),('${ERIN}');
    insert into public.profiles(id) values ('${OWNER}'),('${MGR}'),('${ALICE}'),('${BOB}'),('${OUT}'),('${CARA}'),('${DAVE}'),('${ERIN}');
    insert into public.organizations(id) values ('${ORG}'),('${OTHER}'),('${ORG_PRE}'),('${ORG_STRIPE}'),('${ORG_NONE}');
    insert into public.organization_memberships values ('${ORG}','${OWNER}','owner',true),('${ORG}','${MGR}','manager',true),('${ORG}','${ALICE}','learner',true),('${ORG}','${BOB}','learner',true),('${ORG}','${CARA}','learner',true),('${OTHER}','${OUT}','learner',true),('${ORG_PRE}','${DAVE}','learner',true),('${ORG_STRIPE}','${ERIN}','learner',true),('${ORG_NONE}','${DAVE}','manager',true),('${ORG_NONE}','${ERIN}','learner',true);
    insert into codezero_private.organization_access values ('${ORG}','${MGR}','${ALICE}',false),('${ORG}','${MGR}','${CARA}',false),('${ORG_NONE}','${DAVE}','${ERIN}',false);
    insert into public.learning_activity_catalog(content_key,kind,competencies) values ('proj-1','project',array['planning','communication']),('ex-1','exercise',array['data']);`);
  if (reset.status !== 0) { out.reason = 'STUB_FAILED'; out.detail = reset.stderr; done(1); }
  else {
    const b = psql(base); check('challenge-bank migration (dependency) applies', b.status === 0, b.stderr);
    const c = psql(commercial); check('REAL commercial migration (dependency) applies', c.status === 0, c.stderr);
    check('the CURRENT recompute definition was found in the owner migration', currentRecompute.includes('platform_internal_org'));
    const cr = psql(currentRecompute); check('CURRENT recompute (with the internal-org guard) applies over the original', cr.status === 0, cr.stderr);
    const m = psql(migration); check('missions migration applies on top of challenge bank and commercial modules', m.status === 0, m.stderr);
    value(svc(`insert into public.organization_contracts(organization_id,reference,valid_until,active) values('${ORG_PRE}','pre-existing',now()+interval '90 days',true);`));
    const e0 = psql(enterprise); check('enterprise-base migration applies (with an Enterprise contract already in place)', e0.status === 0, e0.stderr);
    check('backfill grants the entitlement to an org that already had an active Enterprise contract', value(`select count(*) from public.organization_module_entitlements where organization_id='${ORG_PRE}' and entitlement_key='internal_missions' and active;`) === '1');


    const save = (actor, extra = {}) => svc(`select public.save_organization_challenge('${actor}','${extra.org ?? ORG}',${extra.id ? `'${extra.id}'` : 'null'},${extra.rev ?? 0},'Propuesta para cliente','Preparar la propuesta comercial','Entregar borrador','proj-1',array['planning'],${extra.max ?? 3},false,null,'${extra.mode ?? 'apply'}','${extra.ctx ?? 'Cliente real, datos ficticios en la guía'}');`);
    const newMission = (extra = {}) => value(save(MGR, extra));
    const open = (id, rev = 1) => value(svc(`select public.set_organization_challenge_status('${MGR}','${ORG}','${id}',${rev},'open');`));
    const apply = (u, id, text = 'Quiero practicar planeación con trabajo real') => svc(`select public.apply_organization_challenge('${u}','${ORG}','${id}','${text}');`);
    const decide = (actor, id, user, d) => svc(`select public.decide_organization_challenge_application('${actor}','${ORG}','${id}','${user}','${d}');`);
    const accept = (actor, id, user) => svc(`select public.accept_mission_delivery('${actor}','${ORG}','${id}','${user}');`);
    const count = (u, table, where = 'true') => value(asUser(u, `select count(*) from public.${table} where ${where};`));

    // Rights that must stay untouched by the new sync (granted by hand, like Desempeño 360 and the internal owner org).
    value(`insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,active,sources) values('${ORG}','performance_reviews',0,'infinity',true,array['launch_included_unbilled_20261104']),('${ORG}','company_workspace',0,'2099-12-31',true,array['platform_internal_no_charge']);`);
    check('no org has the right before it has an Enterprise contract', value(`select count(*) from public.organization_module_entitlements where organization_id='${ORG}' and entitlement_key='internal_missions';`) === '0');
    expectError('without the entitlement, applying a mission fails closed', apply(ALICE, '00000000-0000-4000-8000-0000000000ff'), 'MISSION_MODULE_NOT_INCLUDED');
    expectError('without the entitlement, a leader cannot publish an apply-mode mission', svc(`select public.save_organization_challenge('${MGR}','${ORG}',null,0,'Sin derecho','Preparar propuesta comercial','','proj-1',array['planning'],3,false,null,'apply','');`), 'MISSION_MODULE_NOT_INCLUDED');
    check('the invite-only Banco de retos still works without the entitlement', /^[0-9a-f-]{36}$/.test(value(svc(`select public.save_organization_challenge('${MGR}','${ORG}',null,0,'Reto clásico sin módulo','Mejorar seguimiento','','proj-1',array['planning'],5,false,null);`))));
    value(svc(`insert into public.organization_contracts(organization_id,reference,valid_until,active) values('${ORG}','contrato-enterprise',now()+interval '60 days',true);`));
    check('an Enterprise contract grants internal_missions through the trigger', value(`select count(*) from public.organization_module_entitlements where organization_id='${ORG}' and entitlement_key='internal_missions' and active and seat_limit=0;`) === '1');

    // ── Publishing ─────────────────────────────────────────────────────────────
    const m1 = newMission();
    check('manager creates an apply-mode mission draft', /^[0-9a-f-]{36}$/.test(m1), m1);
    check('mode and real context are stored', value(svc(`select application_mode||'|'||real_context from public.organization_challenges where id='${m1}';`)) === 'apply|Cliente real, datos ficticios en la guía');
    expectError('learner cannot publish a mission', save(ALICE), 'FORBIDDEN');
    expectError('unknown application mode rejected', save(MGR, {mode: 'open'}), 'INVALID_MISSION_INPUT');
    expectError('real context over 2000 chars rejected', save(MGR, {ctx: 'x'.repeat(2001)}), 'INVALID_MISSION_INPUT');
    expectError('cannot apply to a draft', apply(ALICE, m1), 'CHALLENGE_NOT_OPEN');
    check('manager opens the mission', open(m1) === '2');
    expectError('mode is locked once open', save(MGR, {id: m1, rev: 2, mode: 'invite'}), 'MISSION_MODE_LOCKED');
    check('existing invite-mode save signature still works (12 args)', /^[0-9a-f-]{36}$/.test(value(svc(`select public.save_organization_challenge('${MGR}','${ORG}',null,0,'Reto clásico','Mejorar seguimiento','','proj-1',array['planning'],5,false,null);`))));
    const inviteOnly = value(svc(`select id from public.organization_challenges where title='Reto clásico';`));
    value(svc(`select public.set_organization_challenge_status('${MGR}','${ORG}','${inviteOnly}',1,'open');`));
    expectError('cannot apply to an invite-only challenge', apply(ALICE, inviteOnly), 'MISSION_NOT_ACCEPTING_APPLICATIONS');

    // ── Applying ───────────────────────────────────────────────────────────────
    expectError('manager cannot apply (only collaborators)', apply(MGR, m1), 'FORBIDDEN');
    expectError('owner cannot apply', apply(OWNER, m1), 'FORBIDDEN');
    expectError('member of another organization cannot apply', apply(OUT, m1), 'FORBIDDEN');
    expectError('motivation shorter than 10 chars rejected', apply(ALICE, m1, 'corto'), 'INVALID_MISSION_APPLICATION');
    check('collaborator applies', value(apply(ALICE, m1)) === 'pending');
    expectError('duplicate application rejected', apply(ALICE, m1), 'MISSION_ALREADY_APPLIED');
    check('second collaborator applies', value(apply(BOB, m1)) === 'pending');

    // ── Visibility (RLS) ───────────────────────────────────────────────────────
    check('applicant sees only their own application', count(ALICE, 'organization_challenge_applications') === '1');
    check('a collaborator never sees another applicant', count(BOB, 'organization_challenge_applications', `user_id='${ALICE}'`) === '0');
    check('manager sees applicants inside the access graph', count(MGR, 'organization_challenge_applications', `user_id='${ALICE}'`) === '1');
    check('manager does not see applicants outside the access graph', count(MGR, 'organization_challenge_applications', `user_id='${BOB}'`) === '0');
    check('other organization sees no applications', count(OUT, 'organization_challenge_applications') === '0');
    expectError('authenticated cannot write applications directly', asUser(ALICE, `insert into public.organization_challenge_applications(challenge_id,organization_id,user_id,motivation) values('${m1}','${ORG}','${ALICE}','intento directo sin función');`), 'permission denied');
    expectError('authenticated cannot call mission functions', asUser(ALICE, `select public.apply_organization_challenge('${ALICE}','${ORG}','${m1}','intento directo de función');`), 'permission denied');

    // ── Deciding ───────────────────────────────────────────────────────────────
    expectError('manager cannot decide for someone outside the access graph', decide(MGR, m1, BOB, 'select'), 'FORBIDDEN');
    expectError('learner cannot decide', decide(ALICE, m1, BOB, 'select'), 'FORBIDDEN');
    expectError('invalid decision rejected', decide(MGR, m1, ALICE, 'maybe'), 'INVALID_MISSION_APPLICATION');
    check('manager selects an applicant in scope', value(decide(MGR, m1, ALICE, 'select')) === 'selected');
    check('selection creates an accepted participation', value(svc(`select status from public.organization_challenge_participants where challenge_id='${m1}' and user_id='${ALICE}';`)) === 'accepted');
    expectError('a decided application cannot be decided again', decide(MGR, m1, ALICE, 'decline'), 'INVALID_MISSION_TRANSITION');
    check('owner declines an applicant outside the manager scope', value(decide(OWNER, m1, BOB, 'decline')) === 'declined');
    expectError('declined applicant cannot re-apply', apply(BOB, m1), 'MISSION_APPLICATION_DECLINED');
    const tiny = newMission({max: 1}); open(tiny);
    value(apply(CARA, tiny));
    value(svc(`select public.apply_organization_challenge('${ALICE}','${ORG}','${tiny}','Quiero otra misión para practicar');`));
    check('seats are enforced when selecting', value(decide(MGR, tiny, CARA, 'select')) === 'selected');
    expectError('no seat left for the next applicant', decide(MGR, tiny, ALICE, 'select'), 'CHALLENGE_FULL');

    // ── Withdraw and re-apply ──────────────────────────────────────────────────
    const m2 = newMission(); open(m2);
    value(apply(CARA, m2));
    check('applicant withdraws a pending application', value(svc(`select public.withdraw_organization_challenge_application('${CARA}','${ORG}','${m2}');`)) === 'withdrawn');
    expectError('cannot withdraw twice', svc(`select public.withdraw_organization_challenge_application('${CARA}','${ORG}','${m2}');`), 'INVALID_MISSION_TRANSITION');
    check('withdrawn applicant may apply again', value(apply(CARA, m2, 'Cambié de planes y ahora sí puedo participar')) === 'pending');

    // ── Active-mission cap (2) ─────────────────────────────────────────────────
    const m3 = newMission(); open(m3); const m4 = newMission(); open(m4); const m5 = newMission(); open(m5);
    check('Alice has 1 active mission so far', value(svc(`select public.mission_active_count('${ORG}','${ALICE}');`)) === '1');
    check('with 1 active she may still apply to two more', value(apply(ALICE, m3)) === 'pending' && value(apply(ALICE, m5)) === 'pending');
    check('selecting her for m5 makes 2 active', value(decide(MGR, m5, ALICE, 'select')) === 'selected' && value(svc(`select public.mission_active_count('${ORG}','${ALICE}');`)) === '2');
    expectError('cap is enforced when a leader selects (target already at 2)', decide(MGR, m3, ALICE, 'select'), 'MISSION_ACTIVE_LIMIT');
    expectError('cap is enforced when she applies (already at 2)', apply(ALICE, m4), 'MISSION_ACTIVE_LIMIT');
    check('another collaborator below the cap is unaffected', value(apply(CARA, m4)) === 'pending');
    check('applications are limited to 5 pending per person', (() => {
      const extra = [1, 2, 3, 4, 5, 6].map(() => { const id = newMission(); open(id); return id; });
      let blocked = false;
      for (const id of extra) { const r = psql(apply(BOB, id)); if (r.status !== 0 && r.stderr.includes('MISSION_TOO_MANY_APPLICATIONS')) blocked = true; }
      return blocked;
    })());

    // ── Delivery acceptance (mission completed ≠ evidence validated) ───────────
    expectError('cannot accept a delivery that does not exist', accept(MGR, m1, ALICE), 'MISSION_NO_DELIVERY');
    value(svc(`insert into public.learning_practice_submissions(user_id,organization_id,activity_id,created_at) select '${ALICE}','${ORG}',id,now()-interval '1 hour' from public.learning_activity_catalog where content_key='proj-1';`));
    expectError('a submission made before the assignment does not count', accept(MGR, m1, ALICE), 'MISSION_NO_DELIVERY');
    value(svc(`insert into public.learning_practice_submissions(user_id,organization_id,activity_id) select '${ALICE}','${ORG}',id from public.learning_activity_catalog where content_key='proj-1';`));
    expectError('nobody accepts their own delivery', accept(ALICE, m1, ALICE), 'FORBIDDEN');
    expectError('manager cannot accept outside the access graph', accept(MGR, m1, BOB), 'FORBIDDEN');
    const before = value(svc(`select count(*) from public.learning_evidence_history;`));
    check('manager accepts the delivery as completed mission', value(accept(MGR, m1, ALICE)) === 'accepted');
    check('accepting a delivery writes no evidence', value(svc(`select count(*) from public.learning_evidence_history;`)) === before);
    expectError('a delivery is accepted only once', accept(MGR, m1, ALICE), 'MISSION_ALREADY_ACCEPTED');
    expectError('a completed participant cannot withdraw (constraint)', svc(`update public.organization_challenge_participants set status='withdrawn' where challenge_id='${m1}' and user_id='${ALICE}';`), 'participant_delivery_requires_accepted');
    check('completing a mission frees the active slot', value(svc(`select public.mission_active_count('${ORG}','${ALICE}');`)) === '1');

    // ── Audit ──────────────────────────────────────────────────────────────────
    const audit = value(svc(`select string_agg(distinct action,',' order by action) from public.organization_challenge_audit;`));
    check('audit covers every mission action', ['accept_delivery', 'apply', 'apply_withdraw', 'reject_applicant', 'select'].every(a => audit.split(',').includes(a)), audit);
    check('audit records the actor and the target of a selection', value(svc(`select count(*) from public.organization_challenge_audit where challenge_id='${m1}' and action='select' and actor_id='${MGR}' and target_id='${ALICE}';`)) === '1');

    // ── Entitlement lifecycle (real commercial machinery) ──────────────────────
    const ent = (org, extra = '') => value(`select count(*) from public.organization_module_entitlements where organization_id='${org}' and entitlement_key='internal_missions' and active ${extra};`);
    const access = (u, org) => value(asUser(u, `select public.has_module_access('${org}','internal_missions');`));
    check('plan_enterprise entitlement keys are untouched (QA-certified contract)', value(`select entitlement_keys::text from public.commercial_modules where key='plan_enterprise';`) === '{plan_enterprise,company_workspace}');
    check('internal_missions is a catalog row with no price columns and the included flow', value(`select flow||'|'||product||'|'||kind from public.commercial_modules where key='internal_missions';`) === 'included:enterprise-base|company|module');
    check('has_module_access is true for a member of an entitled org', access(ALICE, ORG) === 't');
    check('has_module_access is false for someone outside that org', access(OUT, ORG) === 'f');
    check('has_module_access is false for an org without Enterprise', access(ERIN, ORG_NONE) === 'f');
    check('hand-granted rights (Desempeño, internal owner) are untouched by the sync', value(`select count(*) from public.organization_module_entitlements where organization_id='${ORG}' and entitlement_key in ('performance_reviews','company_workspace') and active;`) === '2');
    const until0 = value(`select valid_until::date from public.organization_module_entitlements where organization_id='${ORG}' and entitlement_key='internal_missions';`);
    value(svc(`update public.organization_contracts set valid_until=now()+interval '400 days' where organization_id='${ORG}';`));
    check('renewing the contract extends the entitlement', value(`select (valid_until>now()+interval '399 days')::text from public.organization_module_entitlements where organization_id='${ORG}' and entitlement_key='internal_missions';`) === 'true' && until0 !== '');
    const recompute = value(svc(`select public.commercial_recompute_entitlements('${ORG}','test:recompute');`));
    check('the REAL recompute keeps internal_missions (it is backed by the included subscription)', ent(ORG) === '1', recompute);
    value(svc(`update public.organization_contracts set active=false where organization_id='${ORG}';`));
    check('deactivating the contract withdraws the entitlement', ent(ORG) === '0');
    check('the included subscription is marked expired', value(`select status from public.organization_module_subscriptions where organization_id='${ORG}' and module_key='internal_missions' and source='included';`) === 'expired');
    check('has_module_access turns false after the contract ends', access(ALICE, ORG) === 'f');
    expectError('a lapsed entitlement blocks accepting deliveries (fail closed)', accept(MGR, m1, ALICE), 'MISSION_MODULE_NOT_INCLUDED');
    expectError('a lapsed entitlement blocks new applications', apply(CARA, m4), 'MISSION_MODULE_NOT_INCLUDED');
    check('but applicants can still withdraw when the module lapses', value(svc(`select public.withdraw_organization_challenge_application('${CARA}','${ORG}','${m4}');`)) === 'withdrawn');
    value(svc(`update public.organization_contracts set active=true where organization_id='${ORG}';`));
    check('reactivating the contract restores the entitlement', ent(ORG) === '1' && access(ALICE, ORG) === 't');
    value(svc(`insert into public.organization_module_subscriptions(organization_id,module_key,source,status,quantity,current_period_end) values('${ORG_STRIPE}','plan_enterprise','stripe','active',5,now()+interval '30 days');`));
    check('an active plan_enterprise subscription also grants it', ent(ORG_STRIPE) === '1');
    value(svc(`update public.organization_module_subscriptions set status='past_due' where organization_id='${ORG_STRIPE}' and module_key='plan_enterprise';`));
    check('past_due without grace withdraws it', ent(ORG_STRIPE) === '0');
    value(svc(`update public.organization_module_subscriptions set grace_until=now()+interval '5 days' where organization_id='${ORG_STRIPE}' and module_key='plan_enterprise';`));
    check('past_due inside the grace period keeps it', ent(ORG_STRIPE) === '1');
    check('a non-Enterprise subscription never grants it', (() => {
      value(svc(`insert into public.organization_module_subscriptions(organization_id,module_key,source,status,quantity,current_period_end) values('${ORG_NONE}','plan_pro','stripe','active',1,now()+interval '30 days');`));
      return ent(ORG_NONE) === '0';
    })());
    check('the sync never created a Stripe-sourced row', value(`select count(*) from public.organization_module_subscriptions where module_key='internal_missions' and source<>'included';`) === '0');
    check('the sync wrote audit rows for grants and revocations', Number(value(`select count(*) from public.commercial_audit_log where subject='internal_missions';`)) >= 3);

    // ── Rollback of the Enterprise-base migration ──────────────────────────────
    const auditBefore = value(`select count(*) from public.commercial_audit_log where subject='internal_missions';`);
    const snapshot = () => value(`select coalesce(string_agg(entitlement_key||':'||active::text,',' order by entitlement_key),'') from public.organization_module_entitlements where organization_id='${ORG}' and entitlement_key in ('performance_reviews','company_workspace');`);
    const handBefore = snapshot();
    const erb = psql(enterpriseDown); check('enterprise-base rollback applies', erb.status === 0, erb.stderr);
    check('rollback removes triggers, functions, rows and the catalog entry', value(`select (select count(*) from public.organization_module_entitlements where entitlement_key='internal_missions')+(select count(*) from public.organization_module_subscriptions where module_key='internal_missions')+(select count(*) from public.commercial_modules where key='internal_missions')+(select count(*) from pg_trigger where tgname like 'included_enterprise_base%')::int;`) === '0');
    check('rollback keeps the append-only audit trail', value(`select count(*) from public.commercial_audit_log where subject='internal_missions';`) === auditBefore);
    check('rollback leaves hand-granted rights exactly as they were', snapshot() === handBefore && handBefore.includes('performance_reviews'), handBefore);
    const e1 = psql(enterprise); check('enterprise-base migration re-applies after rollback and re-grants through backfill', e1.status === 0 && ent(ORG) === '1' && ent(ORG_PRE) === '1', e1.stderr);

    // ── Compatibility with the draft recompute fix (20261114140000) ────────────
    const rf = psql(recomputeFix); check('the recompute fix applies on top of the missions and enterprise-base migrations', rf.status === 0, rf.stderr);
    value(`insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,active,sources) values('${ORG_PRE}','performance_reviews',0,'infinity',true,array['launch_included_unbilled_20261104']) on conflict do nothing; select 1;`);
    value(svc(`select public.commercial_recompute_entitlements('${ORG_PRE}','test:compat');`));
    check('with the fix, a recompute keeps BOTH internal_missions (derived) and a hand-granted right', ent(ORG_PRE) === '1' && value(`select active::text from public.organization_module_entitlements where organization_id='${ORG_PRE}' and entitlement_key='performance_reviews';`) === 'true');
    value(svc(`update public.organization_contracts set active=false where organization_id='${ORG_PRE}';`));
    check('with the fix, ending the contract still withdraws internal_missions and leaves the hand-granted right', ent(ORG_PRE) === '0' && value(`select active::text from public.organization_module_entitlements where organization_id='${ORG_PRE}' and entitlement_key='performance_reviews';`) === 'true');
    value(svc(`update public.organization_contracts set active=true where organization_id='${ORG_PRE}';`));
    check('with the fix, a recompute after reactivating keeps the derived right', (value(svc(`select public.commercial_recompute_entitlements('${ORG_PRE}','test:compat2');`)), ent(ORG_PRE) === '1'));

    // ── Rollback and re-apply ──────────────────────────────────────────────────
    const rb = psql(rollback); check('rollback applies', rb.status === 0, rb.stderr);
    check('rollback removes mission objects', value(`select (to_regclass('public.organization_challenge_applications') is null and to_regprocedure('public.apply_organization_challenge(uuid,uuid,uuid,text)') is null)::text;`) === 'true');
    check('rollback restores the original save function (12 args)', value(`select (to_regprocedure('public.save_organization_challenge(uuid,uuid,uuid,integer,text,text,text,text,text[],integer,boolean,timestamptz)') is not null)::text;`) === 'true');
    check('rollback keeps challenges data', Number(value(`select count(*) from public.organization_challenges;`)) >= 1);
    const again = psql(migration); check('migration re-applies after rollback', again.status === 0, again.stderr);
    psql(recomputeFixDown); psql(enterpriseDown); psql(rollback); psql(baseDown);
    done(0);
  }
}
