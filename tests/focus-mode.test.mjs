import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { focusModeAvailable } from "../lib/focus-mode.mjs";

test("focus mode only appears on learning surfaces", () => {
  assert.equal(focusModeAvailable("/learn"), true);
  assert.equal(focusModeAvailable("/practice/sql"), true);
  assert.equal(focusModeAvailable("/learning"), false);
  assert.equal(focusModeAvailable("/admin"), false);
  assert.equal(focusModeAvailable(undefined), false);
});

test("shell wires an explicit, reversible toggle", () => {
  const shell = readFileSync(new URL("../app/components/vivo-shell.tsx", import.meta.url), "utf8");
  assert.match(shell, /data-focus-mode=/);
  assert.match(shell, /Escape/);
  const css = readFileSync(new URL("../app/focus-mode-20261022.css", import.meta.url), "utf8");
  assert.match(css, /:not\(\.focus-mode-toggle\)/);
  assert.match(readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8"), /focus-mode-20261022\.css/);
});
