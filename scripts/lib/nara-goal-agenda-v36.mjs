/** V36 offline agenda proposals derived from historical diagnostics and fixed editorial priorities. */
export function createGoalAgenda(reflection,planLearning,identityReport,environmentReport,provenance){
 const fail=()=>{throw Error("V36_INVALID_EVIDENCE")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 if(typeof planLearning!=="function"||reflection?.id!=="nara-reflective-memory-v19"||reflection.schema!==1||reflection.limitations?.productionApproved!==false||reflection.limitations?.automaticLearning!==false||reflection.limitations?.liveVerified!==false||reflection.limitations?.subjectiveConsciousness!=="not_demonstrated"||!Array.isArray(reflection.rows)||!Array.isArray(reflection.categories)||!plain(provenance)||!["audit","special","identity","environment"].every(k=>/^[a-f0-9]{40}$/.test(provenance[k]??"")))fail();
 if(identityReport?.id!=="nara-v33-executed-diagnostic"||identityReport.schema!==1||identityReport.productionApproved!==false||identityReport.liveVerified!==false||identityReport.subjectiveConsciousness!=="not_demonstrated"||identityReport.consciousnessPercent!==null||environmentReport?.id!=="nara-v34-executed-diagnostic"||environmentReport.schema!==1||environmentReport.productionApproved!==false||environmentReport.liveVerified!==false||environmentReport.tenantStateKnown!==false||environmentReport.operationalState!=="unknown_not_observed")fail();
 const s=reflection.summary,c=identityReport.historicalCoverage,e=environmentReport.catalog;
 if(s?.total!==1000||s.candidatesAfter!==c?.candidate||s.total!==c.total||s.independentCertified!==c.independentCertified||s.unresolvedRetained!==s.total-s.candidatesAfter||reflection.categories.length!==c.categoryTotal||s.categoriesWithNoCandidate!==c.categoryTotal-c.categories||!e||!["guides","faqTotal","matched","unmatched"].every(k=>Number.isInteger(e[k])&&e[k]>=0)||e.faqTotal!==e.matched+e.unmatched||e.guides<1||e.faqTotal<1)fail();
 const counts=reflection.lanes;
 if(!plain(counts)||Object.values(counts).some(n=>!Number.isInteger(n)||n<0)||Object.values(counts).reduce((a,b)=>a+b,0)!==s.total)fail();
 const seed=planLearning(reflection,30);
 if(seed?.id!=="nara-supervised-learning-plan-v20"||seed.productionApproved!==false||seed.automaticPromotion!==false||seed.bankTrainingAllowed!==false||!Array.isArray(seed.actions)||seed.actions.length||!Array.isArray(seed.tasks)||seed.tasks.some(t=>t.trainingEligible!==false||t.requiresIndependentReview!==true)||seed.eligibleReviewTasks+seed.heldForCandidateReview+seed.heldForGuardReview!==s.total||seed.heldForCandidateReview!==s.candidatesAfter||seed.heldForGuardReview!==(counts.guard_review_no_override??0))fail();
 const catalog=[
 {id:"preserve_guard_boundaries",priority:0,count:seed.heldForGuardReview,unit:"guarded_cases",dependsOn:[],task:"review_without_override"},
 {id:"reverify_public_sources",priority:1,count:e.guides,unit:"historical_guides_not_live_reverified",dependsOn:[],task:"independent_public_source_reverification"},
 {id:"resolve_index_discrepancies",priority:2,count:e.unmatched,unit:"historical_faq_mismatches",dependsOn:["reverify_public_sources"],task:"inspect_and_reconcile_documentary_drift"},
 {id:"review_documentary_cases",priority:3,count:seed.eligibleReviewTasks,unit:"eligible_historical_review_cases",dependsOn:["reverify_public_sources"],task:"review_evidence_and_scope"},
 {id:"run_integrated_bank",priority:4,count:s.total,unit:"evaluation_cases",dependsOn:["reverify_public_sources","resolve_index_discrepancies"],task:"run_full_integrated_regression"},
 {id:"certify_candidates",priority:5,count:s.candidatesAfter-s.independentCertified,unit:"uncertified_historical_candidates",dependsOn:["run_integrated_bank"],task:"independent_candidate_certification"}
 ].filter(x=>x.count>0);
 const active=new Set(catalog.map(x=>x.id));
 const agenda=catalog.map(x=>({...x,dependsOn:x.dependsOn.filter(k=>active.has(k)),state:x.dependsOn.some(k=>active.has(k))?"blocked_by_review_dependencies":"proposed_for_review",executionAllowed:false,trainingEligible:false,requiresIndependentReview:true}));
 const sample=seed.tasks.map(t=>({caseId:t.caseId,categoryId:t.categoryId,lane:t.lane,task:t.task,trainingEligible:false}));
 const clone=x=>JSON.parse(JSON.stringify(x));
 return function propose(request){
  if(!plain(request)||Object.keys(request).length!==1||!Number.isInteger(request.limit)||request.limit<1||request.limit>20)fail();
  return {id:"nara-goal-agenda-v36",schema:1,status:"proposed_goals_only",policy:"fixed_editorial_priority_guard_sources_regression",goalCount:agenda.length,goals:clone(agenda.slice(0,request.limit)),deferredGoalCount:Math.max(0,agenda.length-request.limit),historicalGap:{unresolved:s.unresolvedRetained,eligibleReview:seed.eligibleReviewTasks,guarded:seed.heldForGuardReview,uncertifiedCandidates:s.candidatesAfter-s.independentCertified,categoriesWithoutCandidate:s.categoriesWithNoCandidate},reviewSample:clone(sample),provenance:clone(provenance),liveVerified:false,automaticExecution:false,automaticLearning:false,productionApproved:false,actions:[],requiresIndependentReview:true,requiresLiveSourceCheck:true,subjectiveConsciousness:"not_demonstrated"};
 };
}
