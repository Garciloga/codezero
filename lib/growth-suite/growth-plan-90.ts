import {COMPETENCIES,type CompetencyKey} from '../competency-matrix.ts';

export type GrowthSkill={key:CompetencyKey;name:string;level:number;count:number;expected:number|null;weight:string|null};
export type GrowthPlan={
 status:'measured'|'collect-evidence'|'without-role-profile';
 focus:{key:CompetencyKey;name:string;observed:number|null;expected:number|null;count:number}[];
 checkpoints:{day:30|60|90;date:string;goal:'explore'|'practice'|'review'}[];
 observedSkills:number;
 evidenceMissing:number;
};
function validDate(d:Date){return !Number.isNaN(d.getTime())&&Number.isFinite(d.getTime());}
function addDays(date:Date,days:number){const next=new Date(date.getTime());next.setUTCDate(next.getUTCDate()+days);return next.toISOString().slice(0,10);}
const KEYS=new Set(Object.keys(COMPETENCIES));
/** Personal learning *suggestion*, never automatically assigned, completed or certified.
 * Missing evidence is not interpreted as bad performance or a low verified level.
 */
export function proposeGrowthPlan90(skills:readonly GrowthSkill[],now=new Date(),hasRoleProfile=false):GrowthPlan{
 if(!validDate(now)||!Array.isArray(skills)||skills.length>10||new Set(skills.map((s:GrowthSkill)=>s.key)).size!==skills.length||
  skills.some((s:GrowthSkill)=>!s||!KEYS.has(s.key)||s.name!==COMPETENCIES[s.key]||
   !Number.isInteger(s.count)||s.count<0||!Number.isInteger(s.level)||s.level<0||s.level>4||
   (s.expected!==null&&(!Number.isInteger(s.expected)||s.expected<1||s.expected>4))))
   throw new Error('INVALID_GROWTH_INPUT');
 const verified=skills.filter(s=>s.count>=3&&s.level>=1);
 const gaps=verified.filter(s=>s.expected!==null&&s.level<s.expected).sort((a,b)=>
  (b.expected!-b.level)-(a.expected!-a.level)||Number(b.weight==='high')-Number(a.weight==='high')||a.key.localeCompare(b.key))
  .slice(0,3);
 const learning:GrowthPlan['focus']=gaps.length?gaps.map(s=>({key:s.key,name:s.name,observed:s.level,expected:s.expected,count:s.count})):
  skills.filter(s=>s.count<3||s.level<1).slice(0,3).map(s=>({key:s.key,name:s.name,observed:null,expected:hasRoleProfile?s.expected:null,count:s.count}));
 return {status:!hasRoleProfile?'without-role-profile':verified.length===0?'collect-evidence':'measured',
  focus:learning,observedSkills:verified.length,
  evidenceMissing:skills.filter(s=>s.count<3).length,
  checkpoints:([30,60,90] as const).map((day,i)=>({day,date:addDays(now,day),goal:(['explore','practice','review'] as const)[i]}))};
}
