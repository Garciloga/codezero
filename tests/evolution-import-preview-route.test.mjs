import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const route=readFileSync(new URL('../app/api/evolution/import-preview/route.ts',import.meta.url),'utf8');
test('import preview API requires explicit sandbox activation and same-origin JSON',()=>{
 assert.match(route,/evolutionFeatureEnabled\('F4'\)/);
 assert.match(route,/trustedWorkspaceMutation\(req\)/);
 assert.match(route,/content-type/);
 assert.match(route,/boundedJson\(req,64000\)/);
});
test('only current active organization owners/admins can preview',()=>{
 assert.match(route,/await workspaceUser\(\)/);
 assert.match(route,/organization_memberships/);
 assert.match(route,/\.eq\('user_id',session.user.id\)/);
 assert.match(route,/\.eq\('active',true\)/);
 assert.match(route,/organizations/);
 assert.match(route,/!\['owner','admin'\]\.includes\(member.role\)/);
});
test('preview returns no uploaded identities and never modifies accounts',()=>{
 assert.match(route,/previewStaffImport/);
 assert.match(route,/prepareStaffImportPlan/);
 assert.match(route,/writeEnabled:false/);
 assert.match(route,/approvalSaved:false/);
 assert.doesNotMatch(route,/\.insert\(|\.update\(|\.upsert\(|auth\.admin|inviteUserByEmail|sendMail/);
});
