/**
 * Bloque 3 · B3.4 · Matriz por competencia con evidencia validada. Reutiliza summarizeCompetency:
 * el nivel oficial solo sube de 2 con revisión humana; el provisional se muestra aparte. Es un mapa
 * formativo: no ordena personas, no califica desempeño y no decide contrataciones ni ascensos.
 */
import {COMPETENCIES,LEVEL_LABELS,summarizeCompetency,type CompetencyEvidence,type CompetencyKey} from './competency-matrix.ts';

export type ValidatedItem={id:string;activity:string;kind:string;score:number;reviewer:string;observed_at:string};
export type PersonCompetency={user_id:string;name:string;level:number;provisional:number;validated:ValidatedItem[]};
export type CompetencyRow={key:CompetencyKey;name:string;byLevel:number[];provisionalAhead:number;people:PersonCompetency[]};

export const isValidated=(e:CompetencyEvidence)=>(e.review_source==='manager'||e.review_source==='admin')&&!e.critical_errors.length;

export function competencyMatrix(people:readonly {user_id:string;name:string}[],history:readonly (CompetencyEvidence&{reviewed_by?:string|null})[],
 titles:ReadonlyMap<string,string>,reviewers:ReadonlyMap<string,string>,now=new Date()):CompetencyRow[]{
 return (Object.keys(COMPETENCIES) as CompetencyKey[]).map(key=>{
  const rows=people.map(p=>{
   const mine=history.filter(e=>e.user_id===p.user_id) as CompetencyEvidence[];
   const s=summarizeCompetency(mine,key,now);
   const validated=s.evidence.filter(isValidated).map(e=>({id:e.id,activity:titles.get(e.activity_key)??e.activity_key,kind:e.kind,score:Number(e.competency_scores[key]),
    reviewer:reviewers.get((e as {reviewed_by?:string|null}).reviewed_by??'')??'Revisión humana',observed_at:e.observed_at}));
   return {user_id:p.user_id,name:p.name,level:s.level,provisional:s.provisional,validated};
  });
  const byLevel=[0,1,2,3,4].map(l=>rows.filter(r=>r.level===l).length);
  return {key,name:COMPETENCIES[key],byLevel,provisionalAhead:rows.filter(r=>r.provisional>r.level).length,people:rows.sort((a,b)=>a.name.localeCompare(b.name))};
 });
}

const cell=(v:string|number)=>{const s=String(v);return /[",\n;]/.test(s)||/^[=+\-@]/.test(s)?'"'+(/^[=+\-@]/.test(s)?"'":'')+s.replace(/"/g,'""')+'"':s;};
/** CSV for audit: one row per validated evidence; formula-like cells are neutralized. */
export function matrixCsv(rows:readonly CompetencyRow[]){
 const out=[['competencia','persona','nivel_oficial','nivel_oficial_texto','nivel_provisional','actividad','tipo','puntaje','revisó','fecha'].join(',')];
 for(const r of rows)for(const p of r.people){
  if(!p.validated.length){out.push([r.name,p.name,p.level,LEVEL_LABELS[p.level],p.provisional,'','','','',''].map(cell).join(','));continue;}
  for(const v of p.validated)out.push([r.name,p.name,p.level,LEVEL_LABELS[p.level],p.provisional,v.activity,v.kind,v.score,v.reviewer,v.observed_at.slice(0,10)].map(cell).join(','));
 }
 return out.join('\n')+'\n';
}
