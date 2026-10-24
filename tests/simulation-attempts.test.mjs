import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gradeSimulation } from "../lib/simulation-attempts.ts";
import { SIMULATOR_SCENARIOS, summarizeSimulation, startSimulation, applyChoice } from "../lib/situation-simulator.ts";

const s = SIMULATOR_SCENARIOS[0];
const best = s.steps.map(step => step.options.reduce((b, o, i) => o.quality > step.options[b].quality ? i : b, 0));

test("server grade matches the engine summary and marks best choices", () => {
  const g = gradeSimulation(s.key, best);
  assert.equal(g.correct, s.steps.length); assert.equal(g.total, s.steps.length);
  const state = best.reduce((st, c) => applyChoice(st, c), startSimulation(s.key));
  assert.equal(g.score, summarizeSimulation(state).score);
  assert.equal(g.version, "situation-simulator-v1");
});

test("untrusted payloads are rejected, never trusted for points", () => {
  assert.equal(gradeSimulation("otro", best), null);
  assert.equal(gradeSimulation(s.key, best.slice(1)), null);
  assert.equal(gradeSimulation(s.key, [...best, 0]), null);
  assert.equal(gradeSimulation(s.key, best.map(() => 99)), null);
  assert.equal(gradeSimulation(s.key, best.map(() => 0.5)), null);
  assert.equal(gradeSimulation(s.key, "1,2"), null);
});

test("scenario keys fit the attempts table key format", () => {
  for (const sc of SIMULATOR_SCENARIOS) assert.match(sc.key, /^[a-z0-9]+(-[a-z0-9]+)*$/);
});

test("route stores once per request id through the shared engine", () => {
  const route = readFileSync("app/api/simulator/attempt/route.ts", "utf8");
  assert.match(route, /record_activity_attempt/);
  assert.match(route, /p_kind:'situation_sim'/);
  assert.match(route, /isUuid\(body\.request_id\)/);
  assert.doesNotMatch(route, /body\.score|body\.correct/);
  const player = readFileSync("app/components/situation-simulator-player.tsx", "utf8");
  assert.match(player, /requests=useRef\(new Map/);
  assert.match(player, /setRun\(/);
});

test("migration only widens the kind; lab metrics stay lab-only", () => {
  const sql = readFileSync("supabase/migrations/20261024100000_situation_simulator_attempts.sql", "utf8");
  assert.match(sql, /in\('tool_lab','situation_sim'\)/);
  assert.doesNotMatch(sql, /delete|update public|drop table/i);
  assert.match(readFileSync("lib/command-center-server.ts", "utf8"), /from\('activity_attempts'\)\.select\('correct,total,created_at'\)\.eq\('activity_kind','tool_lab'\)/);
});
