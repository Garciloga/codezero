import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(name)=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const foundation=read('supabase/qa/migrations/20261015_company_foundation_only_qa.sql');
const rpc=read('supabase/qa/migrations/20261015_company_rpc_qa_only.sql');
const capacity=read('supabase/qa/migrations/20261015_company_contract_capacity_qa_only.sql');
const patch=read('supabase/qa/migrations/20261015_company_contract_capacity_dispatch_fix_qa_only.sql');
const prereq=read('scripts/qa-company-contracts-preflight.sql');
test('all corporate data migrations are explicitly QA guarded and do not replace training hierarchy',()=>{
 for(const s of [foundation,rpc,capacity,patch])assert.match(s,/QA ONLY|QA-only/i);
 assert.match(foundation,/GARCILOGA_QA_ONLY_FOUNDATION_REQUIRED/);
 assert.match(rpc,/COMPANY_QA_ONLY_FOUNDATION_REQUIRED/);
 assert.match(capacity,/QA_COMPANY_FOUNDATION_NOT_READY/);
 assert.match(patch,/QA_CAPACITY_GUARD_REQUIRED/);
 for(const s of [foundation,rpc,capacity,patch]){
  assert.doesNotMatch(s,/DROP TABLE/i);
  assert.doesNotMatch(s,/CREATE OR REPLACE FUNCTION public\.rebuild_organization_access/i);
 }
});
test('four company tables have RLS with authenticated reads and no client writes',()=>{
 for(const table of ['organization_contracts','organization_teams','organization_team_members','organization_team_grants']){
  assert.match(foundation,new RegExp('CREATE TABLE public\\.'+table+' \\('));
  assert.ok(foundation.includes("'"+table+"'"));
 }
 assert.match(foundation,/REVOKE ALL ON public\.%I FROM PUBLIC,anon,authenticated/);
 assert.match(foundation,/GRANT SELECT ON public\.%I TO authenticated/);
 assert.match(foundation,/ENABLE ROW LEVEL SECURITY/);
});
test('all company business RPCs allow only service_role and preserve original contractual checks',()=>{
 for(const name of ['company_seat_usage','company_can_invite','provision_company_contract','set_company_contract','create_company_invitation','configure_company_team','revoke_company_invitation','claim_company_invitation_email','update_workspace_member_details']){
  assert.match(rpc,new RegExp('(?:CREATE|create) (?:OR REPLACE )?FUNCTION public\\.'+name+'\\('));
 }
 assert.match(rpc,/REVOKE ALL ON FUNCTION/);
 assert.match(rpc,/FROM PUBLIC,anon,authenticated/);
 assert.match(rpc,/TO service_role/);
 assert.match(rpc,/SEAT_LIMIT/);
});
test('contract seat capacity validates both direct membership and invitation writes',()=>{
 assert.match(capacity,/qa_commercial_contract_member_capacity/);
 assert.match(capacity,/qa_commercial_contract_invite_capacity/);
 assert.match(capacity,/CONTRACT_SEAT_CAPACITY_EXCEEDED/);
 assert.match(capacity,/qa_contract_capacity_guard/);
 for(const s of [capacity,patch]){
  assert.match(s,/TG_TABLE_NAME='organization_memberships' THEN/);
  assert.match(s,/ELSIF TG_TABLE_NAME='organization_invitations' THEN/);
 }
 assert.match(patch,/CREATE OR REPLACE FUNCTION/);
});
test('QA proof scripts always roll back company fixtures',()=>{
 for(const path of ['supabase/qa/smoke_company_invite_capacity_rollback.sql',
 'supabase/qa/smoke_company_rls_two_tenants.sql',
 'supabase/qa/smoke_company_contract_legacy_bypass_rollback.sql']){
  const s=read(path);
  assert.match(s,/ROLLBACK/i);
  assert.match(s,/EXCEPTION WHEN raise_exception/);
  assert.match(s,/auth\.users/);
 }
 assert.match(prereq,/QA_COMPANY_SCHEMA_INCOMPLETE/);
 const config=JSON.parse(read('vercel.json'));
 assert.equal(config.git.deploymentEnabled['gpt-work/launch-cycles-16-20-company-foundation-20261015'],false);
});
