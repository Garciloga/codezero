import test from "node:test";
import assert from "node:assert/strict";
import { consentCopy, feedbackCopy, externalLocale } from "../lib/external-pages-i18n.ts";

const shape = o => Object.entries(o).map(([k, v]) => [k, typeof v === "function" ? "fn" : Array.isArray(v) ? v.length : typeof v === "object" ? Object.keys(v).sort().join() : "s"]);
test("external-facing pages have the same copy keys in es/en/pt/fr", () => {
  for (const copy of [feedbackCopy, consentCopy]) {
    const es = shape(copy("es"));
    for (const l of ["en", "pt", "fr"]) assert.deepEqual(shape(copy(l)), es, l);
  }
  assert.equal(externalLocale("de"), "es");
  assert.match(feedbackCopy("en").intro, /at least 3/);
  assert.match(consentCopy("fr").points[2], /retirer/);
});
