import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { downloadWhatsAppMedia, whatsAppMediaStorageKey } from "../lib/service360/whatsapp-media.ts";

const pdf = new TextEncoder().encode("%PDF-1.7 fake");
const sha = createHash("sha256").update(pdf).digest("hex");
function fakeFetch({ url = "https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1", mime = "application/pdf", body = pdf, metaStatus = 200, fileStatus = 200, hash = sha } = {}) {
  const calls = [];
  const fetcher = async (target, init) => {
    calls.push({ target: String(target), auth: init.headers.Authorization, redirect: init.redirect });
    if (String(target).startsWith("https://graph.facebook.com/")) return new Response(JSON.stringify({ url, mime_type: mime, sha256: hash, file_size: body.byteLength }), { status: metaStatus });
    return new Response(body, { status: fileStatus });
  };
  return { fetcher, calls };
}
const base = { mediaId: "123", graphVersion: "v21.0", accessToken: "test-token", filename: "Factura.pdf" };

test("downloads, validates and hashes media from Meta only", async () => {
  const { fetcher, calls } = fakeFetch();
  const result = await downloadWhatsAppMedia({ ...base, fetcher });
  assert.equal(result.ok, true);
  assert.equal(result.filename, "Factura.pdf");
  assert.equal(result.sha256, sha);
  assert.ok(calls.every((call) => call.auth === "Bearer test-token" && call.redirect === "error"));
});

test("rejects untrusted hosts, spoofed content, checksum mismatch and maps retries", async () => {
  assert.equal((await downloadWhatsAppMedia({ ...base, fetcher: fakeFetch({ url: "https://evil.test/x" }).fetcher })).reason, "untrusted_host");
  assert.equal((await downloadWhatsAppMedia({ ...base, fetcher: fakeFetch({ body: new TextEncoder().encode("MZ") }).fetcher })).reason, "content_mismatch");
  assert.equal((await downloadWhatsAppMedia({ ...base, fetcher: fakeFetch({ hash: "0".repeat(64) }).fetcher })).reason, "checksum_mismatch");
  assert.equal((await downloadWhatsAppMedia({ ...base, fetcher: fakeFetch({ mime: "application/x-msdownload" }).fetcher })).reason, "unsupported_type");
  const retry = await downloadWhatsAppMedia({ ...base, fetcher: fakeFetch({ metaStatus: 503 }).fetcher });
  assert.deepEqual([retry.reason, retry.retry], ["provider_unavailable", true]);
  assert.equal((await downloadWhatsAppMedia({ ...base, mediaId: "../x", fetcher: fakeFetch().fetcher })).reason, "invalid_input");
  const big = new Uint8Array(10 * 1024 * 1024 + 1); big.set(pdf);
  assert.equal((await downloadWhatsAppMedia({ ...base, fetcher: fakeFetch({ body: big, hash: undefined }).fetcher })).reason, "too_large");
});

test("storage keys are private and org-scoped", () => {
  const org = "32000000-0000-4000-8000-000000000001", ticket = "32000000-0000-4000-8000-000000000002";
  assert.equal(whatsAppMediaStorageKey(org, ticket, sha, "application/pdf"), `${org}/${ticket}/whatsapp/${sha}.pdf`);
  assert.throws(() => whatsAppMediaStorageKey("../x", ticket, sha, "application/pdf"));
});
