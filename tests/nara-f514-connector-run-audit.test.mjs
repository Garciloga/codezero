import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const sql=read("supabase/migrations/20261106202000_nara_connector_run_audit.sql");
const api=read("app/api/admin/nara-connector-observations/route.ts");
const ui=read("app/components/nara-connector-observations.tsx");

test("F5-14: run audit never grants access to clients or changes publishing authority",()=>{
 assert.match(sql,/security invoker set search_path=''/);
 assert.match(sql,/p\.role='owner' and p\.status='active'/);
 assert.match(sql,/o\.owner_id=p_actor/);
 assert.match(sql,/revoke all on function public\.nara_connector_owner_runs\(uuid,integer\)[\s\S]*from public,anon,authenticated/);
 assert.match(sql,/grant execute on function public\.nara_connector_owner_runs\(uuid,integer\)[\s\S]*to service_role/);
 assert.doesNotMatch(sql,/security definer|grant .* to authenticated|insert into|update nara\.|delete from|create trigger/i);
});

test("F5-14: grouped history reflects the actual connector runs and source times",()=>{
 assert.match(sql,/group by o\.source_run_id/);
 assert.match(sql,/min\(o\.observed_at\)/);
 assert.match(sql,/max\(o\.observed_at\)/);
 assert.match(sql,/max\(o\.recorded_at\)/);
 assert.match(sql,/count\(\*\) filter \(where o\.provider='buffer'\)/);
 assert.match(sql,/count\(\*\) filter \(where o\.provider='metricool'\)/);
 assert.match(sql,/o\.observed_at>=now\(\)-interval '14 days'/);
 assert.match(sql,/p_limit not between 1 and 20/);
 assert.match(sql,/limit p_limit/);
});

test("F5-14: only owner authenticated GET can view observation history",()=>{
 const auth=api.indexOf("auth.getUser()");
 const owner=api.indexOf("requireOwner(user.id)");
 const admin=api.indexOf("createAdminSupabase()");
 assert.ok(auth>=0&&owner>auth&&admin>owner);
 assert.match(api,/consumeRateLimit\(/);
 assert.match(api,/nara_connector_owner_latest/);
 assert.match(api,/nara_connector_owner_runs/);
 assert.match(api,/p_actor:user\.id/);
 assert.match(api,/Cache-Control":"private, no-store"/);
 assert.doesNotMatch(api,/export async function (POST|PATCH|DELETE|PUT)/);
});

test("F5-14: a missing migration is NOT presented as an empty verified history",()=>{
 assert.match(api,/runAuditAvailable=!runAudit\.error&&Array\.isArray\(runAudit\.data\)/);
 assert.match(api,/runs:runAuditAvailable\?runAudit\.data:\[\]/);
 assert.match(ui,/!data\.runAuditAvailable/);
 assert.match(ui,/No fue posible verificar el historial de lotes/);
});

test("F5-14: operator sees the source run ID and explicit non-certification",()=>{
 assert.match(ui,/Historial de sincronización de evidencias/);
 assert.match(ui,/run\.source_run_id/);
 assert.match(ui,/run\.buffer_rows/);
 assert.match(ui,/run\.metricool_rows/);
 assert.match(ui,/run\.last_recorded_at/);
 assert.match(ui,/no un certificado de ejecución de una automatización/);
 assert.match(ui,/Refresco automático:/);
 assert.match(api,/automatedRefreshVerified:false/);
 assert.match(api,/directProviderCoverageVerified:false/);
 assert.match(api,/automaticHandoverAuthorized:false/);
 assert.match(api,/publishedReceipts:false/);
});
