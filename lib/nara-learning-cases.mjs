// Nara 0.5: supervisor-mediated learning candidates from manually sanitized cases.
// NEVER call APIs, query real tickets, publish answers, or train a provider model.
import {createHash} from 'node:crypto';
import {inspectNaraSensitiveDetails} from './nara-privacy-check.mjs';
import {isSupportModule} from './support-modules.mjs';

const CATEGORY=new Set(['cuenta','aprendizaje','facturacion','tutor_ia','certificado','privacidad','tecnico','otro']);
const PRIVATE_MARKERS=[
  {reason:'email',expression:/\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/i},
  {reason:'user-id',expression:/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i},
  {reason:'link',expression:/(?:https?:\/\/|www\.)\S+/i},
  {reason:'phone',expression:/(?:\+?\d[\s().-]*){10,15}/},
  {reason:'ip-address',expression:/\b(?:\d{1,3}\.){3}\d{1,3}\b/}
];
function isGoodText(value,min,max){
  return typeof value==='string'&&value.trim().length>=min&&value.trim().length<=max;
}
export function screenNaraCaseLearningText(texts) {
  if(!Array.isArray(texts)||texts.length>6)return Object.freeze(['invalid-format']);
  const all=[];
  for(const text of texts){
    if(!isGoodText(text,3,280)){all.push('invalid-length');continue;}
    for(const marker of PRIVATE_MARKERS)if(marker.expression.test(text))all.push(marker.reason);
    if(inspectNaraSensitiveDetails([text]).length)all.push('possibly-sensitive');
  }
  return Object.freeze([...new Set(all)]);
}
export function proposeNaraResolvedCaseLesson(input){
  if(!input||typeof input!=='object'||Array.isArray(input)||
      input.sourceKind!=='manually-sanitized-case'||
      input.confirmedResolved!==true||input.humanRedactionConfirmed!==true||
      input.allowedForInternalLearning!==true||
      !CATEGORY.has(input.category)||!isSupportModule(input.module)||
      !isGoodText(input.symptom,16,200)||!isGoodText(input.resolution,20,280)||
      !Array.isArray(input.steps)||input.steps.length<1||input.steps.length>3||
      input.steps.some(v=>!isGoodText(v,5,160)))return null;
  const text=[input.symptom,...input.steps,input.resolution].map(x=>x.trim());
  if(screenNaraCaseLearningText(text).length>0)return null;
  const body={category:input.category,module:input.module,
    symptom:text[0],steps:text.slice(1,-1),resolution:text.at(-1)};
  const digest=createHash('sha256').update(JSON.stringify(body)).digest('hex');
  return Object.freeze({...body,steps:Object.freeze(body.steps),
    digest,status:'pending_independent_editorial_review',
    // No ticket ID, account, tenant, or employee identity retained.
    inputProvenance:'manually-sanitized-case',
    mayAnswerCustomers:false,mayCreateOrCloseTicket:false});
}
// A digest is an integrity checksum, not an authentication signature.
// Recalculate it from *all* bounded, sanitized canonical fields. A copied
// digest must not authorize a different symptom, resolution, category or module.
function isUntamperedNaraCaseLesson(lesson){
 if(!lesson||typeof lesson!=='object'||Array.isArray(lesson)||
    lesson.status!=='pending_independent_editorial_review'||
    lesson.inputProvenance!=='manually-sanitized-case'||
    lesson.mayAnswerCustomers!==false||lesson.mayCreateOrCloseTicket!==false||
    !CATEGORY.has(lesson.category)||!isSupportModule(lesson.module)||
    !isGoodText(lesson.symptom,16,200)||!isGoodText(lesson.resolution,20,280)||
    !Array.isArray(lesson.steps)||lesson.steps.length<1||lesson.steps.length>3||
    lesson.steps.some(step=>!isGoodText(step,5,160))||
    typeof lesson.digest!=='string'||!/^[a-f0-9]{64}$/.test(lesson.digest))
    return false;
 const values=[lesson.symptom,...lesson.steps,lesson.resolution];
 if(values.some(text=>text!==text.trim())||screenNaraCaseLearningText(values).length>0)return false;
 const body={category:lesson.category,module:lesson.module,
   symptom:lesson.symptom,steps:[...lesson.steps],resolution:lesson.resolution};
 return createHash('sha256').update(JSON.stringify(body)).digest('hex')===lesson.digest;
}

export function createNaraCaseLessonReview(lesson,review){
  if(!isUntamperedNaraCaseLesson(lesson)||!review||
      review.decision!=='approve'&&review.decision!=='reject'||
      typeof review.reviewerId!=='string'||!/^[a-z0-9_-]{3,70}$/i.test(review.reviewerId)||
      review.expectedDigest!==lesson.digest||
      typeof review.reviewedOn!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(review.reviewedOn)||
      Number.isNaN(Date.parse(review.reviewedOn+'T00:00:00Z'))||
      new Date(review.reviewedOn+'T00:00:00Z').toISOString().slice(0,10)!==review.reviewedOn)return null;
  // This is a review *record*, NOT a trusted authentication or publishing authority.
  return Object.freeze({digest:lesson.digest,decision:review.decision,
    reviewerId:review.reviewerId,reviewedOn:review.reviewedOn,publication:'requires-code-and-release-approval'});
}
export function summarizeNaraLearningCandidates(candidates){
  if(!Array.isArray(candidates))return null;
  const modules=Object.create(null),seen=new Set();
  let pending=0,invalid=0,duplicates=0;
  for(const c of candidates){
    if(!isUntamperedNaraCaseLesson(c)){invalid++;continue;}
    // A repeated sanitized lesson should not inflate the learning count.
    // Classify duplicates apart from malformed or tampered submissions.
    if(seen.has(c.digest)){duplicates++;continue;}
    seen.add(c.digest);
    pending++;
    modules[c.module]=(modules[c.module]??0)+1;
  }
  // Aggregate only: never return case text, digest or account identifiers.
  return Object.freeze({pending,invalid,duplicates,byModule:Object.freeze(modules)});
}
