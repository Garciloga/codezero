import test from 'node:test';
import assert from 'node:assert/strict';
import {
 architectVacancy,assertVacancyTransition,can,canTransitionVacancy,candidateSla,contractCapacity,filterAccounts,filterVacancies,
 moneyCents,normalizeWeights,parsePipeline,parseScorecard,parseSkills,validateContract,validateScorecard,vacancyReport,
} from '../lib/talent/crm/domain.ts';
import {VACANCY_STATUSES,VACANCY_TRANSITIONS,TalentError} from '../lib/talent/crm/contract.ts';

const code=(c)=>(e)=>e instanceof TalentError&&e.code===c;
const A='a0000000-0000-4000-8000-000000000001',B='b0000000-0000-4000-8000-000000000002';
const base={account_id:A,version:1,created_at:'2026-10-01T00:00:00Z',updated_at:'2026-10-01T00:00:00Z',updated_by:'x'};
const requirements={skills:parseSkills('SQL:4:req\nPower BI:3\nNegociación:2'),responsibilities:[],outcomes:[]};
const draft=()=>({...base,id:'v1',diagnosis_id:null,contract_id:'c1',title:'Analista',operational_problem:'Reportes manuales tardan 3 días',seniority:'Mid',location:null,work_mode:'remote',status:'draft',exclusive:false,budget_min_cents:null,budget_max_cents:null,requirements,profile:null,scorecard:[],pipeline:parsePipeline('sourced|Identificado|3\nscreening|Filtro|4\nfinal|Final|5'),opened_at:null,closed_at:null,archived_at:null,recruiter_id:null,status_reason:null});
const contract=(tier,extra={})=>({...base,id:'c1',tier,exclusive:false,max_active_vacancies:tier==='rpo'?5:tier==='essential'?1:tier==='executive'?2:3,fee_cents:0,starts_on:'2026-10-01',ends_on:null,status:'active',...extra});
const account={...base,id:A,name:'Cliente',status:'client',industry:null,size_band:null,owner_id:'x',crm_ref:null,notes:null};

