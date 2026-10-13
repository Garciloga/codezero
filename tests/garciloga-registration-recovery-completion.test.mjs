import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MINIMUM_NEW_PASSWORD_LENGTH, validNewAccountPassword } from "../lib/account-password-policy.ts";
import { requestAccountRecovery } from "../lib/account-recovery-request.ts";

const source = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");

test("registration and recovery share the provider's minimum 12-character policy", () => {
  assert.equal(MINIMUM_NEW_PASSWORD_LENGTH, 12);
  assert.equal(validNewAccountPassword("x".repeat(11)), false);
  assert.equal(validNewAccountPassword("x".repeat(12)), true);
  const config = source("supabase/config.toml");
  assert.match(config, /minimum_password_length = 12/);
  assert.match(source("app/(public)/login/page.tsx"), /MINIMUM_NEW_PASSWORD_LENGTH/);
  assert.match(source("app/reset-password/page.tsx"), /MINIMUM_NEW_PASSWORD_LENGTH/);
});

test("standalone recovery is reachable without password or session and neutral about account existence", () => {
  const page = source("app/recuperar-acceso/page.tsx");
  const login = source("app/(public)/login/page.tsx");
  assert.match(login, /href="\/recuperar-acceso"/);
  assert.match(page, /requestAccountRecovery/);
  assert.doesNotMatch(page, /signInWithPassword|current-password|getUser\(/);
  assert.match(page, /type="email"/);
  assert.match(page, /aria-live="polite"/);
});

test("recovery normalizes addresses and uses only the same-origin allowlisted callback", async () => {
  const calls = [];
  const auth = { async resetPasswordForEmail(email, opts) {
    calls.push({email, opts});
    return { error: null };
  }};
  const result = await requestAccountRecovery(auth, "  TEST@EXAMPLE.INVALID ", "http://127.0.0.1:3000");
  assert.match(result, /Si existe una cuenta/);
  assert.deepEqual(calls, [{ email: "test@example.invalid", opts: { redirectTo: "http://127.0.0.1:3000/reset-password" } }]);
  assert.match(source("supabase/config.toml"), /http:\/\/127\.0\.0\.1:3000\/reset-password/);
});

test("invalid email/origin never send a link, provider errors are sanitized", async () => {
  let calls = 0;
  const auth = { async resetPasswordForEmail() { calls++; return { error: { code: "email_not_found", message: "email_not_found secret" } }; } };
  assert.match(await requestAccountRecovery(auth, "bad", "https://example.com"), /correo válido/);
  assert.match(await requestAccountRecovery(auth, "valid@example.org", "javascript:alert(1)"), /No pudimos conectar/);
  assert.equal(calls, 0);
  const response = await requestAccountRecovery(auth, "valid@example.org", "https://example.com");
  assert.doesNotMatch(response, /email_not_found|secret/);
  assert.equal(calls, 1);
});

test("rate limiting and network exceptions avoid false-delivery guarantees", async () => {
  const limited = { async resetPasswordForEmail() { return { error: { status: 429 } }; } };
  assert.match(await requestAccountRecovery(limited, "a@example.com", "https://garciloga.example"), /límite temporal/);
  const failed = { async resetPasswordForEmail() { throw new Error("private credential"); } };
  assert.match(await requestAccountRecovery(failed, "a@example.com", "https://garciloga.example"), /No pudimos conectar/);
});

test("signup confirmation has a callback and a recoverable resend state", () => {
  const login = source("app/(public)/login/page.tsx");
  assert.match(login, /emailRedirectTo: `\$\{window\.location\.origin\}\/login`/);
  assert.match(login, /supabase\.auth\.resend\(/);
  assert.match(login, /type: "signup"/);
  assert.match(login, /accountSignupNeutralConfirmation/);
  assert.match(source("supabase/config.toml"), /http:\/\/127\.0\.0\.1:3000\/login/);
  assert.match(source("app/reset-password/page.tsx"), /type: "recovery"/);
});
