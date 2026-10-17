import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CRM_AUDIT_ENTITIES,CRM_AUDIT_EVENTS,crmAuditFilters,crmAuditHref,crmAuditExportHref,
} from "../lib/crm/audit-filters.ts";

const org="11111111-1111-4111-8111-111111111111";

test("CRM audit filters default to all, include only known tables and accept valid pagination",()=>{
  assert.deepEqual(crmAuditFilters({}),{entity:"all",event:"all",page:0});
  assert.equal(CRM_AUDIT_ENTITIES.length,11);
  assert.deepEqual(CRM_AUDIT_EVENTS,["all","INSERT","UPDATE"]);
  assert.deepEqual(crmAuditFilters({entity:"crm_accounts",event:"UPDATE",page:"9999"}),
    {entity:"crm_accounts",event:"UPDATE",page:9999});
});

test("CRM audit filters reject operator injection, unknown collections and unsafe pages",()=>{
  for(const value of ["crm_users","crm_billing","crm_accounts,crm_leads","all.or.true","*","' OR 1=1",1,["crm_accounts"]])
    assert.throws(()=>crmAuditFilters({entity:value}),String(value));
  for(const value of ["delete","DELETE","INSERT,UPDATE","*",0])
    assert.throws(()=>crmAuditFilters({event:value}),String(value));
  for(const value of ["-1","01","10000","1e3","1.2","Infinity",1,-1,NaN])
    assert.throws(()=>crmAuditFilters({page:value}),String(value));
});

test("CRM audit links preserve selected tenant and exact filters across pages",()=>{
  const parsed=new URL(crmAuditHref(org,crmAuditFilters({
    entity:"crm_leads",event:"INSERT",page:"4",
  })),"https://crm.example.test");
  assert.equal(parsed.pathname,"/crm/audit");
  assert.equal(parsed.searchParams.get("organization_id"),org);
  assert.equal(parsed.searchParams.get("entity"),"crm_leads");
  assert.equal(parsed.searchParams.get("event"),"INSERT");
  assert.equal(parsed.searchParams.get("page"),"4");
  assert.doesNotMatch(crmAuditHref(org,crmAuditFilters({})),/entity=|event=/);
  assert.throws(()=>crmAuditHref("bad-org",crmAuditFilters({})));
  assert.throws(()=>crmAuditHref(org,{...crmAuditFilters({}),page:-1}));
});

test("CRM audit page checks session, role and tenant before accessing audit rows",()=>{
  const page=readFileSync("app/crm/audit/page.tsx","utf8");
  const home=readFileSync("app/crm/page.tsx","utf8");
  assert.match(page,/if\(!workspaceEnabled\(\)\)notFound\(\)/);
  assert.match(page,/if\(!session\)redirect\("\/login"\)/);
  assert.match(page,/if\(!session\.user\.email_confirmed_at\)redirect\("\/dashboard"\)/);
  assert.match(page,/if\(!isUuid\(params\.organization_id\)\)notFound\(\)/);
  assert.match(page,/\.eq\("organization_id",org\)\.eq\("user_id",session\.user\.id\)\.eq\("active",true\)/);
  assert.match(page,/\.eq\("id",org\)\.eq\("active",true\)/);
  assert.match(page,/crmCanRead\(membership\.data\.role\)/);
  assert.match(page,/db\.from\("crm_audit"\)[\s\S]*?\.eq\("organization_id",org\)/);
  assert.match(home,/href=\{"\/crm\/audit\?organization_id="\+encodeURIComponent\(org\)\}/);
});

