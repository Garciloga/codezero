import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const lead = readFileSync("app/crm/lead/[leadId]/page.tsx","utf8");
const search = readFileSync("app/crm/search/page.tsx","utf8");
const home = readFileSync("app/crm/page.tsx","utf8");
const api = readFileSync("app/api/crm/route.ts","utf8");

test("lead detail fails closed for unauthenticated, unconfirmed, invalid or cross-tenant reads",()=>{
  assert.match(lead,/if \(!workspaceEnabled\(\)\) notFound\(\)/);
  assert.match(lead,/if \(!session\) redirect\("\/login"\)/);
  assert.match(lead,/if \(!session\.user\.email_confirmed_at\) redirect\("\/dashboard"\)/);
  assert.match(lead,/if \(!isUuid\(route\.leadId\) \|\| !isUuid\(query\.organization_id\)\) notFound\(\)/);
  assert.match(lead,/\.eq\("organization_id",org\)\.eq\("user_id",session\.user\.id\)\.eq\("active",true\)/);
  assert.match(lead,/\.eq\("id",org\)\.eq\("active",true\)/);
  assert.match(lead,/crmCanRead\(membership\.data\.role\)/);
  assert.match(lead,/\.eq\("organization_id",org\)\.eq\("id",leadId\)\.maybeSingle\(\)/);
  assert.match(lead,/if \(!lead\) notFound\(\)/);
  assert.doesNotMatch(lead,/\.insert\(|\.update\(|\.delete\(/);
});

test("supervisors cannot mutate leads and converted/disqualified leads cannot initiate conversion",()=>{
  assert.match(lead,/const canWrite=crmCanWrite\(membership\.data\.role\)/);
  assert.match(lead,/const canConvert=canWrite && \(lead\.status==="new" \|\| lead\.status==="qualified"\)/);
  assert.match(lead,/canWrite && lead\.status!=="converted"/);
  assert.match(lead,/canConvert&&<form method="post" action="\/api\/crm">/);
  assert.match(lead,/CRM_LEAD_STATES\.map\(status=>/);
  assert.match(api,/case "set_lead_status"/);
  assert.match(api,/case "convert_lead"/);
  assert.match(api,/\.neq\("status","converted"\)/);
});

test("lead actions remain bound to existing CRM API with explicit organization and record ID",()=>{
  assert.match(lead,/name="organization_id" value=\{org\}/);
  assert.match(lead,/name="action" value="set_lead_status"/);
  assert.match(lead,/name="action" value="convert_lead"/);
  assert.match(lead,/name="id" value=\{lead\.id\}/);
  assert.match(lead,/if \(!membership\.data \|\| !company\.data \|\| !crmCanRead\(membership\.data\.role\)\) notFound\(\)/);
});

test("search and main list link to leads while converted records link to the same-tenant account",()=>{
  for(const source of [search,home]) {
    assert.ok(source.includes('"/crm/lead/"+encodeURIComponent(l.id)+"?organization_id="+encodeURIComponent(org)'));
  }
  assert.ok(lead.includes('"/crm/account/"+encodeURIComponent(lead.converted_account_id)+"?organization_id="+encodeURIComponent(org)'));
});

test("disposable database gate protects lead conversion against disqualification and rollback",()=>{
  const databaseGate=readFileSync("scripts/crm-db-check.mjs","utf8");
  assert.match(databaseGate,/disqualified lead cannot be converted or create customer records/);
  assert.match(databaseGate,/disqualified lead conversion is forbidden/);
  assert.match(databaseGate,/converted lead cannot revert to an unconverted status/);
  assert.match(databaseGate,/select public\.crm_convert_lead\(\$1,\$2\)/);
});

test("failed contact insertion after account creation must roll back the whole lead conversion",()=>{
  const gate=readFileSync("scripts/crm-db-check.mjs","utf8");
  const leadSql=readFileSync("supabase/migrations/20261016130000_crm_leads_onboarding.sql","utf8");
  assert.match(leadSql,/insert into public\.crm_accounts[\s\S]*?insert into public\.crm_contacts[\s\S]*?update public\.crm_leads/);
  assert.match(leadSql,/select \* into v_lead from public\.crm_leads[\s\S]*?for update/);
  assert.match(gate,/contact insertion failure rolls back the entire lead conversion/);
  assert.match(gate,/create trigger crm_test_reject_contact before insert on public\.crm_contacts/);
  assert.match(gate,/raise exception 'CRM_TEST_CONTACT_WRITE_BLOCKED' using errcode='P0001'/);
  assert.match(gate,/failed contact creation cancels the lead conversion/);
  assert.match(gate,/drop trigger crm_test_reject_contact on public\.crm_contacts/);
  assert.match(gate,/drop function crm_private\.crm_test_reject_contact/);
  assert.match(gate,/assert\.equal\(afterLead\.status,"new"\)/);
  assert.match(gate,/assert\.equal\(afterLead\.converted_account_id,null\)/);
  assert.match(gate,/assert\.equal\(afterLead\.converted_at,null\)/);
  assert.match(gate,/beforeAccounts\)/);
  assert.match(gate,/beforeContacts\)/);
});
