import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { navigationForWorkspace } from "../lib/navigation-workspaces.ts";

const base = { organizationId: "11111111-1111-4111-8111-111111111111", canViewTeams: true, operatorRole: null, courses: false, workshops: false, courseAssignments: false, playbooks: false, league: false, ecosystem: false, roleTraining: false, prisma: false, prismaExperience: false, prismaAcademy: false, advanced: false };
const hrefs = (c, w) => navigationForWorkspace(c, w).flatMap(g => g.items.map(i => i[1]));

test("asistencia solo aparece con permiso y conserva la organización correcta", () => {
  const personalWithout = hrefs({ ...base, role: "learner" }, "personal");
  const personalWith = hrefs({ ...base, role: "learner", timeTracking: true }, "personal");
  const teamWithout = hrefs({ ...base, role: "supervisor" }, "team");
  const teamWith = hrefs({ ...base, role: "supervisor", timeTracking: true }, "team");
  const companyWith = hrefs({ ...base, role: "owner", timeTracking: true }, "company");
  const companyWithout = hrefs({ ...base, role: "owner" }, "company");
  const employeeLink = "/asistencia?empresa=" + base.organizationId;
  const teamLink = "/asistencia/equipo?empresa=" + base.organizationId;
  const setupLink = "/ajustes?empresa=" + base.organizationId + "#asistencia";
  assert.ok(!personalWithout.some(path => path.startsWith("/asistencia")));
  assert.ok(personalWith.includes(employeeLink));
  assert.ok(teamWith.includes(teamLink));
  assert.ok(!teamWithout.some(path => path.startsWith("/asistencia")));
  assert.ok(companyWith.includes(employeeLink));
  assert.ok(companyWith.includes(teamLink));
  assert.ok(companyWith.includes(setupLink));
  assert.ok(!companyWithout.includes(setupLink)); // The Time Tracking settings category still requires a license.
  assert.ok(!companyWithout.some(path => path.startsWith("/asistencia")));
});

test("las páginas de asistencia dependen del derecho y no confían en la URL", () => {
  const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");
  assert.match(read("lib/time-tracking/page-context.ts"), /has_module_access[\s\S]*time_tracking/);
  assert.match(read("app/asistencia/layout.tsx"), /notFound\(\)/);
  assert.match(read("app/asistencia/equipo/page.tsx"), /!ctx\.isManager \|\| !ctx\.canViewTimeTracking\) notFound\(\)/);
  assert.match(read("app/layout.tsx"), /p_entitlement: "time_tracking"/);
  // La checada guarda marcas sin conexión con try/catch y las reenvía como lote offline.
  const checada = read("app/asistencia/checada.tsx");
  assert.match(checada, /isOfflineSync: offline/); assert.match(checada, /addEventListener\("online"/); assert.match(checada, /try \{ localStorage\.setItem/);
});

test("team attendance separates exact totals from limited lists and incomplete period totals", () => {
  const page=readFileSync(new URL("../app/asistencia/equipo/page.tsx",import.meta.url),"utf8");
  assert.match(page,/ctx\.isAdmin && <section[^>]*aria-labelledby="resumen-asistencia"/);
  assert.match(page,/tt_attendance_exceptions.*count: "exact".*organization_id.*limit\(150\)/);
  assert.match(page,/tt_correction_requests.*count: "exact".*organization_id.*limit\(50\)/);
  assert.match(page,/tt_open_shifts.*count: "exact".*organization_id.*limit\(20\)/);
  assert.match(page,/cardResult\.count === cardResult\.data\.length/);
  assert.match(page,/cardsComplete \? \(t\.worked \/ 60\)\.toFixed\(1\) : "—"/);
  assert.match(page,/ctx\.isAdmin \? admin\.from\("tt_presence_shield_evidence"\)[\s\S]*?\.eq\("organization_id",org\)\.eq\("result","PROVISIONAL"\)\.eq\("review_status","PENDING"\)/);
});
