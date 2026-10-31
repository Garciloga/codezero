import {COMPETENCIES,competencyProfile,type CompetencyEvidence,type JobProfile,type CompetencyKey} from './competency-matrix.ts';

export type EvolutionLocale='es'|'en'|'pt'|'fr';
export type EvolutionSkill={key:CompetencyKey;name:string;level:number;count:number;expected:number|null};
export type EvolutionMonth={
 key:string; date:string; measured:number; newEvidence:number;
 newSkills:EvolutionSkill[]; improved:EvolutionSkill[];
};
export type EvolutionReport={
 months:EvolutionMonth[];
 current:EvolutionSkill[];
 verifiedSkills:number;
 atLearningTarget:number|null;
 monthlyNewEvidence:number;
 strongestChanges:EvolutionSkill[];
 focus:EvolutionSkill[];
 firstEvidenceAt:string|null;
};

function validEvidence(e:CompetencyEvidence,now:number){
 const t=Date.parse(e.observed_at);
 return e.review_source!=='self'&&Number.isFinite(t)&&t<=now&&
  !!e.independent_key&&!!e.id&&Array.isArray(e.critical_errors)&&e.critical_errors.length===0;
}
function snapshot(evidence:CompetencyEvidence[],date:Date,profile:JobProfile|null):EvolutionSkill[]{
 const valid=evidence.filter(e=>validEvidence(e,date.getTime())&&Date.parse(e.observed_at)<=date.getTime());
 return competencyProfile(valid,profile,date).competencies.map(c=>({
  key:c.key,name:c.name,level:c.level,count:c.count,expected:c.expected
 })).filter(c=>c.count>=3&&Number.isInteger(c.level)&&c.level>=1&&c.level<=4);
}
function monthKey(iso:string){return iso.slice(0,7);}

/**
 * Historical snapshots use the canonical competency algorithm and its evidence
 * thresholds, at each month end. The result is NOT a career-readiness score.
 * A skill without >=3 reviewed independent items is UNMEASURED, never zero.
 * Call only on the existing viewer-scoped canonical reader's evidence array.
 */
export function monthlyEvolution(
 evidence:readonly CompetencyEvidence[],
 profile:JobProfile|null,
 now=new Date(),
 monthCount=6
):EvolutionReport{
 const current=new Date(now);
 if(!Number.isFinite(current.getTime())||monthCount<1||monthCount>12||!Number.isInteger(monthCount))
  throw new RangeError('INVALID_EVOLUTION_PERIOD');
 const end=current.getTime();
 const scope=evidence.filter(e=>validEvidence(e,end));
 const start=new Date(Date.UTC(current.getUTCFullYear(),current.getUTCMonth()-(monthCount-1),1));
 const baselineDate=new Date(start.getTime()-1);
 let previous=snapshot(scope,baselineDate,profile);
 const months:EvolutionMonth[]=[];
 for(let i=0;i<monthCount;i++){
  const day=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+i,1));
  const next=new Date(Date.UTC(day.getUTCFullYear(),day.getUTCMonth()+1,1));
  const asOf=new Date(Math.min(end,next.getTime()-1));
  const measured=snapshot(scope,asOf,profile);
  const before=new Map(previous.map(s=>[s.key,s]));
  const priorKeys=new Set(before.keys());
  const newSkills=measured.filter(s=>!priorKeys.has(s.key));
  const improved=measured.filter(s=>before.has(s.key)&&s.level>before.get(s.key)!.level);
  const active=new Set(scope.filter(e=>{
   const t=Date.parse(e.observed_at);
   return t>=day.getTime()&&t<=asOf.getTime()&&
    Object.entries(e.competency_scores).some(([k,v])=>k in COMPETENCIES&&Number.isInteger(v)&&Number(v)>=1&&Number(v)<=4);
  }).map(e=>e.independent_key));
  months.push({key:monthKey(day.toISOString()),date:day.toISOString(),measured:measured.length,
   newEvidence:active.size,newSkills,improved});
  previous=measured;
 }
 const currentSkills=previous;
 const atLearningTarget=profile?currentSkills.filter(c=>c.expected!==null&&Number.isInteger(c.expected)&&c.expected>=1&&c.level>=c.expected).length:null;
 const focus=profile?currentSkills.filter(c=>c.expected!==null&&Number.isInteger(c.expected)&&c.expected>=1&&c.level<c.expected)
  .sort((a,b)=>(b.expected!-b.level)-(a.expected!-a.level)||a.name.localeCompare(b.name,'es')).slice(0,3):[];
 const last=months.at(-1)!;
 const first=scope.slice().sort((a,b)=>Date.parse(a.observed_at)-Date.parse(b.observed_at))[0]?.observed_at??null;
 return {months,current:currentSkills,verifiedSkills:currentSkills.length,
  atLearningTarget,monthlyNewEvidence:last.newEvidence,
  strongestChanges:[...last.improved,...last.newSkills].slice(0,4),
  focus,firstEvidenceAt:first};
}
