import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('all eligible recipients can be selected, and no 100-recipient cap remains on preparation',()=>{
 const route=read('app/api/admin/crm/comunicaciones/preparar/route.ts');
 const ui=read('app/admin/crm/comunicaciones/[id]/page.tsx');
 assert.match(route,/rawLimit==='all'/);
 assert.match(route,/requestedLimit=fullAudience\?10000/);
 assert.match(route,/requestedLimit>10000/);
 assert.match(route,/getRemainingHarkatBatchPreview/);
 assert.match(ui,/name="recipient_limit" defaultValue="all" options=\{\[\{ id: String\("all"\)/); // Select de app/ui: misma opción «all» y por defecto
 assert.match(ui,/Todos los elegibles/);
 assert.match(ui,/Hasta 5,000/);
 assert.match(ui,/Hasta 10,000/);
 assert.doesNotMatch(route,/requestedLimit>100\)/);
});

test('schema allows up to 10000 prepared and queued, preserving dedupe and authorization',()=>{
 const sql=read('supabase/migrations/20261110215000_harkat_communications_full_audience.sql');
 assert.match(sql,/recipient_count between 0 and 10000/);
 assert.match(sql,/v_input_count>10000/);
 assert.match(sql,/n>10000/);
 assert.match(sql,/prior\.batch_series_id=v_campaign\.batch_series_id/);
 assert.match(sql,/DUPLICATED_RECIPIENT/);
 assert.match(sql,/ELIGIBILITY_CHANGED/);
 assert.match(sql,/marketing_opt_in_at/);
 assert.match(sql,/marketing_opt_out_at/);
 assert.match(sql,/security invoker/);
 assert.match(sql,/revoke all on function public\.harkat_prepare_communication/);
 assert.match(sql,/revoke all on function public\.harkat_queue_communication/);
 assert.doesNotMatch(sql,/harkat_claim_communication_batch/);
});

test('raising campaign volume does not raise daily sending quota or enable sends',()=>{
 const worker=read('lib/harkat/communications-delivery-server.ts');
 const sql=read('supabase/migrations/20261110215000_harkat_communications_full_audience.sql');
 assert.match(worker,/Math\.min\(100,/);
 assert.match(worker,/HARKAT_BULK_SEND_ENABLED/);
 assert.match(worker,/HARKAT_EMAIL_SENDING_APPROVED/);
 assert.doesNotMatch(sql,/HARKAT_BULK_SEND_ENABLED\s*=\s*['"]1/);
 assert.doesNotMatch(sql,/p_daily_cap integer default 10000/);
});

test('large campaign totals use exact database counts rather than truncated rows',()=>{
 const ui=read('app/admin/crm/comunicaciones/[id]/page.tsx');
 assert.match(ui,/limit\(41\)/);
 assert.match(ui,/count:'exact',head:true/);
 assert.match(ui,/incompleteJobCounts/);
 assert.match(ui,/Mostrando los primeros 40 registros/);
});
