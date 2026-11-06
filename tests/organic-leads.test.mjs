import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {leadIntakeSummary,organicRequestLabel,organicContactHorizonLabel} from '../lib/crm-leads.ts';
import {webLeadFunnel} from '../lib/organic-conversions.ts';
import {organicLeadReady,organicFormToken,validOrganicToken,parseOrganicLead,organicLeadCapture,routeOrganicLead,organicAcknowledgement,handleOrganicLead,ORGANIC_CONSENT_VERSION} from '../lib/organic-leads.ts';

const secret='qa-only-'.repeat(8);
const now=Date.UTC(2026,10,6,10,12,40);
const actor='11111111-1111-4111-8111-111111111111';
const env={NODE_ENV:'test',GARCILOGA_LEAD_FORM_SECRET:secret,GARCILOGA_LEAD_CAPTURE_ENABLED:'1',
 GARCILOGA_OPERATIONS_ENABLED:'1',GARCILOGA_LEAD_CRM_ACTOR_ID:actor,
 GARCILOGA_LEAD_ORIGIN:'http://qa.local',NEXT_PUBLIC_SUPABASE_URL:'https://qa.example.supabase.co',
 SUPABASE_SECRET_KEY:'test-only-not-real'};
const data=(fields={})=>new URLSearchParams({
 company:'Acme QA',name:'Ana Prospecto',email:'ana@acme.example',seats:'5-10',product:'enterprise',
 consent:'yes',consentVersion:ORGANIC_CONSENT_VERSION,token:organicFormToken(secret,now-3000),
 source:'linkedin',requestType:'information',contactHorizon:'flexible',...fields,
});
const request=(body,origin='http://qa.local')=>new Request('http://qa.local/api/marketing/leads',{
 method:'POST',headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded'},body,
});

test('capture is fail-closed, with explicit trusted origin and server-only secrets',()=>{
 assert.equal(organicLeadReady(env),true);
 assert.equal(organicLeadReady({...env,GARCILOGA_LEAD_CAPTURE_ENABLED:'0'}),false);
 assert.equal(organicLeadReady({...env,GARCILOGA_LEAD_CRM_ACTOR_ID:'some-user'}),false);
 assert.equal(organicLeadReady({...env,NODE_ENV:'production'}),false);
 assert.equal(organicLeadReady({...env,GARCILOGA_LEAD_ORIGIN:'https://garciloga.com'}),true);
 const token=organicFormToken(secret,now-3000);
 assert.equal(validOrganicToken(token,secret,now),true);
 assert.equal(validOrganicToken(token,secret,now+31*60*1000),false);
 assert.equal(validOrganicToken(token,'wrong-secret',now),false);
});

test('valid inquiry is mapped to existing private CRM, with consent details but no user-selected actor',async()=>{
 const captured=[],limits=[];
 const deps={env,now:()=>now,consume:async(key)=>{limits.push(key);return true;},
  save:async(lead,dedupe)=>captured.push({lead,dedupe})};
 const answer=await handleOrganicLead(request(data()),deps);
 assert.equal(answer.status,201);
 assert.equal((await answer.json()).code,'saved');
 assert.equal(captured.length,1);
 assert.deepEqual(captured[0].lead,{company:'Acme QA',name:'Ana Prospecto',email:'ana@acme.example',seats:'5-10',product:'enterprise',source:'linkedin',marketing:false,requestType:'information',contactHorizon:'flexible'});
 assert.match(captured[0].dedupe,/^web:[a-f0-9]{64}$/);
 assert.equal(limits.length,2);
 assert.ok(limits.every(key=>!key.includes('ana@acme.example')));
 const crm=organicLeadCapture(captured[0].lead,new Date(now));
 assert.equal(crm.channel,'web');
 assert.equal(crm.origin,'/contact');
 assert.equal(crm.detail.privacy_consent,ORGANIC_CONSENT_VERSION);
 assert.equal(crm.detail.marketing_opt_in,false);
 assert.equal(crm.detail.request_type,'information');
 assert.equal(crm.detail.contact_horizon,'flexible');
 assert.ok(!('actor' in crm));
});

