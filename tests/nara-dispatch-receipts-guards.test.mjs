import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const root = new URL("../supabase/migrations/", import.meta.url);
const base = readFileSync(new URL("20261105090000_nara_publication_queue.sql",root),"utf8");
const claim = readFileSync(new URL("20261105093000_nara_atomic_dispatch_claim.sql",root),"utf8");
const receipt = readFileSync(new URL("20261105094500_nara_dispatch_receipts.sql",root),"utf8");
test("fencing token is stored on claim and compared on confirmation",()=>{
 assert.match(base,/claim_token uuid/);
 assert.match(claim,/claim_token = v_token/);
 assert.match(receipt,/v_job\.claim_token is distinct from p_claim_token/);
});
test("publication success is atomic with a unique durable receipt",()=>{
 assert.match(base,/unique \(provider, provider_post_id\)/);
 assert.match(receipt,/for update/i);
 assert.match(receipt,/insert into nara\.publication_receipts/i);
 assert.match(receipt,/status = 'published', proof_id = v_receipt_id/i);
 assert.match(receipt,/publication_confirmed/);
});
test("uncertain outcomes reconcile without automatic re-dispatch",()=>{
 assert.match(receipt,/status = 'reconcile'/i);
 assert.doesNotMatch(receipt,/publishPostNow|http_post|fetch\(/);
 assert.match(receipt,/revoke all on function nara\.confirm_publication/);
});
