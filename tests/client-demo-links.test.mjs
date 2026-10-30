import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("only owner can create, revoke and list client demo links", () => {
  const admin = read("app/admin/demo-links/page.tsx");
  const create = read("app/api/admin/demo-links/route.ts");
  const revoke = read("app/api/admin/demo-links/[id]/route.ts");
  for (const source of [admin, create, revoke]) assert.match(source, /requireOwner\(user\.id\)/);
  for (const source of [create,revoke]) assert.match(source,/trustedWorkspaceMutation/);
});

test("public gateway checks signature, expiry and revocation via atomic SQL", () => {
  const page = read("app/(public)/demo/cliente/[id]/[signature]/page.tsx");
  const sql = read("supabase/migrations/20261030130000_client_demo_share_links.sql");
  assert.match(page,/validateClientDemoLink\(id, signature\)/);
  assert.match(page,/claim_client_demo_visit/);
  assert.match(sql,/expires_at > now\(\)/);
  assert.match(sql,/revoked_at is null/);
  assert.match(sql,/security invoker/i);
  assert.match(sql,/enable row level security/i);
  assert.match(sql,/revoke all on public.client_demo_share_links from anon, authenticated/i);
  assert.match(sql,/revoke all on function public.claim_client_demo_visit\(uuid\) from public, anon, authenticated/i);
  const signer = read("lib/client-demo-links.ts");
  assert.match(signer,/createHmac\("sha256"/);
  assert.match(signer,/timingSafeEqual/);
});

test("demo is fictional, isolated from Stripe and never a permanent open route", () => {
  const demo = read("app/components/client-demo-experience.tsx");
  assert.match(demo,/Cambio de plan simulado/);
  assert.match(demo,/sin cuentas reales/);
  assert.doesNotMatch(demo,/fetch\(|supabase\.|stripe\./i);
  assert.match(read("app/admin/page.tsx"), /href="\/admin\/demo-links"/);
});
