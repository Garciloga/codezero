#!/usr/bin/env node
/**
 * QA-only synthetic account + deterministic PRISMA decision journeys.
 *
 * Dry run (no secrets / no writes):
 *   node --experimental-strip-types scripts/seed-prisma-cs-am-showcase.mjs
 *
 * Explicit provisioning (never use production credentials):
 *   GARCILOGA_QA_SUPABASE_URL=https://lfbviwinvgcydgcpfezp.supabase.co \
 *   GARCILOGA_QA_SERVICE_ROLE_KEY=... GARCILOGA_QA_DEMO_PASSWORD=... \
 *   node --experimental-strip-types scripts/seed-prisma-cs-am-showcase.mjs --apply
 *
 * No Stripe subscriptions, payable certificates, actual reviews, real employment
 * judgments, or other tenants are created. Every write is restricted to QA.
 */
import {createHash} from 'node:crypto';
import {CHAPTER_RELEASES,runtimeChapter} from '../lib/detroid/chapter-runtime.ts';
import {choiceEligible,replay} from '../lib/detroid/engine.ts';

export const QA_PROJECT='lfbviwinvgcydgcpfezp';
export const DEMO_EMAIL='mariana.vega.prisma@demo.garciloga.test';
export const DEMO_NAME='Mariana Vega · DEMO QA';
export const DEMO_MARKER='prisma_cs_am_showcase_v1';
export const COMPLETED=19;
const COMPANY='Cuenta simulada Aurora';
const APPLY=process.argv.includes('--apply');
if(process.argv.some(arg=>arg.startsWith('--')&&arg!=='--apply'))throw Error('UNKNOWN_FLAG');