test('retries keep same dedupe fingerprint and anti-spam checks reject without database writes',async()=>{
 let count=0;const keys=[];
 const deps={env,now:()=>now,consume:async()=>true,save:async(_,key)=>{count++;keys.push(key);}};
 const sample=data();await handleOrganicLead(request(sample),deps);await handleOrganicLead(request(sample),deps);
 assert.equal(keys[0],keys[1]);
 assert.equal((await handleOrganicLead(request(data({website:'bad'})),deps)).status,400);
 assert.equal((await handleOrganicLead(request(data({consent:'no'})),deps)).status,422);
 assert.equal((await handleOrganicLead(request(data({source:'bad%20source'})),deps)).status,422);
 assert.equal((await handleOrganicLead(request(data(), 'https://evil.example'),deps)).status,403);
 assert.equal((await handleOrganicLead(request(data()),{...deps,consume:async()=>false})).status,429);
 assert.equal((await handleOrganicLead(request(data({requestType:'calendar_booked'})),deps)).status,422);
 assert.equal((await handleOrganicLead(request(data({contactHorizon:'random-time'})),deps)).status,422);
 assert.equal(count,2);
});

test('deterministic lead routing uses only product and size, not identity',()=>{
 const p=routeOrganicLead({product:'talent',seats:'11-30'});
 assert.deepEqual(p,{route:'talent',bucket:'growing',version:'rules_v1'});
 assert.deepEqual(routeOrganicLead({product:'general',seats:'unknown'}),{route:'discovery',bucket:'unqualified',version:'rules_v1'});
 const qualified=organicLeadCapture({company:'ACME',name:'Ana',email:'ana@acme.example',product:'workforce',seats:'5-10',source:null,marketing:false},new Date(now));
 assert.deepEqual(qualified.detail.qualification,{route:'enterprise',bucket:'small',version:'rules_v1'});
});

test('demo request is a validated intent, never a scheduled appointment',async()=>{
 const saved=[];const deps={env,now:()=>now,consume:async()=>true,save:async lead=>saved.push(lead)};
 const response=await handleOrganicLead(request(data({requestType:'demo',contactHorizon:'soon',marketing:'yes'})),deps);
 assert.equal(response.status,201);
 assert.equal(saved.length,1);
 const entry=organicLeadCapture(saved[0],new Date(now));
 assert.equal(entry.detail.request_type,'demo');
 assert.equal(entry.detail.contact_horizon,'soon');
 assert.equal(organicRequestLabel(entry.detail),'Solicita demostración');
 assert.equal(organicContactHorizonLabel(entry.detail),'Lo antes posible');
 assert.equal('appointment_at' in entry.detail,false);
 assert.equal('booking_confirmed' in entry.detail,false);
 const old={detail:{},channel:'web'};
 assert.equal(organicRequestLabel(old.detail),'Tipo no indicado');
});

test('transactional acknowledgement avoids invented bookings or marketing consent',()=>{
 const lead={company:'ACME',name:'Ana\r\nBcc: malicious',email:'ana@acme.example',product:'prisma',seats:'5-10',source:null,marketing:false};
 const msg=organicAcknowledgement(lead,'https://garciloga.com');
 assert.equal(msg.subject,'Garciloga · recibimos tu solicitud');
 assert.match(msg.text,/PRISMA/);
 assert.match(msg.text,/https:\/\/garciloga.com\/planes/);
 assert.doesNotMatch(msg.text,/Bcc:|reserva confirmada|fecha agendada|suscripción a comunicaciones publicitarias aceptada/i);
 const literal=organicAcknowledgement({...lead,name:'Ana\\\\r\\\\nBcc: malicious'},'https://garciloga.com');
 assert.doesNotMatch(literal.text,/Bcc:|\\\\r\\\\n/i);
 assert.throws(()=>organicAcknowledgement(lead,'http://other.example'));
  const singleEscaped=organicAcknowledgement({...lead,name:'Ana\\r\\nBcc: malicious'},'https://garciloga.com');
 assert.doesNotMatch(singleEscaped.text,/Bcc:/i);
const route=readFileSync('app/api/marketing/leads/route.ts','utf8');
 const server=readFileSync('lib/organic-leads-server.ts','utf8');
 assert.match(route,/queueOrganicAcknowledgement/);
 assert.match(server,/GARCILOGA_LEAD_ACK_ENABLED!=='1'/);
 assert.match(server,/crm-ack:/);
 assert.match(server,/notify_email/);
});

