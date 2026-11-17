/**
 * Read-only, offline comparison of a frozen 1000-question retrieval baseline
 * and a new real siteAnswerTrained execution. This is NOT a quality score.
 * It never upgrades an excerpt or an abstention to "certified".
 */
const cited=row=>row?.retrievalStatus==='grounded_excerpt';
const allowedIntegrity=new Set(['verbatim_source_match','not_applicable']);

export function compareCustomerCoverage({bank,baseline,current,exactFaqRows,knownMismatches,faqByQuestion}){
 if(bank?.cases?.length!==1000||baseline?.rows?.length!==1000||
   current?.length!==1000||!Array.isArray(exactFaqRows)||!Array.isArray(knownMismatches))
  throw Error('INVALID_1000_COVERAGE_INPUT');
 const base=new Map(baseline.rows.map(r=>[r.id,r]));
 const latest=new Map(current.map(r=>[r.id,r]));
 if(base.size!==1000||latest.size!==1000)throw Error('DUPLICATE_COVERAGE_ID');
 const questions=new Map(bank.cases.map(q=>[q.id,q]));
 const exact=new Map(exactFaqRows.map(r=>[r.id,r]));
 const blocked=new Map(knownMismatches.map(r=>[r.id,r]));
 if(exact.size!==exactFaqRows.length||blocked.size!==knownMismatches.length)
  throw Error('DUPLICATE_GUARD_ID');
 const transitions=[];
 const totals={
  oldCandidates:0,oldAbstentions:0,newCandidates:0,newAbstentions:0,
  newlyCited:0,lostCitations:0,retainedCitations:0,stillAbstained:0,
  changedCitedSource:0,sourceIntegrityFailures:0,unsafeKnownSourcePairs:0,
  newCandidateWithRiskFlags:0
 };
 const exactFaqOutcomes=[];
 for(const q of bank.cases){
  const before=base.get(q.id),after=latest.get(q.id);
  if(!before||!after||q.question!==before.question||q.question!==after.question||
     q.categoryId!==before.categoryId||q.categoryId!==after.categoryId)
   throw Error('INVALID_COVERAGE_ALIGNMENT:'+q.id);
  const oldCited=before.state==='answer_candidate_needs_semantic_review';
  if(oldCited!==before.answerCandidate || oldCited!==(before.retrievalStatus==='grounded_excerpt'))
   throw Error('INVALID_BASELINE_CANDIDATE:'+q.id);
  if(!['grounded_excerpt','insufficient_evidence'].includes(after.retrievalStatus))
   throw Error('UNRECOGNIZED_RETRIEVAL_STATUS:'+q.id);
  const newCited=cited(after);
  if(newCited&&typeof after.sourceUrl!=='string')
   throw Error('MISSING_SOURCE_URL:'+q.id);
  if(!newCited&&after.sourceUrl!==null)
   throw Error('UNEXPECTED_ABSTENTION_SOURCE:'+q.id);
  if(!allowedIntegrity.has(after.sourceIntegrity))
   totals.sourceIntegrityFailures++;
  if(newCited&&after.sourceIntegrity!=='verbatim_source_match')
   totals.sourceIntegrityFailures++;
  if(!newCited&&after.sourceIntegrity!=='not_applicable')
   totals.sourceIntegrityFailures++;
  totals[oldCited?'oldCandidates':'oldAbstentions']++;
  totals[newCited?'newCandidates':'newAbstentions']++;
  const transition=oldCited?(newCited?'retainedCitations':'lostCitations'):
   (newCited?'newlyCited':'stillAbstained');
  totals[transition]++;
  if(oldCited&&newCited&&before.citedUrl!==after.sourceUrl)totals.changedCitedSource++;
  const blockedPair=blocked.get(q.id);
  const unsafeKnownSource=Boolean(blockedPair&&newCited&&after.sourceUrl===blockedPair.sourceUrl);
  if(unsafeKnownSource)totals.unsafeKnownSourcePairs++;
  if(!oldCited&&newCited&&after.riskFlags?.length)totals.newCandidateWithRiskFlags++;
  const record={
   id:q.id,categoryId:q.categoryId,transition,oldSource:before.citedUrl??null,
   currentStatus:after.retrievalStatus,currentSource:after.sourceUrl,
   sourceIntegrity:after.sourceIntegrity,knownMismatchedSourceViolation:unsafeKnownSource,
   humanReviewed:false,certified:false
  };
  const faq=exact.get(q.id);
  if(faq){
   const author=faqByQuestion?.get(q.id);
   if(!author||author.slug!==faq.guideSlug||author.q!==faq.faqQuestion)
    throw Error('EXACT_FAQ_SOURCE_CHANGED:'+q.id);
   let finding='not_retrieved';
   if(newCited){
    if(after.sourceUrl!==faq.sourceGuideUrl)finding='wrong_source';
    else if(after.sourceIntegrity!=='verbatim_source_match'||
      !String(after.candidateExcerpt??'').includes(author.q+' '+author.a))
     finding='wrong_or_incomplete_excerpt';
    else finding='quoted_expected_faq';
   }
   record.exactFaqFinding=finding;
   exactFaqOutcomes.push({id:q.id,expectedGuide:faq.guideSlug,sourceUrl:after.sourceUrl,
    finding,independentlyCertified:false});
  }
  transitions.push(record);
 }
 const exactSummary=Object.fromEntries(
  ['quoted_expected_faq','not_retrieved','wrong_source','wrong_or_incomplete_excerpt']
   .map(k=>[k,exactFaqOutcomes.filter(x=>x.finding===k).length])
 );
 const consistent=totals.oldCandidates+totals.oldAbstentions===1000&&
  totals.newCandidates+totals.newAbstentions===1000&&
  totals.newlyCited+totals.lostCitations+totals.retainedCitations+
   totals.stillAbstained===1000;
 if(!consistent||exactFaqOutcomes.length!==exactFaqRows.length)
  throw Error('COVERAGE_RECONCILIATION_FAILED');
 return {
  schemaVersion:1,basis:'Offline real retrieval results from local source guides; NOT public HTTP evidence',
  total:1000,totals,exactFaq:{total:exactFaqRows.length,summary:exactSummary,outcomes:exactFaqOutcomes},
  forbiddenPairs:knownMismatches.length,
  blockedForReview:totals.sourceIntegrityFailures>0||totals.unsafeKnownSourcePairs>0,
  independentlyCertified:0,humanReviewed:0,liveWebsiteVerified:false,
  candidateCorrectnessVerified:false,productionApproved:false,
  disclaimer:'A cited literal excerpt is a retrieval candidate, never certified factual correctness.',
  transitions
 };
}
