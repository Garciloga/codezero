import test from "node:test";
import assert from "node:assert/strict";
import { microlearningPlan } from "../lib/academic-microlearning.ts";
import { TARGET_ROLES } from "../lib/practice-learning.ts";

test("cada puesto recibe temas propios, máximo tres y muestras existentes", () => {
  assert.deepEqual(TARGET_ROLES.map(role => role.id), ["technical_cs", "support", "integrations"]);
  const cs = microlearningPlan("technical_cs", []);
  assert.deepEqual(cs.map(item => item.skill), ["logic", "apis", "communication"]);
  assert.equal(cs.length, 3);
  for (const item of cs) {
    assert.ok(item.sampleId);
    assert.equal(item.minutes, 3);
    assert.equal(item.explored, 0);
    assert.equal(item.mode, "explore");
    assert.ok(item.reflection.length > 12);
  }
});

test("prioriza pendientes, luego repaso sin afirmar dominio", () => {
  const items = microlearningPlan("integrations", ["sql-filter", "api-11", "api-12", "api-13", "api-14", "api-15", "safe-webhook"]);
  assert.ok(items.every(item => item.mode === "reinforce"));
  assert.ok(items.every(item => item.reason.includes("no equivale a dominio")));
  assert.equal(items.find(item => item.skill === "sql").sampleId, "sql-filter");
  assert.equal(items.find(item => item.skill === "apis").explored, 5);
});

test("resuelve el siguiente caso pendiente y no infla cobertura con duplicados", () => {
  const once = microlearningPlan("support", ["api-11", "api-11", "invented", "python-output"]);
  assert.deepEqual(once.map(item => item.skill), ["communication", "apis", "python"]);
  assert.equal(once.find(item => item.skill === "apis").sampleId, "api-12");
  assert.equal(once.find(item => item.skill === "apis").explored, 1);
  assert.equal(once.find(item => item.skill === "python").mode, "explore");
  assert.equal(once.find(item => item.skill === "python").sampleId, "python-error");
});

test("rechaza puestos y límites inválidos; recomendaciones no contienen notas", () => {
  assert.deepEqual(microlearningPlan("unknown", []), []);
  for (const limit of [-1, 0, 1.5, Infinity, 7]) {
    assert.deepEqual(microlearningPlan("support", [], limit), []);
  }
  assert.equal(microlearningPlan("support", [], 2).length, 2);
  for (const item of microlearningPlan("support", [])) {
    assert.equal("score" in item, false);
    assert.equal("certified" in item, false);
    assert.equal("answer" in item, false);
  }
});