test('permissions: roles and per-client assignment',()=>{
 const owner={id:'o',role:'owner',accounts:[]},admin={id:'a',role:'admin',accounts:[]},rec={id:'r',role:'recruiter',accounts:[A]};
 assert.ok(can(owner,'vacancy.archive',B));
 assert.ok(!can(admin,'vacancy.archive',A));assert.ok(!can(admin,'contract.write',A));assert.ok(can(admin,'vacancy.approve',B));
 assert.ok(can(rec,'pipeline.write',A));assert.ok(!can(rec,'pipeline.write',B));assert.ok(!can(rec,'vacancy.approve',A));assert.ok(!can(rec,'report.read'));
});
test('vacancy state machine: archived terminal, archive only from closed states',()=>{
 assert.deepEqual(VACANCY_TRANSITIONS.archived,[]);
 for(const s of VACANCY_STATUSES)assert.equal(canTransitionVacancy(s,'archived'),['filled','cancelled'].includes(s),s);
 assert.ok(!canTransitionVacancy('draft','sourcing'));
});
test('Vacancy Architect builds an editable profile and a 100-point competency scorecard',()=>{
 const {profile,scorecard}=architectVacancy({title:'Analista BI',operational_problem:'reportes manuales tardan 3 días',seniority:'Mid',requirements,diagnosis:{impact:'Decisiones tardías',urgency:5}});
 assert.match(profile.mission,/reportes manuales/);
 assert.deepEqual(profile.must_have,['SQL (nivel 4/5)']);
 assert.equal(scorecard.reduce((a,c)=>a+c.weight,0),100);
 assert.ok(scorecard.length>=3&&scorecard.length<=10);
 assert.equal(scorecard[0].competency,'Resolución del problema operativo');
 const sql=scorecard.find(c=>c.competency==='SQL'),neg=scorecard.find(c=>c.competency==='Negociación');
 assert.ok(sql.weight>neg.weight,'required, higher-level skills weigh more');
});
test('weights normalise to exactly 100 with integer weights ≥ 1',()=>{
 const card=Array.from({length:7},(_,i)=>({competency:'c'+i,weight:0,description:'xxx',indicators:[]}));
 const out=normalizeWeights(card,[1,1,1,1,1,1,1]);
 assert.equal(out.reduce((a,c)=>a+c.weight,0),100);assert.ok(out.every(c=>c.weight>=1));
});
test('scorecard, pipeline, skills and money validation',()=>{
 assert.throws(()=>parseScorecard('Aa|50|desc\nBb|30|desc\nCc|10|desc'),code('SCORECARD_WEIGHTS_NOT_100'));
 assert.throws(()=>validateScorecard([{competency:'Aa',weight:100,description:'abc',indicators:[]}]),code('INVALID_SCORECARD_SIZE'));
 assert.equal(parseScorecard('Aa|50|desc a|i1; i2\nBb|30|desc b\nCc|20|desc c')[0].indicators.length,2);
 assert.throws(()=>parsePipeline('a|A|3\na|B|3'),code('INVALID_PIPELINE'));
 assert.throws(()=>parsePipeline('only|Una|3'),code('INVALID_PIPELINE'));
 assert.throws(()=>parseSkills('SQL:9'),code('INVALID_SKILL_LEVEL'));
 assert.throws(()=>parseSkills('SQL:3\nsql:4'),code('DUPLICATE_SKILL'));
 assert.equal(moneyCents('45000.5'),4500050);
 for(const bad of ['-1','1e5','1,000','1.234'])assert.throws(()=>moneyCents(bad));
});
test('service tiers: exclusive and capacity limits',()=>{
 assert.throws(()=>validateContract('essential',true,null),code('EXCLUSIVE_NOT_ALLOWED_FOR_TIER'));
 assert.deepEqual(validateContract('executive',false,null),{max_active_vacancies:2,exclusive:true});
 assert.throws(()=>validateContract('rpo',false,null),code('INVALID_RPO_CAPACITY'));
 assert.throws(()=>validateContract('rpo',false,51),code('INVALID_RPO_CAPACITY'));
 assert.equal(contractCapacity({tier:'rpo',max_active_vacancies:12}),12);
 assert.equal(contractCapacity({tier:'professional',max_active_vacancies:99}),3);
});
test('transition guards: approval needs profile/budget/required skill; capacity; filled needs hire; cancel needs reason',()=>{
 const v=draft();
 const ctx=(over)=>({vacancy:v,to:'approved',account,contract:contract('essential'),activeOnContract:0,candidates:[],...over});
 v.status='intake_review';
 assert.throws(()=>assertVacancyTransition(ctx()),code('PROFILE_REQUIRED'));
 Object.assign(v,architectVacancy(v));
 assert.throws(()=>assertVacancyTransition(ctx()),code('BUDGET_REQUIRED'));
 v.budget_max_cents=5000000;
 assert.throws(()=>assertVacancyTransition(ctx({activeOnContract:1})),code('CAPACITY_EXCEEDED'));
 assert.throws(()=>assertVacancyTransition(ctx({contract:null})),code('ACTIVE_CONTRACT_REQUIRED'));
 assert.throws(()=>assertVacancyTransition(ctx({contract:contract('essential',{account_id:B})})),code('ACTIVE_CONTRACT_REQUIRED'));
 assertVacancyTransition(ctx());
 v.exclusive=true;assert.throws(()=>assertVacancyTransition(ctx()),code('EXCLUSIVE_NOT_CONTRACTED'));v.exclusive=false;
 v.status='offer';
 assert.throws(()=>assertVacancyTransition(ctx({to:'filled'})),code('HIRED_CANDIDATE_REQUIRED'));
 assertVacancyTransition(ctx({to:'filled',candidates:[{vacancy_id:'v1',status:'hired'}]}));
 assert.throws(()=>assertVacancyTransition(ctx({to:'cancelled'})),code('REASON_REQUIRED'));
 assert.throws(()=>assertVacancyTransition(ctx({to:'sourcing',account:{...account,status:'paused'}})),code('INVALID_TRANSITION'));
});
test('SLA and time/cost report',()=>{
 const v={...draft(),status:'interviewing',opened_at:'2026-10-01T00:00:00Z'};
 const now=new Date('2026-10-11T00:00:00Z');
 const c={...base,id:'k1',vacancy_id:'v1',display_name:'Ana',stage:'screening',stage_entered_at:'2026-10-05T00:00:00Z',status:'active'};
 assert.deepEqual(candidateSla(v,c,now),{candidate_id:'k1',stage:'screening',days_in_stage:6,sla_days:4,breached:true});
 const r=vacancyReport(v,[c,{...c,id:'k2',status:'hired'}],[{...base,id:'w',vacancy_id:'v1',kind:'sourcing',minutes:90,cost_cents:30000,logged_on:'2026-10-02'}],now);
 assert.deepEqual([r.days_open,r.hours,r.cost_cents,r.hired,r.sla_breaches,r.cost_per_hire_cents],[10,1.5,30000,1,1,30000]);
});
test('filters by status, tier, exclusivity and text; archived hidden by default',()=>{
 const accs=[{...account,id:'1',name:'Acme',status:'lead'},{...account,id:'2',name:'Beta',status:'archived'}];
 assert.deepEqual(filterAccounts(accs,{}).map(a=>a.id),['1']);
 assert.deepEqual(filterAccounts(accs,{status:'archived'}).map(a=>a.id),['2']);
 const vs=[{...draft(),id:'x',status:'sourcing'},{...draft(),id:'y',status:'archived',contract_id:null},{...draft(),id:'z',title:'Gerente',exclusive:true,contract_id:null}];
 const cs=[contract('rpo')];
 assert.deepEqual(filterVacancies(vs,cs,{}).map(v=>v.id),['x','z']);
 assert.deepEqual(filterVacancies(vs,cs,{status:'active'}).map(v=>v.id),['x']);
 assert.deepEqual(filterVacancies(vs,cs,{status:'all'}).length,3);
 assert.deepEqual(filterVacancies(vs,cs,{tier:'rpo'}).map(v=>v.id),['x']);
 assert.deepEqual(filterVacancies(vs,cs,{exclusive:true,q:'geren'}).map(v=>v.id),['z']);
});
test('E2E fixture can never be enabled in production or on Vercel',async()=>{
 const {talentFixtureEnabled,talentEnabled}=await import('../lib/talent/crm/feature.ts');
 assert.ok(talentFixtureEnabled({TALENT_E2E_FIXTURE:'1',NODE_ENV:'development'}));
 assert.ok(!talentFixtureEnabled({TALENT_E2E_FIXTURE:'1',NODE_ENV:'production'}));
 assert.ok(!talentFixtureEnabled({TALENT_E2E_FIXTURE:'1',NODE_ENV:'development',VERCEL:'1'}));
 assert.ok(!talentEnabled({}));assert.ok(talentEnabled({GARCILOGA_TALENT_ENABLED:'1'}));
});
