import {COMPETENCIES,type CompetencyKey} from '../competency-matrix.ts';
import type {JobProfile} from '../competency-matrix.ts';

export type MeasuredLevel={key:CompetencyKey;level:number;count:number;expected:number|null};
export type Deliverable={id:number;content_key:string;kind:string;active?:boolean;competencies:string[];title:string};
export type Offer={key:CompetencyKey;name:string;baseline:number;target:number;count:number;activity:string;title:string};

/** A *manager* may suggest a goal only when this specific person has enough
 * independently reviewed evidence, and the activity is in the active catalog.
 * Unmeasured skills remain UNKNOWN (never baseline zero).
 */
export function eligibleDevelopmentOffers(levels:readonly MeasuredLevel[],catalog:readonly Deliverable[],profile:JobProfile|null):Offer[]{
 if(!profile||!Array.isArray(levels)||!Array.isArray(catalog))return [];
 const byKey=new Map(catalog.filter((a:Deliverable)=>a&&a.kind==='deliverable'&&a.active!==false&&Number.isSafeInteger(a.id)&&a.id>0&&
  typeof a.content_key==='string'&&a.content_key.length>0&&Array.isArray(a.competencies)&&typeof a.title==='string')
  .flatMap((a:Deliverable)=>a.competencies.filter((c:string)=>Object.hasOwn(COMPETENCIES,c)).map((c:string)=>[c,a] as const)));
 return levels.filter((s:MeasuredLevel)=>s&&Object.hasOwn(COMPETENCIES,s.key)&&Number.isInteger(s.level)&&s.level>=1&&s.level<=4&&
  Number.isInteger(s.count)&&s.count>=3&&Number.isInteger(s.expected)&&s.expected!>s.level&&s.expected!<=4&&byKey.has(s.key))
  .map((s:MeasuredLevel)=>{const a=byKey.get(s.key)!;return {key:s.key,name:COMPETENCIES[s.key],baseline:s.level,target:s.expected!,count:s.count,activity:a.content_key,title:a.title};})
  .sort((a,b)=>(b.target-b.baseline)-(a.target-a.baseline)||a.name.localeCompare(b.name,'es'))
  .slice(0,10);
}
/** Submitted keys are re-derived from freshly read canonical evidence; no
 * client-supplied baseline, target, activity or employee identity is trusted. */
export function selectedDevelopmentGoals(offers:readonly Offer[],selected:readonly string[]){
 if(!Array.isArray(selected)||selected.length<1||selected.length>3||new Set(selected).size!==selected.length)
  return null;
 const byKey=new Map(offers.map(o=>[o.key,o]));
 const match=selected.map(k=>byKey.get(k as CompetencyKey));
 if(match.some(x=>!x))return null;
 return match.map(x=>({key:x!.key,target:x!.target,baseline:x!.baseline,activity:x!.activity}));
}
