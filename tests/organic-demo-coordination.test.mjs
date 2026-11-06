import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 DEMO_STATES,DEMO_LABELS,parseDemoInput,cdmxTimeToIso,applyDemoAction,
 demoCoordination,demoAllowedActions,demoCoordinationSummary,demoProposalDraft,
} from '../lib/organic-demo-coordination.ts';

const actor='11111111-1111-4111-8111-111111111111';
const start=new Date('2026-11-06T12:00:00.000Z');
const initial={request_type:'demo',contact_horizon:'soon',marketing_opt_in:false,privacy_consent:'garciloga-public-interest-2026-11-06'};
const command=(action,more={})=>({action,timeLocal:'',reference:'',outcome:'',affirmed:false,...more});
test('a demo request is internal coordination only; no booking exists by default',()=>{
 assert.equal(demoCoordination(initial).state,'requested');
 assert.equal(demoCoordination(initial).proposed_at,null);
 assert.deepEqual(demoAllowedActions(initial),['review','cancel']);
 assert.equal(demoCoordination(null).state,'requested');
 assert.deepEqual(DEMO_STATES,['requested','reviewing','proposal_ready','shared_manual','accepted_link','confirmed_manual','completed_manual','cancelled']);
 assert.match(DEMO_LABELS.proposal_ready,/sin enviar/i);
});
test('CDMX time converts with explicit timezone and rejects invalid, stale or distant requests',()=>{
 assert.equal(cdmxTimeToIso('2026-11-07T09:30',start.getTime()),'2026-11-07T15:30:00.000Z');
 assert.equal(cdmxTimeToIso('2026-11-07T09:30Z',start.getTime()),null);
 assert.equal(cdmxTimeToIso('2026-02-30T09:30',start.getTime()),null);
 assert.equal(cdmxTimeToIso('2026-11-06T06:10',start.getTime()),null);
 assert.equal(cdmxTimeToIso('2027-10-07T09:30',start.getTime()),null);
});
test('manual handoff requires ordered stages and explicit human attestations',()=>{
 const reviewed=applyDemoAction(initial,command('review'),actor,start);
 assert.equal(demoCoordination(reviewed).state,'reviewing');
 assert.equal(applyDemoAction(initial,command('confirm_manual',{affirmed:true,reference:'Calendar ref 987'}),actor,start),null);
 assert.equal(applyDemoAction(reviewed,command('prepare',{timeLocal:'2026-11-06T06:05'}),actor,start),null);
 const proposal=applyDemoAction(reviewed,command('prepare',{timeLocal:'2026-11-07T09:30'}),actor,start);
 assert.equal(demoCoordination(proposal).state,'proposal_ready');
 assert.equal(demoCoordination(proposal).proposed_at,'2026-11-07T15:30:00.000Z');
 assert.equal(applyDemoAction(proposal,command('mark_shared'),actor,start),null);
 const shared=applyDemoAction(proposal,command('mark_shared',{affirmed:true}),actor,start);
 assert.equal(demoCoordination(shared).state,'shared_manual');
 assert.equal(applyDemoAction(shared,command('confirm_manual',{affirmed:true,reference:'abc'}),actor,start),null);
 assert.equal(applyDemoAction(shared,command('confirm_manual',{reference:'Calendar ref 987'}),actor,start),null);
 const confirmed=applyDemoAction(shared,command('confirm_manual',{affirmed:true,reference:'Calendar ref 987'}),actor,start);
 assert.equal(demoCoordination(confirmed).state,'confirmed_manual');
 assert.equal(demoCoordination(confirmed).calendar_reference,'Calendar ref 987');
 assert.equal(applyDemoAction(confirmed,command('complete',{affirmed:true,outcome:'held'}),actor,start),null);
 const after=new Date('2026-11-07T17:00:00Z');
 const completed=applyDemoAction(confirmed,command('complete',{affirmed:true,outcome:'held'}),actor,after);
 assert.equal(demoCoordination(completed).state,'completed_manual');
 assert.equal(demoCoordination(completed).outcome,'held');
 assert.equal(applyDemoAction(completed,command('review'),actor,after),null);
 assert.equal(demoCoordination(completed).history.length,5);
 assert.equal(demoCoordination(completed).history[0].actor,actor);
 assert.equal(demoCoordination(completed).history[4].to,'completed_manual');
 assert.equal(completed.marketing_opt_in,false);
 assert.equal(completed.contact_horizon,'soon');
});
test('close request explicitly; no automatic outbound or external calendar action',()=>{
 const closed=applyDemoAction(initial,command('cancel'),actor,start);
 assert.equal(demoCoordination(closed).state,'cancelled');
 assert.equal(applyDemoAction(closed,command('review'),actor,start),null);
 assert.equal(applyDemoAction({...initial,request_type:'information'},command('review'),actor,start),null);
 assert.equal(applyDemoAction(initial,command('review'),'not-a-uuid',start),null);
 assert.equal(parseDemoInput({action:'schedule',timeLocal:'',reference:'',outcome:'',affirmed:''}),null);
 assert.equal(parseDemoInput({action:'review',timeLocal:'',reference:'',outcome:'',affirmed:''}).affirmed,false);
});
test('summary counts only actual demo requests, not CRM demo stages or Talent',()=>{
 const rows=[
  {channel:'web',detail:{request_type:'demo'}},
  {channel:'web',detail:{request_type:'demo',demo_coordination:{state:'confirmed_manual'}}},
  {channel:'web',detail:{request_type:'information'}},
  {channel:'talent_commercial',detail:{request_type:'demo'}},
 ];
 const {counts,total}=demoCoordinationSummary(rows);
 assert.equal(total,2);
 assert.equal(counts.requested,1);
 assert.equal(counts.confirmed_manual,1);
 assert.equal(counts.completed_manual,0);
});
test('safe bilingual templates are draft-only and sanitize user-provided names',()=>{
 const reviewed=applyDemoAction(initial,command('review'),actor,start);
 const proposal=applyDemoAction(reviewed,command('prepare',{timeLocal:'2026-11-07T09:30'}),actor,start);
 const row={contact_name:'Ana\r\nBcc: injection',detail:proposal};
 const es=demoProposalDraft(row,'es',start.getTime()),en=demoProposalDraft(row,'en',start.getTime());
 assert.match(es.subject,/propuesta de horario/);
 assert.match(es.text,/Ciudad de México/);
 assert.match(es.text,/no una reserva ni una reunión confirmada/);
 assert.doesNotMatch(es.text,/Bcc:|\\r\\n/);
 assert.match(en.subject,/proposed demo time/);
 assert.match(en.text,/not a booking or a confirmed meeting/);
 assert.doesNotMatch(en.text,/Bcc:/);
 assert.equal(demoProposalDraft({contact_name:'Ana',detail:initial},'es',start.getTime()),null);
 assert.equal(demoProposalDraft(row,'es',Date.parse('2026-11-08T00:00:00Z')),null);
});

