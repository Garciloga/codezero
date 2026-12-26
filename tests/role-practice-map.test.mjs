import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LAB_POSITIONS, SIMULATION_POSITIONS, practiceForPosition } from "../lib/role-practice-map.ts";
import { ROLE_WORKFLOWS } from "../lib/career-role-workflows.ts";
import { TOOL_LABS } from "../lib/tool-labs.ts";
import { TOOL_LABS_ADVANCED } from "../lib/tool-labs-advanced.ts";
import { SIMULATOR_SCENARIOS } from "../lib/situation-simulator.ts";

const positions = Object.keys(ROLE_WORKFLOWS);

test("every existing lab and scenario is mapped, only to real positions", () => {
  assert.deepEqual(Object.keys(LAB_POSITIONS).sort(), [...TOOL_LABS, ...TOOL_LABS_ADVANCED].map(l => l.key).sort());
  assert.deepEqual(Object.keys(SIMULATION_POSITIONS).sort(), SIMULATOR_SCENARIOS.map(s => s.key).sort());
  for (const list of [...Object.values(LAB_POSITIONS), ...Object.values(SIMULATION_POSITIONS)])
    for (const p of list) assert.ok(positions.includes(p), p);
});

test("every position gets practice, without duplicated content", () => {
  for (const p of positions) {
    const { items } = practiceForPosition(p);
    assert.ok(items.length >= 1, p);
    assert.equal(new Set(items.map(i => i.kind + i.key)).size, items.length, p);
  }
});

test("progress is read per kind; simulations hide when the simulator is off", () => {
  const rows = [{ activity_kind: "tool_lab", activity_key: "helpdesk-triage", attempts: 2, mastered: true },
    { activity_kind: "situation_sim", activity_key: "support-export", attempts: 1, mastered: false },
    { activity_kind: "tool_lab", activity_key: "support-export", attempts: 9, mastered: true }];
  const r = practiceForPosition("tech_support_l1", rows);
  assert.equal(r.mastered, 1); assert.equal(r.practiced, 2);
  assert.ok(practiceForPosition("tech_support_l1", rows, false).items.every(i => i.kind === "tool_lab"));
  assert.deepEqual(practiceForPosition(null).items, []);
});

test("page labels it as practice next to the human-reviewed evaluation", () => {
  const page = readFileSync("app/role-skills/page.tsx", "utf8");
  assert.match(page, /\.in\("activity_kind",\["tool_lab","situation_sim"\]\)/);
  assert.match(page, /No es una calificación del puesto ni decide contrataciones/);
  assert.match(page, /situationSimulatorEnabled\(\)/);
});