test('CRM dashboard reports only actual sampled web inquiries, never inferred sales',()=>{
 const rows=[
  {channel:'web',created_at:'2026-11-06T10:00:00Z',product:'enterprise',detail:{source:'linkedin',request_type:'demo'}},
  {channel:'web',created_at:'2026-10-20T10:00:00Z',product:'prisma',detail:{source:'instagram'}},
  {channel:'talent_commercial',created_at:'2026-11-06T10:00:00Z',product:'talent',detail:{source:'linkedin'}},
 ];
 const summary=leadIntakeSummary(rows,new Date('2026-11-06T12:00:00Z'));
 assert.equal(summary.total,2);
 assert.equal(summary.last7,1);
 assert.equal(summary.last30,2);
 assert.equal(summary.demoRequests,1);
 assert.equal(summary.informationRequests,0);
 assert.equal(summary.unclassifiedRequests,1);
 assert.deepEqual(summary.bySource,[{label:'instagram',count:1},{label:'linkedin',count:1}]);
 assert.equal(summary.isSample,false);
 assert.equal(leadIntakeSummary(Array.from({length:200},()=>rows[0]),new Date('2026-11-06T12:00:00Z')).isSample,true);
});

test('web CRM pipeline reflects unique linked accounts and never counts other channels',()=>{
 const rows=[
  {channel:'web',account_id:'a'},
  {channel:'web',account_id:'a'},
  {channel:'web',account_id:'b'},
  {channel:'talent_commercial',account_id:'c'},
  {channel:'web',account_id:'missing'},
 ];
 const funnel=webLeadFunnel(rows,[{id:'a',stage:'contacted'},{id:'b',stage:'won'},{id:'c',stage:'demo'}]);
 assert.equal(funnel.accounts,3);
 assert.equal(funnel.known,2);
 assert.equal(funnel.unavailable,1);
 assert.equal(funnel.stages.contacted,1);
 assert.equal(funnel.stages.won,1);
 assert.equal(funnel.stages.demo,0);
 assert.equal(funnel.inConversation,1);
 assert.equal(funnel.closedWon,1);
 assert.equal(funnel.partial,true);
 const empty=webLeadFunnel([],[{id:'a',stage:'won'}]);
 assert.equal(empty.accounts,0);
 assert.equal(empty.closedWon,0);
 assert.equal(empty.partial,false);
 const sampled=webLeadFunnel([{channel:'web',account_id:'a'}],[{id:'a',stage:'lead'}],true);
 assert.equal(sampled.partial,true);
});

test('self-service guide routes visitors without claiming generative AI or unverified launch',()=>{
 const guide=readFileSync('app/(public)/contact/commercial-guide.tsx','utf8');
 const contact=readFileSync('app/(public)/contact/page.tsx','utf8');
 const form=readFileSync('app/(public)/contact/organic-lead-form.tsx','utf8');
 assert.match(guide,/Sin costo/);
 assert.match(guide,/No es un chat con inteligencia artificial/);
 assert.match(guide,/URLSearchParams/);
 assert.ok(guide.includes('/contact?'));
 assert.match(contact,/initialProduct/);
 assert.match(contact,/dynamic='force-dynamic'/);
 assert.ok(form.includes('defaultValue={initialProduct}'));
 assert.match(form,/name="requestType"/);
 assert.match(form,/name="contactHorizon"/);
 assert.ok(!guide.includes('fetch('));
});

test('public form links to privacy and preserves existing internal CRM, no public database grants',()=>{
 const form=readFileSync('app/(public)/contact/organic-lead-form.tsx','utf8');
 const route=readFileSync('app/api/marketing/leads/route.ts','utf8');
 const contact=readFileSync('app/(public)/contact/page.tsx','utf8');
 const homepage=readFileSync('app/(public)/page.tsx','utf8');
 assert.match(form,/href="\/privacy"/);
 assert.match(form,/name="consent"/);
 assert.match(route,/crm_capture_lead/);
 assert.match(route,/notifyNewLead/);
 assert.match(contact,/organicLeadReady/);
 assert.match(homepage,/href="\/contact#demo"/);
 const m=readFileSync('supabase/migrations/20261107090000_crm_lead_notifications.sql','utf8');
 assert.match(m,/revoke all on public\.crm_lead_intakes,public\.crm_lead_intake_reads from public,anon,authenticated/);
});
