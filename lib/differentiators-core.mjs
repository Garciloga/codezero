/**
 * Bloque 4 · Differentiators (read-only domain model).
 * This consumes server-calculated, reviewed competency summaries; it NEVER
 * turns practice, simulation scores, or a course completion into a credential.
 */
export const DIFFERENTIATORS = Object.freeze([
  { key:'mission-control', title:'Mission Control', status:'pilot', href:'/diferenciadores#mission-control', description:'Tus misiones asignadas, plazos y siguientes acciones en un solo lugar.' },
  { key:'skillproof', title:'SkillProof', status:'pilot', href:'/pasaporte', description:'Habilidades sustentadas por evidencias independientes revisadas.' },
  { key:'career-gps', title:'Career GPS', status:'pilot', href:'/role-training/career-map', description:'Brechas frente al perfil seleccionado y siguiente práctica.' },
  { key:'team-radar', title:'Team Radar', status:'pilot', href:'/teams', description:'Necesidades formativas agregadas del equipo, sin nombres ni ranking.' },
  { key:'scenario-studio', title:'Scenario Studio', status:'pilot', href:'/diferenciadores/escenarios', description:'Catálogo versionado de escenarios con su rúbrica, sin calificar desempeño laboral.' },
]);
const validNonnegative = v => Number.isInteger(v) && v>=0;
const validLevel = v => Number.isInteger(v) && v>=0 && v<=4;
function safeSkills(rows){
 if(!Array.isArray(rows)) return [];
 const seen=new Set();
 return rows.flatMap(row=>{
   if(!row||typeof row.key!=='string'||!row.key||seen.has(row.key))return [];
   seen.add(row.key);
   const level=validLevel(row.level)?row.level:0;
   const count=validNonnegative(row.count)?row.count:0;
   const expected=validLevel(row.expected)&&row.expected>0?row.expected:null;
   const weight=['high','medium','low'].includes(row.weight)?row.weight:null;
   return [{key:row.key,name:typeof row.name==='string'&&row.name.trim()?row.name:row.key,level,count,expected,weight,
     status:level>=3&&count>=3?'demonstrated':count>0?'practiced':'developing'}];
 });
}
/** Only reviewed, valid, independent project/capstone evidence scoped to the viewer. */
export function verifiedProjectCount(evidence, {userId, organizationId}, now=Date.now()){
 if(!userId||!Array.isArray(evidence))return 0;
 const byKey=new Set();
 for(const row of evidence){
  if(!row||row.user_id!==userId||row.organization_id!==(organizationId??null))continue;
  if(!['project','capstone'].includes(row.kind)||!['manager','admin'].includes(row.review_source)||row.assistance!=='independent')continue;
  if(!Array.isArray(row.critical_errors)||row.critical_errors.length||typeof row.independent_key!=='string'||!row.independent_key.trim())continue;
  if(!Number.isFinite(Date.parse(row.observed_at))||Date.parse(row.observed_at)>now)continue;
  byKey.add(row.independent_key);
 }
 return byKey.size;
}
/** SkillProof is private: no share tokens, no certificates, no raw feedback. */
export function skillProofSnapshot(competencies, evidence, scope){
 const skills=safeSkills(competencies);
 return {skills,total:skills.length,demonstrated:skills.filter(s=>s.status==='demonstrated').length,
   practiced:skills.filter(s=>s.status==='practiced').length,developing:skills.filter(s=>s.status==='developing').length,
   reviewedProjects:verifiedProjectCount(evidence,scope)};
}
/**
 * Career GPS compares the existing professional profile, never predicts hiring,
 * promotions or actual job performance. Null targets mean 'not configured'.
 */
export function careerGpsSnapshot(competencies){
 const skills=safeSkills(competencies);
 const targets=skills.filter(s=>s.expected!==null);
 const satisfied=targets.filter(s=>s.level>=s.expected&&s.count>=3);
 const rank={high:0,medium:1,low:2};
 const gaps=targets.filter(s=>!satisfied.includes(s)).sort((a,b)=>
   (rank[a.weight]??3)-(rank[b.weight]??3)
   ||(b.expected-b.level)-(a.expected-a.level)
   ||a.count-b.count
   ||a.name.localeCompare(b.name,'es'));
 return {hasProfile:targets.length>0,considered:targets.length,covered:satisfied.length,
   gaps,gapCount:gaps.length,topPriorities:gaps.slice(0,3)};
}

