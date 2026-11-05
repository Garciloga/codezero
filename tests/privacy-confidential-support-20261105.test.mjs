import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('privacy intake refuses evidence before staging or uploading any object',()=>{
 const api=read('app/api/support/tickets/route.ts');
 const page=read('app/privacy-requests/page.tsx');
 const denial=api.indexOf('category === "privacidad" && hasEvidence');
 const upload=api.indexOf('stage_private_ticket_evidence');
 assert.ok(denial>0&&upload>denial,'Attachment denial must happen before any storage operation');
 assert.match(api,/\/privacy-requests\?error=attachments/);
 assert.match(page,/error === "attachments"/);
 assert.doesNotMatch(page,/name="evidence"/);
 assert.match(page,/Por tu seguridad no admitimos archivos/);
});

test('normal admin inbox excludes confidential privacy tickets before selecting text',()=>{
 const main=read('app/admin/page.tsx');
 assert.match(main,/if\(operatorRole!=="owner"\)\{/);
 assert.match(main,/visibleTicketQuery=visibleTicketQuery\.neq\("category","privacidad"\)/);
 assert.match(main,/openTicketCountQuery=openTicketCountQuery\.neq\("category","privacidad"\)/);
 assert.match(main,/visibleTicketQuery\.order\("created_at"/);
 const sandbox=read('app/admin/support/page.tsx');
 assert.match(sandbox,/operatorRole=\(await requireAdmin\(user\.id\)\)\.role/);
 assert.match(sandbox,/if\(operatorRole!=="owner"\)query=query\.neq\("category","privacidad"\)/);
});

test('operator detail verifies owner status before fetching confidential body',()=>{
 const page=read('app/admin/support/[id]/page.tsx');
 const scope=page.indexOf('.select("id,category").eq("id",ticketId)');
 const full=page.indexOf("const [{data:ticket}");
 assert.ok(scope>0&&full>scope);
 assert.match(page,/ticketScope\.category==="privacidad"&&operatorRole!=="owner"/);
});

test('both admin mutation endpoints reject confidential tickets for other admins',()=>{
 for(const route of [
  'app/api/admin/support/tickets/action/route.ts',
  'app/api/admin/support/tickets/update/route.ts'
 ]){
  const source=read(route);
  assert.match(source,/operatorRole=\(await requireAdmin\(user\.id\)\)\.role/);
  assert.match(source,/\.select\("id,category"\)\.eq\("id",/);
  assert.match(source,/target\.category==="privacidad"&&operatorRole!=="owner"/);
  assert.match(source,/TICKET_NOT_FOUND/);
  assert.ok(source.indexOf('target.category==="privacidad"')<source.indexOf('.rpc('));
 }
});

test('legacy support evidence denies nonowner admins for privacy tickets',()=>{
 const route=read('app/api/support/tickets/[id]/evidence/route.ts');
 assert.match(route,/\.eq\("user_id",user\.id\)/);
 assert.match(route,/res\.data\.category==="privacidad"&&operatorRole!=="owner"/);
 assert.match(route,/\.select\("id,evidence_path,category"\)/);
 assert.ok(route.indexOf('res.data.category==="privacidad"')<route.indexOf('.download(ticket.evidence_path)'));
});

test('shared reports exclude confidential privacy cases and users retain own case access',()=>{
 for(const route of ['app/admin/support/reports/page.tsx','app/admin/support/reports/export/route.ts']){
  assert.match(read(route),/\.neq\('category','privacidad'\)/);
 }
 const own=read('app/help/tickets/page.tsx');
 assert.match(own,/\.eq\("user_id",user\.id\)/);
});
