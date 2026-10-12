#!/usr/bin/env node
/**
 * Local-only Supabase Auth + Mailpit integration smoke test.
 * Tests provider behavior with disposable accounts, not the commercial E2E gates.
 * Never log tokens, keys, or raw emails.
 */
import { randomUUID } from "node:crypto";
import { validateLocalQa, readSupabaseLocalStatus } from "./garciloga-local-qa-guard.mjs";

const appUrl = "http://127.0.0.1:3000";
const mode = process.argv[2];
if (process.argv.length !== 3 || !["--preflight", "--run"].includes(mode)) {
  console.error("Usage: node scripts/garciloga-local-auth-qa.mjs --preflight|--run");
  process.exit(2);
}
try {
  const status = readSupabaseLocalStatus();
  const verdict = validateLocalQa({
    ...status, appUrl, env: process.env
  });
  if (!verdict.safe_to_run_local_auth_qa || !status.anonKey) {
    console.error("LOCAL_QA_BLOCKED " + [...verdict.error_codes,
      ...(!status.anonKey ? ["LOCAL_PUBLIC_KEY_UNAVAILABLE"] : [])].join(","));
    process.exit(2);
  }
  if (mode === "--preflight") {
    console.log("LOCAL_QA_PREFLIGHT_OK; no writes or emails triggered");
    process.exit(0);
  }
  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(status.apiUrl, status.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  const mailbox = status.mailpitUrl.replace(/\/$/, "");
  async function getLatestLocalMail(email) {
    const search = await fetch(mailbox + "/api/v1/search?query=" +
      encodeURIComponent("to:" + email) + "&limit=1");
    if (!search.ok) throw new Error("LOCAL_MAILPIT_QUERY_FAILED");
    const result = await search.json();
    if (!result.messages?.length) return null;
    const id = result.messages[0].ID;
    if (typeof id !== "string") throw new Error("LOCAL_MAILPIT_MESSAGE_ID_INVALID");
    const detail = await fetch(mailbox + "/api/v1/message/" + encodeURIComponent(id));
    if (!detail.ok) throw new Error("LOCAL_MAILPIT_MESSAGE_FAILED");
    return await detail.json();
  }
  async function waitForMail(email) {
    for (let tries = 0; tries < 30; tries++) {
      const mail = await getLatestLocalMail(email);
      if (mail) return mail;
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    throw new Error("LOCAL_MAIL_NOT_RECEIVED");
  }
  function verifyLink(message, expectedType) {
    const body = [message.Text, message.HTML].filter(Boolean).join("\n");
    const urls = body.match(/https?:\/\/[^\s"'<>]+/g) ?? [];
    for (const raw of urls) {
      try {
        const value = raw.replaceAll("&amp;", "&").replaceAll("&#38;", "&");
        const url = new URL(value);
        if (url.origin !== "http://127.0.0.1:54321" ||
            url.pathname !== "/auth/v1/verify") continue;
        if (url.searchParams.get("type") !== expectedType) continue;
        return url;
      } catch { /* malformed email content is ignored */ }
    }
    throw new Error("LOCAL_VERIFICATION_LINK_MISSING");
  }
  let checks = 0;
  const identities = new Set();
  for (let index = 0; index < 2; index++) {
    // .invalid is a reserved non-deliverable domain. Local Mailpit captures messages.
    const email = "garciloga-qa-" + randomUUID() + "@example.invalid";
    const credential = ["QA", "Local", randomUUID(), "9!"].join("-");
    const signup = await supabase.auth.signUp({
      email, password: credential, options: { emailRedirectTo: appUrl + "/inicio" }
    });
    if (signup.error || !signup.data.user?.id || signup.data.session) {
      throw new Error("LOCAL_SIGNUP_OR_CONFIRMATION_POLICY_FAILED");
    }
    const confirmation = await waitForMail(email);
    const confirmationUrl = verifyLink(confirmation, "signup");
    const confirmed = await fetch(confirmationUrl, { redirect: "manual" });
    if (confirmed.status < 200 || confirmed.status >= 400) {
      throw new Error("LOCAL_CONFIRMATION_FAILED");
    }
    const login = await supabase.auth.signInWithPassword({ email, password: credential });
    if (login.error || login.data.user?.id !== signup.data.user.id) {
      throw new Error("LOCAL_LOGIN_FAILED");
    }
    identities.add(login.data.user.id);
    await supabase.auth.signOut();
    checks += 3;
    if (index === 0) {
      const request = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: appUrl + "/reset-password"
      });
      if (request.error) throw new Error("LOCAL_RECOVERY_REQUEST_FAILED");
      const recovery = await waitForMail(email);
      // Never open or print the recovery URL: this test checks local delivery only.
      verifyLink(recovery, "recovery");
      checks++;
    }
  }
  if (identities.size !== 2) throw new Error("LOCAL_AUTH_USERS_NOT_ISOLATED");
  checks++;
  console.log("LOCAL_AUTH_QA_PASS " + checks + " checks; Auth/Mailpit only; no commercial E2E certified");
} catch (error) {
  const code = typeof error?.message === "string" && /^LOCAL_[A-Z_]+$/.test(error.message)
    ? error.message : "LOCAL_QA_FAILED";
  console.error(code); // Never print secrets, email bodies or stack traces.
  process.exitCode = 1;
}
