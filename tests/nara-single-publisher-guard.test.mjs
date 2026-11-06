import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const sql=readFileSync(new URL("../supabase/migrations/20261105131500_nara_single_publisher_guard.sql",import.meta.url),"utf8");
const route=readFileSync(new URL("../app/api/admin/nara-publications/route.ts",import.meta.url),"utf8");
const ui=readFileSync(new URL("../app/components/nara-publications-desk.tsx",import.meta.url),"utf8");

test("new queue installs ChatGPT as the only active publisher",()=>{
  assert.match(sql,/active_executor text not null default 'chatgpt'/);
  assert.match(sql,/backend_ready boolean not null default false/);
  assert.match(sql,/values \('garciloga-marketing','chatgpt',false\)/);
  assert.match(sql,/on conflict \(workspace_id\) do nothing/);
});
test("backend claiming requires a separately verified handover",()=>{
  assert.match(sql,/marketing_execution_authority e/);
  assert.match(sql,/for share/);
  assert.match(sql,/v_executor.active_executor <> 'backend'/);
  assert.match(sql,/v_executor.backend_ready is not true/);
  assert.match(sql,/create or replace function nara\.claim_approved_publication/);
  assert.doesNotMatch(sql,/grant execute on function public\.nara_queue_owner_set_executor/);
});
test("only owner sees the current executor; users cannot rewrite its authority",()=>{
  assert.match(sql,/p\.role='owner' and p\.status='active'/);
  assert.match(sql,/revoke all on nara\.marketing_execution_authority from public,anon,authenticated/);
  assert.match(sql,/revoke all on function public\.nara_queue_owner_execution_state/);
  assert.match(sql,/to service_role/);
  assert.match(route,/nara_queue_owner_execution_state/);
  assert.match(ui,/Autopiloto de ChatGPT/);
  assert.match(ui,/segundo publicador permanece bloqueado/);
});
