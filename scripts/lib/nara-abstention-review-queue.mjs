/**
 * Offline review queue for abstentions in the 1,000-question Nara bank.
 *
 * A REVIEW LANE is not a factual verdict, a human decision, or permission
 * to publish a guide. This module cannot authorize Nara to answer questions.
 */
export const ABSTENTION_REVIEW_LANES=Object.freeze([
 'private_or_out_of_scope_needs_policy_audit',
 'observed_nonresponsive_citation_needs_source_audit',
 'internal_commercial_feature_needs_visibility_audit',
 'possible_existing_guide_needs_semantic_audit',
 'no_matching_public_guide_needs_product_audit'
]);
const VALID_PRIORITIES=new Set(['P0_PRIVACY','P1_COMMERCIAL','P2_WORKFORCE','P3_NARA','P4_GENERAL']);
const PRIVACY_CATEGORIES=new Set([9,12,13,46]);
const COMMERCIAL_CATEGORIES=new Set([36,37,38,39,47,48]);
const WORKFORCE_CATEGORIES=new Set([8,11,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29]);
const priorityFor=categoryId=>PRIVACY_CATEGORIES.has(categoryId)?'P0_PRIVACY':
 COMMERCIAL_CATEGORIES.has(categoryId)?'P1_COMMERCIAL':
 WORKFORCE_CATEGORIES.has(categoryId)?'P2_WORKFORCE':
 categoryId===40?'P3_NARA':'P4_GENERAL';
const validationTasks=Object.freeze({
 private_or_out_of_scope_needs_policy_audit:[
  'Verify the query is outside PUBLIC documentation and abstention does not reveal tenant data.',
  'Confirm rejection policy in publicOnlyQuestionSafe; never request personal records.'
 ],
 observed_nonresponsive_citation_needs_source_audit:[
  'Check what the user actually asked vs the previously observed nonresponsive source.',
  'Check the real feature, roles and future guide updates before considering a new answer.'
 ],
 internal_commercial_feature_needs_visibility_audit:[
  'Confirm whether the workflow is internal only; avoid publishing customer or prospect data.',
  'Inspect real feature availability and permissions before authoring any public guide.'
 ],
 possible_existing_guide_needs_semantic_audit:[
  'Compare the named public guide suggestion to actual UI and user intent; lexical overlap is NOT evidence.',
  'Check live sitemap and permissions before proposing a new response.'
 ],
 no_matching_public_guide_needs_product_audit:[
  'Determine whether the feature exists in current code and for which roles/plans.',
  'Only author a public guide if implemented and safe; otherwise record justified abstention.'
 ]
});
/**
 * @param {{bank:object,triage:object,knownMismatches:object[]}} args
 */