/** 4.2 SkillProof: auditable breakdown. Only human-reviewed, valid evidence; older than a year is flagged for renewal. */
export const EVIDENCE_FRESH_DAYS=365;
export function skillProofBreakdown(evidence,competencyKey,now=Date.now()){
 if(!Array.isArray(evidence)||typeof competencyKey!=='string')return [];
 const latest=new Map();
 for(const e of evidence){
  if(!e||!['manager','admin'].includes(e.review_source)||!Array.isArray(e.critical_errors)||e.critical_errors.length)continue;
  const score=e.competency_scores?.[competencyKey];const t=Date.parse(e.observed_at);
  if(!Number.isInteger(score)||score<0||score>4||!Number.isFinite(t)||t>now||typeof e.independent_key!=='string')continue;
  const old=latest.get(e.independent_key);if(!old||t>Date.parse(old.observed_at))latest.set(e.independent_key,e);
 }
 return [...latest.values()].sort((a,b)=>Date.parse(b.observed_at)-Date.parse(a.observed_at)).map(e=>({id:e.id,activity_key:e.activity_key,kind:e.kind,score:e.competency_scores[competencyKey],
  observed_at:e.observed_at,freshness:now-Date.parse(e.observed_at)>EVIDENCE_FRESH_DAYS*86400000?'renew':'current'}));
}

/** 4.4 Mission Control: pending assigned work first by due date; overdue is flagged, never hidden. */
export function missionList(assignments,evidence,now=Date.now(),limit=5){
 if(!Array.isArray(assignments))return {items:[],overdue:0,pending:0};
 const done=new Set((Array.isArray(evidence)?evidence:[]).filter(e=>e&&e.completed).map(e=>e.activity_key));
 const pending=assignments.filter(a=>a&&typeof a.activity_key==='string'&&!done.has(a.activity_key));
 const items=pending.map(a=>({key:a.activity_key,title:typeof a.title==='string'?a.title:a.activity_key,due_at:a.due_at??null,overdue:Boolean(a.due_at&&Date.parse(a.due_at)<now)}))
  .sort((x,y)=>(x.due_at?Date.parse(x.due_at):Infinity)-(y.due_at?Date.parse(y.due_at):Infinity)||x.title.localeCompare(y.title,'es'));
 return {items:items.slice(0,limit),overdue:items.filter(i=>i.overdue).length,pending:items.length};
}

/** 4.5 Team Radar: training needs per competency. Aggregates only, never names; small groups stay hidden. */
export const RADAR_MIN_GROUP=5;
export function teamRadar(people,minGroup=RADAR_MIN_GROUP){
 const list=Array.isArray(people)?people.filter(p=>p&&Array.isArray(p.gaps)):[];
 if(list.length<minGroup)return {visible:false,size:list.length,needs:[]};
 const counts=new Map();
 for(const p of list)for(const g of new Set(p.gaps.filter(x=>typeof x==='string')))counts.set(g,(counts.get(g)??0)+1);
 const needs=[...counts.entries()].map(([key,count])=>({key,count,share:Math.round(count/list.length*100)})).sort((a,b)=>b.count-a.count||a.key.localeCompare(b.key));
 return {visible:true,size:list.length,needs};
}

/** 4.6 Scenario Studio: versioned catalog with a rubric derived from the scenario's own option qualities. */
export function scenarioCatalog(scenarios,version){
 if(!Array.isArray(scenarios))return [];
 return scenarios.filter(s=>s&&typeof s.key==='string'&&Array.isArray(s.steps)).map(s=>({key:s.key,title:s.title,role:s.role,version,steps:s.steps.length,
  critical:s.steps.reduce((n,st)=>n+(st.options??[]).filter(o=>o.critical).length,0),
  rubric:[{band:'solid',min:85},{band:'developing',min:60},{band:'start',min:0}]}));
}
