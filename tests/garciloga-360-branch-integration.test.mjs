import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("adaptive plan layout and Screening access both survive integration", () => {
  const root = src("app/layout.tsx");
  const shell = src("app/components/vivo-shell.tsx");
  assert.match(root, /GARCILOGA_ADAPTIVE_NAV/);
  assert.match(root, /readPlanLayoutContext/);
  assert.match(root, /screeningEnabled\(\)\s*&&\s*selectedPerfOrg/);
  assert.match(root, /p_entitlement:\s*"screening"/);
  assert.match(root, /screeningActive=\{screeningActive\}/);
  assert.match(shell, /const adaptiveLayout=adaptiveNavigation/);
  assert.match(shell, /screening:screeningActive,locale/);
  assert.match(shell, /AdaptiveContextBar/);
});

test("360 cycles use a real group instead of user-entered headcount", () => {
  const claim = src("app/desempeno/externos/claim-360.tsx");
  const group = src("app/desempeno/360/page.tsx");
  assert.match(claim, /\/desempeno\/360\?ciclo=/);
  assert.doesNotMatch(claim, /name="evaluated"/);
  assert.match(group, /key=\{selected\?\.id \?\? org\}/);
  const manager = src("app/desempeno/360/group-360-manager.tsx");
  assert.match(manager, /props\.initialRoster\.every\(id => roster\.has\(id\)\)/);
  assert.equal((manager.match(/disabled=\{pending[^}]+!rosterSaved\}/g) ?? []).length, 2);
});

test("integrated Screening links are consent-only and Nara covers them", () => {
  const page = src("app/screening/[caseId]/page.tsx");
  const guide = src("lib/usage-guides/admin.ts");
  const questions = JSON.parse(src("docs/nara/usage-guide-questions.json"));
  assert.match(page, /c.consent_state === "granted" && !c.redacted_at/);
  assert.match(page, /serviciosdigitales\.imss\.gob\.mx/);
  assert.match(page, /no-referrer/);
  assert.match(guide, /¿Dónde consulto CURP, IMSS, cédula profesional y Maps/);
  assert.equal(new Set(questions.cases.map(x => x.question)).size, questions.cases.length);
  assert.ok(questions.cases.some(x => x.question.includes("¿Dónde veo los nuevos planes Garciloga 360°?")));
  assert.ok(questions.cases.some(x => x.question.includes("¿El GPS y el QR garantizan")));
});

test("combined translations preserve the new 360 and official source copy", () => {
  const dictionary = src("lib/people-intelligence/i18n.ts");
  for (const phrase of [
    "Ir a Ciclos 360° de equipo",
    "Las invitaciones externas solo están disponibles",
    "Fuentes oficiales de consulta",
    "Google Maps (búsqueda manual)",
  ]) assert.ok(dictionary.includes(phrase), "Missing translation: " + phrase);
});

test("sensitive Screening classifications and purchased credits remain explicit", () => {
  const contract = src("lib/data-contract.ts");
  assert.match(contract, /retention:R\.screening/);
  assert.match(contract, /perf_360_purchased_cycle_credits/);
  assert.match(contract, /perf_360_cycle_credits/);
});
