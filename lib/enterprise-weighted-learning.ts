import {ACTIVITY_WEIGHTS,COMPETENCIES} from './competency-matrix.ts';
import type {ReviewedLearningEvidence,TimelineMember} from './enterprise-evidence-timeline.ts';

/**
 * Versioned, READ-ONLY educational weighting.
 * NOT an employment score, suitability prediction, certification, or causal effect.
 * All inputs must originate in the signed-in session's RLS-scoped organization
 * projection. No demographic or subjective personal features are used.
 *
 * Canonical activity coefficients: exercise 1, deliverable 3, project 5,
 * capstone 8. Competency importance is mapped explicitly from the latest
 * configured job profile (low=1, medium=2, high=3). This mapping must be
 * reviewed with product owners before being represented as a validated rubric.
 */
export const LEARNING_WEIGHTED_VERSION='learning-reviewed-v1';
export const PROFILE_WEIGHT_FACTORS={low:1,medium:2,high:3} as const;
export const MIN_INDEPENDENT_CASES=3, MIN_AGGREGATE_PEOPLE=5;
export const MIN_COMPETENCY_COVERAGE=0.5, MIN_MEASURED_COMPETENCIES=3;
type Kind=keyof typeof ACTIVITY_WEIGHTS;
type Competency=keyof typeof COMPETENCIES;
export type WeightedEvidence=ReviewedLearningEvidence&{
  independent_key?:string|null;
  assistance?:string|null;
};
export type WeightedMembership={user_id:string;learning_position_key:string|null};
export type WeightedProfile={
  position_key:string;version:number;
  weights:Partial<Record<Competency,'low'|'medium'|'high'>>;
  expected:Partial<Record<Competency,number>>;
};
export type WeightedMonth={
  month:string;
  score:number|null;
  coveragePercent:number|null;
  assessedPeople:number|null;
  status:'ready'|'small_group'|'missing_profiles'|'insufficient_evidence'|'insufficient_coverage';
};
export type WeightedLearning={
  status:'ready'|'unavailable';
  source:'reviewed_learning_history';
  version:typeof LEARNING_WEIGHTED_VERSION;
  asOf:string;months:string[];
  byGroup:Record<string,WeightedMonth[]>;
  method:{casesPerCompetency:number;minPeople:number;minCoveragePercent:number;
    activityWeights:Record<Kind,number>;
    profileWeights:Record<'low'|'medium'|'high',number>;
    recentWindowDays:number;recentMultiplier:number};
};
const keys=Object.keys(COMPETENCIES) as Competency[];
const labels=new Set(keys);
const round=(n:number)=>Math.round(n*10)/10;
const monthEnd=(month:string)=>{
  const [year,m]=month.split('-').map(Number);
  return Date.UTC(year,m,1)-1;
};
const dateValid=(value:unknown)=>typeof value==='string'&&Number.isFinite(Date.parse(value));
export function emptyWeightedLearning(asOf:string,months:string[]):WeightedLearning{
  return {status:'unavailable',source:'reviewed_learning_history',version:LEARNING_WEIGHTED_VERSION,
    asOf,months,byGroup:{},method:{
      casesPerCompetency:MIN_INDEPENDENT_CASES,minPeople:MIN_AGGREGATE_PEOPLE,
      minCoveragePercent:MIN_COMPETENCY_COVERAGE*100,
      activityWeights:{...ACTIVITY_WEIGHTS},profileWeights:{...PROFILE_WEIGHT_FACTORS},
      recentWindowDays:90,recentMultiplier:2,
    }};
}
type Score={score:number|null;coverage:number;skills:number;profile:boolean};
const typed=(data:unknown):data is Record<string,unknown>=>Boolean(data)&&
  typeof data==='object'&&!Array.isArray(data);
