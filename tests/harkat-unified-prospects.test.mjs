import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('CRM archive is available inside Harkat prospect accounts view',()=>{
 const page=read('app/admin/crm/page.tsx');
 assert.match(page,/Archivados \(\{archivedCount\}\)/);
 assert.match(page,/archivedCount=accountPage\?\.archived_count\?\?archivedRows\.length/);
 assert.match(page,/archive_account/);
 assert.match(page,/restore_account/);
 assert.match(page,/account_id/);
 assert.match(page,/archivo:sp\.archivo/);
 assert.match(page,/Descargar toda la cartera/);
});

test('archive does not delete contacts, stage or history and keeps legacy Nara Sales compatibility',()=>{
 const sql=read('supabase/migrations/20261107210000_crm_unified_archive_identity.sql');
 assert.match(sql,/crm_account_set_archived/);
 assert.match(sql,/crm_outbound_account_archives/);
 assert.match(sql,/CANNOT_ARCHIVE_CUSTOMER/);
 assert.doesNotMatch(sql,/delete from public\.crm_accounts|delete from public\.crm_contacts/i);
 assert.match(sql,/crm_activities/);
 assert.match(sql,/revoke all on function public\.crm_account_set_archived/);
});

test('all CRM account registrations route through one identity resolver',()=>{
 const sql=read('supabase/migrations/20261107210000_crm_unified_archive_identity.sql');
 assert.match(sql,/primary key \(identity_kind, identity_value\)/);
 assert.match(sql,/crm_accounts_normalized_name_uq/);
 assert.match(sql,/pg_advisory_xact_lock/);
 assert.match(sql,/CRM_IDENTITY_CONFLICT_REVIEW_REQUIRED/);
 assert.match(sql,/v_archived/);
 assert.match(sql,/create or replace function public\.crm_create_account/);
 assert.match(sql,/create or replace function public\.crm_capture_lead/);
 const form=read('app/api/admin/crm/route.ts');
 assert.match(form,/admin\.rpc\('crm_register_prospect'/);
 assert.match(form,/admin\.rpc\('crm_account_set_archived'/);
 const inbound=read('app/api/admin/crm/import/route.ts');
 assert.match(inbound,/provider!=='apollo'&&provider!=='nara'/);
 assert.match(inbound,/candidateFromInput\(provider,input\)/);
 assert.match(inbound,/ingestSalesCandidate/);
 const shared=read('lib/nara/sales/ingest-server.ts');
 assert.match(shared,/p_identity_source:candidate\.provider,p_external_ref:candidate\.external_ref/);
 assert.match(shared,/action:data\.archived\?'KEPT_ARCHIVED'/);
 assert.doesNotMatch(inbound,/sendEmail|enrollContact|createCampaign/);
 assert.doesNotMatch(shared,/sendEmail|enrollContact|createCampaign/);
});

test('CRM export is owner-only, private, and includes archived records',()=>{
 const endpoint=read('app/api/admin/crm/accounts/export/route.ts');
 assert.match(endpoint,/staff\.profile\.role!=='owner'/);
 assert.match(endpoint,/supportSession\(\)/);
 assert.match(endpoint,/csvResponse/);
 assert.match(endpoint,/archivo==='archivadas'/);
 assert.doesNotMatch(endpoint,/sendEmail|createCampaign/);
});
