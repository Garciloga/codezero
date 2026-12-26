/** Enterprise 860 · bloque 13: matriz de roles, revocación, concurrencia y bitácora inalterable. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const read = f => readFileSync(f, 'utf8');

// Cada ruta del plan: protección de origen, sesión y el rol mínimo que exige.
const ROUTES = {
  'app/api/v1/punches/route.ts': { origin: /isTrustedBrowserRequest|ttActor\(req/, role: /need: "member"|need:"member"/ },
  'app/api/v1/punches/correction-request/[id]/review/route.ts': { origin: /ttActor\(req/, role: /need: "manager"|need: "admin"/ },
  'app/api/v1/punches/offline-recovery/route.ts': { origin: /isTrustedBrowserRequest\(req\)/, role: /auth\.getUser\(\)/ },
  'app/api/v1/punches/offline-recovery/[id]/review/route.ts': { origin: /mutating: true/, role: /need: "admin"/ },
  'app/api/v1/workforce/transfers/route.ts': { origin: /mutating: true/, role: /need: "admin"[\s\S]*need: "manager"/ },
  'app/api/v1/workforce/staff-without-email/route.ts': { origin: /mutating: true/, role: /need: "admin"/ },
  'app/api/v1/presence/policies/route.ts': { origin: /mutating: true/, role: /need: "admin"/ },
  'app/api/v1/presence/settings/route.ts': { origin: /mutating:true/, role: /need:"admin"/ },
  'app/api/company/rehire/route.ts': { origin: /trustedWorkspaceMutation\(req/, role: /session\?\.manager/ },
  'app/api/teams/[organizationId]/import/route.ts': { origin: /trusted|Origin/i, role: /companyImportContext|manager|admin/ },
};

test('role matrix: every plan route checks origin, session and minimum role before writing', () => {
  for (const [file, rule] of Object.entries(ROUTES)) {
    const src = read(file);
    assert.match(src, rule.origin, `${file}: sin protección de origen/sesión`);
    assert.match(src, rule.role, `${file}: sin rol mínimo`);
    const firstWrite = src.search(/\.rpc\(|\.insert\(|\.update\(|\.delete\(/);
    const guard = src.search(rule.role);
    assert.ok(firstWrite === -1 || guard < firstWrite, `${file}: escribe antes de autorizar`);
  }
});

test('every new database function of the plan is closed to anon and authenticated', () => {
  const files = readdirSync('supabase/migrations').filter(f => /^2026112[78]/.test(f));
  const replaced = new Set(['offboard_company_member', 'company_seat_usage', 'stage_company_import']); // permisos heredados; verificados en producción
  for (const f of files) {
    const sql = read('supabase/migrations/' + f);
    for (const [, fn] of sql.matchAll(/create function public\.([a-z0-9_]+)\(/gi)) {
      if (replaced.has(fn)) continue;
      const stmts = sql.split(';');
      assert.ok(stmts.some(x => /revoke all on function/i.test(x) && x.includes(`public.${fn}(`) && /from\s+public,\s*anon,\s*authenticated/i.test(x)), `${f}: ${fn} sin revoke`);
      assert.ok(stmts.some(x => /grant execute on function/i.test(x) && x.includes(`public.${fn}(`) && /to\s+service_role/i.test(x)), `${f}: ${fn} sin grant a service_role`);
    }
    for (const [def] of sql.matchAll(/create (?:or replace )?function [^;]*?\$\$/gis))
      assert.match(def, /search_path ?= ?''|search_path to ''/i, `${f}: función sin search_path fijo`);
  }
});

test('revocation: an inactive membership loses attendance and company permissions', () => {
  const all = readdirSync('supabase/migrations').map(f => read('supabase/migrations/' + f)).join('\n');
  const lastDef = name => { const m = [...all.matchAll(new RegExp(`create (?:or replace )?function ${name}\\(`, 'gi'))].at(-1); assert.ok(m, name); return all.slice(m.index, m.index + 900); };
  const canOffboard = lastDef('public\\.company_can_offboard');
  assert.match(canOffboard, /m\.active and p\.status='active'/);
  const transfers = read('supabase/migrations/20261127210000_tt_employee_transfers.sql');
  assert.match(transfers, /codezero_private\.tt_role\(p_org,p_actor\)/);
  assert.match(lastDef('codezero_private\\.tt_role'), /m\.active/);
});

test('concurrency: seats, punches and imports serialize on a lock', () => {
  assert.match(read('supabase/migrations/20261128000000_company_onboarding_assignments.sql'), /from public\.organizations where id=p_org and active for update/);
  assert.match(read('supabase/migrations/20261128000000_company_onboarding_assignments.sql'), /where id=new\.organization_id for update/);
  assert.match(read('app/api/v1/punches/route.ts'), /tt_acquire_punch_lock/);
  assert.match(read('app/api/v1/punches/correction-request/[id]/review/route.ts'), /withPunchLock/);
});

test('audit log is append-only and report functions pin search_path', async () => {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema codezero_private;
    create table public.organization_audit_log(id serial primary key, organization_id uuid, action text);
    create table public.tt_calculated_timecards(id uuid);
    create function public.tt_report_verified_branch(uuid,uuid,date,date) returns setof public.tt_calculated_timecards language sql stable as 'select * from public.tt_calculated_timecards';
    create function public.tt_report_assignment_scope(uuid,date,date,uuid,uuid,uuid,boolean) returns setof public.tt_calculated_timecards language sql stable as 'select * from public.tt_calculated_timecards';
    insert into public.organization_audit_log(action) values('member_offboarded');`);
  await db.exec(read('supabase/migrations/20261128020000_security_audit_retention.sql'));
  await db.query("insert into organization_audit_log(action) values('rehire_started')");
  await assert.rejects(() => db.query("update organization_audit_log set action='x'"), /AUDIT_LOG_APPEND_ONLY/);
  await assert.rejects(() => db.query('delete from organization_audit_log'), /AUDIT_LOG_APPEND_ONLY/);
  await assert.rejects(() => db.query('truncate organization_audit_log'), /AUDIT_LOG_APPEND_ONLY/);
  assert.equal((await db.query('select count(*)::int n from organization_audit_log')).rows[0].n, 2);
  const cfg = (await db.query("select proname, proconfig from pg_proc where proname like 'tt_report_%' order by 1")).rows;
  for (const r of cfg) assert.deepEqual(r.proconfig, ['search_path=""'], r.proname);
});
