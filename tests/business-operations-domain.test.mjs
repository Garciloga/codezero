import test from 'node:test';import assert from 'node:assert/strict';
import {handoffActions,taskActions,articleActions,deadlineState,complianceRate,computePulse,compareSnapshot,coverageRisks,riskScore,riskLevel,onboardingProgress,articleFreshness,searchTerms,parseWorkflowSteps,parseOnboardingTasks,toCsv,hoursBetween} from '../lib/business-operations/domain.mjs';
import {buildBusinessContext,capabilitiesFor,can,toContractEvent,validateContractEvent,createMetricsPort,EVENT_TYPES} from '../lib/business-operations/contracts.mjs';
import {createKnowledgeAdapter} from '../lib/business-operations/knowledge-adapter.mjs';

const A='a',B='b',L='lead';
test('handoff: acciones por rol y estado',()=>{
 const h={status:'draft',from_user:A,to_user:B,created_by:A};
 assert.deepEqual(handoffActions(h,A,false),['sent','cancelled']);
 assert.deepEqual(handoffActions(h,B,false),[]);
 assert.deepEqual(handoffActions({...h,status:'sent'},B,false),['accepted','rejected','incomplete']);
 assert.deepEqual(handoffActions({...h,status:'accepted'},A,false),[]);
 assert.deepEqual(handoffActions({...h,status:'accepted'},B,false),['closed']);
 assert.deepEqual(handoffActions({...h,status:'closed'},L,true),[]);
});
test('tareas: dependencias, aprobación por líder distinto, subtareas',()=>{
 const t={status:'todo',assignee_id:A,created_by:L,requires_approval:true};
 assert.deepEqual(taskActions(t,A,false,{dependenciesDone:false}),['blocked']);
 assert.ok(taskActions(t,A,false).includes('awaiting_approval'));
 assert.ok(!taskActions(t,A,false).includes('done'));
 assert.ok(!taskActions({...t,status:'awaiting_approval'},A,true).includes('done'));
 assert.ok(taskActions({...t,status:'awaiting_approval'},L,true).includes('done'));
 assert.deepEqual(taskActions(t,B,false),[]);
 assert.ok(!taskActions({...t,requires_approval:false,status:'in_progress'},A,false,{subtasksDone:false}).includes('done'));
});
test('artículos: el autor no autopublica salvo admin',()=>{
 const a={status:'in_review',owner_id:L};
 assert.ok(!articleActions(a,L,true,false).includes('published'));
 assert.ok(articleActions(a,L,true,true).includes('published'));
 assert.ok(articleActions(a,'other-lead',true,false).includes('published'));
 assert.deepEqual(articleActions({status:'draft',owner_id:A},A,false,false),['in_review']);
});
test('plazos y cumplimiento sin inventar',()=>{
 const now=Date.parse('2026-11-10T00:00:00Z');
 assert.equal(deadlineState(null,{now}),'none');
 assert.equal(deadlineState('2026-11-09T00:00:00Z',{now}),'overdue');
 assert.equal(deadlineState('2026-11-11T00:00:00Z',{now}),'due_soon');
 assert.equal(deadlineState('2026-12-11T00:00:00Z',{now}),'on_track');
 assert.equal(complianceRate([]),null);
 assert.equal(complianceRate([{status:'done',due_at:'2026-11-10',completed_at:'2026-11-09'},{status:'done',due_at:'2026-11-10',completed_at:'2026-11-12'}]),50);
});
test('team pulse: carga ponderada, ausencias, alertas y recomendaciones sin atributos sensibles',()=>{
 const now=Date.parse('2026-11-10T12:00:00Z');
 const members=[{user_id:A,display_name:'Ana'},{user_id:B,display_name:'Beto'}];
 const tasks=[...Array(5)].map((_,i)=>({assignee_id:A,status:'todo',priority:'critical',due_at:i===0?'2026-11-01T00:00:00Z':null})).concat([{assignee_id:A,status:'blocked',priority:'low'},{assignee_id:B,status:'done',priority:'high'}]);
 const r=computePulse({members,tasks,absences:[{user_id:B,starts_on:'2026-11-12',ends_on:'2026-11-13'}],threshold:12,now});
 const ana=r.rows.find(x=>x.userId===A);
 assert.equal(ana.load,26);assert.equal(ana.overdue,1);assert.equal(ana.blocked,1);assert.equal(ana.overloaded,true);
 assert.equal(r.rows.find(x=>x.userId===B).absent,false);
 assert.deepEqual(r.alerts.map(a=>a.kind).sort(),['blocked','overload']);
 assert.deepEqual(r.recommendations,[{from:A,to:B,reason:'overload'}]);
 for(const row of r.rows)assert.deepEqual(Object.keys(row).sort(),['absent','blocked','load','name','onboarding','open','overdue','overloaded','pendingHandoffs','userId'].sort());
 assert.equal(compareSnapshot({open:5},null),null);
 assert.deepEqual(compareSnapshot({open:5,overdue:1},{open:3}),{open:2});
});
test('coverage: riesgos y nivel',()=>{
 const today='2026-11-10';
 const role={criticality:'high',holder_id:A,backup_ids:[B],substitution_plan:'Plan suficiente de sustitución',knowledge_article_ids:['k']};
 assert.deepEqual(coverageRisks(role,{today}),[]);
 const abs=[{user_id:A,starts_on:today,ends_on:today},{user_id:B,starts_on:'2026-11-01',ends_on:'2026-11-20'}];
 assert.deepEqual(coverageRisks(role,{absences:abs,today}),['all_absent']);
 const bare=coverageRisks({criticality:'high',holder_id:A,backup_ids:[]},{today});
 assert.deepEqual(bare,['no_backup','no_plan','no_knowledge']);
 assert.equal(riskLevel(riskScore({criticality:'high'},bare)),'high');
 assert.equal(riskLevel(0),'none');
});
test('onboarding y knowledge',()=>{
 const p=onboardingProgress([{phase:'day1',done_at:'x'},{phase:'d30',done_at:null},{phase:'d90',done_at:'y'}]);
 assert.equal(p.percent,67);assert.equal(p.ready,false);assert.deepEqual(p.phases.d60,{done:0,total:0});
 assert.equal(onboardingProgress([]).ready,false);
 assert.equal(articleFreshness({status:'published',review_due_at:'2026-01-01'},'2026-11-10'),'stale');
 assert.equal(articleFreshness({status:'draft'}),'draft');
 assert.deepEqual(searchTerms("RFC' & | proveedor:* x"),['rfc','proveedor']);
});
test('parsers de plantillas validan dependencias e índices',()=>{
 const s=parseWorkflowSteps('Paso A | normal | 0\nPaso B | high | 2 | sí | 1\nPaso C | low | 3 | | 1,2');
 assert.deepEqual(s[1],{title:'Paso B',priority:'high',offset_days:2,requires_approval:true,depends_on:[0]});
 assert.deepEqual(s[2].depends_on,[0,1]);
 assert.throws(()=>parseWorkflowSteps('Paso A | normal | 0 | | 1'),/INVALID_DEPENDENCY/);
 assert.throws(()=>parseWorkflowSteps('Paso A | urgent'),/INVALID_PRIORITY/);
 assert.throws(()=>parseWorkflowSteps(''),/INVALID_STEPS/);
 assert.deepEqual(parseOnboardingTasks('Contrato | day1 | hr | document | sí')[0],{title:'Contrato',phase:'day1',area:'hr',kind:'document',requires_evidence:true});
 assert.throws(()=>parseOnboardingTasks('X | d45'),/INVALID_TASKS/);
});
test('CSV neutraliza inyección de fórmulas',()=>{
 const csv=toCsv(['a','b'],[{a:'=HYPERLINK("x")',b:'ok, "q"'}]);
 assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));assert.ok(csv.includes('"ok, ""q"""'));
 assert.equal(hoursBetween('2026-11-10T00:00:00Z','2026-11-10T12:30:00Z'),12.5);assert.equal(hoursBetween(null,'x'),null);
});
test('contrato V1: contexto, capacidades y eventos',()=>{
 assert.throws(()=>buildBusinessContext({organizationId:'o',actorId:'u',role:'superuser',correlationId:'c'}),/INVALID_CONTEXT/);
 const ctx=buildBusinessContext({organizationId:'o',actorId:'u',role:'learner',correlationId:'c'});
 assert.ok(Object.isFrozen(ctx));assert.equal(can(ctx,'task.approve'),false);assert.equal(can(ctx,'ops.read'),true);
 assert.ok(capabilitiesFor('manager').includes('pulse.read'));assert.ok(!capabilitiesFor('manager').includes('events.read'));
 assert.ok(capabilitiesFor('owner').includes('events.read'));
 const e=toContractEvent({id:'1',schema_version:1,event_type:'handoff.completed',organization_id:'o',resource_type:'handoff',resource_id:'h',occurred_at:'2026-11-10T00:00:00Z',payload:null});
 assert.deepEqual(validateContractEvent(e),[]);assert.equal(e.schemaVersion,1);
 assert.throws(()=>toContractEvent({schema_version:2,event_type:'handoff.completed'}),/INVALID_EVENT/);
 assert.ok(validateContractEvent({...e,eventType:'bi.metric'}).includes('EVENT_TYPE'));
 assert.equal(EVENT_TYPES.length,5);
});
test('puerto de métricas opcional: sin proveedor no hay cifras',async()=>{
 const ctx=buildBusinessContext({organizationId:'o',actorId:'u',role:'owner',correlationId:'c'});
 assert.deepEqual(await createMetricsPort(null).read(ctx,'x'),{available:false,metric:'x',reason:'NO_PROVIDER'});
 assert.equal((await createMetricsPort(async()=>{throw Error('down');}).read(ctx,'x')).reason,'PROVIDER_ERROR');
 assert.equal((await createMetricsPort(async()=>({value:4})).read(ctx,'x')).value,4);
});
test('adaptador de conocimiento: sólo publicado, visible y de la organización',async()=>{
 const ctx=buildBusinessContext({organizationId:'o',actorId:'u',role:'learner',correlationId:'c'});
 const rows=[{id:'1',organization_id:'o',status:'published',visibility:'organization',title:'Alta de proveedor',kind:'procedure',body:'x'.repeat(400),current_version:2,review_due_at:'2020-01-01'},
  {id:'2',organization_id:'o2',status:'published',visibility:'organization',title:'Alta de proveedor ajeno',body:'alta proveedor'},{id:'3',organization_id:'o',status:'draft',visibility:'organization',title:'Alta de proveedor borrador',body:'alta proveedor'},{id:'4',organization_id:'o',status:'published',visibility:'leads',title:'Alta de proveedor líderes',body:'alta proveedor'}];
 const r=await createKnowledgeAdapter(async()=>rows).query(ctx,'alta proveedor');
 assert.deepEqual(r.results.map(x=>x.id),['1']);assert.equal(r.results[0].excerpt.length,400);assert.equal(r.results[0].stale,true);
 assert.deepEqual((await createKnowledgeAdapter(async()=>rows).query(ctx,'!!')).results,[]);
 await assert.rejects(createKnowledgeAdapter(async()=>rows).query(null,'x'),/CONTEXT_REQUIRED/);
});
