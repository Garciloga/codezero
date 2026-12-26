import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Owner-only send test is addressed exclusively to corporate inbox',()=>{
 const api=read('app/api/admin/crm/comunicaciones/prueba/route.ts');
 const db=read('supabase/migrations/20261110194000_harkat_communications_test_sends.sql');
 assert.match(api,/staff\.profile\.role!=='owner'/);
 assert.match(api,/isTrustedBrowserRequest/);
 assert.match(api,/to:HARKAT_REPLY_TO/);
 assert.match(api,/HARKAT_EMAIL_TEST_ENABLED/);
 assert.match(api,/HARKAT_EMAIL_SENDING_APPROVED/);
 assert.match(api,/consumeRateLimit/);
 assert.match(api,/\.eq\('created_by',staff\.user\.id\)/);
 assert.match(api,/state:'uncertain'/);
 assert.match(api,/provider_message_id/);
 assert.doesNotMatch(api,/form\.get\('to'\)|recipient_email:String\(form/);
 assert.match(db,/recipient_email='isaac\.garciloga@garciloga\.com'/);
 assert.match(db,/enable row level security/);
 assert.match(db,/revoke all on public\.harkat_communication_test_sends/);
});
