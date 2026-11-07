import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {csvCell,toCsv} from '../lib/crm-csv.ts';
const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('CSV escapes commas, quotes, line breaks, formulas and preserves accents',()=>{
 assert.equal(csvCell('Hola, "México"'),'"Hola, ""México"""');
 for(const unsafe of ['=1+1','+cmd','-10','@SUM(A1)'])assert.ok(csvCell(unsafe).startsWith('"\''));
 const data=toCsv([['Empresa','Correo'],['Árbol\nCero','a@example.com']]);
 assert.ok(data.startsWith('\uFEFF'));
 assert.match(data,/Árbol Cero/);
 assert.match(data,/\r\n/);
});
test('archive is reversible and per-user; production data is not deleted',()=>{
 const sql=read('supabase/migrations/20261107190000_crm_lead_archive.sql');
 assert.match(sql,/archived_at timestamptz/);
 assert.match(sql,/insert into public\.crm_lead_intake_reads\(intake_id,user_id,archived_at\)/);
 assert.match(sql,/update public\.crm_lead_intake_reads set archived_at=null/);
 assert.match(sql,/codezero_private\.is_platform_staff/);
 assert.match(sql,/revoke all on function public\.crm_lead_set_archived/);
 assert.doesNotMatch(sql,/delete from public\.(crm_lead_intakes|crm_contacts|crm_accounts)/i);
 const handler=read('app/api/admin/crm/leads/route.ts');
 assert.match(handler,/isTrustedBrowserRequest/);
 assert.match(handler,/supportSession/);
 assert.match(handler,/archive','restore/);
 assert.match(handler,/crm_lead_set_archived/);
 const page=read('app/admin/crm/solicitudes/page.tsx');
 assert.match(page,/Archivadas/);
 assert.match(page,/Restaurar solicitud/);
});
test('CSV export routes require staff/owner, no-store, and do not send outreach',()=>{
 const routes=['app/api/admin/crm/leads/export/route.ts','app/api/admin/nara-sales/export/route.ts'];
 for(const path of routes){
  const content=read(path);
  assert.match(content,/operationsStaff\(\)/);
  assert.match(content,/supportSession\(\)/);
  assert.match(content,/csvResponse/);
  assert.doesNotMatch(content,/sendEmail|createCampaign|enrollContact|service_role/);
 }
 assert.match(read('app/api/admin/nara-sales/export/route.ts'),/staff\.profile\.role!=='owner'/);
 assert.match(read('lib/crm-csv.ts'),/private, no-store/);
 assert.match(read('app/admin/nara-sales/page.tsx'),/\/api\/admin\/nara-sales\/export/);
});

test('Nara Sales owner can manually archive/restore accounts without losing contacts',()=>{
 const sql=read('supabase/migrations/20261107193000_nara_sales_archive.sql');
 assert.match(sql,/crm_outbound_account_archives/);
 assert.match(sql,/crm_outbound_set_archived/);
 assert.match(sql,/p\.role='owner'/);
 assert.match(sql,/codezero_private\.is_platform_staff/);
 assert.doesNotMatch(sql,/delete from public\.crm_accounts|delete from public\.crm_contacts/i);
 const post=read('app/api/admin/nara-sales/archive/route.ts');
 assert.match(post,/isTrustedBrowserRequest/);
 assert.match(post,/staff\.profile\.role!=='owner'/);
 assert.match(post,/supportSession/);
 assert.match(post,/crm_outbound_set_archived/);
 const page=read('app/admin/nara-sales/page.tsx');
 assert.match(page,/Restaurar empresa/);
 assert.match(page,/Archivar empresa/);
 assert.match(page,/PAGE_SIZE=30/);
 assert.match(read('app/api/admin/nara-sales/export/route.ts'),/Archivada/);
});
