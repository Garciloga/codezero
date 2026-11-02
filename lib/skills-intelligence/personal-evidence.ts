import {csvCell} from '../team-report.ts';
import type {CompetencyEvidence} from '../competency-matrix.ts';

/** Read-only presentation of the CURRENT authenticated learner's reviewed history.
 * Only independently reviewed activity keys are exported, never drafts, responses,
 * feedback, private decision trees, organization names or other members' records.
 */
export function reviewedPersonalEvidence(evidence:readonly CompetencyEvidence[]){
 const best=new Map<string,CompetencyEvidence>();
 for(const e of evidence){
  if(!['manager','admin'].includes(e.review_source)||
   !Array.isArray(e.critical_errors)||e.critical_errors.length>0||
   !Number.isFinite(Date.parse(e.observed_at)))continue;
  const key=String(e.independent_key||e.activity_key||'');
  if(!key)continue;
  const old=best.get(key);
  if(!old||Date.parse(e.observed_at)>Date.parse(old.observed_at)||
    (e.observed_at===old.observed_at&&e.id>old.id))best.set(key,e);
 }
 return [...best.values()].sort((a,b)=>b.observed_at.localeCompare(a.observed_at)||a.id.localeCompare(b.id));
}
export function personalEvidenceCsv(evidence:readonly CompetencyEvidence[]):string{
 const rows:unknown[][]=[['Actividad','Tipo','Fecha UTC','Fuente de revisión','Criterio de inclusión']];
 for(const e of reviewedPersonalEvidence(evidence))rows.push([
  e.activity_key,
  e.kind==='capstone'?'Proyecto final':e.kind==='project'?'Proyecto':e.kind==='deliverable'?'Entregable':'Ejercicio',
  e.observed_at,
  e.review_source==='admin'?'Revisión administrativa':'Revisión de responsable',
  'Revisada sin errores críticos',
 ]);
 return '\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
