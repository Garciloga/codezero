import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 signHarkatUnsubscribe,verifyHarkatUnsubscribe,harkatUnsubscribeUrl
} from '../lib/harkat/communications-unsubscribe.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const id='934b75f5-5db1-4e6b-a5ee-70631fa3ef6e';
const secret={HARKAT_UNSUBSCRIBE_SECRET:'this-is-a-demo-secret-and-should-not-be-used-in-production'};

test('Unsubscribe token authenticates one opaque recipient, no email in URL',()=>{
 const t=signHarkatUnsubscribe(id,secret);
 assert.match(t,/^[0-9a-f]{64}$/);
 assert.equal(verifyHarkatUnsubscribe(id,t,secret),true);
 assert.equal(verifyHarkatUnsubscribe('c3c388a3-bc12-4d2a-ae75-c8b3790ce2b5',t,secret),false);
 assert.equal(verifyHarkatUnsubscribe(id,t.slice(0,62)+'ab',secret),false);
 const u=harkatUnsubscribeUrl(id,'https://garciloga.com',secret);
 assert.ok(u.includes('/comunicaciones/baja'));
 assert.ok(u.includes('token='));
 assert.ok(!u.includes('@'));
 assert.throws(()=>harkatUnsubscribeUrl(id,'http://garciloga.com',secret),/HTTPS_REQUIRED/);
 assert.throws(()=>signHarkatUnsubscribe(id,{}),/NOT_CONFIGURED/);
});
test('Public GET does not mutate preferences; POST requires proof of signed token',()=>{
 const page=read('app/comunicaciones/baja/page.tsx');
 const endpoint=read('app/api/comunicaciones/baja/route.ts');
 const handler=read('lib/harkat/communications-opt-out-server.ts');
 assert.match(page,/method="post"/);
 assert.doesNotMatch(page,/\.update\(|\.upsert\(/);
 assert.match(handler,/verifyHarkatUnsubscribe/);
 assert.match(endpoint,/optOutHarkatMarketingRecipient/);
 assert.match(handler,/verifyHarkatUnsubscribe/);
 assert.match(handler,/marketing_opt_out_at/);
 assert.match(handler,/upsert/);
 assert.match(handler,/\.eq\('id',recipientId\)/);
 assert.doesNotMatch(endpoint,/sendEmail|createCampaign|mailchimp/i);
});
test('Recipient preparation is transactional, deduped, consent-aware, and never dispatched',()=>{
 const sql=read('supabase/migrations/20261110195000_harkat_communications_recipient_preparation.sql');
 const route=read('app/api/admin/crm/comunicaciones/preparar/route.ts');
 const ui=read('app/admin/crm/comunicaciones/[id]/page.tsx');
 for(const word of ['for update','DUPLICATED_RECIPIENT','ELIGIBILITY_CHANGED','marketing_opt_in_at',
  'marketing_opt_out_at','crm_outbound_account_archives','crm_contacts','security invoker','revoke all on function']){
  assert.ok(sql.toLowerCase().includes(word.toLowerCase()),word);
 }
 assert.match(sql,/status='prepared'/);
 assert.match(sql,/row_count/);
 assert.match(route,/getRemainingHarkatBatchPreview/);
 assert.match(read('lib/harkat/communications-audience-server.ts'),/getCompleteHarkatPreview/);
 assert.match(route,/harkat_prepare_communication/);
 assert.match(route,/harkat_reset_communication/);
 assert.match(ui,/Preparar lista sin enviar/);
 assert.match(ui,/Cancelar preparación y volver a borrador/);
 assert.doesNotMatch(route,/sendApprovedHarkatMessage|api\.resend\.com|send_email/);
});
