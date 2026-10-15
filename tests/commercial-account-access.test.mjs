import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  accountEmailFailureMessage,
  accountEmailRateLimited,
  accountRecoveryNeutralConfirmation,
  accountSignupNeutralConfirmation,
} from "../lib/account-email-feedback.ts";

test("Supabase Auth email rate limits are handled without retry instructions", () => {
  assert.equal(accountEmailRateLimited({ status: 429 }), true);
  assert.equal(accountEmailRateLimited({ code: "over_email_send_rate_limit" }), true);
  assert.equal(accountEmailRateLimited({ code: "email_rate_limit_exceeded" }), true);
  assert.equal(accountEmailRateLimited({ status: 400, code: "invalid_credentials" }), false);
  assert.equal(accountEmailRateLimited(null), false);
  assert.match(accountEmailFailureMessage({ status: 429 }, "recovery"), /límite temporal/);
  assert.match(accountEmailFailureMessage({ status: 429 }, "signup"), /Evita intentarlo repetidamente/);
});

test("Account recovery messaging does not reveal existence or promise email delivery", () => {
  assert.match(accountRecoveryNeutralConfirmation, /Si existe una cuenta/);
  assert.doesNotMatch(accountRecoveryNeutralConfirmation, /Te enviamos|Enviamos un correo/);
  assert.doesNotMatch(accountEmailFailureMessage({ code: "email_not_found" }, "recovery"), /email_not_found|no existe esa cuenta/i);
  assert.doesNotMatch(accountEmailFailureMessage({ message: "sensitive-provider-details" }, "signup"), /sensitive-provider-details/);
});

test("Signup without a session neither asserts a new account nor email delivery", () => {
  const source = readFileSync(new URL("../app/(public)/login/page.tsx", import.meta.url), "utf8");
  assert.match(accountSignupNeutralConfirmation, /Si tu cuenta requiere confirmación/);
  assert.doesNotMatch(accountSignupNeutralConfirmation, /correo enviado|cuenta creada|ya enviamos/i);
  assert.match(source, /accountSignupNeutralConfirmation/);
  assert.match(source, /La solicitud no confirma que se haya entregado un mensaje/);
  assert.doesNotMatch(source, /<h1 id="confirmation-title">Revisa tu correo<\/h1>/);
});

test("Recovery page requires verified link and avoids arbitrary password update", () => {
  const source = readFileSync(new URL("../app/reset-password/page.tsx", import.meta.url), "utf8");
  assert.match(source, /PASSWORD_RECOVERY/);
  assert.match(source, /exchangeCodeForSession\(code\)/);
  assert.match(source, /exchanged\.error/);
  assert.match(source, /getUser\(\)/);
  assert.match(source, /linkStatus !== "ready"/);
  assert.match(source, /updatePasswordForVerifiedRecovery\(supabase\.auth, recovery, password,/);
  assert.match(source, /enlace.*expirado|enlace.*inválido/i);
});

test("Only a typed recovery token or a PASSWORD_RECOVERY event can unlock reset", () => {
  const source = readFileSync(new URL("../app/reset-password/page.tsx", import.meta.url), "utf8");
  assert.match(source, /tokenType !== "recovery"/);
  assert.match(source, /verifyOtp\(\{ token_hash: tokenHash, type: "recovery" \}\)/);
  assert.match(source, /identity\.data\.user\?\.id !== verified\.data\.user\.id/);
  assert.match(source, /event === "PASSWORD_RECOVERY"/);
  assert.match(source, /exchangeCodeForSession\(code\)/);
  assert.doesNotMatch(source, /identity\.data\.user\?\.id === exchanged\.data\.user\.id\)\s*\{\s*setLinkStatus\("ready"\)/);
  assert.match(source, /A valid[\s\S]*NOT proof of password-recovery intent/);
  assert.match(source, /window\.history\.replaceState/);
});

test("Recovery password update is tied to the verified identity and scrubs used links", () => {
  const source = readFileSync(new URL("../app/reset-password/page.tsx", import.meta.url), "utf8");
  assert.match(source, /setRecovery\(\{userId:session\.user\.id,accessToken:session\.access_token\}\)/);
  assert.match(source, /setRecovery\(\{userId:identity\.data\.user\.id,accessToken:verified\.data\.session\.access_token\}\)/);
  assert.match(source, /event === "SIGNED_OUT"/);
  assert.match(source, /linkStatus !== "ready" \|\| !recovery/);
  assert.match(source, /updatePasswordForVerifiedRecovery\(supabase\.auth, recovery, password,/);
  assert.match(source, /window\.history\.replaceState/);
  assert.match(source, /finally \{[\s\S]*cleanLocation\(\)/);
  const guard = readFileSync(new URL("../lib/account-recovery-guard.ts", import.meta.url), "utf8");
  const check = guard.indexOf("identity.data.user?.id!==snapshot.userId");
  const update = guard.indexOf("updateFrozen(snapshot,newPassword)");
  assert.ok(check >= 0 && update > check, "current user must be checked before password mutation");
});

test("Login uses neutral reset confirmation and avoids direct email status leaks", () => {
  const source = readFileSync(new URL("../app/(public)/login/page.tsx", import.meta.url), "utf8");
  assert.match(source, /resetPasswordForEmail/);
  assert.match(source, /accountRecoveryNeutralConfirmation/);
  assert.match(source, /accountEmailFailureMessage/);
});

test("Existing Stripe recurring billing remains protected behind signed webhook and payment checks", () => {
  const checkout = readFileSync(new URL("../app/api/stripe/checkout/route.ts", import.meta.url), "utf8");
  const webhook = readFileSync(new URL("../app/api/stripe/webhook/route.ts", import.meta.url), "utf8");
  assert.match(checkout, /mode: "subscription"/);
  assert.match(checkout, /paymentAuthorization !== true/);
  assert.match(webhook, /constructEvent\(body, signature, webhookSecret\)/);
  assert.match(webhook, /stripe_webhook_events/);
  assert.match(webhook, /invoice\.paid/);
  assert.match(webhook, /invoice\.payment_failed/);
  // Structural contract only: DOES NOT certify Stripe Test, settlement or a renewal.
});

test("Recovery success returns through role-aware home instead of learner-only dashboard", () => {
  const source = readFileSync(new URL("../app/reset-password/page.tsx", import.meta.url), "utf8");
  assert.match(source, /router\.replace\("\/inicio"\)/);
  assert.doesNotMatch(source, /router\.replace\("\/dashboard"\)/);
});
