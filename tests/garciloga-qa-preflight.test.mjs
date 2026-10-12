import test from "node:test";
import assert from "node:assert/strict";
import { inspectCommercialQaEnvironment } from "../scripts/garciloga-qa-preflight.mjs";

const base = () => ({
  GARCILOGA_QA_SCOPE: "isolated-test",
  NEXT_PUBLIC_SUPABASE_URL: "https://" + "q".repeat(20) + ".supabase.co",
  GARCILOGA_QA_SUPABASE_REF: "q".repeat(20),
  GARCILOGA_PRODUCTION_SUPABASE_REF: "p".repeat(20),
  GARCILOGA_QA_APP_URL: "https://garciloga-qa-123.vercel.app",
  GARCILOGA_QA_EXPECTED_APP_ORIGIN: "https://garciloga-qa-123.vercel.app",
  GARCILOGA_PRODUCTION_APP_ORIGIN: "https://garciloga.example.com"
});
const inspect = (override = {}, target = "auth") => inspectCommercialQaEnvironment({ ...base(), ...override }, target);
const dedicatedStripeKey = ["STRIPE", "TEST", "SECRET", "KEY"].join("_");
const genericStripeKey = ["STRIPE", "SECRET", "KEY"].join("_");
const liveStripeKey = ["STRIPE", "LIVE", "SECRET", "KEY"].join("_");
const sampleTestKey = ["sk", "test", "exampleonly"].join("_");
const invalidLiveKey = ["sk", "live", "nevervalid"].join("_");
const denies = (report, code) => {
  assert.equal(report.safe_to_start_isolated_qa, false);
  assert.ok(report.error_codes.includes(code), report.error_codes.join(", "));
  assert.equal(report.e2e_certified, false);
  assert.equal(report.authorized_for_release, false);
};

test("auth sandbox preflight only checks config and never certifies E2E", () => {
  const result = inspect();
  assert.deepEqual(result.error_codes, []);
  assert.equal(result.safe_to_start_isolated_qa, true);
  assert.equal(result.e2e_certified, false);
  assert.equal(result.authorized_for_release, false);
});
test("billing and enterprise require only sk_test in the dedicated QA secret", () => {
  denies(inspect({}, "billing"), "STRIPE_TEST_KEY_REQUIRED");
  denies(inspect({}, "enterprise"), "STRIPE_TEST_KEY_REQUIRED");
  assert.equal(inspect({ [dedicatedStripeKey]: sampleTestKey }, "billing").safe_to_start_isolated_qa, true);
  assert.equal(inspect({ [dedicatedStripeKey]: sampleTestKey }, "enterprise").safe_to_start_isolated_qa, true);
});
test("rejects unknown target, missing isolation marker and missing project pins", () => {
  denies(inspect({}, "release"), "INVALID_QA_TARGET");
  denies(inspect({ GARCILOGA_QA_SCOPE: "production" }), "ISOLATED_SCOPE_REQUIRED");
  denies(inspect({ GARCILOGA_PRODUCTION_SUPABASE_REF: "" }), "SUPABASE_REFERENCES_REQUIRED");
});
test("rejects production Supabase and mismatched project references", () => {
  denies(inspect({ GARCILOGA_QA_SUPABASE_REF: "p".repeat(20) }), "QA_SUPABASE_IS_PRODUCTION");
  denies(inspect({ NEXT_PUBLIC_SUPABASE_URL: "https://" + "p".repeat(20) + ".supabase.co" }), "PRODUCTION_SUPABASE_URL");
  denies(inspect({ NEXT_PUBLIC_SUPABASE_URL: "https://" + "a".repeat(20) + ".supabase.co" }), "QA_SUPABASE_REF_MISMATCH");
});
test("rejects noncanonical endpoints, credentials and URL query or fragment", () => {
  denies(inspect({ NEXT_PUBLIC_SUPABASE_URL: "https://q.supabase.co" }), "NONSTANDARD_QA_SUPABASE_URL");
  denies(inspect({ NEXT_PUBLIC_SUPABASE_URL: "https://" + "q".repeat(20) + ".supabase.co.evil.invalid" }), "NONSTANDARD_QA_SUPABASE_URL");
  denies(inspect({ NEXT_PUBLIC_SUPABASE_URL: "https://secret@" + "q".repeat(20) + ".supabase.co" }), "NONSTANDARD_QA_SUPABASE_URL");
  denies(inspect({ GARCILOGA_QA_APP_URL: "https://garciloga-qa-123.vercel.app/?preview=true" }), "APP_ORIGINS_REQUIRED");
});
test("rejects production frontend, wrong preview alias and spoofed hostname", () => {
  denies(inspect({ GARCILOGA_QA_APP_URL: "https://garciloga.example.com" }), "PRODUCTION_APP_URL");
  denies(inspect({ GARCILOGA_QA_EXPECTED_APP_ORIGIN: "https://garciloga.example.com" }), "QA_APP_IS_PRODUCTION");
  denies(inspect({ GARCILOGA_QA_APP_URL: "https://garciloga-qa-123.vercel.app.evil.invalid" }), "QA_APP_ORIGIN_MISMATCH");
});
test("permits loopback app frontend only when pinned to the same exact origin", () => {
  const override = { GARCILOGA_QA_APP_URL: "http://localhost:3000", GARCILOGA_QA_EXPECTED_APP_ORIGIN: "http://localhost:3000" };
  assert.equal(inspect(override).safe_to_start_isolated_qa, true);
  denies(inspect({ ...override, GARCILOGA_QA_APP_URL: "http://otherhost:3000" }), "APP_ORIGINS_REQUIRED");
});
test("fails closed on live Stripe configuration even for auth-only test", () => {
  denies(inspect({ [genericStripeKey]: invalidLiveKey }), "NON_TEST_STRIPE_KEY");
  denies(inspect({ [dedicatedStripeKey]: invalidLiveKey }, "billing"), "NON_TEST_STRIPE_KEY");
  denies(inspect({ [liveStripeKey]: "opaque-do-not-print" }), "STRIPE_LIVE_CONFIGURATION_PRESENT");
});
test("rejects privileged database variables that could target production", () => {
  for (const name of ["SUPABASE_DB_URL", "DATABASE_URL", "DIRECT_URL", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEY"]) {
    denies(inspect({ [name]: "opaque-do-not-print" }), "PRIVILEGED_DATABASE_CREDENTIAL_PRESENT");
  }
});
test("never returns actual secret values or raw environment settings", () => {
  const report = inspect({ STRIPE_LIVE_SECRET_KEY: "do-not-echo-value", DATABASE_URL: "do-not-echo-value" });
  assert.doesNotMatch(JSON.stringify(report), /do-not-echo-value/);
  assert.deepEqual(Object.keys(report), [
    "target", "safe_to_start_isolated_qa", "error_codes", "e2e_certified", "authorized_for_release"
  ]);
});
