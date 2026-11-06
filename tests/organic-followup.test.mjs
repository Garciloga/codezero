import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ORGANIC_CONSENT_VERSION} from '../lib/organic-leads.ts';
import {
 FOLLOWUP_MIN_AGE_MS,FOLLOWUP_MAX_AGE_MS,FOLLOWUP_BATCH_LIMIT,
 followupStatus,followupReady,followupSendAllowed,followupMessage,followupDedupe,optoutToken,validOptoutToken,
} from '../lib/organic-followup.ts';

const secret='qa-followup-secret-'.repeat(3);
const id='11111111-1111-4111-8111-111111111111';
const now=Date.UTC(2026,10,6,14,0,0);
const row=(o={})=>({
 id,account_id:'22222222-2222-4222-8222-222222222222',
 channel:'web',created_at:new Date(now-96*3600000).toISOString(),
 contact_email:'ana@example.test',contact_name:'Ana Prospecto',
 product:'enterprise',detail:{marketing_opt_in:true,privacy_consent:ORGANIC_CONSENT_VERSION,
 marketing_email_verified_at:new Date(now-95*3600000).toISOString(),marketing_email_verified_for:'ana@example.test',marketing_email_verified_consent_version:ORGANIC_CONSENT_VERSION},...o
});
const env={
 GARCILOGA_LEAD_FOLLOWUP_ENABLED:'1',GARCILOGA_LEAD_CAPTURE_ENABLED:'1',GARCILOGA_OPERATIONS_ENABLED:'1',
 GARCILOGA_LEAD_FOLLOWUP_FROM:'contacto@garciloga.com',GARCILOGA_LEAD_FOLLOWUP_SECRET:secret,
 NEXT_PUBLIC_APP_URL:'https://garciloga.com'
};

test('eligibility: explicit marketing consent, matching privacy version and open CRM stage',()=>{
 assert.equal(followupStatus(row(),'lead',now),'eligible');
 assert.equal(followupStatus(row(),'contacted',now),'eligible');
 assert.equal(followupStatus(row({detail:{marketing_opt_in:true,privacy_consent:ORGANIC_CONSENT_VERSION}}),'lead',now),'unverified_email');
 assert.equal(followupStatus(row({contact_email:'different@example.test'}),'lead',now),'unverified_email');
 for(const stage of ['demo','proposal','won','lost',null])assert.equal(followupStatus(row(),stage,now),'not_open');
 assert.equal(followupStatus(row({channel:'talent_commercial'}),'lead',now),'wrong_channel');
 assert.equal(followupStatus(row({detail:{marketing_opt_in:false,privacy_consent:ORGANIC_CONSENT_VERSION}}),'lead',now),'no_consent');
 assert.equal(followupStatus(row({detail:{marketing_opt_in:true}}),'lead',now),'no_consent');
 assert.equal(followupStatus(row({contact_email:'not-an-email'}),'lead',now),'invalid_contact');
});

test('eligibility window: not before 72 hours or after one week',()=>{
 assert.equal(FOLLOWUP_MIN_AGE_MS,72*60*60*1000);
 assert.equal(FOLLOWUP_MAX_AGE_MS,7*24*60*60*1000);
 assert.equal(followupStatus(row({created_at:new Date(now-71*3600000).toISOString()}),'lead',now),'outside_window');
 assert.equal(followupStatus(row({created_at:new Date(now-8*86400000).toISOString()}),'lead',now),'outside_window');
 assert.equal(followupStatus(row({created_at:new Date(now-3*86400000).toISOString(),detail:{marketing_opt_in:true,privacy_consent:ORGANIC_CONSENT_VERSION,marketing_email_verified_at:new Date(now-70*3600000).toISOString(),marketing_email_verified_for:'ana@example.test',marketing_email_verified_consent_version:ORGANIC_CONSENT_VERSION}}),'lead',now),'eligible');
 assert.equal(FOLLOWUP_BATCH_LIMIT,10);
});

test('follow-up is fail-closed; only an approved server URL, sender and secret can enable it',()=>{
 assert.equal(followupReady(env),true);
 assert.equal(followupSendAllowed(env),false);
 assert.equal(followupSendAllowed({...env,GARCILOGA_LEAD_FOLLOWUP_SEND_ENABLED:'1'}),true);
 assert.equal(followupSendAllowed({...env,GARCILOGA_LEAD_FOLLOWUP_ENABLED:'0',GARCILOGA_LEAD_FOLLOWUP_SEND_ENABLED:'1'}),false);
 assert.equal(followupReady({...env,GARCILOGA_LEAD_FOLLOWUP_ENABLED:'0'}),false);
 assert.equal(followupReady({...env,GARCILOGA_LEAD_CAPTURE_ENABLED:'0'}),false);
 assert.equal(followupReady({...env,GARCILOGA_LEAD_FOLLOWUP_SECRET:'short'}),false);
 assert.equal(followupReady({...env,GARCILOGA_LEAD_FOLLOWUP_FROM:'oops\r\nBcc: hijack'}),false);
 assert.equal(followupReady({...env,NEXT_PUBLIC_APP_URL:'http://example.test'}),false);
});

