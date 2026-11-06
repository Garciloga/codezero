import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const sql=readFileSync(new URL("../supabase/migrations/20261105114500_nara_exact_owner_approval.sql",import.meta.url),"utf8");
const route=readFileSync(new URL("../app/api/admin/nara-publications/route.ts",import.meta.url),"utf8");
const ui=readFileSync(new URL("../app/components/nara-publications-desk.tsx",import.meta.url),"utf8");

test("approval SQL locks job and compares exact reviewed fields",()=>{
  assert.match(sql,/from nara\.publication_jobs j[\s\S]*for update/i);
  for (const field of [
    "revision","status","content_hash","due_at","provider","channel","account_id"
  ]) assert.match(sql,new RegExp("v_job\\."+field+" is distinct from p_expected_"));
  assert.match(sql,/v_job\.workspace_id|j\.workspace_id = 'garciloga-marketing'/);
  assert.match(sql,/jsonb_typeof\(v_job\.payload->'text'\)/);
  assert.match(sql,/v_job\.payload->'media' is distinct from '\[\]'::jsonb/);
  assert.match(sql,/insert into nara\.publication_audit_events/);
});
test("legacy owner transition cannot be called by application service role",()=>{
  assert.match(sql,/revoke execute on function public\.nara_queue_owner_transition\(uuid,uuid,text,integer,text,timestamptz\)/);
  assert.match(sql,/from service_role;/);
  assert.match(sql,/grant execute on function public\.nara_queue_owner_transition_guarded/);
  assert.match(sql,/from public, anon, authenticated/);
});
test("UI sends and server validates exact fingerprint, account and time",()=>{
  for(const key of ["expectedContentHash","expectedDueAt","expectedProvider","expectedChannel","expectedAccountId"]){
    assert.ok(ui.includes(key), "UI lacks "+key);
    assert.ok(route.includes("body."+key), "route lacks "+key);
  }
  assert.match(route,/nara_queue_owner_transition_guarded/);
  assert.match(route,/TARGET_NOT_CONFIGURED/);
  assert.doesNotMatch(route,/\.rpc\("nara_queue_owner_transition"/);
});
