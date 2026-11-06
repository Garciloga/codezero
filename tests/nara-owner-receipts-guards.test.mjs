import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const sql=readFileSync(new URL("../supabase/migrations/20261105113000_nara_owner_receipts.sql",import.meta.url),"utf8");
const route=readFileSync(new URL("../app/api/admin/nara-publications/route.ts",import.meta.url),"utf8");
const ui=readFileSync(new URL("../app/components/nara-publications-desk.tsx",import.meta.url),"utf8");

test("receipts only show published jobs with matching immutable proof",()=>{
 assert.match(sql,/j\.status = 'published' and j\.proof_id = r\.id/);
 assert.match(sql,/join nara\.publication_jobs j on j\.id = r\.job_id/);
 assert.match(sql,/j\.workspace_id = 'garciloga-marketing'/);
 assert.match(sql,/p\.role = 'owner' and p\.status = 'active'/);
});
test("receipts function inaccessible to end-user roles",()=>{
 assert.match(sql,/revoke all on function public\.nara_queue_owner_receipts\(uuid,integer\)/);
 assert.match(sql,/from public, anon, authenticated/);
 assert.match(sql,/grant execute on function public\.nara_queue_owner_receipts\(uuid,integer\)/);
});
test("api returns receipts independently from scheduled posts",()=>{
 assert.match(route,/admin\.rpc\("nara_queue_owner_receipts"/);
 assert.match(route,/receipts: receiptsResult\.data \?\? \[\]/);
 assert.match(ui,/Comprobantes confirmados/);
 assert.match(ui,/Las programadas no aparecen aquí/);
 assert.match(ui,/verifiedNetworkLink/);
 assert.match(ui,/rel="noopener noreferrer"/);
});