test('staff route enforces access, same-origin, rate limiting and optimistic no-overwrite',()=>{
 const route=readFileSync('app/api/admin/crm/leads/demo/route.ts','utf8');
 const ui=readFileSync('app/admin/crm/solicitudes/page.tsx','utf8');
 const proposalForm=readFileSync('app/admin/crm/solicitudes/demo-availability-proposal-form.tsx','utf8');
 const server=readFileSync('lib/organic-demo-coordination.ts','utf8');
 assert.match(route,/isTrustedBrowserRequest/);
 assert.match(route,/operationsStaff/);
 assert.match(route,/supportSession/);
 assert.match(route,/consumeRateLimit/);
 assert.match(route,/boundedForm/);
 assert.match(route,/\.eq\('detail',JSON\.stringify\(r\.data\.detail\)\)/);
 assert.match(route,/request_type!=='demo'/);
 assert.match(route,/won','lost/);
 assert.match(route,/NextResponse\.redirect/);
 assert.doesNotMatch(route,/notify_email|createEvent|scheduleBufferOnce|checkout|Stripe|Resend/);
 assert.match(ui,/Coordinación interna · Sin envíos automáticos/);
 assert.match(ui,/DemoAvailabilityProposalForm/);
 assert.match(proposalForm,/name="timeLocal"/);
 assert.match(ui,/name="reference"/);
 assert.match(ui,/Textos sugeridos para compartir manualmente/);
 assert.match(ui,/demoResponseLink/);
 assert.match(ui,/Interesado aceptó el horario propuesto/);
 assert.match(ui,/demoProposalDraft/);
 assert.match(ui,/name="affirmed"/);
 assert.match(ui,/value="held"/);
 assert.match(server,/CDMX/);
});