export function buildAbstentionReviewQueue({bank,triage,knownMismatches}){
 if(bank?.cases?.length!==1000||bank?.categories?.length!==50||
    triage?.rows?.length!==1000||!Array.isArray(knownMismatches))
  throw Error('ABSTENTION_REVIEW_REQUIRES_1000_QUESTIONS');
 const categories=new Map(bank.categories.map(x=>[x.id,x.name]));
 const bankById=new Map(bank.cases.map(x=>[x.id,x]));
 const sourceReviewById=new Map();
 for(const entry of knownMismatches){
  if(!Number.isInteger(entry.id)||sourceReviewById.has(entry.id)||
     !bankById.has(entry.id)||entry.question!==bankById.get(entry.id).question||
     !/^https:\/\/garciloga\.com\/guias\/[a-z0-9-]+$/.test(entry.sourceUrl))
   throw Error('INVALID_SOURCE_REVIEW_RECORD');
  sourceReviewById.set(entry.id,entry);
 }
 if(bankById.size!==1000||categories.size!==50)throw Error('INVALID_BANK_IDS');
 const ids=new Set();
 const rows=[];
 for(const item of triage.rows){
  const original=bankById.get(item.id);
  if(ids.has(item.id)||!original||item.question!==original.question||
     item.categoryId!==original.categoryId||
     typeof item.scopeAllowed!=='boolean')
   throw Error('INVALID_TRIAGE_ALIGNMENT');
  ids.add(item.id);
  if(item.reviewed!==false||item.factualCorrect!==null||
     item.featureImplemented!==null||item.publicSourceVerified!==null||
     item.humanDecision!==null)
   throw Error('TRIAGE_MUST_NOT_BE_PREAPPROVED');
  if(item.answerCandidate){
   if(item.retrievalStatus!=='grounded_excerpt'||sourceReviewById.has(item.id))
    throw Error('CANDIDATE_ABSTENTION_CONFLICT');
   continue;
  }
  if(item.retrievalStatus!=='insufficient_evidence')
   throw Error('INVALID_ABSTENTION_STATUS');
  const known=sourceReviewById.get(item.id);
  let lane;
  if(item.scopeAllowed===false)lane=ABSTENTION_REVIEW_LANES[0];
  else if(known)lane=ABSTENTION_REVIEW_LANES[1];
  else if(item.state==='internal_or_commercial_workflow_review')lane=ABSTENTION_REVIEW_LANES[2];
  else if((item.relatedGuideHints??[]).length>0)lane=ABSTENTION_REVIEW_LANES[3];
  else lane=ABSTENTION_REVIEW_LANES[4];
  const priority=priorityFor(item.categoryId);
  if(!VALID_PRIORITIES.has(priority))throw Error('INVALID_PRIORITY');
  rows.push({
   id:item.id,categoryId:item.categoryId,category:categories.get(item.categoryId),
   question:item.question,priority,lane,scopeAllowed:item.scopeAllowed,
   suggestedGuideSlugs:(item.relatedGuideHints??[]).map(h=>h.slug),
   rejectedSourceUrl:known?.sourceUrl??null,
   rejectedSourceReason:known?.reason??null,
   verificationNeeded:validationTasks[lane],
   humanReviewed:false,independentReviewers:[],verifiedDecision:null,
   actualFeatureVerified:null,livePublicSourceVerified:null,
   approved:false,certified:false
  });
 }
 if(ids.size!==1000||rows.length!==triage.rows.filter(x=>!x.answerCandidate).length)
  throw Error('REVIEW_QUEUE_COVERAGE_MISMATCH');
 for(const id of sourceReviewById.keys())if(!rows.some(x=>x.id===id))
  throw Error('KNOWN_MISMATCH_MUST_STAY_ABSTAINED');
 rows.sort((a,b)=>a.priority.localeCompare(b.priority)||a.id-b.id);
 const byLane=Object.fromEntries(ABSTENTION_REVIEW_LANES.map(x=>[x,rows.filter(r=>r.lane===x).length]));
 const byPriority=Object.fromEntries([...VALID_PRIORITIES].map(x=>[x,rows.filter(r=>r.priority===x).length]));
 return {
  schemaVersion:1,total:rows.length,questionBankTotal:1000,
  answerCandidatesExcluded:1000-rows.length,knownNonresponsiveSourcePairs:knownMismatches.length,
  independentlyVerified:0,livePublishedSourceVerified:0,
  allRowsNeedHumanValidation:true,usedForTraining:false,
  note:'These are prioritization lanes and hypotheses only, NOT independently verified abstention decisions.',
  byLane,byPriority,rows
 };
}

/** Safe, plain CSV for offline human review. Formula-like cells are escaped. */
export function abstentionReviewCsv(report){
 if(!report||!Array.isArray(report.rows))throw Error('INVALID_ABSTENTION_REPORT');
 const fields=['id','categoryId','priority','lane','question',
  'suggestedGuideSlugs','rejectedSourceUrl','humanReviewed','certified'];
 const cell=value=>{
  const raw=Array.isArray(value)?value.join('|'):String(value??'');
  const protectedValue=/^[\s]*[=+@-]/u.test(raw)?"'"+raw:raw;
  return '"'+protectedValue.replace(/"/g,'""')+'"';
 };
 return [fields.join(','),...report.rows.map(r=>
  fields.map(key=>cell(r[key])).join(','))].join('\n')+'\n';
}
