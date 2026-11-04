import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { navigationForWorkspace } from "../lib/navigation-workspaces.ts";

const base = { organizationId: "11111111-1111-4111-8111-111111111111", canViewTeams: true, operatorRole: null, courses: false, workshops: false, courseAssignments: false, playbooks: false, league: false, ecosystem: false, roleTraining: false, prisma: false, prismaExperience: false, prismaAcademy: false, advanced: false };
const hrefs = (c, w) => navigationForWorkspace(c, w).flatMap(g => g.items.map(i => i[1]));

test("asistencia solo aparece en el menú con el módulo time_tracking", () => {
  assert.ok(!hrefs({ ...base, role: "learner" }, "personal").includes("/asistencia"));
  assert.ok(hrefs({ ...base, role: "learner", timeTracking: true }, "personal").includes("/asistencia"));
  assert.ok(hrefs({ ...base, role: "supervisor", timeTracking: true }, "team").includes("/asistencia/equipo"));
  assert.ok(!hrefs({ ...base, role: "supervisor" }, "team").includes("/asistencia/equipo"));
});

test("las páginas de asistencia dependen del derecho y no confían en la URL", () => {
  const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");
  assert.match(read("lib/time-tracking/page-context.ts"), /has_module_access[\s\S]*time_tracking/);
  assert.match(read("app/asistencia/layout.tsx"), /notFound\(\)/);
  assert.match(read("app/asistencia/equipo/page.tsx"), /!ctx\.isManager\) notFound\(\)/);
  assert.match(read("app/layout.tsx"), /p_entitlement: "time_tracking"/);
  // La checada guarda marcas sin conexión con try/catch y las reenvía como lote offline.
  const checada = read("app/asistencia/checada.tsx");
  assert.match(checada, /isOfflineSync: offline/); assert.match(checada, /addEventListener\("online"/); assert.match(checada, /try \{ localStorage\.setItem/);
});