test('signed unsubscribe is non-forgeable and contains no email in the URL',()=>{
 const token=optoutToken(id,secret);
 assert.match(token,/^[a-f0-9]{64}$/);
 assert.equal(validOptoutToken(id,token,secret),true);
 assert.equal(validOptoutToken(id,token,'other-secret-'.repeat(4)),false);
 assert.equal(validOptoutToken('22222222-2222-4222-8222-222222222222',token,secret),false);
 assert.equal(validOptoutToken('not-a-uuid',token,secret),false);
 assert.equal(followupDedupe('ANA@EXAMPLE.TEST',secret),followupDedupe('ana@example.test',secret));
 assert.doesNotMatch(followupDedupe('ana@example.test',secret),/ana|example/i);
});

test('safe one-time follow-up copy: no invented booking, unsubscribe or identity leak',()=>{
 const msg=followupMessage(row({contact_name:'Ana\r\nBcc: attack',product:'time_off'}),'https://garciloga.com',secret);
 assert.match(msg.subject,/Garciloga/);
 assert.doesNotMatch(msg.subject,/\r|\n/);
 assert.match(msg.text,/https:\/\/garciloga\.com\/roadmap/);
 assert.match(msg.text,/https:\/\/garciloga\.com\/marketing\/preferencias\?/);
 assert.match(msg.text,/Recibes este único seguimiento/);
 assert.doesNotMatch(msg.text,/Bcc:|reserva confirmada|reunión agendada/i);
 assert.doesNotMatch(msg.text,/ana@example\.test/i);
 assert.throws(()=>followupMessage(row(),'http://garciloga.com',secret));
});

test('implementation is private, no mass messaging, explicit opt-out uses POST',()=>{
 const cron=readFileSync('app/api/cron/commercial-followup/route.ts','utf8');
 const runner=readFileSync('lib/organic-followup-server.ts','utf8');
 const form=readFileSync('app/(public)/marketing/preferencias/page.tsx','utf8');
 const unsubscribe=readFileSync('app/api/marketing/unsubscribe/route.ts','utf8');
 const vercel=JSON.parse(readFileSync('vercel.json','utf8'));
 assert.match(cron,/workerAuthorized/);
 assert.match(cron,/followupReady/);
 assert.match(runner,/marketing_opt_in/);
 assert.match(runner,/notification_suppressions/);
 assert.match(runner,/notify_email/);
 assert.match(runner,/followupDedupe/);
 assert.match(runner,/followupSendAllowed/);
 assert.match(runner,/\.eq\('detail',JSON\.stringify\(current\)\)/);
 assert.match(runner,/PREFERENCE_CONFLICT/);
 assert.match(runner,/if\(!maySend\)\{result\.wouldQueue\+\+;continue;\}/);
 assert.match(cron,/state==='preview'/);
 const envFile=readFileSync('.env.example','utf8');
 assert.match(envFile,/GARCILOGA_LEAD_FOLLOWUP_SEND_ENABLED=0/);
 assert.match(form,/method="post"/);
 assert.match(unsubscribe,/validOptoutToken/);
 assert.match(unsubscribe,/boundedForm/);
 assert.match(unsubscribe,/consumeRateLimit/);
 assert.match(unsubscribe,/organic-optout:/);
 assert.ok(vercel.crons.some(c=>c.path==='/api/cron/commercial-followup'));
 const nextConfig=readFileSync('next.config.ts','utf8');
 assert.ok(nextConfig.includes('"/marketing/preferencias"'));
 assert.ok(nextConfig.includes('"/api/marketing/unsubscribe"'));
 assert.ok(nextConfig.includes('value: "no-referrer"'));
 assert.ok(nextConfig.includes('value: "private, no-store, max-age=0"'));
 assert.deepEqual(vercel.headers.map(h=>h.source),['/recorrido/(.*)','/experience-center/(.*)']);
 assert.equal(vercel.crons.filter(x=>x.path.startsWith('/api/cron/nara-')).length,1);
});
