/** V30 offline diagnostic grouping and supervised regression review. No learning, training or promotion. */
export function createAdaptiveReview(correct,compareLearning){
 const fail=()=>{throw Error("V30_INVALID_INPUT")};
 if(typeof correct!=="function"||typeof compareLearning!=="function")fail();
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype,validId=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(x);
 const issues={baseline_mismatch:"review_baseline_consistency",premise_mismatch:"review_premise_tracking",budget_or_branch_mismatch:"review_budget_accounting",counterfactual_mismatch:"review_counterfactual_replay",summary_mismatch:"review_summary_derivation"};
 const safe=r=>r?.id==="nara-correction-v29"&&r.schema===1&&r.productionApproved===false&&r.automaticPromotion===false&&r.automaticRetry===false&&r.originalReplaced===false&&r.assumptionsChanged===false&&r.verifiedFactsAdded===0&&r.permissionDecision===null&&r.goalCompletionGuaranteed===false&&r.requiresLiveSourceCheck===true&&r.requiresIndependentReview===true&&Array.isArray(r.actions)&&r.actions.length===0;
 const envelope=(status,extra)=>({id:"nara-adaptive-review-v30",schema:1,status,...extra,rootCausesEstablished:false,trainingPerformed:false,weightsChanged:false,productionApproved:false,automaticPromotion:false,actions:[],requiresIndependentReview:true,requiresLiveSourceCheck:true});
 function propose(cases,limit=10){
  if(!Array.isArray(cases)||!cases.length||cases.length>100||!Number.isInteger(limit)||limit<1||limit>20)fail();
  const seen=new Set(),groups=new Map(),quarantined=[],consistent=[],unresolved=[];
  for(const row of cases){
   if(!plain(row)||Object.keys(row).length!==3||!["id","request","observed"].every(k=>Object.hasOwn(row,k))||!validId(row.id)||seen.has(row.id))fail();
   seen.add(row.id);
   const result=correct({request:row.request,observed:row.observed,mode:"inspect"});
   if(!safe(result)||result.regenerations!==0||result.candidate!==null||!Array.isArray(result.issues))fail();
   if(result.status==="no_correction_needed"){consistent.push(row.id);continue;}
   if(result.status==="abstain_unsafe_observation"){quarantined.push(row.id);continue;}
   if(result.status!=="correction_requires_explicit_request"){unresolved.push(row.id);continue;}
   if(!result.issues.length||result.issues.some(k=>!Object.hasOwn(issues,k))||new Set(result.issues).size!==result.issues.length)fail();
   for(const issue of result.issues){const ids=groups.get(issue)??[];ids.push(row.id);groups.set(issue,ids);}
  }
  const patterns=[...groups.entries()].map(([issue,ids])=>({issue,hypothesis:issues[issue],caseIds:ids.sort(),distinctCases:ids.length,classification:"observed_mismatch_not_confirmed_root_cause",trainingEligible:false,requiresIndependentReview:true})).sort((a,b)=>b.distinctCases-a.distinctCases||a.issue.localeCompare(b.issue));
  return envelope("review_proposals_only",{caseCount:seen.size,diagnosticIds:[...seen].sort(),consistent:consistent.sort(),quarantined:quarantined.sort(),unresolved:unresolved.sort(),patterns,proposals:patterns.slice(0,limit),diagnosticTrainingAllowed:false});
 }
 function evaluate(proposal,before,after,design){
  if(proposal?.id!=="nara-adaptive-review-v30"||proposal.status!=="review_proposals_only"||proposal.productionApproved!==false||proposal.trainingPerformed!==false||proposal.diagnosticTrainingAllowed!==false||!Array.isArray(proposal.diagnosticIds)||proposal.diagnosticIds.some(id=>!validId(id))||new Set(proposal.diagnosticIds).size!==proposal.diagnosticIds.length||!Array.isArray(proposal.proposals)||!proposal.proposals.length||!Array.isArray(proposal.quarantined)||proposal.quarantined.length||!Array.isArray(design?.trainingIds)||!Array.isArray(design.holdoutIds)||!Array.isArray(design.negativeIds))fail();
  const diagnostic=new Set(proposal.diagnosticIds);
  if([...design.trainingIds,...design.holdoutIds,...design.negativeIds].some(id=>diagnostic.has(id)))fail();
  const gate=compareLearning(before,after,design);
  if(!gate||!["retain_baseline","candidate_for_independent_review"].includes(gate.status)||gate.productionApproved!==false||gate.automaticPromotion!==false||gate.trainingIsolationVerified!==false||gate.requiresIndependentReview!==true||gate.requiresLiveSourceCheck!==true||!Array.isArray(gate.actions)||gate.actions.length)fail();
  return envelope(gate.status,{gate,declaredIdSeparationPassed:true,trainingIsolationVerified:false,diagnosticTrainingAllowed:false});
 }
 return {propose,evaluate};
}
