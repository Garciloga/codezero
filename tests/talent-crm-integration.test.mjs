import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MemoryTalentStore,TalentCrm} from '../lib/talent/crm/service.ts';
import {MemoryCrmAdapter} from '../lib/talent/crm/adapters/existing-crm.ts';
import {runTalentAction} from '../lib/talent/crm/actions.ts';
import {TalentError} from '../lib/talent/crm/contract.ts';

const code=(c)=>(e)=>e instanceof TalentError&&e.code===c;
const OWNER={id:'00000000-0000-4000-8000-0000000000a1',role:'owner',accounts:[]};
const ADMIN={id:'00000000-0000-4000-8000-0000000000a3',role:'admin',accounts:[]};
const REC='00000000-0000-4000-8000-0000000000a2';
function world(){
 let t=Date.parse('2026-11-01T12:00:00Z');
 const now=()=>new Date(t);
 const store=new MemoryTalentStore(now);
 return {store,now,tick:(days)=>{t+=days*86400000;},as:(actor)=>new TalentCrm(store,actor,now)};
}
async function clientWithVacancy(w,owner,name,tier='professional'){
 const acc=await owner.createAccount({name});
 let a=await owner.setAccountStatus(acc.id,'qualified',1);
 a=await owner.setAccountStatus(acc.id,'client',a.version);
 const d=await owner.addDiagnosis(acc.id,{problem:'Rotación del 40% en almacén nocturno',impact:'Pedidos atrasados',urgency:'4'});
 const c=await owner.createContract(acc.id,{tier,starts_on:'2026-11-01',max_active:tier==='rpo'?'2':''});
 const v=await owner.createVacancyFromProblem(acc.id,{title:'Supervisor de almacén',operational_problem:'',diagnosis_id:d.id,contract_id:c.id,seniority:'Senior',skills:'Liderazgo:4:req\nWMS:3',budget_min:'25000',budget_max:'35000'});
 return {acc,d,c,v};
}
async function advance(crm,acc,v,to){let cur=v;for(const s of to)cur=await crm.transitionVacancy(acc,cur.id,cur.version,s,s==='cancelled'?'Cliente pospone':undefined);return cur;}

test('full lifecycle persists, versions and audits every change',async()=>{
 const w=world(),owner=w.as(OWNER);
 const {acc,v}=await clientWithVacancy(w,owner,'Logística Norte');
 assert.equal(v.status,'draft');assert.match(v.operational_problem,/Rotación/,'problem inherited from diagnosis');
 assert.equal(v.scorecard.reduce((a,c)=>a+c.weight,0),100);
 let cur=await advance(owner,acc.id,v,['intake_review','approved','sourcing']);
 assert.ok(cur.opened_at);
 const k=await owner.addCandidate(acc.id,cur.id,{display_name:'Candidata A'});
 w.tick(5);
 const bundle=await owner.vacancyBundle(acc.id,cur.id);
 assert.equal(bundle.sla[0].breached,true,'3-day SLA on first stage');
 let kk=await owner.moveCandidate(acc.id,k.id,k.version,{stage:'offer'});
 cur=await advance(owner,acc.id,cur,['interviewing','offer']);
 await assert.rejects(owner.transitionVacancy(acc.id,cur.id,cur.version,'filled'),code('HIRED_CANDIDATE_REQUIRED'));
 kk=await owner.moveCandidate(acc.id,k.id,kk.version,{status:'hired'});
 await owner.logWork(acc.id,cur.id,{kind:'interview',minutes:'120',cost:'800'});
 cur=await advance(owner,acc.id,cur,['filled','archived']);
 assert.ok(cur.archived_at&&cur.closed_at);
 await assert.rejects(owner.editProfile(acc.id,cur.id,cur.version,cur.profile,cur.scorecard),code('VACANCY_LOCKED'));
 await assert.rejects(w.store.update('vacancies',acc.id,cur.id,cur.version,{title:'X'},OWNER.id),code('ARCHIVED_IMMUTABLE'));
 await assert.rejects(owner.logWork(acc.id,cur.id,{kind:'admin',minutes:'5'}),code('ARCHIVED_IMMUTABLE'));
 const tl=await w.store.timeline(acc.id,cur.id);
 assert.deepEqual(tl.filter(e=>e.action==='vacancy.status').map(e=>e.data.to).reverse(),['intake_review','approved','sourcing','interviewing','offer','filled','archived']);
 assert.ok(tl.every(e=>e.actor_id===OWNER.id));
 const r=await owner.report(acc.id);
 assert.equal(r.total_cost_cents,80000);assert.equal(r.avg_days_to_fill,5);
});

