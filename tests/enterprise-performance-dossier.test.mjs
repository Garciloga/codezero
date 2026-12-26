import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {keyResultProgress,projectPerformanceDossier} from '../lib/enterprise-performance-dossier.ts';
const org='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000004',person='00000000-0000-4000-8000-000000000002';
const cycle={id:'cycle1',organization_id:org,name:'Cierre anual',state:'open',ends_on:'2027-01-01'};
const plan={id:'plan1',organization_id:org,subject_id:person,objective:'Colaboración responsable',state:'active',created_at:'2026-11-04',due_on:'2027-01-01'};
const build=x=>projectPerformanceDossier({org,subjectId:person,cycles:[cycle],reviews:[],plans:[],results:[],gaps:[],gapsIncomplete:false,...x});
test('KR progress is measured from stored numbers; supports ascending, descending and equal targets',()=>{
 const kr=(start_value,current_value,target_value)=>({id:'kr',organization_id:org,plan_id:'plan1',description:'Medición',start_value,current_value,target_value,unit:'%'});
 assert.equal(keyResultProgress(kr(0,30,60)),50);
 assert.equal(keyResultProgress(kr(100,50,0)),50);
 assert.equal(keyResultProgress(kr(100,100,100)),100);
 assert.equal(keyResultProgress(kr(100,0,100)),0);
 assert.equal(keyResultProgress(kr(0,'oops',10)),null);
});
test('tenant and subject isolation on cycles, plans, key results and reviewer status',()=>{
 const data=build({cycles:[{...cycle,organization_id:other},cycle],
 reviews:[{id:'r1',organization_id:other,cycle_id:'cycle1',subject_id:person,kind:'manager',state:'submitted'},
 {id:'r2',organization_id:org,cycle_id:'cycle1',subject_id:other,kind:'self',state:'submitted'},
 {id:'r3',organization_id:org,cycle_id:'cycle1',subject_id:person,kind:'self',state:'draft'},
 {id:'r4',organization_id:org,cycle_id:'cycle1',subject_id:person,kind:'peer',state:'submitted'},
 {id:'r5',organization_id:org,cycle_id:'cycle1',subject_id:person,kind:'manager',state:'submitted'}],
 plans:[{...plan,organization_id:other},{...plan,id:'p2',subject_id:other},plan],
 results:[{id:'kr1',organization_id:org,plan_id:'plan1',description:'Objetivo',start_value:0,current_value:3,target_value:3,unit:'%'},
 {id:'kr2',organization_id:other,plan_id:'plan1',description:'Cruce',start_value:0,current_value:5,target_value:5,unit:'%'}]});
 assert.equal(data.cycle?.id,'cycle1');assert.equal(data.review?.selfSubmitted,false);
 assert.equal(data.review?.managerSubmitted,true);assert.equal(data.plans?.length,1);
 assert.equal(data.plans?.[0].results,1);assert.equal(data.plans?.[0].progress,100);
});
test('scoped errors do not turn absent sources into zeros or inferred work ratings',()=>{
 const x=build({reviews:null,plans:null,results:null,gaps:null});
 assert.equal(x.review,null);assert.equal(x.plans,null);assert.equal(x.gaps,null);
 const y=build({plans:[plan],results:null,gaps:[{competency_key:'planning',required_level:4,current_level:null,gap:null,peer_count:1,peer_score:null}]});
 assert.equal(y.plans?.[0].progress,null);assert.equal(y.gaps?.[0].current,null);
});
test('production reader uses actor JWT RLS and only aggregate 360, with feature flag before queries',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const server=read('lib/enterprise-performance-dossier-server.ts');
 const person=read('app/teams/[organizationId]/person/[userId]/page.tsx');
 const ui=read('app/components/enterprise/enterprise-performance-dossier.tsx');
 const hub=read('app/teams/[organizationId]/suite-360/page.tsx');
 assert.ok(server.indexOf("process.env.GARCILOGA_PERFORMANCE_REVIEWS!=='1'")<server.indexOf("db.from('perf_review_cycles')"));
 for(const db of ['perf_review_cycles','perf_development_plans','perf_reviews','perf_plan_key_results'])assert.ok(server.includes("db.from('"+db+"')"),db);
 assert.match(server,/\.eq\('organization_id',org\)/);
 assert.match(server,/\.eq\('subject_id',subjectId\)/);
 assert.match(server,/\.in\('kind',\['self','manager'\]\)/);
 assert.match(server,/db\.rpc\('perf_skills_gap'/);
 assert.doesNotMatch(server,/createAdminSupabase|service_role|\.from\('perf_review_scores'\)|overall_comment|reviewer_id|\.in\('kind',\['peer'/);
 assert.ok(person.indexOf("if(!permitted)redirect('/dashboard')")<person.indexOf('loadEnterprisePerformanceDossier('));
 assert.match(ui,/Los comentarios y calificaciones individuales/);
 assert.match(hub,/performance:process\.env\.GARCILOGA_PERFORMANCE_REVIEWS==='1'/);
});
