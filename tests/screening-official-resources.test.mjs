// Panel de portales oficiales del expediente y migración comercial rescatada del PR #748.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTs } from './helpers/load-typescript.mjs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const page = read('app/screening/[caseId]/page.tsx');
const start = page.indexOf('{/* Official portals');
const panel = page.slice(start, page.indexOf('{/* Dossier */}'));
const sql = read('supabase/migrations/20261121090000_commercial_hardening_roster_licenses_credits.sql');

test('official portals: only government lookup pages, with no candidate data in the URL', () => {
  assert.ok(start > 0);
  const hrefs = [...panel.matchAll(/href=("[^"]+"|\{[^}]+\})/g)].map(m => m[1]);
  assert.deepEqual(hrefs, ['"https://www.gob.mx/curp/"', '"https://cedulaprofesional.sep.gob.mx/"', '"https://www.imss.gob.mx/tramites/imss02025a"']);
  assert.equal(panel.match(/rel="noopener noreferrer" referrerPolicy="no-referrer"/g).length, hrefs.length);
});

test('official portals: shown only to who can record checks, after consent, on open Mexican cases', () => {
  assert.match(panel, /\{editable && can\("check\.update"\) && c\.country === "MX" && \(/);
  assert.match(page, /const editable = c\.consent_state === "granted" && !closed/);
});

test('official portals: every label has EN/PT/FR copy', () => {
  const copy = loadTs('lib/screening/i18n-data.ts').SCREENING_TRANSLATIONS;
  for (const [, key] of panel.matchAll(/\bt\("([^"]+)"\)/g))
    for (const locale of ['en', 'pt', 'fr']) assert.ok(copy[key]?.[locale], `${locale}: ${key}`);
});

test('rescued migration: purchased credits are server-only and the operator needs a Screening licence', () => {
  assert.match(sql, /alter table public\.perf_360_purchased_cycle_credits enable row level security/);
  assert.match(sql, /revoke all on public\.perf_360_purchased_cycle_credits from public,anon,authenticated/);
  assert.doesNotMatch(sql, /grant (insert|update|delete|all)[^;]*perf_360_purchased_cycle_credits/i);
  assert.match(sql, /grant execute on function public\.perf_360_credit_grant\([^)]*\) to service_role/);
  const isAdmin = sql.slice(sql.indexOf('function codezero_private.screening_is_admin'), sql.indexOf('-- 2 ·'));
  assert.match(isAdmin, /org_module_access\(p_org,\(select auth\.uid\(\)\),'screening'\)/);
  // Buying the plan must not require the licence that the plan itself grants.
  const buyer = sql.slice(sql.indexOf('function codezero_private.commercial_org_admin'));
  assert.doesNotMatch(buyer.slice(0, buyer.indexOf('$$;')), /org_module_access/);
});
