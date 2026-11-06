import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 DEMO_DURATION_MINUTES,DEMO_BUFFER_MINUTES,demoSlot,
 demoCalendarReady,evaluateFreeBusy,
} from '../lib/organic-demo-availability.ts';
import {checkDemoAvailability} from '../lib/organic-demo-availability-server.ts';

const now=new Date('2026-11-06T12:00:00Z');
const local='2026-11-09T10:00';
const calendarId='operations@example.test';
const env={
 GARCILOGA_DEMO_GOOGLE_FREEBUSY_ENABLED:'1',
 GARCILOGA_DEMO_GCAL_CLIENT_ID:'test-client.apps.googleusercontent.com',
 GARCILOGA_DEMO_GCAL_CLIENT_SECRET:'test-secret-not-real',
 GARCILOGA_DEMO_GCAL_REFRESH_TOKEN:'test-refresh-not-real',
 GARCILOGA_DEMO_GCAL_CALENDAR_ID:calendarId,
};
test('read-only availability is OFF until owner credentials and explicit flag are configured',()=>{
 assert.equal(demoCalendarReady({}),false);
 assert.equal(demoCalendarReady({...env,GARCILOGA_DEMO_GOOGLE_FREEBUSY_ENABLED:'0'}),false);
 assert.equal(demoCalendarReady({...env,GARCILOGA_DEMO_GCAL_REFRESH_TOKEN:''}),false);
 assert.equal(demoCalendarReady({...env,GARCILOGA_DEMO_GCAL_CALENDAR_ID:'bad\r\nheader'}),false);
 assert.equal(demoCalendarReady(env),true);
});
test('45-minute demonstration + 15-minute buffer in weekday office window CDMX',()=>{
 const slot=demoSlot(local,now.getTime());
 assert.deepEqual(slot,{
  start:'2026-11-09T16:00:00.000Z',
  end:'2026-11-09T16:45:00.000Z',
  checkEnd:'2026-11-09T17:00:00.000Z',
 });
 assert.equal(DEMO_DURATION_MINUTES,45);
 assert.equal(DEMO_BUFFER_MINUTES,15);
 assert.equal(demoSlot('2026-11-07T10:00',now.getTime()),null);
 assert.equal(demoSlot('2026-11-08T10:00',now.getTime()),null);
 assert.equal(demoSlot('2026-11-09T08:55',now.getTime()),null);
 assert.equal(demoSlot('2026-11-09T17:30',now.getTime()),null);
 assert.equal(demoSlot('2026-11-09T17:00',now.getTime())?.end,'2026-11-09T23:45:00.000Z');
 assert.equal(demoSlot('2027-03-09T10:00',now.getTime()),null);
});
test('provider busy overlaps are fail-closed; no errors or fabricated availability',()=>{
 const slot=demoSlot(local,now.getTime());
 const sample=busy=>({calendars:{[calendarId]:{busy}}});
 assert.equal(evaluateFreeBusy(sample([]),calendarId,slot),'available');
 assert.equal(evaluateFreeBusy(sample([{start:'2026-11-09T16:30:00Z',end:'2026-11-09T16:50:00Z'}]),calendarId,slot),'busy');
 assert.equal(evaluateFreeBusy(sample([{start:'2026-11-09T17:00:00Z',end:'2026-11-09T18:00:00Z'}]),calendarId,slot),'available');
 assert.equal(evaluateFreeBusy(sample([{start:'not-a-date',end:'2026-11-09T18:00:00Z'}]),calendarId,slot),'unavailable');
 assert.equal(evaluateFreeBusy({calendars:{[calendarId]:{busy:[],errors:[{reason:'notFound'}]}}},calendarId,slot),'unavailable');
 assert.equal(evaluateFreeBusy({calendars:{[calendarId]:{busy:[],errors:'not-found'}}},calendarId,slot),'unavailable');
 assert.equal(evaluateFreeBusy({calendars:{}},calendarId,slot),'unavailable');
});
test('no credentials => zero external calls and no availability claim',async()=>{
 let calls=0;
 const result=await checkDemoAvailability(local,now,{},async()=>{calls++;throw Error('must not call');});
 assert.equal(calls,0);
 assert.equal(result.status,'not_configured');
 assert.equal(result.checkedAt,null);
});
test('real FreeBusy protocol uses exactly two fixed Google endpoints, no PII and no event writes',async()=>{
 const calls=[];
 const requester=async(url,options)=>{
  calls.push({url,options});
  if(url==='https://oauth2.googleapis.com/token')
   return new Response(JSON.stringify({access_token:'test-oauth-token-abcdefg',token_type:'Bearer'}),{status:200});
  if(url==='https://www.googleapis.com/calendar/v3/freeBusy')
   return new Response(JSON.stringify({calendars:{[calendarId]:{busy:[]}}}),{status:200});
  throw Error('unexpected host');
 };
 const result=await checkDemoAvailability(local,now,env,requester);
 assert.equal(result.status,'available');
 assert.equal(result.checkedAt,now.toISOString());
 assert.equal(result.durationMinutes,45);
 assert.equal(calls.length,2);
 assert.equal(calls[0].url,'https://oauth2.googleapis.com/token');
 assert.equal(calls[0].options.method,'POST');
 assert.equal(calls[0].options.redirect,'error');
 assert.match(calls[0].options.body.toString(),/grant_type=refresh_token/);
 const second=calls[1];
 assert.equal(second.url,'https://www.googleapis.com/calendar/v3/freeBusy');
 const body=JSON.parse(second.options.body);
 assert.deepEqual(body.items,[{id:calendarId}]);
 assert.equal(body.timeZone,'America/Mexico_City');
 assert.equal(body.timeMin,'2026-11-09T16:00:00.000Z');
 assert.equal(body.timeMax,'2026-11-09T17:00:00.000Z');
 assert.equal(JSON.stringify(result).includes('test-oauth-token'),false);
 assert.equal(second.options.cache,'no-store');
});
test('busy/outage/revoked OAuth never return a free slot',async()=>{
 const denied=await checkDemoAvailability(local,now,env,async()=>new Response('{}',{status:401}));
 assert.equal(denied.status,'unavailable');
 const broken=await checkDemoAvailability(local,now,env,async()=>{throw Error('network down');});
 assert.equal(broken.status,'unavailable');
 const busy=await checkDemoAvailability(local,now,env,async(url)=>{
  if(url.includes('oauth2.googleapis.com'))return new Response(JSON.stringify({access_token:'long-access-token-here',token_type:'Bearer'}),{status:200});
  return new Response(JSON.stringify({calendars:{[calendarId]:{busy:[{start:'2026-11-09T16:10:00Z',end:'2026-11-09T16:50:00Z'}]}}}),{status:200});
 });
 assert.equal(busy.status,'busy');
});
test('availability API is private, read-only and prepare re-checks provider before saving',()=>{
 const availability=readFileSync('app/api/admin/crm/leads/demo/availability/route.ts','utf8');
 const save=readFileSync('app/api/admin/crm/leads/demo/route.ts','utf8');
 const ui=readFileSync('app/admin/crm/solicitudes/demo-availability-proposal-form.tsx','utf8');
 assert.match(availability,/operationsStaff/);
 assert.match(availability,/supportSession/);
 assert.match(availability,/isTrustedBrowserRequest/);
 assert.match(availability,/consumeRateLimit/);
 assert.match(availability,/checkDemoAvailability/);
 assert.doesNotMatch(availability,/notify_email|events\.insert|checkout|createEvent|supabase\.rpc/);
 assert.match(save,/if\(input.action==='prepare'&&demoCalendarReady\(process\.env\)\)/);
 assert.match(save,/checkDemoAvailability\(input.timeLocal\)/);
 assert.match(ui,/Consultar Google Calendar \(solo lectura\)/);
 assert.match(ui,/Sin reserva|sin reservar ni enviar/i);
 assert.match(readFileSync('.env.example','utf8'),/GARCILOGA_DEMO_GOOGLE_FREEBUSY_ENABLED=0/);
});
