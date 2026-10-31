import type {CompetencyEvolution} from '../detroid/competency-evolution.ts';
import type {JobProfile,CompetencyKey} from '../competency-matrix.ts';
import type {MonthlyEvolution} from './monthly-evolution.ts';

/** Visual projection over the already-authorized canonical evolution, never another scorer. */
export type EvolutionHighlights={
 months:{month:string;measured:number;newlyMeasured:number;levelIncreases:number;registered:number}[];
 currentMeasured:number;
 latest:{newlyMeasured:CompetencyKey[];improved:CompetencyKey[]};
 focus:{key:CompetencyKey;observed:number;expected:number}[];
};
function isMeasured(p:{level:number;evidenceCount:number}|undefined){
 return !!p&&p.evidenceCount>=3&&Number.isInteger(p.level)&&p.level>=1&&p.level<=4;
}
export function evolutionHighlights(evolution:CompetencyEvolution,monthly:MonthlyEvolution,profile:JobProfile|null):EvolutionHighlights{
 if(evolution?.visibility!=='owner_private'||monthly?.visibility!=='owner_private'||
   evolution.checkpoints.length!==monthly.months.length||evolution.checkpoints.length===0)
   throw new Error('INVALID_EVOLUTION_HIGHLIGHTS');
 const months=monthly.months.map((m,i)=>{
  if(evolution.checkpoints[i].slice(0,7)!==m.month)throw new Error('INVALID_EVOLUTION_HIGHLIGHTS');
  const measured=evolution.series.filter(s=>isMeasured(s.points[i])).length;
  const previous=i?evolution.series.filter(s=>isMeasured(s.points[i-1])):[];
  const newer=i?evolution.series.filter(s=>isMeasured(s.points[i])&&!isMeasured(s.points[i-1])):[];
  const improved=i?evolution.series.filter(s=>isMeasured(s.points[i])&&isMeasured(s.points[i-1])&&s.points[i].level>s.points[i-1].level):[];
  return {month:m.month,measured,newlyMeasured:newer.length,levelIncreases:improved.length,registered:m.evidenceCount};
 });
 const last=evolution.checkpoints.length-1;
 const current=evolution.series.filter(s=>isMeasured(s.points[last]));
 const earlier=last>0?last-1:null;
 const latest={
  newlyMeasured:earlier===null?[]:current.filter(s=>!isMeasured(s.points[earlier])).map(s=>s.key),
  improved:earlier===null?[]:current.filter(s=>isMeasured(s.points[earlier])&&s.points[last].level>s.points[earlier].level).map(s=>s.key)
 };
 const focus=profile?current.flatMap(s=>{
  const expected=profile.expected[s.key],observed=s.points[last].level;
  return Number.isInteger(expected)&&expected>=1&&expected<=4&&observed<expected?[{key:s.key,observed,expected}]:[];
 }).sort((a,b)=>(b.expected-b.observed)-(a.expected-a.observed)||
 (profile.weights[a.key]==='high'?-1:0)-(profile.weights[b.key]==='high'?-1:0)).slice(0,3):[];
 return {months,currentMeasured:current.length,latest,focus};
}
