import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CRM_STAGES,CRM_MAIN_FLOW,CRM_ALTERNATE_STAGES,CRM_STAGE_LABELS,crmCanMove,crmPipeline} from '../lib/crm.ts';
import {crmSegment,crmTasks} from '../lib/crm-workspace.ts';

const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const row=(id,stage,more={})=>({id,name:id,stage,expected_seats:null,expected_mxn_cents:10000,next_step:null,next_step_at:null,updated_at:'2026-11-07T00:00:00Z',closed_at:null,...more});

test('Harkat makes all prospect lifecycle stages available in the dropdown',()=>{
 assert.deepEqual(CRM_STAGES,['lead','contacting','contacted','qualified','demo','proposal','negotiation','nurture','on_hold','won','lost']);
 assert.equal(new Set([...CRM_MAIN_FLOW,...CRM_ALTERNATE_STAGES]).size,CRM_STAGES.length);
 for(const stage of CRM_STAGES)assert.ok(CRM_STAGE_LABELS[stage]);
 for(const stage of CRM_STAGES.filter(s=>s!=='lead'&&s!=='won'))assert.equal(crmCanMove('lead',stage),true,stage);
 assert.equal(crmCanMove('lead','won'),false);
 assert.equal(crmCanMove('proposal','won'),true);
 assert.equal(crmCanMove('negotiation','won'),true);
 assert.equal(crmCanMove('lost','lead'),true);
 assert.equal(crmCanMove('lost','demo'),false);
 assert.equal(crmCanMove('won','lead'),false);
});

test('nurturing and paused leads are still open, filterable and tracked',()=>{
 assert.equal(crmSegment('contacting'),'prospectos');
 assert.equal(crmSegment('nurture'),'prospectos');
 assert.equal(crmSegment('qualified'),'oportunidades');
 assert.equal(crmSegment('negotiation'),'oportunidades');
 assert.equal(crmSegment('on_hold'),'oportunidades');
 const now=new Date('2026-11-07T18:00:00Z');
 const deals=[
  row('n','nurture',{next_step:'Retomar llamada',next_step_at:'2026-11-09T18:00:00Z'}),
  row('p','on_hold',{next_step:'Revisar presupuesto',next_step_at:'2026-11-10T18:00:00Z'}),
  row('w','won',{closed_at:'2026-11-07T17:00:00Z'}),
  row('l','lost',{closed_at:'2026-11-07T17:00:00Z'})
 ];
 assert.deepEqual(crmTasks(deals,now).map(t=>t.id),['n','p']);
 const pipeline=crmPipeline(deals,now);
 assert.equal(pipeline.byStage.nurture.count,1);
 assert.equal(pipeline.byStage.on_hold.count,1);
 assert.equal(pipeline.byStage.won.count,1);
 assert.equal(pipeline.byStage.lost.count,1);
 assert.equal(pipeline.winRate,.5);
});

test('Harkat lifecycle UI contains every dropdown option and contextual followup fields',()=>{
 const component=source('app/admin/crm/prospect-stage-form.tsx');
 const page=source('app/admin/crm/page.tsx');
 for(const field of ['CRM_MAIN_FLOW','CRM_ALTERNATE_STAGES','CRM_STAGE_LABELS','CRM_LOST_REASONS','crmCanMove','name="next_step"','name="next_step_at"','name="stage"']){
  assert.ok(component.includes(field),field);
 }
 // Rediseño fase 3: componentes de app/ui con las mismas reglas de obligatoriedad.
 assert.match(component,/isRequired=\{special\}/);
 assert.match(component,/name="lost_reason" mark="required"/);
 assert.match(component,/<select name="stage" required value=\{destination\}/);
 assert.match(page,/<ProspectStageForm/);
 assert.match(page,/crm-lifecycle/);
});

test('database guard is atomic, server-only and audited',()=>{
 const sql=source('supabase/migrations/20261107133000_harkat_prospect_lifecycle.sql');
 const route=source('app/api/admin/crm/route.ts');
 assert.match(sql,/alter table public\.crm_accounts add constraint crm_accounts_stage_check/);
 assert.match(sql,/create or replace function public\.crm_move_stage_with_followup/);
 assert.match(sql,/security invoker/);
 assert.match(sql,/for update/);
 assert.match(sql,/FOLLOWUP_REQUIRED/);
 assert.match(sql,/INVALID_TRANSITION/);
 assert.match(sql,/stage_change/);
 assert.match(sql,/revoke all on function public\.crm_move_stage_with_followup\([\s\S]*?from public,anon,authenticated;/);
 assert.match(sql,/to service_role/);
 assert.match(route,/rpc\('crm_move_stage_with_followup'/);
 assert.doesNotMatch(route,/rpc\('crm_move_stage'/);
});
