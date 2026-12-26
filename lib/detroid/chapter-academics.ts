import {createHash} from 'node:crypto';
import {runtimeChapter} from './chapter-runtime.ts';
import {APPROVED_CHAPTER_RUBRICS as CHAPTER_RUBRICS} from './approved-chapter-rubrics.ts';
import {CHAPTER_RELEASES} from './chapter-runtime.ts';
import {FIRST_CHAPTER_EVIDENCE_MAPPING} from './evidence-mapping.ts';
import {DETROID_CASE_ACTIVITY} from './academic-evidence.ts';
export function chapterRubric(id:string,version:number){
 const r=CHAPTER_RUBRICS.find(r=>r.mapping.scenarioId===id&&r.mapping.scenarioVersion===version);if(!r)return null;
 const {reviewStatus:_reviewStatus,bindingHash,...content}=r;
 if(createHash('sha256').update(JSON.stringify({scenario:runtimeChapter(id,version),content})).digest('hex')!==bindingHash)throw Error('RUBRIC_BINDING_MISMATCH');
 return r;
}
export function releasedEvidenceMapping(id:string,version:number){
 if(id===FIRST_CHAPTER_EVIDENCE_MAPPING.scenarioId&&version===1)return structuredClone(FIRST_CHAPTER_EVIDENCE_MAPPING);
 const r=chapterRubric(id,version);
 return r?.reviewStatus==='approved'&&CHAPTER_RELEASES.some(c=>c.scenarioId===id&&c.version===version&&c.status==='released')?structuredClone(r.mapping):null;
}
/** Reviewer-only catalog. Criteria are proposed editorial observations, never
 * learner scores or automatic certification. The generic writer also requires
 * the exact rubric hash and human approval in the database. */
export function prismaReviewActivity(key:string){
 if(key===DETROID_CASE_ACTIVITY.key)return DETROID_CASE_ACTIVITY;
 const r=CHAPTER_RUBRICS.find(r=>r.activityKey===key);if(!r)return undefined;
 return {key:r.activityKey,title:'Prisma · '+r.title,kind:'deliverable' as const,
  competencies:[...r.mapping.links[0].competencies],
  rubric:r.criteria.map(c=>c.criterion+' '+c.evidenceToReview.join(' ')),
  sourceRubric:['Caso ficticio. Revisión humana de evidencia, sin certificación automática.']};
}
