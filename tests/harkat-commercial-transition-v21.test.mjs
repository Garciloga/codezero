import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {legacyEnterprisePromotion} from '../lib/harkat/commercial-transition-guard.mjs';
import {sendApprovedHarkatMessage} from '../lib/harkat/communications-resend-adapter.mjs';
const template=JSON.parse(readFileSync(new URL('../assets/harkat-commercial/template.json',import.meta.url),'utf8'));
const old={category:'marketing',subject:template.subject,body:template.body,attachments:template.files};
test('retired real Harkat template and unreviewed dossier are blocked',()=>{
 assert.deepEqual(legacyEnterprisePromotion(old),['LEGACY_ENTERPRISE_TARIFF','LEGACY_DOSSIER_REVIEW_REQUIRED']);
 assert.deepEqual(legacyEnterprisePromotion({...old,category:'service_notice'}),[]);
 assert.deepEqual(legacyEnterprisePromotion({category:'marketing',body:'Starter individual: $249 al mes. Talent Desk: $2,490 al mes.'}),[]);
 assert.deepEqual(legacyEnterprisePromotion({category:'marketing',body:'Solicita una propuesta comercial https://garciloga.com/contact'}),[]);
});
test('legacy approved job cannot reach Resend even when switches are enabled',async()=>{
 let calls=0;await assert.rejects(sendApprovedHarkatMessage({...old,authorization:'verified',jobId:'11111111-2222-4333-8444-555555555555',to:'fixture@example.invalid'},{env:{HARKAT_EMAIL_SEND_MODE:'resend',HARKAT_EMAIL_SENDING_APPROVED:'1',RESEND_API_KEY:'fixture'},fetchImpl:async()=>{calls++;return {ok:true}}}),/HARKAT_LEGACY_COMMERCIAL_REVIEW_REQUIRED/);
 assert.equal(calls,0);
});
