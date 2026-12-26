import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {agendaConflicts,demandRadar,ownerSla,posthireMilestones,shortlistCheck,timeRecorded} from '../lib/harkat/headhunting-15.ts';

const file=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const now=new Date('2026-11-04T18:00:00Z');
test('SLA uses only real case statuses and overdue activities',()=>{
 const item={id:'request-1',status:'requested',position_title:'Product Specialist',created_at:'2026-11-02T16:00:00Z'};
 assert.equal(ownerSla(item,[],now).level,'red');
 assert.equal(ownerSla({...item,status:'completed'},[],now).level,'closed');
 assert.equal(ownerSla({...item,status:'in_progress'},[{request_id:item.id,status:'planned',due_at:'2026-11-03T14:00:00Z',created_at:'2026-11-02T16:00:00Z'}],now).reason,'1 actividad(es) vencida(s)');
 assert.equal(ownerSla({...item,status:'in_progress',created_at:'2026-11-04T17:00:00Z'},[],now).level,'green');
});
test('Agenda catches cross-company simultaneous bookings and ignores finished sessions',()=>{
 const common={request_id:'r',link_id:'a',duration_minutes:60,status:'planned'};
 const x=agendaConflicts([
  {...common,id:'a',scheduled_at:'2026-11-05T15:00:00Z'},
  {...common,id:'b',scheduled_at:'2026-11-05T15:30:00Z'},
  {...common,id:'c',scheduled_at:'2026-11-05T17:00:00Z'},
  {...common,id:'d',scheduled_at:'2026-11-05T15:45:00Z',status:'completed'},
 ]);
 assert.deepEqual(x.map(y=>[y.id,y.conflict]),[['a',false],['b',true],['c',false]]);
});
test('30/60/90 counts observed reviews, never only an elapsed calendar',()=>{
 const rows=posthireMilestones('2026-08-01',[{hire_id:'abc',checkpoint:30,revision:1,created_at:'2026-09-05T00:00:00Z'}],'abc',now);
 assert.deepEqual(rows.map(x=>[x.checkpoint,x.eligible,x.reviewed]),[[30,true,true],[60,true,false],[90,true,false]]);
 assert.equal(posthireMilestones('invalid',[],'abc',now).length,0);
});
test('Work effort never invents a monetary cost, and shortlist is two to five',()=>{
 assert.equal(timeRecorded([{request_id:'r',status:'completed',due_at:null,minutes_spent:45},{request_id:'r',status:'planned',due_at:null,minutes_spent:60},{request_id:'r',status:'planned',due_at:null,minutes_spent:-3}]),105);
 assert.deepEqual(shortlistCheck(1),{count:1,minimumReached:false,canPublish:true,max:5});
 assert.equal(shortlistCheck(5).canPublish,false);
});
test('Radar deduplicates accent/case variants and excludes canceled and old cases',()=>{
 const radar=demandRadar([
  {position_key:'product-specialist',position_title:'Product Specialist',status:'requested',created_at:'2026-11-03T12:00:00Z',competencies:['Comunicación','comunicacion','Negociación']},
  {position_key:'product-specialist',position_title:'Product Specialist',status:'approved',created_at:'2026-11-02T12:00:00Z',competencies:['comunicación']},
  {position_key:'sales',position_title:'Sales',status:'canceled',created_at:'2026-11-03T12:00:00Z',competencies:['CRM']},
  {position_key:'old',position_title:'Viejo',status:'requested',created_at:'2026-01-01T12:00:00Z',competencies:['CRM']}
 ],now);
 assert.equal(radar.length,1);
 assert.equal(radar[0].requests,2);
 assert.equal(radar[0].skills.find(s=>s.name==='Comunicación')?.count,2);
});
test('Server implementation requires owner, consent, structured outcomes and robust DB guards',()=>{
 const api=file('app/api/admin/crm/headhunting/operador/route.ts');
 const page=file('app/admin/crm/headhunting/operador/page.tsx');
 const agenda=file('app/admin/crm/headhunting/agenda/page.tsx');
 const radar=file('app/admin/crm/headhunting/radar/page.tsx');
 const sql=file('supabase/manual/20261103_harkat_15_operations_extension.sql');
 const guards=file('supabase/manual/20261103_harkat_15_integrity_guards.sql');
 const reminders=file('supabase/manual/20261103_harkat_15_reminder_automation.sql');
 const shortlistApi=file('app/api/talent/empresa/[organizationId]/requests/route.ts');
 const candidateApi=file('app/api/admin/crm/talent/candidates/route.ts');
 assert.match(api,/staff\.profile\.role!=='owner'/);
 assert.match(page,/staff\.profile\.role!=='owner'/);
 assert.match(agenda,/staff\.profile\.role!=='owner'/);
 assert.match(radar,/staff\.profile\.role!=='owner'/);
 assert.match(api,/isTrustedBrowserRequest/);
 assert.match(api,/candidateShareEligible/);
 assert.match(api,/TALENT_POSTHIRE_CHECKPOINT_NOT_DUE/);
 assert.match(sql,/enable row level security/g);
 assert.match(sql,/talent_employer_shortlist_max_five/);
 assert.match(guards,/talent_employer_scorecard_active_consent/);
 assert.match(guards,/talent_employer_session_nonoverlap/);
 assert.match(reminders,/after insert or update of scheduled_at,status/);
 assert.match(shortlistApi,/Only a curated 2–5-person release/);
 assert.match(candidateApi,/TALENT_SHORTLIST_MAX_FIVE/);
 const buyerCases=file('app/api/talent/empresa/[organizationId]/cases/route.ts');
 assert.match(buyerCases,/const released=\['shortlist_ready','completed'\]/);
 assert.match(buyerCases,/TALENT_SHORTLIST_NOT_RELEASED/);
});
test('Client has a negotiation reason and the owner can acknowledge reminders',()=>{
 const client=file('app/talent/empresa/[organizationId]/case-details.tsx');
 const employerApi=file('app/api/talent/empresa/[organizationId]/cases/route.ts');
 const ownerOps=file('app/api/admin/crm/talent/operations/route.ts');
 assert.match(client,/Motivo de rechazo o punto a renegociar/);
 assert.match(employerApi,/decline_reason:status==='declined'\?reason:null/);
 assert.match(ownerOps,/activity_complete/);
 assert.match(ownerOps,/minutes_spent:minutes/);
 assert.match(ownerOps,/TALENT_SESSION_CONFLICT/);
});
