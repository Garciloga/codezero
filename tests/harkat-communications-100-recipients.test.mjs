import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('One deliberate owner confirmation prepares up to 100 recipients, not 100 emails by default',()=>{
 const ui=read('app/admin/crm/comunicaciones/[id]/page.tsx');
 const route=read('app/api/admin/crm/comunicaciones/preparar/route.ts');
 assert.match(ui,/name="recipient_limit" min=\{1\} max=\{100\}/);
 assert.match(ui,/100 destinatarios por campaña/);
 assert.match(route,/Number\(form\.get\('recipient_limit'\)\?\?100\)/);
 assert.match(route,/Number\.isSafeInteger\(requestedLimit\)/);
 assert.match(route,/requestedLimit>100/);
 assert.match(route,/\.sort\(\(a,b\)=>a\.email\.localeCompare\(b\.email\)/);
 assert.match(route,/\.slice\(0,requestedLimit\)/);
 assert.match(route,/harkat_prepare_communication/);
 assert.doesNotMatch(route,/sendApprovedHarkatMessage/);
});
test('The database enforces the same 100-recipient cap on snapshot and queue',()=>{
 const migration=read('supabase/migrations/20261110212000_harkat_communications_100_per_campaign.sql');
 assert.match(migration,/recipient_count between 0 and 100/);
 assert.match(migration,/v_input_count>100/);
 assert.match(migration,/n>100/);
 assert.match(migration,/p_limit>10/);
 assert.match(migration,/p_daily_cap integer default 100/);
 assert.match(migration,/p_daily_cap>100/);
 assert.match(migration,/revoke all on function public\.harkat_claim_communication_batch\(integer,integer\) from public,anon,authenticated/);
});
test('100 recipients are submitted in one campaign, drained in bounded minute batches',()=>{
 const worker=read('lib/harkat/communications-delivery-server.ts');
 const cron=JSON.parse(read('vercel.json')).crons.find(x=>x.path==='/api/cron/harkat-communications');
 assert.equal(cron.schedule,'* * * * *');
 assert.match(worker,/Math\.min\(10,cap\)/);
 assert.match(worker,/HARKAT_BULK_SEND_ENABLED/);
 assert.match(worker,/harkat_delivery_eligible/);
 assert.match(worker,/harkat_finalize_ready_communications/);
 assert.match(worker,/HARKAT_RESEND_API_KEY/);
});