test('optimistic versioning rejects stale writes',async()=>{
 const w=world(),owner=w.as(OWNER);
 const {acc,v}=await clientWithVacancy(w,owner,'Cliente V');
 await owner.updateVacancyBasics(acc.id,v.id,v.version,{title:'Supervisor nocturno'});
 await assert.rejects(owner.updateVacancyBasics(acc.id,v.id,v.version,{title:'Otro'}),code('VERSION_CONFLICT'));
});

test('capacity limits per service and RPO contract; exclusive requires contracted tier',async()=>{
 const w=world(),owner=w.as(OWNER);
 const {acc,c,v}=await clientWithVacancy(w,owner,'RPO SA','rpo');
 const mk=()=>owner.createVacancyFromProblem(acc.id,{title:'Operador',operational_problem:'Falta de turnos cubiertos',contract_id:c.id,seniority:'Junior',skills:'Montacargas:3:req',budget_max:'15000'});
 const v2=await mk(),v3=await mk();
 await advance(owner,acc.id,v,['intake_review','approved']);
 await advance(owner,acc.id,v2,['intake_review','approved']);
 const v3r=await advance(owner,acc.id,v3,['intake_review']);
 await assert.rejects(owner.transitionVacancy(acc.id,v3.id,v3r.version,'approved'),code('CAPACITY_EXCEEDED'));
 await assert.rejects(owner.endContract(acc.id,c.id,c.version),code('CONTRACT_HAS_ACTIVE_VACANCIES'));
 const ess=await owner.createAccount({name:'Pyme'});
 const ec=await owner.createContract(ess.id,{tier:'essential',starts_on:'2026-11-01'});
 await assert.rejects(owner.createContract(ess.id,{tier:'essential',starts_on:'2026-11-01'}),code('ACTIVE_CONTRACT_EXISTS'));
 await assert.rejects(owner.createVacancyFromProblem(ess.id,{title:'Analista',operational_problem:'Reportes manuales lentos',contract_id:ec.id,exclusive:'on',seniority:'Mid',skills:'SQL:3:req'}),code('EXCLUSIVE_NOT_CONTRACTED'));
 await assert.rejects(owner.createContract(ess.id,{tier:'essential',exclusive:'on',starts_on:'2026-11-01'}),code('EXCLUSIVE_NOT_ALLOWED_FOR_TIER'));
});

test('zero data between clients: recruiters see only assigned accounts; ids from another client never resolve',async()=>{
 const w=world(),owner=w.as(OWNER);
 const a=await clientWithVacancy(w,owner,'Cliente A'),b=await clientWithVacancy(w,owner,'Cliente B');
 await owner.assignRecruiter(a.acc.id,REC);
 const rec=w.as({id:REC,role:'recruiter',accounts:await w.store.memberAccounts(REC)});
 assert.deepEqual((await rec.listAccounts()).map(x=>x.name),['Cliente A']);
 assert.deepEqual((await rec.listVacancies()).map(x=>x.account_id),[a.acc.id]);
 await assert.rejects(rec.accountBundle(b.acc.id),code('FORBIDDEN'));
 await assert.rejects(rec.vacancyBundle(b.acc.id,b.v.id),code('FORBIDDEN'));
 await assert.rejects(rec.report(),code('FORBIDDEN'));
 // Mixing account A with B's vacancy id is NOT_FOUND even for the owner.
 await assert.rejects(owner.vacancyBundle(a.acc.id,b.v.id),code('NOT_FOUND'));
 await assert.rejects(owner.transitionVacancy(a.acc.id,b.v.id,1,'intake_review'),code('NOT_FOUND'));
 await assert.rejects(owner.createVacancyFromProblem(a.acc.id,{title:'Cruce',operational_problem:'Intento de cruce de cliente',contract_id:b.c.id,seniority:'Mid',skills:'X1:3:req'}),code('NOT_FOUND'));
 await assert.rejects(owner.createVacancyFromProblem(a.acc.id,{title:'Cruce',operational_problem:'Intento de cruce de cliente',diagnosis_id:b.d.id,seniority:'Mid',skills:'X1:3:req'}),code('NOT_FOUND'));
 await assert.rejects(w.store.insert('candidates',{id:crypto.randomUUID(),account_id:a.acc.id,vacancy_id:b.v.id,display_name:'X',stage:'sourced',stage_entered_at:'',status:'active',version:1,created_at:'',updated_at:'',updated_by:OWNER.id}),code('CROSS_ACCOUNT_REFERENCE'));
 const tlA=await w.store.timeline(a.acc.id);
 assert.ok(tlA.length>0&&tlA.every(e=>e.account_id===a.acc.id));
 // Recruiters cannot approve, archive or sign contracts even on their own account.
 const v=await advance(rec,a.acc.id,a.v,['intake_review']);
 await assert.rejects(rec.transitionVacancy(a.acc.id,v.id,v.version,'approved'),code('FORBIDDEN'));
 await assert.rejects(rec.createContract(a.acc.id,{tier:'executive',starts_on:'2026-11-01'}),code('FORBIDDEN'));
 await assert.rejects(w.as(ADMIN).setAccountStatus(a.acc.id,'archived',3),code('FORBIDDEN'));
});

