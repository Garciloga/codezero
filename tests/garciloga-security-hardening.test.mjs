import test from "node:test";
import assert from "node:assert/strict";
import {isTrustedBrowserRequest} from "../lib/security.ts";
import {trustedWorkspaceMutation, workspaceSandboxEnabled, workspaceProductionEnabled} from "../lib/workspace-sandbox.ts";

const app = "https://app.example.test";
const endpoint = app + "/api/action";
const local = {
  CODEZERO_WORKSPACE_SANDBOX: "1",
  CODEZERO_ENVIRONMENT: "sandbox",
  CODEZERO_SANDBOX_PROJECT_REF: "local",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321"
};

test("SEC-01: accept same-origin POST, deny missing and foreign Origin", () => {
  const original = process.env.NEXT_PUBLIC_APP_URL;
  delete process.env.NEXT_PUBLIC_APP_URL;
  try {
    assert.equal(isTrustedBrowserRequest(new Request(endpoint, {headers: {origin: app}})), true);
    assert.equal(isTrustedBrowserRequest(new Request(endpoint)), false);
    assert.equal(isTrustedBrowserRequest(new Request(endpoint, {headers: {origin: "https://external.invalid"}})), false);
  } finally {
    if (original === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = original;
  }
});


test("SEC-01: workspace mutation helper rejects missing, malformed and forwarded Origin", () => {
  assert.equal(trustedWorkspaceMutation(new Request(endpoint, {method:"POST", headers:{origin:app}})), true);
  assert.equal(trustedWorkspaceMutation(new Request(endpoint, {method:"POST"})), false);
  for (const origin of ["null", "https://foreign.invalid", "https://app.example.test.evil.invalid"]) {
    const request = new Request(endpoint, {method:"POST", headers:{
      origin, "x-forwarded-host":new URL(origin === "null" ? "https://foreign.invalid" : origin).host,
      "x-forwarded-proto":"https"
    }});
    assert.equal(trustedWorkspaceMutation(request), false, origin);
  }
  const proxied = "http://127.0.0.1:3000/api/action";
  assert.equal(trustedWorkspaceMutation(new Request(proxied, {method:"POST", headers:{origin:app}}), app), true);
  assert.equal(trustedWorkspaceMutation(new Request(proxied, {method:"POST", headers:{
    origin:"https://foreign.invalid", "x-forwarded-host":"foreign.invalid", "x-forwarded-proto":"https"
  }}), app), false);
});

test("SEC-01: forwarded host/proto are never an alternative trusted Origin", () => {
  const original = process.env.NEXT_PUBLIC_APP_URL;
  delete process.env.NEXT_PUBLIC_APP_URL;
  try {
    const bad = "https://external.invalid";
    for (const headers of [
      {origin: bad, "x-forwarded-host": "external.invalid", "x-forwarded-proto": "https"},
      {origin: bad, "x-forwarded-host": "external.invalid"},
      {origin: bad, "x-forwarded-host": "external.invalid", "x-forwarded-proto": "http"},
      {origin: bad, "forwarded": "host=external.invalid;proto=https"}
    ]) {
      assert.equal(isTrustedBrowserRequest(new Request(endpoint, {method: "POST", headers})), false, JSON.stringify(headers));
    }
  } finally {
    if (original === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = original;
  }
});

test("SEC-01: explicit app origin allows proxy URL mismatch without trusting proxy headers", () => {
  const original = process.env.NEXT_PUBLIC_APP_URL;
  try {
    process.env.NEXT_PUBLIC_APP_URL = app + "/prefix";
    assert.equal(isTrustedBrowserRequest(new Request("http://127.0.0.1:3000/api/action", {headers: {origin: app}})), true);
    assert.equal(isTrustedBrowserRequest(new Request("http://127.0.0.1:3000/api/action", {
      headers: {origin: "https://external.invalid", "x-forwarded-host": "external.invalid"}
    })), false);
    for (const malformed of ["null", "https://external.invalid/path", "https://external.invalid?x=1", "file://example.test"]) {
      assert.equal(isTrustedBrowserRequest(new Request(endpoint, {headers: {origin: malformed}})), false);
    }
  } finally {
    if (original === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = original;
  }
});

test("SEC-02: sandbox local accepts only canonical loopback HTTP port 54321", () => {
  assert.equal(workspaceSandboxEnabled(local), true);
  assert.equal(workspaceSandboxEnabled({...local, NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321"}), true);
  assert.equal(workspaceSandboxEnabled({...local, NEXT_PUBLIC_SUPABASE_URL: "http://[::1]:54321"}), true);
  for (const unsafe of [
    "http://127.0.0.1:9999",
    "https://127.0.0.1:54321",
    "http://localhost:54320",
    "http://127.0.0.1",
    "http://127.0.0.1:54321/other",
    "http://127.0.0.1:54321?test=1",
    "http://127.0.0.1:54321/#section",
    "http://user@127.0.0.1:54321",
    "http://127.0.0.1:54321@external.invalid",
    "http://localhost.:54321",
    "http://evil.localhost:54321",
    "http://127.0.0.1:54321\\@external.invalid"
  ]) {
    assert.equal(workspaceSandboxEnabled({...local, NEXT_PUBLIC_SUPABASE_URL: unsafe}), false, unsafe);
  }
});

test("SEC-02: remote QA target requires exact ref, origin and empty base path", () => {
  const hosted = {...local, CODEZERO_SANDBOX_PROJECT_REF: "aaaaaaaaaaaaaaaaaaaa",
    NEXT_PUBLIC_SUPABASE_URL: "https://aaaaaaaaaaaaaaaaaaaa.supabase.co"};
  assert.equal(workspaceSandboxEnabled(hosted), true);
  for (const unsafe of [
    "http://aaaaaaaaaaaaaaaaaaaa.supabase.co",
    "https://aaaaaaaaaaaaaaaaaaaa.supabase.co.attacker.invalid",
    "https://aaaaaaaaaaaaaaaaaaaa.supabase.co:8443",
    "https://aaaaaaaaaaaaaaaaaaaa.supabase.co/path",
    "https://aaaaaaaaaaaaaaaaaaaa.supabase.co?query=1",
    "https://user@aaaaaaaaaaaaaaaaaaaa.supabase.co"
  ]) {
    assert.equal(workspaceSandboxEnabled({...hosted, NEXT_PUBLIC_SUPABASE_URL: unsafe}), false, unsafe);
  }
  assert.equal(workspaceSandboxEnabled({...hosted, VERCEL_ENV: "production"}), false);
  assert.equal(workspaceSandboxEnabled({...hosted, CODEZERO_SANDBOX_PROJECT_REF: "kwfzhpapvpdatdfwhouf",
    NEXT_PUBLIC_SUPABASE_URL: "https://kwfzhpapvpdatdfwhouf.supabase.co"}), false);
});


test("SEC-03: production workspace requires canonical Supabase API origin", () => {
  const host = "kwfzhpapvpdatdfwhouf.supabase.co";
  const fixtureUserinfo = ["fixture-user", "fixture-value"].join(":");
  const credentialedUrl = `https://${fixtureUserinfo}@${host}`;
  const configured = {
    CODEZERO_WORKSPACE_PRODUCTION: "1",
    CODEZERO_ENVIRONMENT: "production",
    VERCEL_ENV: "production",
    NEXT_PUBLIC_SUPABASE_URL: `https://${host}`
  };
  assert.equal(workspaceProductionEnabled(configured), true);
  assert.equal(workspaceProductionEnabled({...configured, NEXT_PUBLIC_SUPABASE_URL: `https://${host}/`}), true);
  for (const unsafe of [
    `http://${host}`,
    `https://${host}/auth/v1`,
    `https://${host}/?redirect=attacker`,
    `https://${host}/#fragment`,
    credentialedUrl,
    `https://${host}.evil.invalid`,
    `https://${host}:8443`,
    `https://${host}\\@evil.invalid`
  ]) {
    assert.equal(workspaceProductionEnabled({...configured, NEXT_PUBLIC_SUPABASE_URL: unsafe}), false, unsafe);
  }
  assert.equal(workspaceProductionEnabled({...configured, VERCEL_ENV: "preview"}), false);
});
