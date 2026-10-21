import test from "node:test";
import assert from "node:assert/strict";
import { isTrustedBrowserRequest } from "../lib/security.ts";

test("same-origin browser POST is trusted", () => {
  const req = new Request("https://codezero.example/api/test", {
    method: "POST",
    headers: { origin: "https://codezero.example" },
  });
  assert.equal(isTrustedBrowserRequest(req), true);
});

test("cross-origin browser POST is rejected", () => {
  const req = new Request("https://codezero.example/api/test", {
    method: "POST",
    headers: { origin: "https://evil.example" },
  });
  assert.equal(isTrustedBrowserRequest(req), false);
});

test("missing Origin is rejected", () => {
  const req = new Request("https://codezero.example/api/test", { method: "POST" });
  assert.equal(isTrustedBrowserRequest(req), false);
});

test("forwarded headers cannot whitelist a foreign Origin", () => {
  for (const [host, proto] of [["attacker.invalid", "https"], ["attacker.invalid:8443", "https"], ["attacker.invalid", "http"]]) {
    const req = new Request("https://codezero.example/api/test", {
      method: "POST",
      headers: { origin: `${proto}://${host}`, "x-forwarded-host": host, "x-forwarded-proto": proto },
    });
    assert.equal(isTrustedBrowserRequest(req), false);
  }
});

test("configured app URL stays trusted behind a proxy", () => {
  const previous = process.env.NEXT_PUBLIC_APP_URL;
  process.env.NEXT_PUBLIC_APP_URL = "https://garciloga.example";
  try {
    const req = new Request("http://internal:3000/api/test", {
      method: "POST",
      headers: { origin: "https://garciloga.example", "x-forwarded-host": "garciloga.example" },
    });
    assert.equal(isTrustedBrowserRequest(req), true);
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = previous;
  }
});
