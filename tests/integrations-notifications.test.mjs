import test from 'node:test';import assert from 'node:assert/strict';import {createHmac} from 'node:crypto';import {loadTs} from './helpers/load-typescript.mjs';
const ops=loadTs('lib/ops.ts');
const secret='whsec_'+Buffer.from('test-signing-key-garciloga').toString('base64');
const sign=(id,ts,body,key=secret)=>'v1,'+createHmac('sha256',Buffer.from(key.slice(6),'base64')).update(`${id}.${ts}.${body}`).digest('base64');
const body=JSON.stringify({type:'email.delivered',created_at:'2026-10-22T10:00:00.000Z',data:{email_id:'4ef9a417-02e9-4d39-ad75-9611e0fcc33c'}});
test('Resend/Svix signature: valid, rotated list, tampered, stale and missing rejected',()=>{const now=Date.parse('2026-10-22T10:00:10Z'),ts=String(Math.floor(now/1000));
 assert.ok(ops.verifyResendWebhook(secret,{id:'msg_1',timestamp:ts,signature:sign('msg_1',ts,body)},body,now));
 assert.ok(ops.verifyResendWebhook(secret,{id:'msg_1',timestamp:ts,signature:'v1,AAAA '+sign('msg_1',ts,body)},body,now));
 assert.ok(!ops.verifyResendWebhook(secret,{id:'msg_1',timestamp:ts,signature:sign('msg_1',ts,body)},body.replace('delivered','bounced'),now));
 assert.ok(!ops.verifyResendWebhook(secret,{id:'msg_1',timestamp:String(Number(ts)-301),signature:sign('msg_1',String(Number(ts)-301),body)},body,now));
 assert.ok(!ops.verifyResendWebhook(secret,{id:null,timestamp:ts,signature:sign('msg_1',ts,body)},body,now));
 assert.ok(!ops.verifyResendWebhook('plain',{id:'msg_1',timestamp:ts,signature:sign('msg_1',ts,body)},body,now));});
test('delivery events: tracked types only, provider id validated',()=>{assert.deepEqual(ops.parseResendEvent('msg_1',body),{event_id:'msg_1',provider_id:'4ef9a417-02e9-4d39-ad75-9611e0fcc33c',type:'email.delivered',occurred_at:'2026-10-22T10:00:00.000Z'});
 assert.equal(ops.parseResendEvent('msg_1',JSON.stringify({type:'contact.created',data:{email_id:'4ef9a417-02e9'}})),null);assert.equal(ops.parseResendEvent('msg_1','not json'),null);assert.equal(ops.parseResendEvent('msg_1',JSON.stringify({type:'email.bounced',data:{email_id:'<script>'}})),null);});
test('templates keep values on one line',()=>{const m=ops.render('ops.dead_letter',{kind:'finance.daily',error:'boom\r\nBcc: x@y.z',url:'https://codezero-nine.vercel.app/internal/operations'});assert.ok(!/\r|\nBcc/.test(m.subject+m.text.split('\n')[1]));assert.match(m.subject,/finance\.daily/);});
test('connectors report presence, never values',()=>{const s=ops.connectorStatus({RESEND_API_KEY:'re_secret',STRIPE_SECRET_KEY:'sk'});const r=s.find(c=>c.key==='resend');assert.equal(r.configured,false);assert.deepEqual(r.missing,['RESEND_WEBHOOK_SECRET']);assert.ok(!JSON.stringify(s).includes('re_secret'));assert.equal(s.find(c=>c.key==='sat').configured,true);});
test('permanent provider errors are not retried',()=>{for(const s of [400,401,403,404,422])assert.equal(ops.retryableStatus(s),false);for(const s of [408,429,500,503])assert.equal(ops.retryableStatus(s),true);});
function runner({jobs=[],handlerError=null,finish='succeeded',dispatch=[]}={}){
 const rpcs=[];const admin={rpc:async(name,args)=>{rpcs.push({name,args});if(name==='ops_tick_schedules')return {data:1,error:null};if(name==='ops_claim')return {data:jobs,error:null};if(name==='ops_finish')return {data:finish,error:null};if(name==='notify_claim')return {data:dispatch,error:null};if(name==='notify_finish')return {data:'sent',error:null};return {data:'x',error:null};}};
 const mod=loadTs('lib/ops-server.ts',{'./admin':{createAdminSupabase:()=>admin},'./rate-limit':{consumeRateLimit:async()=>({allowed:true})},'./finance-daily':{runFinanceDaily:async()=>{if(handlerError)throw Error(handlerError);return {out:{ok:1},failed:false,failedSteps:[]}}}});
 return {mod,admin,rpcs};
}
test('runner: ticks schedules, runs claimed job with its lease and records duration',async()=>{const {mod,admin,rpcs}=runner({jobs:[{id:'j1',kind:'finance.daily',lease:'L1',attempts:1,max_attempts:5,payload:{}}]});const r=await mod.runOps(admin);
 assert.deepEqual(rpcs.map(x=>x.name),['ops_tick_schedules','ops_claim','ops_finish']);assert.equal(rpcs[2].args.p_lease,'L1');assert.equal(rpcs[2].args.p_ok,true);assert.equal(r.jobs[0].state,'succeeded');});
