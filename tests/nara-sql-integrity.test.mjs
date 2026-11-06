import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const file = (name) => readFileSync(new URL("../supabase/migrations/"+name,import.meta.url),"utf8");
const base=file("20261105090000_nara_publication_queue.sql");
const draft=file("20261105103000_nara_owner_draft_authoring.sql");
const performance=file("20261105110000_nara_receipt_fk_index.sql");
const occurrences=(s,expr)=>(s.match(expr)||[]).length;

test("schema migration has no duplicated/truncated SQL and dedupes social-account identity",()=>{
 assert.equal(occurrences(base,/create table if not exists nara\.publication_jobs/g),1);
 assert.equal(occurrences(base,/create unique index if not exists nara_publication_jobs_active_dedupe/g),1);
 assert.match(base,/account_identity text not null check \(account_identity ~ '\^\[a-z0-9:_-\]\{3,120\}\$'\)/);
 assert.match(base,/\(workspace_id, channel, account_identity, content_hash\)/);
 assert.doesNotMatch(base,/\(workspace_id, channel, account_id, content_hash\)/);
});
test("owner draft RPC signature, grants and identity field stay consistent",()=>{
 assert.equal(occurrences(draft,/create or replace function public\.nara_queue_owner_save_draft/g),1);
 assert.equal(occurrences(draft,/end \$\$;/g),1);
 assert.match(draft,/p_account_identity text/);
 assert.match(draft,/account_identity = p_account_identity/);
 assert.match(draft,/p_account_identity is null or p_account_identity !~ '\^\[a-z0-9:_-\]\{3,120\}\$'/);
 assert.match(draft,/revoke all on function public\.nara_queue_owner_save_draft/);
 assert.match(draft,/grant execute on function public\.nara_queue_owner_save_draft/);
 assert.equal(occurrences(draft,/uuid,uuid,integer,text,text,text,text,text,text,jsonb,text,timestamptz/g),2);
});
test("receipt FK gets a covering index",()=>{
 assert.match(performance,/create index if not exists nara_publication_jobs_proof_fk_idx/);
 assert.match(performance,/on nara\.publication_jobs \(proof_id\)/);
});
