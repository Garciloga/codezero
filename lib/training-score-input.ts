import {COMPETENCIES, validScores, type CompetencyEvidence} from './competency-matrix.ts';

/** A rubric requires one explicit canonical choice per competency. FormData's
 * first-value and Number coercions must not turn blank/duplicate inputs into grades.
 */
export function readTrainingScores(form:FormData, competencies:unknown):CompetencyEvidence['competency_scores']|null {
  if(!Array.isArray(competencies)||competencies.length<1||competencies.length>3||new Set(competencies).size!==competencies.length)return null;
  const entries:Array<[string,number]>=[];
  for(const key of competencies){
    if(typeof key!=='string'||!Object.hasOwn(COMPETENCIES,key))return null;
    const values=form.getAll('score_'+key);
    if(values.length!==1||typeof values[0]!=='string'||! /^[0-4]$/.test(values[0]))return null;
    entries.push([key,Number(values[0])]);
  }
  const scores=Object.fromEntries(entries);
  return validScores(scores)?scores:null;
}
