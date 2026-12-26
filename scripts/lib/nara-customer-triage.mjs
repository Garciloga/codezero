/**
 * Deterministic REVIEW QUEUE, not training labels or factual answers.
 * Hints are lexical only and must never be surfaced as Nara citations.
 */
const STOP=new Set([
 'como','cuando','donde','porque','cual','cuales','puedo','podemos','puede',
 'que','quien','quienes','para','por','con','sin','del','las','los','una',
 'unos','unas','este','esta','estos','estas','desde','hasta','tengo',
 'quiero','hago','hacer','esta','estan','algo','sobre','entre','tambien',
 'me','mi','mis','tu','tus','sus','mas','muy','ser','haber','hay',
 'cuanto','cuantos','cuantas','garciloga','empresa','empleado','empleados',
 'organizacion','sistema','plataforma','modulo','funcion','funciones',
 'administrador','administradores','usuario','usuarios','equipo',
 'permite','pueden','nuevo','nueva','actualmente','tipo','tipos'
]);

export const TRIAGE_STATES=Object.freeze([
 'answer_candidate_needs_semantic_review',
 'query_scope_blocked',
 'internal_or_commercial_workflow_review',
 'possible_related_public_guide_needs_review',
 'no_clear_public_guide_needs_product_validation'
]);

const normalized=value=>String(value??'').normalize('NFD')
 .replace(/[\u0300-\u036f]/g,'').toLowerCase();
function terms(text){
 const words=normalized(text).match(/[a-z0-9]+/g)??[];
 return new Set(words.filter(word=>word.length>=4&&!STOP.has(word)));
}
const guideVocabulary=guide=>terms([
 guide.title,guide.summary,...(guide.keywords??[]),
 ...(guide.faqs??[]).map(x=>x.q)
].join(' '));

export function suggestedGuides(question,guides,limit=3){
 const questionWords=terms(question);
 if(questionWords.size<2)return [];
 const matches=[];
 for(const guide of guides){
  const vocabulary=guideVocabulary(guide);
  const overlap=[...questionWords].filter(word=>vocabulary.has(word));
  const anchorWords=terms([guide.title,...(guide.keywords??[])].join(' '));
  const coverage=overlap.length/questionWords.size;
  // A general word repeated in a FAQ is not enough to recommend a guide.
  if(overlap.length>=2&&coverage>=0.4&&overlap.some(word=>anchorWords.has(word))){
   matches.push({slug:guide.slug,sharedTerms:overlap,overlapCount:overlap.length,
    coverage:Number(coverage.toFixed(3))});
  }
 }
 matches.sort((a,b)=>b.coverage-a.coverage||b.overlapCount-a.overlapCount||
  a.slug.localeCompare(b.slug));
 return matches.slice(0,limit);
}

const COMMERCIAL_CATEGORIES=new Set([36,37,38,39]);
export function triageCustomerQuestion(item,answer,guides,publicOnlyQuestionSafe){
 const question=item.question,allowed=publicOnlyQuestionSafe(question);
 const hints=suggestedGuides(question,guides);
 let state;
 if(!allowed)state='query_scope_blocked';
 else if(answer.status==='grounded_excerpt')state='answer_candidate_needs_semantic_review';
 else if(COMMERCIAL_CATEGORIES.has(item.categoryId)||/\bharkat\b/i.test(question))
  state='internal_or_commercial_workflow_review';
 else if(hints.length)state='possible_related_public_guide_needs_review';
 else state='no_clear_public_guide_needs_product_validation';
 return {
  id:item.id,categoryId:item.categoryId,question,
  state,retrievalStatus:answer.status,
  answerCandidate:answer.status==='grounded_excerpt',
  citedUrl:answer.status==='grounded_excerpt'?(answer.sources?.[0]?.url??null):null,
  relatedGuideHints:hints.map(h=>({slug:h.slug,overlapCount:h.overlapCount})),
  scopeAllowed:allowed,reviewed:false,
  factualCorrect:null,featureImplemented:null,publicSourceVerified:null,
  humanDecision:null
 };
}
export function summarizeCustomerTriage(rows,categories){
 if(!Array.isArray(rows)||rows.length!==1000)throw Error('TRIAGE_REQUIRES_1000_ROWS');
 const counts=Object.fromEntries(TRIAGE_STATES.map(state=>[state,0]));
 for(const row of rows){
  if(!(row.state in counts))throw Error('UNKNOWN_TRIAGE_STATE');
  counts[row.state]++;
  if(row.reviewed||row.factualCorrect!==null||row.featureImplemented!==null||
   row.publicSourceVerified!==null||row.humanDecision!==null)
   throw Error('UNVERIFIED_LABEL_MUST_REMAIN_NULL');
 }
 const byCategory=categories.map(category=>({
  id:category.id,name:category.name,
  total:rows.filter(r=>r.categoryId===category.id).length,
  candidates:rows.filter(r=>r.categoryId===category.id&&r.answerCandidate).length,
  abstentions:rows.filter(r=>r.categoryId===category.id&&!r.answerCandidate).length
 }));
 if(byCategory.length!==50||byCategory.some(row=>row.total!==20))
  throw Error('INVALID_CATEGORY_SPLIT');
 return {total:rows.length,counts,byCategory,independentlyVerifiedAnswers:0,
  humanReviewed:0,liveSiteVerified:false,
  note:'Automated triage only. Guide hints are neither facts nor routing decisions.'};
}


function safeCsvCell(value){
 const text=value==null?'':String(value);
 const protectedText=/^[=+\-@]/.test(text)?"'"+text:text;
 return '"'+protectedText.replace(/"/g,'""')+'"';
}
export function triageCsv(rows){
 const fields=['id','categoryId','question','state','retrievalStatus','citedUrl',
  'relatedGuideHints','reviewed','factualCorrect','featureImplemented',
  'publicSourceVerified','humanDecision'];
 const cell=(row,key)=>key==='relatedGuideHints'?
  row.relatedGuideHints.map(h=>h.slug).join('|'):row[key];
 return [fields.join(','),...rows.map(row=>
  fields.map(key=>safeCsvCell(cell(row,key))).join(','))].join('\n')+'\n';
}
