/** V48 offline error analysis and separate review lanes. No automatic learning. */
export function analyzePrior(report){
 const fail=()=>{throw Error("V48_INVALID_PRIOR")};
 if(report?.id!=="nara-v47-executed-diagnostic"||report.productionApproved!==false||!Array.isArray(report.rows)||report.rows.length!==24||new Set(report.rows.map(r=>r.id)).size!==24)fail();
 const rows=report.rows.map(r=>{
  if(typeof r.expected!=="string"||!Array.isArray(r.baseline)||!Array.isArray(r.lexical)||!Array.isArray(r.selected)||r.overlap!==false||r.existingAnswer!==false)fail();
  const before=r.baseline.includes(r.expected),after=r.selected.includes(r.expected);
  return {id:r.id,transition:before?(after?"retained":"lost"):(after?"gained":"unresolved"),observedCondition:before&&!after&&!r.lexical.length?"lexical_filter_removed_baseline":!before&&!after&&r.status==="existing_route_preserved"?"existing_route_held":"other_observed_outcome"};
 });
 const count=k=>rows.filter(r=>r.transition===k).length;
 return {retained:count("retained"),lost:count("lost"),gained:count("gained"),unresolved:count("unresolved"),lexicalFilterLosses:rows.filter(r=>r.observedCondition==="lexical_filter_removed_baseline").length,rows,rootCauseIndependentlyVerified:false};
}
export function createReviewLanes({preview,select}){
 const fail=()=>{throw Error("V48_INVALID_REVIEW_LANES")};
 if(typeof preview!=="function"||typeof select!=="function")fail();
 const safe=r=>r?.productionApproved===false&&r.requiresLiveSourceCheck===true&&r.neuralUsed===false&&Array.isArray(r.actions)&&r.actions.length===0;
 return q=>{
  if(typeof q!=="string"||!q.trim()||q.length>280)fail();
  const b=preview(q),v=select(q);
  if(!safe(b)||!safe(v)||v.id!=="nara-source-selection-v47"||v.answer!==null||v.semanticContradictionEstablished!==false||!Array.isArray(b.internalHints)||!Array.isArray(v.candidates)||v.candidates.length>3)fail();
  const finish=(status,original=[],additional=[])=>({id:"nara-review-lanes-v48",schema:1,status,original,additional,answer:null,sources:[],actions:[],productionApproved:false,requiresLiveSourceCheck:true,requiresIndependentReview:true,neuralUsed:false,automaticLearning:false,automaticPromotion:false,subjectiveConsciousness:"not_demonstrated"});
  if(b.status!=="insufficient_evidence"||b.reason!=="unverified_intent"||b.answer!==null){if(v.candidates.length||v.status!=="existing_route_preserved")fail();return finish("existing_route_preserved");}
  const base=b.internalHints.slice(0,3).map(x=>x.slug),extra=v.candidates.map(x=>x.slug);
  if([...base,...extra].some(s=>typeof s!=="string"||!/^[a-z0-9-]+$/.test(s))||new Set(base).size!==base.length||new Set(extra).size!==extra.length||v.candidates.some(x=>x.kind!=="internal_review_candidate_not_answer"))fail();
  const original=base.map(slug=>({slug,kind:"original_internal_hint_not_answer"})),additional=v.candidates.filter(x=>!base.includes(x.slug)).map(x=>({slug:x.slug,faqIndex:x.faqIndex,kind:"additional_internal_review_only"}));
  return finish(original.length||additional.length?"review_only":"no_review_candidates",original,additional);
 };
}
