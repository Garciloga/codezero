import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 DEMO_RESPONSE_TTL_MS,demoResponseEnabled,demoResponseValidIntake,
 demoResponseSignature,validDemoResponseToken,demoResponseLink,
 applyDemoResponse,visibleDemoTime,
} from '../lib/organic-demo-response.ts';
import {demoCoordination,demoAllowedActions} from '../lib/organic-demo-coordination.ts';

const now=Date.UTC(2026,10,6,17,0,0);
const secret='test-only-nara-demo-response-secret-'.repeat(2);
const id='11111111-1111-4111-8111-111111111111';
const sharedAt=new Date(now-3600_000).toISOString();
const proposed=new Date(now+2*86400_000).toISOString();
const env={GARCILOGA_DEMO_RESPONSE_ENABLED:'1',GARCILOGA_DEMO_RESPONSE_SECRET:secret,
 NEXT_PUBLIC_APP_URL:'https://garciloga.com'};
const intake=(changes={})=>({
 id,channel:'web',contact_email:'ana@example.test',
 detail:{request_type:'demo',marketing_opt_in:false,demo_coordination:{
  state:'shared_manual',proposed_at:proposed,updated_at:sharedAt,history:[],
 }},...changes
});
test('self-service demo responses remain OFF and require HTTPS and stable server secret',()=>{
 assert.equal(demoResponseEnabled({}),false);
 assert.equal(demoResponseEnabled({...env,GARCILOGA_DEMO_RESPONSE_ENABLED:'0'}),false);
 assert.equal(demoResponseEnabled({...env,GARCILOGA_DEMO_RESPONSE_SECRET:'short'}),false);
 assert.equal(demoResponseEnabled({...env,NEXT_PUBLIC_APP_URL:'http://example.test'}),false);
 assert.equal(demoResponseEnabled({...env,NEXT_PUBLIC_APP_URL:'https://garciloga.com/path'}),false);
 assert.equal(demoResponseEnabled(env),true);
 assert.match(readFileSync('.env.example','utf8'),/GARCILOGA_DEMO_RESPONSE_ENABLED=0/);
});
test('signed link omits email, binds id, address, proposed time and revision',()=>{
 const row=intake(),signature=demoResponseSignature(row,secret);
 assert.match(signature,/^[a-f0-9]{64}$/);
 assert.equal(validDemoResponseToken(row,signature,secret,now),true);
 const url=demoResponseLink(row,env,now);
 assert.match(url,/https:\/\/garciloga\.com\/marketing\/responder-demostracion\?/);
 assert.doesNotMatch(url,/ana|example\.test/);
 assert.equal(demoResponseLink(row,{...env,GARCILOGA_DEMO_RESPONSE_ENABLED:'0'},now),null);
 assert.equal(validDemoResponseToken({...row,contact_email:'bob@example.test'},signature,secret,now),false);
 assert.equal(validDemoResponseToken({...row,id:'22222222-2222-4222-8222-222222222222'},signature,secret,now),false);
 const different={...row,detail:{...row.detail,demo_coordination:{...row.detail.demo_coordination,proposed_at:new Date(now+3*86400_000).toISOString()}}};
 assert.equal(validDemoResponseToken(different,signature,secret,now),false);
 const revised={...row,detail:{...row.detail,demo_coordination:{...row.detail.demo_coordination,updated_at:new Date(now-1000).toISOString()}}};
 assert.equal(validDemoResponseToken(revised,signature,secret,now),false);
 assert.equal(validDemoResponseToken(row,signature,'other-signing-key-'.repeat(3),now),false);
 assert.equal(validDemoResponseToken(row,'0'.repeat(64),secret,now),false);
});
test('48-hour window and changed or completed proposals revoke link',()=>{
 const row=intake(),token=demoResponseSignature(row,secret);
 assert.equal(DEMO_RESPONSE_TTL_MS,48*3600_000);
 assert.equal(validDemoResponseToken(row,token,secret,now+48*3600_000),false);
 assert.equal(validDemoResponseToken(row,token,secret,Date.parse(sharedAt)+48*3600_000+1),false);
 assert.equal(validDemoResponseToken(row,token,secret,Date.parse(sharedAt)-1),false);
 assert.equal(validDemoResponseToken({...row,channel:'talent'},token,secret,now),false);
 assert.equal(validDemoResponseToken({...row,detail:{...row.detail,request_type:'information'}},token,secret,now),false);
 assert.equal(validDemoResponseToken({...row,detail:{...row.detail,demo_coordination:{...row.detail.demo_coordination,state:'confirmed_manual'}}},token,secret,now),false);
 assert.equal(validDemoResponseToken({...row,detail:{...row.detail,demo_coordination:{...row.detail.demo_coordination,state:'cancelled'}}},token,secret,now),false);
 assert.equal(demoResponseValidIntake({...row,contact_email:''},now),false);
 assert.equal(demoResponseValidIntake({...row,detail:{...row.detail,demo_coordination:{...row.detail.demo_coordination,proposed_at:new Date(now+10*60000).toISOString()}}},now),false);
});
test('acceptance is only a CRM preference, never a calendar reservation; replay fails',()=>{
 const row=intake(),token=demoResponseSignature(row,secret);
 const next=applyDemoResponse(row,'accept',new Date(now));
 assert.equal(demoCoordination(next).state,'accepted_link');
 assert.equal(next.demo_coordination.response,'accepted');
 assert.equal(next.demo_coordination.response_source,'signed_link');
 assert.equal(next.demo_coordination.calendar_reference,null);
 assert.equal(next.demo_coordination.history.at(-1).actor,'prospect_link');
 assert.ok(demoAllowedActions(next).includes('confirm_manual'));
 assert.equal(demoCoordination(next).history.at(-1).actor,'prospect_link');
 assert.equal(validDemoResponseToken({...row,detail:next},token,secret,now+1000),false);
 assert.equal(applyDemoResponse({...row,detail:next},'accept',new Date(now+1000)),null);
 assert.equal('event_id' in next,false);
 assert.equal('booking_confirmed' in next,false);
});
test('declining returns to review, clears the old proposed slot and invalidates response link',()=>{
 const row=intake(),token=demoResponseSignature(row,secret);
 const next=applyDemoResponse(row,'decline',new Date(now));
 assert.equal(demoCoordination(next).state,'reviewing');
 assert.equal(demoCoordination(next).proposed_at,null);
 assert.equal(next.demo_coordination.response,'declined');
 assert.deepEqual(demoAllowedActions(next),['prepare','cancel']);
 assert.equal(validDemoResponseToken({...row,detail:next},token,secret,now+1000),false);
 assert.equal(visibleDemoTime(row,now)===null,false);
});
test('public POST is bounded, guarded, rate limited, and protected by CAS; GET never mutates',()=>{
 const route=readFileSync('app/api/marketing/demo-response/route.ts','utf8');
 const page=readFileSync('app/(public)/marketing/responder-demostracion/page.tsx','utf8');
 const server=readFileSync('lib/organic-demo-response-server.ts','utf8');
 const staff=readFileSync('app/admin/crm/solicitudes/page.tsx','utf8');
 const next=readFileSync('next.config.ts','utf8');
 assert.match(route,/isTrustedBrowserRequest/);
 assert.match(route,/boundedForm/);
 assert.match(route,/consumeRateLimit/);
 assert.match(route,/demoResponseEnabled/);
 assert.match(route,/recordDemoResponse/);
 assert.match(server,/validDemoResponseToken/);
 assert.match(server,/\.eq\('detail',JSON\.stringify\(row\.detail\)\)/);
 assert.match(server,/['"]won['"],['"]lost['"]/);
 assert.match(page,/method="post"/);
 assert.match(page,/name="choice" value="accept"/);
 assert.match(page,/name="choice" value="decline"/);
 assert.doesNotMatch(route,/notify_email|events\.insert|createEvent|stripe|checkout/i);
 assert.match(staff,/demoResponseLink/);
 assert.match(staff,/no una reserva/i);
 assert.match(next,/\/marketing\/responder-demostracion/);
 assert.match(next,/\/api\/marketing\/demo-response/);
 assert.match(next,/value: "no-referrer"/);
});
