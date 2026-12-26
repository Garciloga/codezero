import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('One deliberate owner confirmation prepares the selected eligible audience, without default sending',()=>{
 const ui=read('app/admin/crm/comunicaciones/[id]/page.tsx');
 const route=read('app/api/admin/crm/comunicaciones/preparar/route.ts');
 assert.match(ui,/name="recipient_limit"/);
 assert.match(ui,/name="recipient_limit" defaultValue="all" options=\{\[\{ id: String\("all"\)/); // Select de app/ui: misma opción «all» y por defecto
 assert.match(ui,/Todos los elegibles/);
 assert.match(route,/rawLimit==='all'/);
 assert.match(route,/requestedLimit>10000/);
 assert.match(route,/Number\.isSafeInteger\(requestedLimit\)/);
 assert.match(route,/\.sort\(\(a,b\)=>a\.email\.localeCompare\(b\.email\)/);
 assert.match(route,/\.slice\(0,requestedLimit\)/);
 assert.match(route,/harkat_prepare_communication/);
 assert.doesNotMatch(route,/sendApprovedHarkatMessage/);
});
test('Database allows 10000 recipients per campaign but keeps the provider-free daily cap',()=>{
 const scale=read('supabase/migrations/20261110215000_harkat_communications_full_audience.sql');
 const legacy=read('supabase/migrations/20261110212000_harkat_communications_100_per_campaign.sql');
 assert.match(scale,/recipient_count between 0 and 10000/);
 assert.match(scale,/v_input_count>10000/);
 assert.match(scale,/n>10000/);
 assert.match(legacy,/p_limit>10/);
 assert.match(legacy,/p_daily_cap integer default 100/);
 assert.match(legacy,/p_daily_cap>100/);
 assert.match(legacy,/revoke all on function public\.harkat_claim_communication_batch\(integer,integer\) from public,anon,authenticated/);
});
test('Large campaigns are dispatched as individually-validated messages in bounded batches',()=>{
 const worker=read('lib/harkat/communications-delivery-server.ts');
 const cron=JSON.parse(read('vercel.json')).crons.find(x=>x.path==='/api/cron/harkat-communications');
 assert.equal(cron.schedule,'* * * * *');
 assert.match(worker,/Math\.min\(10,cap\)/);
 assert.match(worker,/HARKAT_BULK_SEND_ENABLED/);
 assert.match(worker,/harkat_delivery_eligible/);
 assert.match(worker,/harkat_finalize_ready_communications/);
 assert.match(worker,/HARKAT_RESEND_API_KEY/);
});
