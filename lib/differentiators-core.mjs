/**
 * Bloque 4 · Differentiators (read-only domain model).
 * This consumes server-calculated, reviewed competency summaries; it NEVER
 * turns practice, simulation scores, or a course completion into a credential.
 */
export const DIFFERENTIATORS = Object.freeze([
  { key:'mission-control', title:'Mission Control', status:'pilot', href:'/diferenciadores', description:'Una vista de decisiones y siguientes acciones personales.' },
  { key:'skillproof', title:'SkillProof', status:'pilot', href:'/pasaporte', description:'Habilidades sustentadas por evidencias independientes revisadas.' },
  { key:'career-gps', title:'Career GPS', status:'pilot', href:'/role-training/career-map', description:'Brechas frente al perfil seleccionado y siguiente práctica.' },
  { key:'team-radar', title:'Team Radar', status:'planned', href:null, description:'Señales del equipo con acceso autorizado y contexto.' },
  { key:'scenario-studio', title:'Scenario Studio', status:'planned', href:null, description:'Escenarios de práctica, sin calificar desempeño laboral.' },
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
export function verifiedProjectCount(evidence, {userId, organizationId}){
 if(!userId||!Array.isArray(evidence))return 0;
 const byKey=new Set();
 for(const row of evidence){
  if(!row||row.user_id!==userId||row.organization_id!==(organizationId??null))continue;
  if(!['project','capstone'].includes(row.kind)||!['manager','admin'].includes(row.review_source))continue;
  if(!Array.isArray(row.critical_errors)||row.critical_errors.length||typeof row.independent_key!=='string'||!row.independent_key.trim())continue;
  if(!Number.isFinite(Date.parse(row.observed_at)))continue;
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
