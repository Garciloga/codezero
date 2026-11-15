import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const fnRe = /CREATE OR REPLACE FUNCTION public\.commercial_recompute_entitlements[\s\S]*?\$function\$;/;
const norm = s => s.replace(/--.*$/gm, '').replace(/\s+/g, ' ').trim();
const owner = read('supabase/migrations/20261108130000_platform_internal_owner_unrestricted.sql');
const fix = read('supabase/migrations/20261114140000_commercial_recompute_preserve_manual_grants.sql');
const down = read('supabase/rollbacks/20261114140000_commercial_recompute_preserve_manual_grants.down.sql');
const current = owner.match(fnRe)[0], patched = fix.match(fnRe)?.[0], restored = down.match(fnRe)?.[0];

const OLD_LOOP = norm(`for r in select e.* from public.organization_module_entitlements e where e.organization_id=p_org and e.active
   and not exists(select 1 from _cm_next x where x.entitlement_key=e.entitlement_key) loop`);
const NEW_LOOP = norm(`for r in select e.* from public.organization_module_entitlements e where e.organization_id=p_org and e.active
   and not exists(select 1 from _cm_next x where x.entitlement_key=e.entitlement_key)
   and not exists(select 1 from unnest(e.sources) src where position(':' in src)=0) loop`);
const OLD_UP = 'on conflict(organization_id,entitlement_key) do update set seat_limit=excluded.seat_limit,valid_until=excluded.valid_until,active=true,sources=excluded.sources,updated_at=now();';
const NEW_UP = "on conflict(organization_id,entitlement_key) do update set seat_limit=excluded.seat_limit,valid_until=excluded.valid_until,active=true, sources=excluded.sources||array(select s from unnest(public.organization_module_entitlements.sources) s where position(':' in s)=0),updated_at=now();";

test('the fix differs from the current definition in exactly two places and nothing else', () => {
  assert.ok(patched && restored, 'both files carry the function');
  const base = norm(current);
  assert.equal((base.match(new RegExp(OLD_LOOP.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) ?? []).length, 1, 'the current definition still has the original revoke loop');
  const expected = base.replace(OLD_LOOP, NEW_LOOP).replace(OLD_UP, NEW_UP);
  assert.notEqual(expected, base);
  assert.equal(norm(patched), norm(expected), 'no other statement may drift from the current definition');
});

test('the rollback restores the current definition exactly', () => {
  assert.equal(norm(restored), norm(current));
  assert.doesNotMatch(down.replace(/--.*$/gm, ''), /position\(':' in/);
});

test('the internal-org guard and the function contract are preserved', () => {
  for (const needle of ['if codezero_private.platform_internal_org(p_org) then return 0;end if;', 'RETURNS integer', 'SECURITY DEFINER', "SET search_path TO ''",
    'public.commercial_recompute_entitlements(p_org uuid, p_actor text)', "insert into public.commercial_audit_log", "'entitlement_revoked'", 'delete from public.organization_module_seats'])
    assert.ok(norm(patched).includes(norm(needle)), needle);
});

test('outside the function the migration only guards its prerequisites and changes no data or privileges', () => {
  const outside = fix.replace(fnRe, '').replace(/--.*$/gm, '');
  assert.doesNotMatch(outside, /\b(insert|update|delete|drop|alter|truncate|grant|revoke|create)\b/i, 'no data, schema or privilege change besides the function');
  assert.match(outside, /COMMERCIAL_OR_OWNER_MIGRATION_NOT_INSTALLED/);
  assert.equal((fix.match(/CREATE OR REPLACE FUNCTION/g) ?? []).length, 1);
  assert.doesNotMatch(down.replace(fnRe, '').replace(/--.*$/gm, ''), /\b(insert|update|delete|drop|alter|truncate|grant|revoke)\b/i);
});

test('the fix is generic: it never names a module and is documented as owner-authorized and not applied', () => {
  assert.doesNotMatch(patched.replace(/--.*$/gm, ''), /performance_reviews|internal_missions|time_tracking/);
  assert.match(fix, /BORRADOR: no aplicar sin autorización de Isaac/);
  assert.match(fix, /Autorizado por Isaac el 2026-11-15/);
  assert.match(fix, /NO modifica datos/);
  assert.match(read('INTERNAL_MISSIONS_MARKET.md'), /Corrección mínima probada/);
});
