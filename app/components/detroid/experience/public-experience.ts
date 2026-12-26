import type {ExperienceView} from './contracts.ts';
import type {AttemptJourney} from '../../../../lib/detroid/client';
import {validCausalEffectId} from './causal-effect-id.ts';
import {publicViewKind} from './public-view-kind.ts';
import {sanitizedJourneyMetrics,validSimulatedCompanyName,validStageCounts} from './journey-input-guards.ts';

const RECORD_ID=/^[a-zA-Z0-9_-]{1,100}$/;
const own=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const id=(v:unknown):v is string=>typeof v==='string'&&RECORD_ID.test(v)&&!['__proto__','constructor','prototype'].includes(v);
const label=(v:unknown,max=4000):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const count=(v:unknown):v is number=>Number.isSafeInteger(v)&&(v as number)>=0;
/** A strictly bounded, cloned presentation from an authorized personal read.
 * The source may carry repository metadata or private optional fields.
 * Nothing outside this allowlist can be serialized to the browser. */
export function publicExperienceView(input:ExperienceView):ExperienceView{
 const state=publicViewKind(input,['loading','empty','error','denied'] as const);
 if(state!=='ready')return {kind:state};
 try{
 const ready=input as Extract<ExperienceView,{kind:'ready'}>;
 const j=ready.journey;
 if(!own(j)||!id(j.id)||!count(j.revision)||!id(j.scenario)||
    !count(j.version)||j.version<1||!validSimulatedCompanyName(j.company)||!id(j.current)||
    typeof j.finished!=='boolean'||!Array.isArray(j.nodes)||
    j.nodes.length<1||j.nodes.length>5001||!Array.isArray(j.edges)||
    j.edges.length>5000||!Array.isArray(j.choices)||j.choices.length>1000)return {kind:'denied'};
 const nodes:AttemptJourney['nodes']=[];
 const seen=new Set<string>(),sequences=new Set<number>();
 let effectCount=0;
 const effectKeys=new Set<string>();
 for(const raw of j.nodes){
  if(!own(raw)||!id(raw.id)||!label(raw.title,500)||
     !['visited','current','completed'].includes(String(raw.status))||seen.has(raw.id)||
     !(raw.decision===null||own(raw.decision)))return {kind:'denied'};
  seen.add(raw.id);
  if(raw.decision===null){
   if(raw.id!==j.current||j.nodes.length!==nodes.length+1||
      raw.status!==(j.finished?'completed':'current'))return {kind:'denied'};
   nodes.push({id:raw.id,title:raw.title,status:raw.status as 'visited'|'current'|'completed',decision:null});
   continue;
  }
  if(raw.status!=='visited')return {kind:'denied'};
  const d=raw.decision as Record<string,unknown>;
  if(!count(d.sequence)||d.sequence!==nodes.length+1||sequences.has(d.sequence)||
     !id(d.choice)||!label(d.label,500)||!label(d.reason,4000)||
     !count(d.confidence)||d.confidence>100||
     (d.assistance!=='guided'&&d.assistance!=='independent')||
     !Array.isArray(d.effects)||d.effects.length>4096)return {kind:'denied'};
  sequences.add(d.sequence);
  const before=sanitizedJourneyMetrics(d.before),after=sanitizedJourneyMetrics(d.after);
  if(!before||!after)return {kind:'denied'};
  const effects:NonNullable<AttemptJourney['nodes'][number]['decision']>['effects']=[];
  for(const e of d.effects){
   if(!own(e)||!label(e.key,100)||!count(e.causeSequence)||
      !count(e.observedSequence)||e.causeSequence<1||e.observedSequence<1||
      e.observedSequence!==d.sequence||e.causeSequence>e.observedSequence||
      !sequences.has(e.causeSequence))return {kind:'denied'};
   if(!validCausalEffectId(e.key,e.causeSequence,effectKeys))return {kind:'denied'};
   effectKeys.add(e.key);
   const delta=sanitizedJourneyMetrics(e.delta);
   if(!delta)return {kind:'denied'};
   if(++effectCount>4096)return {kind:'denied'};
   effects.push({key:e.key,causeSequence:e.causeSequence,observedSequence:e.observedSequence,delta});
  }
  nodes.push({id:raw.id,title:raw.title,status:raw.status as 'visited'|'current'|'completed',
   decision:{sequence:d.sequence,choice:d.choice,label:d.label,reason:d.reason,
    confidence:d.confidence,assistance:d.assistance,before,after,effects}});
 }
 if(j.nodes.length!==sequences.size+1||nodes.at(-1)?.id!==j.current||
    nodes.at(-1)?.decision!==null||j.edges.length!==sequences.size)return {kind:'denied'};
 const edges:AttemptJourney['edges']=[];
 for(const e of j.edges){
  const expected=nodes[edges.length],next=nodes[edges.length+1];
  if(!own(e)||!id(e.from)||!id(e.to)||!seen.has(e.from)||!seen.has(e.to)||
     !count(e.sequence)||e.sequence<1||!sequences.has(e.sequence)||
     e.sequence!==edges.length+1||e.from!==expected?.id||e.to!==next?.id)return {kind:'denied'};
  edges.push({from:e.from,to:e.to,sequence:e.sequence});
 }
 const choices:AttemptJourney['choices']=[];
 const choiceIds=new Set<string>();
 for(const c of j.choices){
  if(!own(c)||!id(c.id)||choiceIds.has(c.id)||!label(c.label,500))return {kind:'denied'};
  choiceIds.add(c.id);choices.push({id:c.id,label:c.label});
 }
 if(j.finished&&choices.length)return {kind:'denied'};
 const journey:AttemptJourney={id:j.id,revision:j.revision,company:j.company,
  scenario:j.scenario,version:j.version,finished:j.finished,current:j.current,nodes,edges,choices};
 const out:Extract<ExperienceView,{kind:'ready'}>={kind:'ready',journey};
 if(ready.stage!==undefined&&ready.stage!==null){
  const s=ready.stage;
  if(s.source!=='authorized_campaign'||!label(s.title,160)||
   !(s.completedSteps===null||count(s.completedSteps))||
   !(s.totalSteps===null||count(s.totalSteps))||
   !validStageCounts(s.completedSteps,s.totalSteps))return {kind:'denied'};
  out.stage={source:'authorized_campaign',title:s.title,completedSteps:s.completedSteps,totalSteps:s.totalSteps};
 }
 if(ready.delivery!==undefined&&ready.delivery!==null){
  const d=ready.delivery;
  if(d.kind==='unknown')out.delivery={kind:'unknown'};
  else if(d.source==='authorized_submission'&&['not_submitted','pending_review','reviewed'].includes(d.kind))
   out.delivery={kind:d.kind,source:'authorized_submission'};
  else return {kind:'denied'};
 }
 if(ready.nextPractice!==undefined&&ready.nextPractice!==null){
  const p=ready.nextPractice;
  if(p.source!=='authorized_debrief'||!label(p.title,500)||
     !label(p.objective,1000)||!label(p.criterion,1000))return {kind:'denied'};
  out.nextPractice={source:'authorized_debrief',title:p.title,objective:p.objective,criterion:p.criterion};
 }
 if(ready.goals!==undefined&&ready.goals!==null){
  if(!Array.isArray(ready.goals)||ready.goals.length>100)return {kind:'denied'};
  const ids=new Set<string>();
  const publicGoals:NonNullable<Extract<ExperienceView,{kind:'ready'}>['goals']>[number][]=[];
  for(const g of ready.goals){
   if(!own(g)||g.source!=='authorized_plan'||!id(g.id)||ids.has(g.id)||
      !label(g.title,500)||!['unknown','pending','in_progress','completed'].includes(String(g.status)))
     return {kind:'denied'};
   ids.add(g.id);
   publicGoals.push({id:g.id,title:g.title,status:g.status as 'unknown'|'pending'|'in_progress'|'completed',source:'authorized_plan'});
  }
  out.goals=publicGoals;
 }
 return out;
 }catch{return {kind:'denied'};}
}
