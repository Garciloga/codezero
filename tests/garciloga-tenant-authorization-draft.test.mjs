import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ORGANIZATION_CAPABILITIES,hasOrganizationCapability,validOrganizationRole,
} from '../lib/organization-permissions.ts';
import {
  validOrganizationRoster,canViewEmployeeLearning,canManageOrganization,
} from '../lib/enterprise-learning.ts';

const root=new URL('../',import.meta.url);
const source=path=>readFileSync(new URL(path,root),'utf8');

test('five corporate roles have explicit, fail-closed capabilities',()=>{
 const roles=['owner','admin','manager','supervisor','learner'];
 assert.equal(new Set(ORGANIZATION_CAPABILITIES).size,ORGANIZATION_CAPABILITIES.length);
 for(const role of roles)assert.ok(validOrganizationRole(role));
 for(const invalid of [null,undefined,'','superadmin','constructor','__proto__',0,{},[]]){
  assert.equal(validOrganizationRole(invalid),false);
  for(const capability of ORGANIZATION_CAPABILITIES)assert.equal(hasOrganizationCapability(invalid,capability),false);
 }
 for(const role of ['owner','admin']){
  for(const capability of ORGANIZATION_CAPABILITIES)assert.equal(hasOrganizationCapability(role,capability),true);
 }
 for(const role of ['manager','supervisor','learner']){
  assert.equal(hasOrganizationCapability(role,'members.manage'),false);
  assert.equal(hasOrganizationCapability(role,'teams.manage'),false);
  assert.equal(hasOrganizationCapability(role,'audit.view'),false);
  assert.equal(hasOrganizationCapability(role,'organization.read'),true);
 }
 assert.equal(hasOrganizationCapability('learner','learning.assign'),false);
 assert.equal(hasOrganizationCapability('manager','learning.assign'),true);
 assert.equal(hasOrganizationCapability('supervisor','learning.assign'),true);
 assert.equal(hasOrganizationCapability('owner','unknown'),false);
});
test('delegated grants are narrow and require explicit true',()=>{
 for(const role of ['learner','supervisor','manager']){
  assert.equal(hasOrganizationCapability(role,'invites.create'),false);
  assert.equal(hasOrganizationCapability(role,'invites.create',{canInvite:true}),true);
  assert.equal(hasOrganizationCapability(role,'brand.manage',{canBrand:true}),true);
  assert.equal(hasOrganizationCapability(role,'brand.manage',{canBrand:'true'}),false);
  assert.equal(hasOrganizationCapability(role,'members.manage',{canInvite:true,canBrand:true,canViewTeam:true}),false);
  assert.equal(hasOrganizationCapability(role,'teams.manage',{canInvite:true,canBrand:true,canViewTeam:true}),false);
 }
 assert.equal(hasOrganizationCapability('learner','teams.view',{canViewTeam:true}),true);
 assert.equal(hasOrganizationCapability('learner','teams.view',{canInvite:true}),false);
});
test('cross-company access remains impossible with same user in two rosters',()=>{
 const a=[
  {organizationId:'company-a',userId:'owner-a',role:'owner',reportsTo:null,active:true},
  {organizationId:'company-a',userId:'shared',role:'manager',reportsTo:'owner-a',active:true},
  {organizationId:'company-a',userId:'employee-a',role:'learner',reportsTo:'shared',active:true},
 ];
 const b=[
  {organizationId:'company-b',userId:'owner-b',role:'owner',reportsTo:null,active:true},
  {organizationId:'company-b',userId:'shared',role:'learner',reportsTo:'owner-b',active:true},
  {organizationId:'company-b',userId:'employee-b',role:'learner',reportsTo:'owner-b',active:true},
 ];
 assert.ok(validOrganizationRoster(a));assert.ok(validOrganizationRoster(b));
 assert.equal(canViewEmployeeLearning('company-a','shared','employee-a',a),true);
 assert.equal(canViewEmployeeLearning('company-b','shared','employee-b',b),false);
 assert.equal(canViewEmployeeLearning('company-a','shared','employee-b',a),false);
 assert.equal(canViewEmployeeLearning('company-b','owner-a','employee-b',b),false);
 assert.equal(canManageOrganization('company-a','shared',a),false);
 assert.equal(canManageOrganization('company-b','owner-a',b),false);
 const suspended=a.map(m=>m.userId==='shared'?{...m,active:false}:m);
 assert.equal(canViewEmployeeLearning('company-a','shared','employee-a',suspended),false);
 assert.equal(validOrganizationRoster(suspended),false);
 const alien=a.map(m=>m.userId==='employee-a'?{...m,organizationId:'company-b'}:m);
 assert.equal(validOrganizationRoster(alien),false);
});
test('trusted Next.js directory never loads an unscoped service-role roster',()=>{
 const view=source('lib/organization-server.ts');
 assert.doesNotMatch(view,/createAdminSupabase\(\)\.rpc\(["']workspace_directory/);
 assert.match(view,/directory:\s*members\.data\s*\?\?\s*\[\]/);
 assert.match(view,/\.from\(["']organization_memberships["']\)/);
 assert.match(view,/\.eq\(["']organization_id["'],\s*org\)/);
 assert.match(view,/\.eq\(["']active["'],\s*true\)/);
 assert.match(view,/profile\?\.status\s*!==\s*["']active["']/);
});
test('draft SQL restricts both RPCs to visible target rows in active organization',()=>{
 const sql=source('supabase/drafts/2026-10/tenant_workspace_access_remediation.DRAFT.sql');
 assert.match(sql,/LOCAL_TENANT_SECURITY_GUARD_FAILED/);
 assert.match(sql,/current_setting\('garciloga\.local_qa_explicit'/);
 assert.doesNotMatch(sql,/SECURITY\s+DEFINER/i);
 for(const fn of ['workspace_directory','workspace_current_levels']){
  const part=sql.split('CREATE OR REPLACE FUNCTION public.'+fn)[1];
  assert.ok(part);
  const body=part.split('END\n$fn$;')[0];
  for(const pattern of [/(?:visible\.target_id\s*=\s*target\.user_id|target\.user_id\s*=\s*visible\.target_id)/,/visible\.viewer_id\s*=\s*p_actor/,/visible\.organization_id\s*=\s*p_org/,/actor\.active AND org\.active AND profile\.status\s*=\s*'active'/,/target\.active AND target_profile\.status\s*=\s*'active'/])assert.match(body,pattern);
  assert.match(sql,new RegExp('REVOKE ALL ON FUNCTION public\\.'+fn+'\\(uuid,uuid\\) FROM PUBLIC, anon, authenticated'));
  assert.match(sql,new RegExp('GRANT EXECUTE ON FUNCTION public\\.'+fn+'\\(uuid,uuid\\) TO service_role'));
 }
});
test('organization mutation endpoints use shared role matrix, never form-supplied role',()=>{
 const teams=source('app/api/teams/manage/route.ts');
 const company=source('lib/company-server.ts');
 assert.match(teams,/hasOrganizationCapability\(membership\.role,'members\.manage'\)/);
 assert.match(teams,/hasOrganizationCapability\(membership\.role,"learning\.assign"\)/);
 assert.match(company,/hasOrganizationCapability\(membership\.role,'brand\.manage'/);
 assert.match(teams,/context\.supabase\.from\("organization_memberships"\)/);
 assert.doesNotMatch(teams,/hasOrganizationCapability\(String\(form\.get\(["']role/);
});
