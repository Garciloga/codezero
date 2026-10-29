import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('page refuses non-sandbox access and enforces organization owner/admin',()=>{
 const page=read('app/evolution/import-preview/page.tsx');
 assert.match(page,/evolutionFeatureEnabled\('F4'\)/);
 assert.match(page,/workspaceUser\(\)/);
 assert.match(page,/\.eq\('user_id',session.user.id\)/);
 assert.match(page,/!\['owner','admin'\]\.includes\(member.role\)/);
 assert.match(page,/robots:\{index:false,follow:false\}/);
});
test('client validates locally before same-origin preview, without storage or invitations',()=>{
 const client=read('app/evolution/import-preview/import-preview-client.tsx');
 assert.match(client,/parseStaffImportCsv\(text\)/);
 assert.match(client,/\/api\/evolution\/import-preview/);
 assert.match(client,/credentials:'same-origin'/);
 assert.match(client,/Validar sin guardar/);
 assert.match(client,/Altas realizadas/);
 assert.doesNotMatch(client,/localStorage|sessionStorage|inviteUserByEmail|auth\.admin|createAdminSupabase/);
});
test('existing teams page offers this only to current organization admins in sandbox',()=>{
 const team=read('app/teams/page.tsx');
 assert.match(team,/evolutionFeatureEnabled\('F4'\)/);
 assert.match(team,/choice\.organization_id===org.id/);
 assert.match(team,/\['owner','admin'\]\.includes\(choice.role\)/);
});
test('Orbit X styling remains adaptive for PC and small Android widths',()=>{
 const page=read('app/evolution/import-preview/page.tsx');
 const css=read('app/evolution/import-preview/import-preview.module.css');
 assert.match(page,/orbit-surface\.module\.css/);
 assert.match(css,/@media\(max-width:640px\)/);
 assert.match(css,/@media\(max-width:400px\)/);
 assert.match(page,/ImportPreviewClient/);
});