test('safe account archive blocks open vacancies',async()=>{
 const w=world(),owner=w.as(OWNER);
 const {acc,v}=await clientWithVacancy(w,owner,'Archivable');
 let a=await w.store.get('accounts',acc.id,acc.id);
 await assert.rejects(owner.setAccountStatus(acc.id,'archived',a.version),code('OPEN_VACANCIES'));
 await assert.rejects(owner.transitionVacancy(acc.id,v.id,v.version,'cancelled'),code('REASON_REQUIRED'));
 await advance(owner,acc.id,v,['cancelled','archived']);
 a=await owner.setAccountStatus(acc.id,'archived',a.version);
 assert.equal(a.status,'archived');
 await assert.rejects(owner.createVacancyFromProblem(acc.id,{title:'Nueva',operational_problem:'Otro problema operativo',seniority:'Mid',skills:'X1:3:req'}),code('ACCOUNT_NOT_OPERABLE'));
 assert.equal((await owner.listAccounts()).length,0);
 assert.equal((await owner.listAccounts({includeArchived:true})).length,1);
});

test('form dispatcher + CRM adapter import never touch global CRM entities',async()=>{
 const w=world(),owner=w.as(OWNER);
 const ref='11111111-1111-4111-8111-111111111111';
 const adapter=new MemoryCrmAdapter([{ref,name:'Prospecto CRM',stage:'proposal',contact:'Ana'}]);
 const path=await runTalentAction(owner,adapter,{action:'import_crm',crm_ref:ref});
 const id=path.split('/').pop();
 assert.equal((await w.store.get('accounts',id,id)).crm_ref,ref);
 await assert.rejects(runTalentAction(owner,adapter,{action:'import_crm',crm_ref:ref}),code('ALREADY_IMPORTED'));
 await assert.rejects(runTalentAction(owner,adapter,{action:'nope'}),code('UNKNOWN_ACTION'));
 await assert.rejects(runTalentAction(owner,adapter,{action:'account_status',account_id:'../x',status:'qualified',version:'1'}),code('INVALID_ACCOUNT_ID'));
 const vpath=await runTalentAction(owner,adapter,{action:'create_vacancy',account_id:id,title:'Coordinador',operational_problem:'Entregas tardías en ruta sur',seniority:'Mid',skills:'Rutas:4:req',account_id_extra:'ignored'});
 const vid=vpath.split('/').pop();
 const v=await w.store.get('vacancies',id,vid);
 const scorecard=v.scorecard.map((c,i)=>`${c.competency}|${i===0?100-(v.scorecard.length-1)*5:5}|${c.description}|${c.indicators.join('; ')}`).join('\n');
 await runTalentAction(owner,adapter,{action:'edit_profile',account_id:id,vacancy_id:vid,version:String(v.version),summary:'Resumen editado por la reclutadora',mission:'Misión editada a mano',responsibilities:'Uno\nDos',outcomes_90d:'Resultado',must_have:'Rutas',nice_to_have:'',scorecard});
 const e=await w.store.get('vacancies',id,vid);
 assert.equal(e.profile.summary,'Resumen editado por la reclutadora');assert.equal(e.scorecard[0].weight,100-(v.scorecard.length-1)*5);
 const tl=await w.store.timeline(id,vid);
 assert.deepEqual(tl[0].data.fields,['profile','scorecard']);
 const src=readFileSync(new URL('../lib/talent/crm/adapters/existing-crm.ts',import.meta.url),'utf8');
 assert.doesNotMatch(src,/\.(insert|update|upsert|delete)\(/,'adapter is read-only');
 const migration=readFileSync(new URL('../supabase/migrations/20261105120000_talent_crm_vacancies.sql',import.meta.url),'utf8');
 assert.doesNotMatch(migration,/alter table public\.(crm_|organizations|profiles)/i,'no global entity changes');
});
