import type {WeightedLearning} from './enterprise-weighted-learning.ts';

/**
 * 24-month educational evidence timeline for authorized enterprise managers.
 * Input rows MUST be fetched through the viewer's RLS-protected session and
 * restricted to the already-authorized, personally navigable member IDs.
 * Outputs are aggregate-only: no employee identities or attempt records.
 *
 * NOT a causal engine, workplace performance score or PRISMA decision history.
 */
export type ReviewedLearningEvidence = {
  id:string;
  user_id:string;
  observed_at:string;
  review_source:string;
  critical_errors:unknown;
  competency_scores:unknown;
  kind:string;
  independent_key?:string|null;
  assistance?:string|null;
};
export type TimelineMember = {id:string; teamIds:string[]; href:string|null};
export type EvidenceMonth = {
  month:string;
  reviews:number;
  participants:number;
  competencies:number;
  types: {exercise:number;deliverable:number;project:number;capstone:number};
};
export type EvidenceTimeline = {
  status:'ready'|'unavailable';
  source:'learning_evidence_history';
  asOf:string;
  months:string[];
  buckets:Record<string,EvidenceMonth[]>;
  weighted?:WeightedLearning;
};
const KIND = ['exercise','deliverable','project','capstone'] as const;
const SKILLS=new Set([
  'communication','diagnosis','data','prioritization','documentation',
  'deescalation','negotiation','planning','technical','collaboration',
]);
const monthKey=(d:Date)=>d.toISOString().slice(0,7);
export function timelineMonths(currentMonth:string,span=24){
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(currentMonth)||!Number.isInteger(span)||span<1||span>24)throw Error('INVALID_TIMELINE_RANGE');
  const [y,m]=currentMonth.split('-').map(Number);
  return Array.from({length:span},(_,i)=>monthKey(new Date(Date.UTC(y,m-1-span+1+i,1))));
}
export function unavailableEvidenceTimeline(currentMonth:string,asOf:string):EvidenceTimeline{
  return {status:'unavailable',source:'learning_evidence_history',asOf,months:timelineMonths(currentMonth),buckets:{}};
}
export function buildEvidenceTimeline(
  rows:readonly ReviewedLearningEvidence[],
  authorized:readonly TimelineMember[],
  currentMonth:string,
  asOf:string,
):EvidenceTimeline{
  const months=timelineMonths(currentMonth),allowed=new Map(authorized.filter(p=>p.href).map(p=>[p.id,p]));
  const monthSet=new Set(months);
  const memberCount=new Map<string,number>();
  for(const person of allowed.values())for(const id of new Set(person.teamIds))memberCount.set(id,(memberCount.get(id)??0)+1);
  // Below-five cohorts can disclose an individual's activity in an aggregate.
  const keys=[
    ...(allowed.size>=5?['all']:[]),
    ...[...memberCount].filter(([,count])=>count>=5).map(([id])=>id),
  ];
  type Mutable={reviews:number; people:Set<string>;skills:Set<string>;types:EvidenceMonth['types']};
  const groups=new Map<string,Map<string,Mutable>>();
  for(const key of keys)groups.set(key,new Map(months.map(month=>[month,{
    reviews:0,people:new Set<string>(),skills:new Set<string>(),
    types:{exercise:0,deliverable:0,project:0,capstone:0},
  }])));
  const seen=new Set<string>(),asOfMs=Date.parse(asOf);
  if(!Number.isFinite(asOfMs))throw Error('INVALID_AS_OF');
  for(const r of rows){
    if(!r||typeof r.id!=='string'||seen.has(r.id))continue;
    seen.add(r.id);
    const p=allowed.get(r.user_id);
    if(!p||!['manager','admin'].includes(r.review_source)||!Array.isArray(r.critical_errors)||r.critical_errors.length!==0)continue;
    if(!KIND.includes(r.kind as typeof KIND[number]))continue;
    const time=Date.parse(r.observed_at);
    if(!Number.isFinite(time)||time>asOfMs)continue;
    if(typeof r.observed_at!=='string')continue;
    const month=r.observed_at.slice(0,7);
    if(!monthSet.has(month))continue;
    const scores=r.competency_scores;
    if(!scores||typeof scores!=='object'||Array.isArray(scores))continue;
    const validated=Object.entries(scores).filter(([k,v])=>SKILLS.has(k)&&Number.isInteger(v)&&Number(v)>=0&&Number(v)<=4).map(([k])=>k);
    if(!validated.length)continue;
    for(const key of ['all',...p.teamIds]){
      const m=groups.get(key)?.get(month);
      if(!m)continue;
      m.reviews++;m.people.add(r.user_id);
      for(const skill of validated)m.skills.add(skill);
      m.types[r.kind as keyof EvidenceMonth['types']]++;
    }
  }
  const buckets:Record<string,EvidenceMonth[]>={};
  for(const [key,series]of groups)buckets[key]=months.map(month=>{
    const m=series.get(month)!;
    return {month,reviews:m.reviews,participants:m.people.size,competencies:m.skills.size,types:{...m.types}};
  });
  return {status:'ready',source:'learning_evidence_history',asOf,months,buckets};
}