function personScore(history:readonly WeightedEvidence[],profile:WeightedProfile|null,cutoff:number):Score{
  if(!profile||!typed(profile.weights))return {score:null,coverage:0,skills:0,profile:false};
  const validWeights=keys.map(key=>({key,importance:PROFILE_WEIGHT_FACTORS[profile.weights[key] as keyof typeof PROFILE_WEIGHT_FACTORS]??0}))
    .filter(x=>x.importance>0);
  const totalImportance=validWeights.reduce((n,x)=>n+x.importance,0);
  if(!totalImportance)return {score:null,coverage:0,skills:0,profile:false};
  const rows=new Map<string,WeightedEvidence>();
  for(const r of history){
    if(!r||!dateValid(r.observed_at)||Date.parse(r.observed_at)>cutoff||
      !['manager','admin'].includes(r.review_source)||typeof r.independent_key!=='string'||!r.independent_key.trim()||
      !(r.kind in ACTIVITY_WEIGHTS)||!typed(r.competency_scores))continue;
    for(const [key,value] of Object.entries(r.competency_scores)){
      if(!labels.has(key as Competency)||!Number.isInteger(value)||Number(value)<0||Number(value)>4)continue;
      const id=key+'\0'+r.independent_key;
      const old=rows.get(id);
      if(!old||r.observed_at>old.observed_at||(r.observed_at===old.observed_at&&r.id>old.id))rows.set(id,r);
    }
  }
  const assessed:{importance:number;value:number}[]=[];
  for(const {key,importance} of validWeights){
    const valid=[...rows.entries()].filter(([id,e])=>id.startsWith(key+'\0')&&
      Array.isArray(e.critical_errors)&&e.critical_errors.length===0)
      .map(([,e])=>e);
    // A failed/pending revision never inflates or silently replaces the
    // latest human review of the same independent case.
    if(valid.filter(e=>Number((e.competency_scores as Record<string,unknown>)[key])>=1).length<MIN_INDEPENDENT_CASES)continue;
    let total=0,weight=0;
    for(const e of valid){
      const factor=ACTIVITY_WEIGHTS[e.kind as Kind]*
        (cutoff-Date.parse(e.observed_at)<=90*86400000?2:1);
      total+=Number((e.competency_scores as Record<string,unknown>)[key])*factor;
      weight+=factor;
    }
    if(weight>0)assessed.push({importance,value:100*total/(4*weight)});
  }
  const covered=assessed.reduce((n,x)=>n+x.importance,0);
  const coverage=covered/totalImportance;
  if(assessed.length<MIN_MEASURED_COMPETENCIES||coverage<MIN_COMPETENCY_COVERAGE)
    return {score:null,coverage,skills:assessed.length,profile:true};
  const score=assessed.reduce((n,x)=>n+x.value*x.importance,0)/covered;
  return {score:round(score),coverage,skills:assessed.length,profile:true};
}
export function buildWeightedLearning(input:{
  rows:readonly WeightedEvidence[];
  people:readonly TimelineMember[];
  memberships:readonly WeightedMembership[];
  profiles:readonly WeightedProfile[];
  months:string[];asOf:string;
}):WeightedLearning{
  const base=emptyWeightedLearning(input.asOf,input.months);
  const asOfMs=Date.parse(input.asOf);
  if(!Number.isFinite(asOfMs)||input.months.length!==24||
    input.months.some(m=>!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)))throw Error('WEIGHTED_INVALID_PERIOD');
  const allowed=new Map(input.people.filter(p=>typeof p.href==='string'&&p.href.includes('/person/')).map(p=>[p.id,p]));
  const memberships=new Map(input.memberships.filter(m=>allowed.has(m.user_id)&&typeof m.learning_position_key==='string')
    .map(m=>[m.user_id,m.learning_position_key!]));
  const profiles=new Map<string,WeightedProfile>();
  for(const p of input.profiles){
    if(!p||typeof p.position_key!=='string'||!Number.isInteger(p.version))continue;
    const prior=profiles.get(p.position_key);
    if(!prior||p.version>prior.version)profiles.set(p.position_key,p);
  }
  const history=new Map<string,WeightedEvidence[]>();
  const seen=new Set<string>();
  for(const e of input.rows){
    if(!e||typeof e.id!=='string'||seen.has(e.id)||!allowed.has(e.user_id)||!dateValid(e.observed_at)||
      Date.parse(e.observed_at)>asOfMs)continue;
    seen.add(e.id);
    if(!history.has(e.user_id))history.set(e.user_id,[]);
    history.get(e.user_id)!.push(e);
  }
  const byTeam=new Map<string,Set<string>>();
  byTeam.set('all',new Set(allowed.keys()));
  for(const p of allowed.values()){
    for(const id of new Set(p.teamIds)){
      if(!byTeam.has(id))byTeam.set(id,new Set());
      byTeam.get(id)!.add(p.id);
    }
  }
  const byGroup:Record<string,WeightedMonth[]>={};
  for(const [group,ids]of byTeam){
    if(ids.size<MIN_AGGREGATE_PEOPLE)continue;
    byGroup[group]=input.months.map(month=>{
      const cutoff=Math.min(asOfMs,monthEnd(month));
      const results=[...ids].map(id=>personScore(history.get(id)??[],
        profiles.get(memberships.get(id)??'')??null,cutoff));
      const profilesFound=results.filter(r=>r.profile).length;
      const scored=results.filter(r=>r.score!==null);
      if(scored.length<MIN_AGGREGATE_PEOPLE){
        return {month,score:null,coveragePercent:null,assessedPeople:null,
          status:profilesFound<MIN_AGGREGATE_PEOPLE?'missing_profiles':
          results.some(r=>r.profile&&r.skills>=MIN_MEASURED_COMPETENCIES&&r.score===null)?'insufficient_coverage':'insufficient_evidence'};
      }
      return {month,
        score:round(scored.reduce((n,r)=>n+r.score!,0)/scored.length),
        coveragePercent:round(100*scored.reduce((n,r)=>n+r.coverage,0)/scored.length),
        assessedPeople:scored.length,status:'ready'};
    });
  }
  return {...base,status:'ready',byGroup};
}
