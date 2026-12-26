import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectRecordedPositionPortfolio,POSITION_TRACE_MAX_ATTEMPTS} from '../lib/enterprise-position-trajectory.ts';

const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const authorized=()=>({
 source:'authorized_individual_season_map_v1',memberLabel:'Colaborador de prueba',
 months:['M01','M02','M03'],decisions:3,
 realNodes:[
  {id:'r1',sequence:1,month:'M01',title:'Situación uno',choice:'Elección revisada',observedCauseSequences:[]},
  {id:'r2',sequence:2,month:'M02',title:'Situación dos',choice:'Nuevo criterio',observedCauseSequences:[1]},
  {id:'r3',sequence:3,month:'M03',title:'Situación tres',choice:'Revisión',observedCauseSequences:[]},
 ],
 realEdges:[
  {from:'r1',to:'r2',kind:'observed_cause'},
  {from:'r2',to:'r3',kind:'chronological'},
 ],
 silhouettes:[],
});
const shared=(id='attempt_1')=>({id,updatedAt:'2026-11-04T11:00:00.000Z',snapshot:authorized()});

test('summarizes only individually shared played decisions and explicit cross-month carry',()=>{
 const result=projectRecordedPositionPortfolio([shared()],1);
 assert.equal(result.totalDecisions,3);
 assert.equal(result.totalRecordedEffects,1);
 assert.equal(result.totalDeferredEffects,1);
 assert.equal(result.distinctRecordedMonths,3);
 assert.equal(result.attempts[0].nodes[1].effects,1);
 assert.equal(result.attempts[0].nodes[2].effects,0);
 assert.equal(result.truncated,false);
});

test('attempts stay independent: no fabricated causal edges between seasons or positions',()=>{
 const result=projectRecordedPositionPortfolio([shared('season_a'),shared('season_b')],3);
 assert.equal(result.totalDecisions,6);
 assert.equal(result.totalRecordedEffects,2);
 assert.equal(result.distinctRecordedMonths,6);
 assert.equal(result.truncated,true);
 assert.ok(result.attempts.every(x=>x.effects.length===1&&x.effects[0].from==='r1'));
});

test('fail closed for synthetic demos, forged causal edges and revision duplicates',()=>{
 const s=shared();
 s.snapshot.source='synthetic_preview_v1';
 assert.throws(()=>projectRecordedPositionPortfolio([s],1),/NOT_CONSENTED/);
 const unknown=shared();unknown.snapshot.realEdges.push({from:'rX',to:'r3',kind:'observed_cause'});
 assert.throws(()=>projectRecordedPositionPortfolio([unknown],1),/INVALID_CAUSE/);
 const reverse=shared();reverse.snapshot.realEdges[0]={from:'r3',to:'r1',kind:'observed_cause'};
 assert.throws(()=>projectRecordedPositionPortfolio([reverse],1),/INVALID_CAUSE/);
 assert.throws(()=>projectRecordedPositionPortfolio([shared(),shared()],2),/NOT_CONSENTED/);
});

test('reject oversized, spoofed, or inconsistent projections',()=>{
 assert.equal(POSITION_TRACE_MAX_ATTEMPTS,4);
 assert.throws(()=>projectRecordedPositionPortfolio(Array.from({length:5},(_,i)=>shared('a'+i)),5),/INVALID_SCOPE/);
 const broken=shared();broken.snapshot.decisions=500;
 assert.throws(()=>projectRecordedPositionPortfolio([broken],1),/INVALID_SNAPSHOT/);
 const invalidMonth=shared();invalidMonth.snapshot.realNodes[0].month='2030-12';
 assert.throws(()=>projectRecordedPositionPortfolio([invalidMonth],1),/INVALID_NODE/);
 assert.throws(()=>projectRecordedPositionPortfolio([shared()],0),/INVALID_SCOPE/);
});

test('role-based private route uses scoped command, shared-only RPC and bounded loading',()=>{
 const page=read('app/teams/[organizationId]/suite-360/trayectoria/page.tsx');
 assert.match(page,/requireOrganization\(org,LEADERS\)/);
 assert.match(page,/loadOrganizationCommand\(session,'all'\)/);
 assert.match(page,/individualTeamMapEnabled\(\)/);
 assert.match(page,/typeof p\.href==='string'&&p\.href\.startsWith/);
 assert.match(page,/sharedSeasonList\(org,member\.id\)/);
 assert.match(page,/shared\.slice\(0,POSITION_TRACE_MAX_ATTEMPTS\)/);
 assert.match(page,/readSharedSeasonMap\(org,member\.id,row\.id\)/);
 assert.match(page,/projectRecordedPositionPortfolio\(attempts,shared\.length\)/);
 assert.doesNotMatch(page,/createAdminSupabase|service_role|syntheticPlannedMonthsMap|positionArc\(/);
});

test('real customer screens include navigation and explain position simulation limits',()=>{
 const suite=read('app/components/enterprise/enterprise-suite-360.tsx');
 const missions=read('app/components/enterprise/enterprise-live-missions.tsx');
 const view=read('app/components/enterprise/enterprise-position-trajectory.tsx');
 const css=read('app/components/enterprise/enterprise-position-trajectory.module.css');
 assert.match(suite,/suite-360\/trayectoria\?/);
 assert.match(missions,/suite-360\/trayectoria\?/);
 assert.match(view,/TeamDecisionMap key=\{attempt\.attemptId\} snapshot=\{snapshot\}/);
 assert.match(view,/La persona no ha compartido ningún intento/);
 assert.match(view,/no certifica que cada capítulo sea específico/);
 assert.match(view,/No se asigna nivel cero por falta de datos/);
 assert.match(view,/const expected=/); // do not treat undefined target as a skill gap
 assert.match(css,/@media\(max-width:540px\)/);
 assert.match(css,/focus-visible/);
 assert.doesNotMatch(view,/fetch\(|axios\(|supabase\.|localStorage|Math\.random|DEMO_PEOPLE/);
});
