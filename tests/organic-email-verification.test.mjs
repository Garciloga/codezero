import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ORGANIC_CONSENT_VERSION} from '../lib/organic-leads.ts';
import {
 MARKETING_EMAIL_VERIFY_TTL_MS,verifyEmailToken,eligibleToVerify,validEmailToken,
 verificationNotice,verifiedForFollowup,verificationReady,
} from '../lib/organic-email-verification.ts';

const secret='qa-only-verification-secret-'.repeat(3);
const start=Date.UTC(2026,10,6,10,0,0);
const row=(extra={})=>({
 id:'11111111-1111-4111-8111-111111111111',channel:'web',contact_email:'ana@example.test',
 created_at:new Date(start).toISOString(),detail:{marketing_opt_in:true,privacy_consent:ORGANIC_CONSENT_VERSION},
 ...extra,
});

test('signed challenge is tied to exact intake/email/creation and cannot be forged',()=>{
 const x=row(),token=verifyEmailToken(x,secret);
 assert.match(token,/^[a-f0-9]{64}$/);
 assert.equal(validEmailToken(x,token,secret,start+1e3),true);
 assert.equal(validEmailToken({...x,contact_email:'bob@example.test'},token,secret,start+1e3),false);
 assert.equal(validEmailToken({...x,id:'22222222-2222-4222-8222-222222222222'},token,secret,start+1e3),false);
 assert.equal(validEmailToken(x,'0'.repeat(64),secret,start+1e3),false);
 assert.equal(validEmailToken(x,token,'wrong-secret',start+1e3),false);
 assert.equal(validEmailToken(x,token,secret,start+MARKETING_EMAIL_VERIFY_TTL_MS+1),false);
 assert.equal(validEmailToken(x,token,secret,start-1),false);
});

test('confirmation requires active consent, correct privacy version and live 48h window',()=>{
 assert.equal(MARKETING_EMAIL_VERIFY_TTL_MS,48*60*60*1000);
 assert.equal(eligibleToVerify(row(),start+60e3),true);
 assert.equal(eligibleToVerify(row(),start+49*3600e3),false);
 assert.equal(eligibleToVerify(row({channel:'talent_commercial'}),start+60e3),false);
 assert.equal(eligibleToVerify(row({detail:{marketing_opt_in:false,privacy_consent:ORGANIC_CONSENT_VERSION}}),start+60e3),false);
 assert.equal(eligibleToVerify(row({detail:{marketing_opt_in:true}}),start+60e3),false);
});

test('commercial follow-up only with verified matching address and consent',()=>{
 const data=row();
 const verification=new Date(start+3600e3).toISOString();
 const verified={...data,detail:{...data.detail,
  marketing_email_verified_at:verification,
  marketing_email_verified_for:'ana@example.test',
  marketing_email_verified_consent_version:ORGANIC_CONSENT_VERSION}};
 assert.equal(verifiedForFollowup(data,start+73*3600e3),false);
 assert.equal(verifiedForFollowup(verified,start+73*3600e3),true);
 assert.equal(verifiedForFollowup({...verified,contact_email:'other@example.test'},start+73*3600e3),false);
 assert.equal(verifiedForFollowup({...verified,detail:{...verified.detail,marketing_opt_in:false}},start+73*3600e3),false);
 assert.equal(verifiedForFollowup({...verified,detail:{...verified.detail,marketing_email_verified_at:new Date(start+50*3600e3).toISOString()}},start+73*3600e3),false);
});

test('neutral message asks for voluntary confirmation with no advertised service or price',()=>{
 const x=row();
 const {subject,text}=verificationNotice(x,'https://garciloga.com',secret);
 assert.match(subject,/verifica tu correo/i);
 assert.match(text,/https:\/\/garciloga\.com\/marketing\/confirmar-correo\?/);
 assert.match(text,/ignora este mensaje/i);
 assert.doesNotMatch(text,/ana@example\.test|precio|promoci[oó]n exclusiva/i);
 assert.throws(()=>verificationNotice(x,'http://example.test',secret));
});

test('verification emails remain OFF, and origin & send secrets are mandatory',()=>{
 const env={GARCILOGA_LEAD_VERIFY_SEND_ENABLED:'1',GARCILOGA_LEAD_CAPTURE_ENABLED:'1',
  GARCILOGA_OPERATIONS_ENABLED:'1',GARCILOGA_LEAD_VERIFY_FROM:'contacto@garciloga.com',
  GARCILOGA_LEAD_VERIFY_SECRET:secret,NEXT_PUBLIC_APP_URL:'https://garciloga.com'};
 assert.equal(verificationReady(env),true);
 assert.equal(verificationReady({...env,GARCILOGA_LEAD_VERIFY_SEND_ENABLED:'0'}),false);
 assert.equal(verificationReady({...env,GARCILOGA_LEAD_VERIFY_SECRET:'short'}),false);
 assert.equal(verificationReady({...env,GARCILOGA_LEAD_VERIFY_FROM:'fake\r\nBcc:bad'}),false);
 assert.equal(verificationReady({...env,NEXT_PUBLIC_APP_URL:'http://garciloga.com'}),false);
 const form=readFileSync('app/(public)/marketing/confirmar-correo/page.tsx','utf8');
 const route=readFileSync('app/api/marketing/verify-email/route.ts','utf8');
 const server=readFileSync('lib/organic-email-verification-server.ts','utf8');
 const lead=readFileSync('app/api/marketing/leads/route.ts','utf8');
 const next=readFileSync('next.config.ts','utf8');
 assert.match(form,/method="post"/);
 assert.match(route,/isTrustedBrowserRequest/);
 assert.match(route,/consumeRateLimit/);
 assert.match(server,/\.eq\('detail',JSON\.stringify\(detail\)\)/);
 assert.match(server,/notify_email/);
 assert.match(lead,/if\(lead\.marketing\)await queueEmailVerification/);
 assert.match(next,/\/marketing\/confirmar-correo/);
 assert.match(readFileSync('.env.example','utf8'),/GARCILOGA_LEAD_VERIFY_SEND_ENABLED=0/);
});
