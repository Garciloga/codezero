import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const page=read('app/admin/direccion/clientes/[accountId]/page.tsx');
const route=read('app/api/admin/direccion/crm/route.ts');
const migration=read('supabase/migrations/20261110170000_harkat_customer360_foundation.sql');
const crm=read('lib/crm.ts');

test('Customer 360 remains owner-only, keeps immutable closed deals and does not trigger billing',()=>{
 for(const part of ["role!=='owner'","await supportSession()","createAdminSupabase()","account.stage==='won'"]){
  assert.ok(page.includes(part)||route.includes(part),part);
 }
 assert.match(crm,/if\(from==='won'\)return false/);
 assert.match(route,/if\(account.stage==='won'\)/);
 assert.match(route,/kind:'post_sale_note'/);
 assert.doesNotMatch(route,/stripe\.subscriptions\.create|stripe\.paymentIntents\.create|checkout\.sessions\.create/);
});

test('Contact role updates and creation require canonical CRM identity and server authorization',()=>{
 for(const part of ["isTrustedBrowserRequest(req)","requireAdmin(user.id)","customer_contact","crm_register_prospect",
  "crm_contacts","contact_updated","relationship_roles","decision_maker","champion"]){
  assert.ok(route.includes(part)||page.includes(part),part);
 }
 assert.match(route,/\.eq\('account_id',id\)/);
 assert.match(migration,/crm_contacts_relationship_roles_valid/);
 assert.match(migration,/alter table public\.crm_contacts add column if not exists relationship_roles/);
});

test('Customer success actions are persisted and scoped to a customer; RLS is on',()=>{
 for(const part of ["customer_task_add","customer_task_complete","crm_customer_tasks","completed_at"]){
  assert.ok(route.includes(part)||page.includes(part)||migration.includes(part),part);
 }
 assert.match(migration,/alter table public\.crm_customer_tasks enable row level security/);
 assert.match(migration,/revoke all on public\.crm_customer_tasks from public, anon, authenticated/);
 assert.match(route,/\.eq\('account_id',id\)\.eq\('status','open'\)/);
});

test('Adoption distinguishes enabled members from actual activity and never invents health',()=>{
 assert.match(page,/Membresías habilitadas/);
 assert.match(page,/Sin datos/);
 assert.match(page,/No confundimos membresías habilitadas con usuarios que utilizaron Garciloga/);
 assert.doesNotMatch(page,/mockUsage|Math\.random\(/);
});