function choiceIndex(chapter,step,count,variant){
 const raw=createHash('sha256').update('garciloga-demo-v1:'+chapter+':'+step+':'+variant).digest();
 return raw.readUInt32BE(0)%count;
}
function buildCommands(release,variant='baseline'){
 const scenario=runtimeChapter(release.scenarioId,release.version);
 if(!scenario)throw Error('SCENARIO_MISSING_'+release.chapter);
 let commands=[];
 const firstBad=['promise','expand','recover'];
 const firstBetter=['investigate','ask','scope','check','recover'];
 for(let step=0;step<scenario.nodes.length;step++){
  const state=replay(scenario,commands);
  if(state.finished)break;
  const node=scenario.nodes.find(n=>n.id===state.node);
  if(!node)throw Error('NODE_MISSING');
  const eligible=node.choices.filter(c=>choiceEligible(c,state.metrics));
  if(!eligible.length)throw Error('NO_ELIGIBLE_CHOICES_'+release.chapter);
  const forced=release.chapter===1?(variant==='recovery'?firstBetter[step]:firstBad[step]):null;
  let choice=eligible.find(c=>c.id===forced);
  if(!choice)choice=eligible[choiceIndex(release.chapter,step,eligible.length,variant)];
  const cmd={
   requestId:'qa_demo_'+String(release.chapter).padStart(2,'0')+'_'+variant+'_'+step,
   node:state.node,choice:choice.id,
   reason:'Caso simulado: elegí "'+choice.label+'"; contrasté el objetivo del cliente, el riesgo, las alternativas y la evidencia disponible.',
   confidence:Math.min(96,54+release.chapter+choiceIndex(release.chapter,step,26,'confidence')),
   assistance:release.chapter<=5&&step===0?'guided':'independent'
  };
  commands.push(cmd);
 }
 if(!replay(scenario,commands).finished)throw Error('JOURNEY_NOT_FINISHED_'+release.chapter);
 return {scenario,commands,state:replay(scenario,commands)};
}
export function buildDemo(){
 const chapters=CHAPTER_RELEASES.filter(x=>x.status==='released');
 if(chapters.length!==24)throw Error('RELEASE_MANIFEST_CHANGED_REVIEW_DEMO');
 const finished=chapters.slice(0,COMPLETED).map(r=>({...r,...buildCommands(r)}));
 const recovery={...chapters[0],...buildCommands(chapters[0],'recovery'),variant:'recovery'};
 // Chapter 20 is a genuine in-progress attempt; completion stays 19/24.
 const current=chapters[COMPLETED],s=runtimeChapter(current.scenarioId,current.version);
 if(!s)throw Error('CURRENT_CHAPTER_MISSING');
 const starting=replay(s,[]);
 const selected=s.nodes.find(n=>n.id===starting.node).choices.find(c=>choiceEligible(c,starting.metrics));
 if(!selected)throw Error('CURRENT_CHAPTER_NOT_PLAYABLE');
 const ongoing={...current,commands:[{
  requestId:'qa_demo_20_current_0',node:starting.node,choice:selected.id,
  reason:'Caso simulado en curso: comienzo investigando las señales, sin afirmar que ya completé este capítulo.',
  confidence:70,assistance:'independent'
 }]};
 if(replay(s,ongoing.commands).finished)throw Error('EXPECTED_UNFINISHED_CHAPTER');
 const initial=finished[0].state, improved=recovery.state;
 const report={
  synthetic:true,environment:'QA',user:DEMO_NAME,email:DEMO_EMAIL,
  job:'customer_support',careerExploration:'account_manager',
  chapters:{completed:COMPLETED,total:chapters.length,progressPercent:Math.round(COMPLETED/chapters.length*1000)/10,active:20,qaUnlockedAll:true},
  journeys:{finished:finished.length+1,inProgress:1},
  initialCase:{decisions:finished[0].commands.map(c=>c.choice),metrics:initial.metrics,
   delayedEffects:initial.events.flatMap(e=>e.triggered)},
  recoveryCase:{decisions:recovery.commands.map(c=>c.choice),metrics:improved.metrics},
  caveats:['Las métricas son del escenario, no del desempeño laboral.',
   'La exploración de Account Manager no representa promoción.',
   'No existen certificaciones verificadas ni revisiones humanas simuladas como reales.',
   'Los meses de evolución requerirán observaciones históricas separadas; no se falsifican fechas de registro.']
 };
 return {finished,recovery,ongoing,report};
}
async function requireOk(promise,where){
 const {data,error}=await promise;
 if(error)throw Error(where+': '+error.message);
 return data;
}
async function provision(admin,pass){
 const listing=await requireOk(admin.auth.admin.listUsers({page:1,perPage:1000}),'LIST_USERS');
 if(listing.nextPage)throw Error('QA_USER_LIST_PAGINATION_REVIEW_REQUIRED');
 let person=listing.users.find(x=>x.email?.toLowerCase()===DEMO_EMAIL);
 if(person){
  if(person.app_metadata?.garciloga_demo!==DEMO_MARKER)throw Error('EMAIL_EXISTS_NOT_OWNED_BY_DEMO');
 }else{
  const created=await requireOk(admin.auth.admin.createUser({
   email:DEMO_EMAIL,password:pass,email_confirm:true,
   user_metadata:{full_name:DEMO_NAME,qa_demo:true}
  }),'CREATE_DEMO_USER');
  person=created.user;
  if(!person)throw Error('CREATE_USER_EMPTY');
  await requireOk(admin.auth.admin.updateUserById(person.id,{
   app_metadata:{...person.app_metadata,garciloga_demo:DEMO_MARKER,environment:'qa'}
  }),'MARK_DEMO_ACCOUNT');
 }
 const id=person.id;
 await requireOk(admin.from('profiles').upsert({
  id,email:DEMO_EMAIL,full_name:DEMO_NAME,plan_name:'pro',
  learning_position_key:'customer_support',status:'active'
 },{onConflict:'id'}),'UPSERT_DEMO_PROFILE');
 const orgs=await requireOk(admin.from('organizations').select('id').eq('name','Garciloga · Laboratorio ficticio PRISMA'), 'FIND_DEMO_ORG');
 if(orgs.length>1)throw Error('DUPLICATE_DEMO_ORGS');
 const org=orgs[0]||await requireOk(admin.from('organizations').insert({
  name:'Garciloga · Laboratorio ficticio PRISMA',active:true
 }).select('id').single(),'CREATE_DEMO_ORG');
 await requireOk(admin.from('organization_memberships').upsert({
  organization_id:org.id,user_id:id,display_name:DEMO_NAME,role:'learner',active:true,
  learning_position_key:'customer_support',job_title:'Customer Support',
  career_target_title:'Account Manager'
 },{onConflict:'organization_id,user_id'}),'UPSERT_MEMBERSHIP');
 await requireOk(admin.from('suite_career_targets').upsert({
  organization_id:org.id,user_id:id,target_position_key:'account_manager',
  motivation:'DEMO QA: explorar transición hacia gestión de cuentas; sin decisión laboral real.'
 },{onConflict:'organization_id,user_id'}),'UPSERT_CAREER_TARGET');
 return {id,orgId:org.id};
}
async function persistJourney(admin,userId,release,variant='baseline'){
 const id='qa_demo_cs_am_ch'+String(release.chapter).padStart(2,'0')+(variant==='recovery'?'_recovery':'_initial');
 const base={
  id,ownerId:userId,organizationId:null,scenarioId:release.scenarioId,scenarioVersion:release.version,
  company:COMPANY,revision:0,commands:[]
 };
 async function rpc(action,expected=null,attempt=null){
  const result=await requireOk(admin.rpc('detroid_attempt_store',{
   p_actor:userId,p_action:action,p_id:id,p_expected:expected,p_attempt:attempt
  }),'DETROID_'+action+'_'+id);
  if(!result||typeof result.applied!=='boolean')throw Error('INVALID_RPC_RESPONSE_'+id);
  return result;
 }
 let current=(await rpc('read')).attempt;
 if(!current){
  const insertion=await rpc('insert',null,base);
  if(!insertion.applied)throw Error('INSERT_NOT_APPLIED_'+id);
  current=insertion.attempt;
 }
 if(current.ownerId!==userId||current.scenarioId!==release.scenarioId||
    current.scenarioVersion!==release.version||current.organizationId!==null)throw Error('DEMO_OWNERSHIP_DRIFT');
 if(current.commands.length>release.commands.length)throw Error('DEMO_LONGER_THAN_FIXTURE');
 for(let i=0;i<current.commands.length;i++){
  if(['requestId','node','choice','reason','confidence','assistance'].some(k=>current.commands[i][k]!==release.commands[i][k]))throw Error('DEMO_HISTORY_DRIFT_'+id);
 }
 for(let i=current.commands.length;i<release.commands.length;i++){
  const command=release.commands[i];
  const next={...base,revision:current.revision+1,commands:[...current.commands,command]};
  const update=await rpc('compare_and_swap',current.revision,next);
  if(!update.applied)throw Error('CAS_CONFLICT_'+id);
  current=update.attempt;
 }
 if(current.commands.length!==release.commands.length)throw Error('DEMO_WRITE_INCOMPLETE');
 return {id,revision:current.revision,events:current.commands.length};
}
async function main(){
 const demo=buildDemo();
 if(!APPLY){console.log(JSON.stringify({status:'DRY_RUN_NO_WRITES',...demo.report},null,2));return;}
 if(process.env.GARCILOGA_QA_SUPABASE_URL!=='https://'+QA_PROJECT+'.supabase.co')throw Error('QA_PROJECT_REF_MISMATCH');
 if(process.env.VERCEL_ENV==='production'||process.env.NODE_ENV==='production'&&process.env.GARCILOGA_ALLOW_QA_PROVISION!=='1')
  throw Error('PRODUCTION_RUNTIME_DENIED');
 const key=process.env.GARCILOGA_QA_SERVICE_ROLE_KEY;
 const password=process.env.GARCILOGA_QA_DEMO_PASSWORD;
 if(!key||!password||password.length<16)throw Error('QA_SERVICE_KEY_AND_16_CHAR_PASSWORD_REQUIRED');
 const {createClient}=await import('@supabase/supabase-js');
 const admin=createClient(process.env.GARCILOGA_QA_SUPABASE_URL,key,{
  auth:{autoRefreshToken:false,persistSession:false}
 });
 const {id,orgId}=await provision(admin,password);
 const writes=[];
 for(const chapter of demo.finished)writes.push(await persistJourney(admin,id,chapter));
 writes.push(await persistJourney(admin,id,demo.recovery,'recovery'));
 writes.push(await persistJourney(admin,id,demo.ongoing,'current'));
 const stored=await requireOk(admin.from('profiles').select('id,plan_name,learning_position_key').eq('id',id).single(),'VERIFY_PROFILE');
 if(stored.plan_name!=='pro'||stored.learning_position_key!=='customer_support')throw Error('VERIFY_PROFILE_FAILED');
 console.log(JSON.stringify({status:'SEEDED_IN_QA',userId:id,organizationId:orgId,
  email:DEMO_EMAIL,journeys:writes,report:demo.report,
  password:'Only the operator-supplied environment variable; never printed.'},null,2));
}
main().catch(e=>{console.error('QA_DEMO_FAILED:',e.message);process.exitCode=1;});
