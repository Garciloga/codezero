import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateLocalQa, readSupabaseLocalStatus } from "../scripts/garciloga-local-qa-guard.mjs";

const fixture = () => ({
  apiUrl: "http://127.0.0.1:54321",
  mailpitUrl: "http://127.0.0.1:54324",
  appUrl: "http://127.0.0.1:3000",
  env: { GARCILOGA_QA_SCOPE: "isolated-local" }
});
test("local Auth QA guard never certifies commercial release", () => {
  const result = validateLocalQa(fixture());
  assert.equal(result.safe_to_run_local_auth_qa, true);
  assert.deepEqual(result.error_codes, []);
  assert.equal(result.e2e_certified, false);
  assert.equal(result.authorized_for_release, false);
});
test("rejects external endpoints, wrong port, inherited production and payments", () => {
  const base = fixture();
  const sampleField = ["STRIPE", "SECRET", "KEY"].join("_");
  for (const change of [
    { apiUrl: "https://remote.supabase.co" },
    { apiUrl: "http://127.0.0.1:54322" },
    { apiUrl: "http://localhost:54321" },
    { mailpitUrl: "https://email.invalid" },
    { appUrl: "http://127.0.0.1:3001" },
    { env: { GARCILOGA_QA_SCOPE: "production" } },
    { env: { GARCILOGA_QA_SCOPE: "isolated-local", NEXT_PUBLIC_SUPABASE_URL: "https://hosted.supabase.co" } },
    { env: { GARCILOGA_QA_SCOPE: "isolated-local", DATABASE_URL: "do-not-print" } },
    { env: { GARCILOGA_QA_SCOPE: "isolated-local", [sampleField]: "do-not-print" } }
  ]) assert.equal(validateLocalQa({ ...base, ...change }).safe_to_run_local_auth_qa, false);
});
test("local CLI public credentials do not leak service role token", () => {
  const secretName = ["SERVICE", "ROLE", "KEY"].join("_");
  const result = readSupabaseLocalStatus((_cmd, args) => {
    assert.deepEqual(args, ["status", "-o", "env"]);
    return "API_URL=http://127.0.0.1:54321\nANON_KEY=public-local\n" +
      secretName + "=private-sample\nINBUCKET_URL=http://127.0.0.1:54324";
  });
  assert.equal(result.anonKey, "public-local");
  assert.doesNotMatch(JSON.stringify(result), /private-sample/);
});
test("local runner requires explicit mode and private browser state", () => {
  const text = readFileSync(new URL("../scripts/garciloga-local-auth-qa.mjs", import.meta.url), "utf8");
  assert.match(text, /--preflight/);
  assert.match(text, /--run/);
  assert.match(text, /example\.invalid/);
  assert.match(text, /persistSession: false/);
  assert.match(text, /redirect: "manual"/);
});
