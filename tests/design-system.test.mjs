import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("design layer loads last and builds on theme variables", () => {
  const layout = read("app/layout.tsx");
  assert.ok(layout.indexOf("design-system-20261022.css") > layout.indexOf("theme-schedule-android-20261022.css"));
  const css = read("app/design-system-20261022.css");
  assert.match(css, /var\(--vivo-surface/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.doesNotMatch(css, /background:#fff\b/);
});

test("shared states replace ad-hoc markup", () => {
  const state = read("app/components/state-message.tsx");
  assert.match(state, /role=\{kind === "error" \? "alert" : "status"\}/);
  assert.match(read("app/notifications/page.tsx"), /kind="error"/);
  assert.match(read("app/inicio/loading.tsx"), /kind="loading"/);
});
