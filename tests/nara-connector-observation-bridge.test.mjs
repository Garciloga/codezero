import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const sql=readFileSync(new URL("../supabase/migrations/20261105150000_nara_connector_observation_bridge.sql",import.meta.url),"utf8");
const api=readFileSync(new URL("../app/api/admin/nara-connector-observations/route.ts",import.meta.url),"utf8");
const ui=readFileSync(new URL("../app/components/nara-connector-observations.tsx",import.meta.url),"utf8");
const desk=readFileSync(new URL("../app/components/nara-publications-desk.tsx",import.meta.url),"utf8");

test("connector bridge stores attested states, not provider-verified sent receipts",()=>{
  assert.match(sql,/create table if not exists nara\.connector_observations/);
  assert.match(sql,/chatgpt_connector_attested/);
  assert.match(sql,/remote_label/);
  assert.match(sql,/PUBLISHED/);
  assert.match(api,/providerVerified:false/);
  assert.match(api,/publishedReceipts:false/);
  assert.match(api,/automaticHandoverAuthorized:false/);
  assert.doesNotMatch(sql,/insert into nara\.publication_receipts|update nara\.marketing_execution_authority/);
});
test("owner role and service-only ingest are mandatory",()=>{
  assert.match(sql,/enable row level security/);
  assert.match(sql,/revoke all on nara\.connector_observations from public,anon,authenticated/);
  assert.match(sql,/grant select,insert on nara\.connector_observations to service_role/);
  assert.match(sql,/revoke all on function public\.nara_record_connector_observations/);
  assert.match(sql,/to service_role/);
  assert.match(sql,/p\.role='owner' and p\.status='active'/);
  assert.match(api,/supabase\.auth\.getUser\(\)/);
  assert.match(api,/requireOwner\(user\.id\)/);
  assert.match(api,/consumeRateLimit\(/);
});
test("connector status observations are immutable, bounded, idempotent, and unique",()=>{
  assert.match(sql,/nara_connector_observations_immutable/);
  assert.match(sql,/before update or delete/);
  assert.match(sql,/execute function nara\.reject_record_mutation/);
  assert.match(sql,/jsonb_array_length\(p_observations\)>60/);
  assert.match(sql,/observed_at/);
  assert.match(sql,/connector_evidence_stale/);
  assert.match(sql,/on conflict \(provider,account_identity,external_post_id,observed_at\)/);
  assert.match(sql,/do nothing/);
  assert.match(sql,/distinct on \(s\.provider,s\.account_identity,s\.external_post_id\)/);
});
test("owner dashboard labels connector observations as not definitive and has no posting action",()=>{
  assert.match(desk,/NaraConnectorObservations/);
  assert.match(ui,/no sustituyen la confirmación independiente del proveedor/);
  assert.match(ui,/Aún no hay observaciones recibidas/);
  assert.doesNotMatch(api,/export async function POST|nara_buffer_claim_next|publishPostNow/);
});
