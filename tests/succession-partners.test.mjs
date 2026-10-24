import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bench, candidateState } from "../lib/succession.ts";
import { academyToText, itemsForMember, parseAcademyText } from "../lib/company-academy.ts";

const sql = readFileSync("supabase/migrations/20261024170000_succession_and_partners.sql", "utf8");

test("bench counts only people who accepted", () => {
  const c = (r, acc, dec) => ({ user_id: r + acc, readiness: r, accepted_at: acc ? "t" : null, declined_at: dec ? "t" : null });
  const b = bench([c("ready_now", true), c("ready_now", false), c("developing", false, true), c("one_two_years", true)]);
  assert.deepEqual(b, { ready_now: 1, one_two_years: 1, developing: 0, pending: 1 });
  assert.equal(candidateState(c("ready_now", false, true)), "declined");
});

test("partner audience parses, round-trips and filters by member kind", () => {
  const text = "# Partners\n- nota: Precios de canal | Lista vigente para revendedores [para: partners]\n- nota: Vacaciones | Política interna del equipo [para: empleados]\n- nota: Bienvenida | Para todas las personas";
  const { items } = parseAcademyText(text, []);
  assert.deepEqual(items.map(i => i.audience), ["partners", "employees", "all"]);
  assert.deepEqual(parseAcademyText(academyToText(items), []).items, items);
  assert.deepEqual(itemsForMember(items, null, "partner").map(i => i.title), ["Precios de canal", "Bienvenida"]);
  assert.deepEqual(itemsForMember(items, null, "employee").map(i => i.title), ["Vacaciones", "Bienvenida"]);
  const both = parseAcademyText("# S1\n- nota: Clientes | Solo para CS externos [puestos: customer_success] [para: partners]", ["customer_success"]).items[0];
  assert.equal(both.audience, "partners"); assert.deepEqual(both.positions, ["customer_success"]);
});

test("SQL: consent, no self-nomination, holder excluded, partners outside internal processes", () => {
  assert.match(sql, /raise exception 'SELF_NOMINATION'/);
  assert.match(sql, /r\.holder_id=p_user then raise exception 'HOLDER'/);
  assert.match(sql, /user_id=p_actor;\r?\n if not found then raise exception 'NOT_NOMINATED'/);
  assert.match(sql, /m\.member_kind='employee' and m\.user_id<>p_user/);
  assert.match(sql, /role not in\('owner','admin'\)/);
  assert.match(sql, /revoke all on public\.succession_roles,public\.succession_candidates from public,anon,authenticated/);
  assert.match(sql, /create or replace function public\.save_company_academy/);
  assert.match(sql, /coalesce\(nullif\(item->>'audience',''\),'all'\)/);
});

test("page shows candidates only their own nomination", () => {
  const page = readFileSync("app/teams/[organizationId]/succession/page.tsx", "utf8");
  assert.match(page, /\.eq\('organization_id',org\)\.eq\('user_id',me\)/);
  assert.match(page, /member_kind!=='employee'\)notFound\(\)/);
});
