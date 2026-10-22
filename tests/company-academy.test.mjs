import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { academyToText, contrastWithWhite, itemsForMember, parseAcademyText, validAccent } from "../lib/company-academy.ts";

const positions = ["customer_success", "onboarding"];
const sql = readFileSync("supabase/migrations/20261024140000_company_academies.sql", "utf8");
const text = "# Primeros pasos\n- actividad: 12\n- recurso: Manual interno | https://example.com/manual | Léelo primero\n- nota: Horarios | El equipo se reúne los lunes [puestos: customer_success]";

test("text format parses, validates and round-trips", () => {
  const r = parseAcademyText(text, positions);
  assert.equal(r.items.length, 3);
  assert.deepEqual(r.items[2].positions, ["customer_success"]);
  assert.deepEqual(parseAcademyText(academyToText(r.items), positions), r);
  assert.deepEqual(parseAcademyText("- nota: x | y", positions), { error: "NO_SECTION", line: 1 });
  assert.deepEqual(parseAcademyText("# Sec\n- recurso: Título | http://x.com", positions), { error: "URL", line: 2 });
  assert.deepEqual(parseAcademyText("# Sec\n- nota: Título | texto largo aquí [puestos: inventado]", positions), { error: "POSITION", line: 2 });
  assert.deepEqual(parseAcademyText("# Sec\n- recurso: Título | javascript:alert(1)", positions), { error: "URL", line: 2 });
});

test("accent must keep white text readable (AA)", () => {
  assert.equal(validAccent(""), null);
  assert.equal(validAccent("#1A5C45"), "#1a5c45");
  assert.equal(validAccent("#ffff00"), false);
  assert.equal(validAccent("red"), false);
  assert.ok(contrastWithWhite("#000000") > 20);
});

test("members see general items plus their position's", () => {
  const items = parseAcademyText(text, positions).items;
  assert.equal(itemsForMember(items, "onboarding").length, 2);
  assert.equal(itemsForMember(items, "customer_success").length, 3);
  assert.equal(itemsForMember(items, null).length, 2);
});

test("only active members read the published academy; editors are owner/admin or can_brand", () => {
  assert.match(sql, /published and exists\(select 1 from public\.organization_memberships m/);
  assert.match(sql, /m\.role in\('owner','admin'\) or m\.can_brand/);
  assert.match(sql, /url ~ '\^https:\/\/'/);
  assert.match(sql, /accent ~ '\^#\[0-9a-f\]\{6\}\$'/);
  assert.doesNotMatch(sql, /grant (insert|update|delete)[^;]*to authenticated/);
  const page = readFileSync("app/teams/[organizationId]/academy/page.tsx", "utf8");
  assert.match(page, /session\.supabase\.from\('organization_academy_items'\)/);
  assert.match(page, /con Garciloga/);
});
