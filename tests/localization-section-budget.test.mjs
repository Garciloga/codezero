import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { messageSection } from "../lib/localization/section.ts";

const script = readFileSync("scripts/localization-sections.mjs", "utf8");
const learning = script.match(/learning:\[([^\]]+)\]/)[1];

test("learning catalog follows its routes' imports, not every component", () => {
  assert.doesNotMatch(learning, /'app\/components'/);
});

test("every route sent to the learning catalog is scanned for it", () => {
  for (const route of ["inicio", "dashboard", "positions", "learn", "role-training", "competencies", "certificates", "community", "mentoring", "employment-kit", "workshops"]) {
    assert.equal(messageSection("/" + route), "learning", route);
    assert.match(learning, new RegExp("'app/" + route + "'"), route);
  }
});

test("practice pages use the focus catalog", () => {
  assert.equal(messageSection("/practice"), "focus");
  assert.match(script, /focus:\[[^\]]*'app\/practice'/);
});
