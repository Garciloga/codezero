import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { qualityTrainingRecommendations } from "../lib/service360/quality-training.ts";

test("only criteria at or below 2 generate links and the lowest score comes first", () => {
  assert.deepEqual(qualityTrainingRecommendations({ clarity: 3, resolution: 2, protocol: 1 }), [
    { criterion: "protocol", href: "/programas/customer_support#nivel-9" },
    { criterion: "resolution", href: "/programas/customer_support#nivel-5" },
  ]);
  assert.deepEqual(qualityTrainingRecommendations({ clarity: 3, resolution: 4, protocol: 3 }), []);
});

test("all recommendations point to existing levels of a published program", () => {
  const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
  const published = read("../lib/position-curricula/published.json");
  const support = read("../lib/position-curricula/roles/customer_support.json");
  assert.ok(published.some(({ key }) => key === support.role));
  assert.deepEqual(qualityTrainingRecommendations({ clarity: 0, resolution: 0, protocol: 0 }).map(({ href }) => {
    const level = Number(href.split("#nivel-")[1]);
    return support.levels.find(({ number }) => number === level)?.title.es;
  }), ["Comunicación", "Calidad y resultado", "Riesgos y escalaciones"]);
});
