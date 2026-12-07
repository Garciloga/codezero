import assert from "node:assert/strict";
import test from "node:test";
import { receiveResendAttachments } from "../lib/service360/resend-attachments.ts";

const emailId = "32000000-0000-4000-8000-000000000001";
const host = "files.example.test";
const pdf = "%PDF-1.4\nfixture\n%%EOF";
const item = (i, extra = {}) => ({
  id: "ab000000-0000-4000-8000-" + String(i).padStart(12,"0"),
  filename: "fixture.pdf", size: Buffer.byteLength(pdf),
  content_type: "application/pdf", download_url: "https://" + host + "/" + i, ...extra,
});
function fixture(items, responseFor, storeResult = "stored") {
  const downloads = [], stored = [];
  const fetcher = async (url, options) => {
    if (typeof url === "string") {
      assert.equal(new URL(url).hostname, "api.resend.com");
      assert.equal(options.redirect, "error");
      return Response.json({data:items});
    }
    assert.equal(options.redirect, "error");
    assert.equal(new Headers(options.headers).has("authorization"), false);
    downloads.push(url.pathname);
    return responseFor(url, downloads.length);
  };
  const run = () => receiveResendAttachments(emailId,"fixture",[host],async (file) => {
    stored.push(file); return storeResult;
  },fetcher);
  return {downloads,stored,run};
}

test("bounds malformed attachment downloads independently of stored count", async () => {
  const f = fixture(Array.from({length:30},(_,i)=>item(i)),
    () => new Response("x".repeat(Buffer.byteLength(pdf))));
  await f.run();
  assert.equal(f.downloads.length,10);
  assert.equal(f.stored.length,0);
});

test("normalizes duplicate IDs even after an invalid download", async () => {
  const a = item(1);
  const f = fixture([a,{...a,id:a.id.toUpperCase()},item(2)],
    (_url,n)=>new Response(n===1?"x".repeat(Buffer.byteLength(pdf)):pdf));
  await f.run();
  assert.deepEqual(f.downloads,["/1","/2"]);
  assert.equal(f.stored.length,1);
  assert.equal(f.stored[0].id,item(2).id);
});

test("rejects mismatched lengths and oversized streams and preserves valid files", async () => {
  const f = fixture([item(1),item(2),item(3),item(4)],
    (_url,n)=>n===1?new Response(pdf,{headers:{"content-length":"1"}}):
      n===2?new Response(pdf+"x"):n===3?new Response("%PDF-"):new Response(pdf));
  await f.run();
  assert.equal(f.stored.length,1);
  assert.equal(Buffer.from(f.stored[0].payload,"base64").toString(),pdf);
});

test("does not fetch disallowed origins or forward provider credentials", async () => {
  for (const download_url of ["http://"+host+"/1","https://"+host+".evil.test/1","https://user@"+host+"/1","https://"+host+":444/1"]) {
    const f=fixture([item(1,{download_url})],()=>new Response(pdf));
    await assert.rejects(f.run(),/SERVICE360_ATTACHMENT_HOST/);
    assert.equal(f.downloads.length,0);
  }
});

test("stops at five valid files or database quota exhaustion", async () => {
  const entries=Array.from({length:20},(_,i)=>item(i));
  const f=fixture(entries,()=>new Response(pdf));
  await f.run();
  assert.equal(f.downloads.length,5);
  assert.equal(f.stored.length,5);
  const full=fixture(entries,()=>new Response(pdf),"limit");
  await full.run();
  assert.equal(full.downloads.length,1);
});
