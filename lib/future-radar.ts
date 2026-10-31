import type {JobProfile} from './competency-matrix.ts';

export type FutureSkill = {key:string;name:string;level:number;count:number;expected:number|null;weight:string|null};
export type FutureRadarRow = {key:string;name:string;level:number|null;expected:number;count:number;weight:'high'|'medium'|'low'};
export type FutureRadar = {
 status:'ready'|'no-profile'|'unavailable';
 required:number;measured:number;achieved:number;
 strengths:FutureRadarRow[];gaps:FutureRadarRow[];unmeasured:FutureRadarRow[];
};

/**
 * Educational evidence comparison. Does not calculate employability, career
 * suitability, probability of promotion or a person's overall rating.
 * Lack of sufficient reviewed evidence is NEVER scored as a skill deficit.
 */
export function futureRadar(skills:readonly FutureSkill[]|null,profile:JobProfile|null):FutureRadar{
 const empty:FutureRadar={status:'unavailable',required:0,measured:0,achieved:0,strengths:[],gaps:[],unmeasured:[]};
 if(skills===null)return empty;
 if(!profile)return {...empty,status:'no-profile'};
 const allowed=Object.entries(profile.expected).filter(([key,target])=>
   Object.hasOwn(profile.weights,key)&&Number.isInteger(target)&&target>=1&&target<=4);
 const lookup=new Map(skills.filter(s=>s&&typeof s.key==='string').map(s=>[s.key,s]));
 const observed:FutureRadarRow[]=[],unmeasured:FutureRadarRow[]=[];
 for(const [key,expected] of allowed){
   const source=lookup.get(key),weight=profile.weights[key as keyof typeof profile.weights];
   const row:FutureRadarRow={
     key,name:source?.name??key,expected,count:source?.count??0,
     level:source&&Number.isInteger(source.level)&&source.level>=1&&source.level<=4&&
       Number.isInteger(source.count)&&source.count>=3?source.level:null,
     weight:weight==='high'||weight==='low'?weight:'medium'
   };
   if(row.level===null)unmeasured.push(row);
   else observed.push(row);
 }
 const importance=(r:FutureRadarRow)=>r.weight==='high'?0:r.weight==='medium'?1:2;
 const byPriority=(a:FutureRadarRow,b:FutureRadarRow)=>importance(a)-importance(b)||a.name.localeCompare(b.name,'es');
 const strengths=observed.filter(s=>s.level!==null&&s.level>=s.expected)
   .sort((a,b)=>byPriority(a,b)||b.level!-a.level!);
 const gaps=observed.filter(s=>s.level!==null&&s.level<s.expected)
   .sort((a,b)=>importance(a)-importance(b)||(b.expected-b.level!)-(a.expected-a.level!)||a.name.localeCompare(b.name,'es'));
 return {status:'ready',required:allowed.length,measured:observed.length,achieved:strengths.length,
   strengths,gaps,unmeasured:unmeasured.sort(byPriority)};
}