test('runner: handler exception is retryable; dead job alerts operations once',async()=>{process.env.GARCILOGA_FINANCE_ALERT_TO='ops@example.invalid';process.env.GARCILOGA_FINANCE_ALERT_FROM='Ops <onboarding@resend.dev>';process.env.NEXT_PUBLIC_APP_URL='https://codezero-nine.vercel.app';
 const {mod,admin,rpcs}=runner({jobs:[{id:'j2',kind:'finance.daily',lease:'L2',attempts:5,max_attempts:5,payload:{}}],handlerError:'STRIPE_DOWN',finish:'dead'});const r=await mod.runOps(admin);
 const fin=rpcs.find(x=>x.name==='ops_finish');assert.equal(fin.args.p_ok,false);assert.equal(fin.args.p_retryable,true);assert.equal(fin.args.p_error,'STRIPE_DOWN');
 const mail=rpcs.find(x=>x.name==='notify_email');assert.equal(mail.args.p_dedupe,'ops-dead:j2');assert.equal(r.jobs[0].state,'dead');});
test('dispatch: idempotency key per outbox row; 4xx is permanent, 5xx retryable; no key means no send',async()=>{process.env.RESEND_API_KEY='re_test_fixture';
 const msg=(id)=>({id,lease:'L'+id,sender:'Garciloga <onboarding@resend.dev>',recipient_email:'a@example.invalid',subject:'S',body_text:'B'});
 const {mod,admin,rpcs}=runner({dispatch:[msg('m1'),msg('m2'),msg('m3')]});const keys=[];let n=0;
 const r=await mod.dispatchNotifications(admin,async(_u,init)=>{keys.push(init.headers['Idempotency-Key']);n++;return n===1?Response.json({id:'re_1'}):n===2?new Response('bad',{status:422}):new Response('down',{status:503});});
 assert.deepEqual(keys,['garciloga-outbox-m1','garciloga-outbox-m2','garciloga-outbox-m3']);const fin=rpcs.filter(x=>x.name==='notify_finish').map(x=>[x.args.p_ok,x.args.p_retryable,x.args.p_error]);
 assert.deepEqual(fin,[[true,true,null],[false,false,'HTTP_422'],[false,true,'HTTP_503']]);assert.deepEqual(r,{sent:1,failed:2});
 delete process.env.RESEND_API_KEY;const none=runner();assert.equal((await none.mod.dispatchNotifications(none.admin,async()=>{throw Error('must not send')})).skipped,'RESEND_NOT_CONFIGURED');});
test('webhook route rejects unsigned requests before touching the database',async()=>{let touched=false;process.env.RESEND_WEBHOOK_SECRET=secret;
 const {POST}=loadTs('app/api/webhooks/resend/route.ts',{'../../../../lib/admin':{createAdminSupabase:()=>{touched=true;return {}}},'../../../../lib/operation-observability':{observeOperation:(_n,fn)=>fn}});
 const res=await POST(new Request('https://x.example/api/webhooks/resend',{method:'POST',body,headers:{'svix-id':'msg_1','svix-timestamp':String(Math.floor(Date.now()/1000)),'svix-signature':'v1,AAAA'}}));assert.equal(res.status,400);assert.equal(touched,false);
 const ts=String(Math.floor(Date.now()/1000));let called=null;
 const ok=loadTs('app/api/webhooks/resend/route.ts',{'../../../../lib/admin':{createAdminSupabase:()=>({rpc:async(n,a)=>{called=[n,a];return {data:'delivered',error:null}}})},'../../../../lib/operation-observability':{observeOperation:(_n,fn)=>fn}});
 const good=await ok.POST(new Request('https://x.example/api/webhooks/resend',{method:'POST',body,headers:{'svix-id':'msg_9','svix-timestamp':ts,'svix-signature':sign('msg_9',ts,body)}}));assert.equal(good.status,200);assert.equal(called[0],'notify_delivery_event');assert.equal(called[1].p_event_id,'msg_9');});

test('attendance runner claims one job and commits through lease-checked SQL', async t=>{
 const previous=process.env.GARCILOGA_ATTENDANCE_REPORT_WORKER;
 t.after(()=>{
  if(previous===undefined)delete process.env.GARCILOGA_ATTENDANCE_REPORT_WORKER;
  else process.env.GARCILOGA_ATTENDANCE_REPORT_WORKER=previous;
 });
 process.env.GARCILOGA_ATTENDANCE_REPORT_WORKER='1';
 const calls=[];
 const job={id:'report',kind:'attendance.report',lease:'lease',payload:{}};
 const admin={async rpc(name,args){
  calls.push([name,args]);
  if(name==='ops_tick_schedules')return {data:0};
  if(name==='tt_expire_report_jobs')return {data:2};
  if(name==='ops_claim')return {data:args.p_kinds.includes('attendance.report')?[job]:[]};
  assert.equal(name,'tt_finish_report_job');
  return {data:'lease_lost'};
 }};
 const mod=loadTs('lib/ops-server.ts',{
  './time-tracking/attendance-report-job.mjs':{runAttendanceReportJob:async()=>({ok:true,result:{manifestSha256:'synthetic'}})},
 });
 const result=await mod.runOps(admin,{now:()=>0});
 assert.equal(calls[2][0],'tt_expire_report_jobs');
 assert.equal(result.expiredAttendanceReports,2);
 assert.deepEqual(calls[3],['ops_claim',{p_kinds:['attendance.report'],p_limit:1}]);
 assert.equal(calls[4][1].p_lease,'lease');
 assert.deepEqual(calls[4][1].p_result,{manifestSha256:'synthetic'});
 assert.deepEqual(result.jobs,[{id:'report',kind:'attendance.report',state:'lease_lost'}]);
});
