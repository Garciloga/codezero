import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ENTERPRISE_SHOWCASE, activeShowcaseNotes, enabledShowcase, pendingShowcase } from "../lib/enterprise-showcase.ts";

const ON = { GARCILOGA_TALENT_CORE_ENABLED: "1", GARCILOGA_INTEGRATIONS_ENABLED: "1", GARCILOGA_INTEGRATIONS_KEY: "k".repeat(40) };

test("nothing is announced as available while switches are off; all of it is upcoming", () => {
  assert.deepEqual(enabledShowcase({}), []);
  assert.equal(pendingShowcase({}).length, ENTERPRISE_SHOWCASE.length);
  assert.deepEqual(activeShowcaseNotes({}), []);
});

test("each group moves from upcoming to available with its own switch", () => {
  const talent = { GARCILOGA_TALENT_CORE_ENABLED: "1" };
  assert.ok(enabledShowcase(talent).every(x => x.group === "talent"));
  assert.ok(pendingShowcase(talent).some(x => x.key === "scim"));
  assert.ok(enabledShowcase(ON).some(x => x.key === "scim"));
  assert.ok(!enabledShowcase(ON).some(x => x.key === "sso"), "SSO stays upcoming until its own switch");
  assert.ok(enabledShowcase({ ...ON, GARCILOGA_SSO_ENABLED: "1" }).some(x => x.key === "sso"));
  assert.deepEqual(activeShowcaseNotes(ON).map(n => n.id), ["rv3-talent", "rv3-integrations"]);
});

test("copy avoids promises the product does not make", () => {
  const text = JSON.stringify(ENTERPRISE_SHOWCASE);
  assert.doesNotMatch(text, /garantiza|certifica el cumplimiento|100%|gratis/i);
  assert.match(text, /no sustituye la validación jurídica/);
});

test("public pages render the showcase", () => {
  assert.match(readFileSync("app/(public)/companies/page.tsx", "utf8"), /<EnterpriseShowcase mode="available"\/>/);
  assert.match(readFileSync("app/(public)/roadmap/page.tsx", "utf8"), /<EnterpriseShowcase mode="upcoming"\/>/);
  assert.match(readFileSync("app/news/page.tsx", "utf8"), /activeShowcaseNotes\(\)/);
});