test("CRM audit reader uses bounded stable pagination and exact allowlisted filters",()=>{
  const page=readFileSync("app/crm/audit/page.tsx","utf8");
  assert.match(page,/const PAGE_SIZE=50/);
  assert.match(page,/crmAuditFilters\(params\)/);
  assert.match(page,/if\(filters\.entity!=="all"\)query\.eq\("entity_type",filters\.entity\)/);
  assert.match(page,/if\(filters\.event!=="all"\)query\.eq\("event_type",filters\.event\)/);
  assert.match(page,/\.order\("occurred_at",\{ascending:false\}\)\.order\("id",\{ascending:false\}\)/);
  assert.match(page,/\.range\(offset,offset\+PAGE_SIZE\)/);
  assert.match(page,/\.slice\(0,PAGE_SIZE\)/);
  assert.match(page,/crmAuditHref\(org,\{\.\.\.filters,page:filters\.page-1\}\)/);
  assert.match(page,/crmAuditHref\(org,\{\.\.\.filters,page:filters\.page\+1\}\)/);
  assert.doesNotMatch(page,/\.or\(|\.filter\(|\.insert\(|\.update\(|\.delete\(|service_role|SUPABASE_SECRET_KEY/);
});

test("CRM audit page avoids actor identities and audit SQL only persists allowlisted changes",()=>{
  const page=readFileSync("app/crm/audit/page.tsx","utf8");
  const sql=readFileSync("supabase/migrations/20261016140000_crm_audit_transitions.sql","utf8");
  assert.match(page,/select\("id,entity_id,entity_type,event_type,occurred_at,changes"\)/);
  assert.doesNotMatch(page,/"actor_id"|\.select\(".*email|\.select\(".*notes/);
  assert.match(sql,/allowed_fields\s*:=\s*case TG_TABLE_NAME/);
  assert.match(sql,/where old_values->field_name is distinct from new_values->field_name/);
  assert.doesNotMatch(sql,/array\[[^\]]*'email'|'notes'/);
});

test("audit CSV export is tenant-scoped and excludes identities and raw change payloads",()=>{
  const api=readFileSync("app/api/crm/report/route.ts","utf8");
  const dashboard=readFileSync("app/crm/page.tsx","utf8");
  assert.match(api,/audit:\s*\["id","entity_id","entity_type","event_type","occurred_at"\]/);
  assert.match(api,/audit:"crm_audit"/);
  assert.match(api,/report==="audit" \? "occurred_at" : "created_at"/);
  assert.match(api,/crmCanRead\(member\.data\.role\)/);
  assert.match(api,/\.eq\("organization_id",org\)/);
  assert.match(api,/\.range\(from,from\+PAGE_SIZE-1\)/);
  assert.match(api,/PAGE_SIZE = 500/);
  assert.match(api,/"Cache-Control":"private, no-store, max-age=0"/);
  assert.match(dashboard,/<option value="audit">Auditoría \(sin actores ni detalles de cambios\)<\/option>/);
  const columns=api.match(/audit:\s*\[([^\]]+)\]/)?.[1]??"";
  assert.doesNotMatch(columns,/actor_id|changes|email|notes|created_by|summary/);
});

test("CRM audit index layout matches tenant-scoped stable pagination and filters",()=>{
  const sql=readFileSync("supabase/migrations/20261016110000_crm_enterprise_core.sql","utf8");
  const page=readFileSync("app/crm/audit/page.tsx","utf8");
  assert.match(sql,/create index crm_audit_org_idx on public\.crm_audit\(organization_id,occurred_at desc,id desc\)/i);
  assert.match(sql,/create index crm_audit_entity_event_idx\s+on public\.crm_audit\(organization_id,entity_type,event_type,occurred_at desc,id desc\)/i);
  assert.match(sql,/alter table public\.crm_audit enable row level security/i);
  assert.match(sql,/create policy crm_audit_read on public\.crm_audit for select to authenticated\s+using\(crm_private\.crm_access\(organization_id,false\)\)/i);
  assert.match(page,/\.eq\("organization_id",org\)/);
  assert.match(page,/\.order\("occurred_at",\{ascending:false\}\)\.order\("id",\{ascending:false\}\)/);
});

test("CRM disposable database gate checks audit index metadata and RLS at runtime",()=>{
  const gate=readFileSync("scripts/crm-db-check.mjs","utf8");
  assert.match(gate,/audit indexes and RLS exist in the disposable PostgreSQL catalog/);
  assert.match(gate,/from pg_indexes where schemaname='public' and tablename='crm_audit'/);
  assert.match(gate,/crm_audit_org_idx/);
  assert.match(gate,/crm_audit_entity_event_idx/);
  assert.match(gate,/from pg_class where oid='public\.crm_audit'::regclass/);
  assert.match(gate,/assert\.equal\(rls\.relrowsecurity,true\)/);
});

test("filtered audit CSV links keep tenant and filters but use independent 500-row pages",()=>{
  const filters=crmAuditFilters({entity:"crm_leads",event:"UPDATE",page:"17"});
  const url=new URL(crmAuditExportHref(org,filters),"https://crm.example.test");
  assert.equal(url.pathname,"/api/crm/report");
  assert.equal(url.searchParams.get("organization_id"),org);
  assert.equal(url.searchParams.get("report"),"audit");
  assert.equal(url.searchParams.get("entity"),"crm_leads");
  assert.equal(url.searchParams.get("event"),"UPDATE");
  // UI page 17 is 50-row pagination; CSV starts at page 0 (500 rows).
  assert.equal(url.searchParams.get("page"),"0");
  const second=new URL(crmAuditExportHref(org,filters,2),"https://crm.example.test");
  assert.equal(second.searchParams.get("page"),"2");
  assert.doesNotMatch(crmAuditExportHref(org,crmAuditFilters({})),/entity=|event=/);
  assert.throws(()=>crmAuditExportHref("bad-org",filters));
  assert.throws(()=>crmAuditExportHref(org,filters,-1));
  assert.throws(()=>crmAuditExportHref(org,{...filters,event:"anything"}));
});

test("audit CSV API validates exact filters without exporting cross-tenant records",()=>{
  const report=readFileSync("app/api/crm/report/route.ts","utf8");
  const page=readFileSync("app/crm/audit/page.tsx","utf8");
  assert.match(report,/import \{ crmAuditFilters \} from ".{0,100}crm\/audit-filters"/);
  assert.match(report,/if\(report==="audit"\) \{/);
  assert.match(report,/const filters=crmAuditFilters\(\{/);
  assert.match(report,/if\(filters\.entity!=="all"\)query=query\.eq\("entity_type",filters\.entity\)/);
  assert.match(report,/if\(filters\.event!=="all"\)query=query\.eq\("event_type",filters\.event\)/);
  assert.match(report,/\.eq\("organization_id",org\)/);
  assert.match(report,/if \(!crmCanRead\(member\.data\.role\)\)/);
  assert.match(report,/if \(error instanceof CrmValidationError\) return new Response\(error\.message,\{status:422\}\)/);
  assert.match(page,/crmAuditExportHref\(org,filters\)/);
  assert.match(page,/primeros 500 eventos con estos filtros/);
  const cols=report.match(/audit:\s*\[([^\]]+)\]/)?.[1]??"";
  assert.doesNotMatch(cols,/actor_id|changes|created_by|email|notes/);
});
