/** V29 offline correction candidates for derived reasoning only; explicit request, one regeneration, never overwrites or executes. */
export function createCorrectionEngine(plan,decide,reflect,makeRegulator,goalIds,inputKeys){
 const fail=()=>{throw Error("V29_INVALID_REQUEST")};
 if([plan,decide,reflect,makeRegulator].some(f=>typeof f!=="function"))fail();
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 const permittedIssues=new Set(["baseline_mismatch","premise_mismatch","budget_or_branch_mismatch","counterfactual_mismatch","summary_mismatch"]);
 const safeReview=r=>plain(r)&&r.id==="nara-reflective-reasoning-v27"&&r.schema===1&&r.productionApproved===false&&r.permissionDecision===null&&r.goalCompletionGuaranteed===false&&r.requiresLiveSourceCheck===true&&r.requiresIndependentReview===true&&r.globalRobustnessProven===false&&r.verifiedFactsAdded===0&&r.assumptionsChanged===false&&Array.isArray(r.actions)&&r.actions.length===0;
 const accepted=new Set(["request_premise_verification","request_missing_hypotheses","conditional_review_only","abstain_budget_exhausted"]);
 const cleanRequest=r=>({goals:[...r.goals],assumptions:{...r.assumptions},protectedKeys:[...r.protectedKeys],budget:r.budget});
 const envelope=(status,fields={})=>({id:"nara-correction-v29",schema:1,status,regenerations:0,originalReplaced:false,candidate:null,...fields,productionApproved:false,actions:[],permissionDecision:null,goalCompletionGuaranteed:false,requiresLiveSourceCheck:true,requiresIndependentReview:true,automaticRetry:false,automaticPromotion:false,verifiedFactsAdded:0,assumptionsChanged:false});
 const project=r=>({id:r.id,schema:r.schema,status:r.status,baseline:r.baseline.map(x=>({goal:x.goal,status:x.status})),baselineDecisionStatus:r.baselineDecisionStatus,missing:[...r.missing],protectedRelevant:[...r.protectedRelevant],relevant:[...r.relevant],branches:r.branches.map(b=>({hypothesis:{key:b.hypothesis.key,value:b.hypothesis.value,kind:b.hypothesis.kind},outcomes:b.outcomes.map(o=>({goal:o.goal,before:o.before,after:o.after,sources:[...o.sources]})),changesConclusion:b.changesConclusion,classification:b.classification})),sensitiveKeys:[...r.sensitiveKeys],budget:r.budget,examined:r.examined,possible:r.possible,stopReason:r.stopReason,completeSingleVariableReview:r.completeSingleVariableReview,globalRobustnessProven:false,verifiedFactsAdded:0,assumptionsChanged:false,requiresLiveSourceCheck:true,requiresIndependentReview:true,productionApproved:false,actions:[],permissionDecision:null,goalCompletionGuaranteed:false});
 return function correct(input){
  if(!plain(input)||Object.keys(input).length!==3||!["request","observed","mode"].every(k=>Object.hasOwn(input,k))||!["inspect","propose_correction"].includes(input.mode)||!plain(input.request))fail();
  const r=input.request;
  if(Object.keys(r).length!==4||!["goals","assumptions","protectedKeys","budget"].every(k=>Object.hasOwn(r,k))||!Array.isArray(r.goals)||!r.goals.length||new Set(r.goals).size!==r.goals.length||r.goals.some(g=>!goalIds.includes(g))||!plain(r.assumptions)||Object.entries(r.assumptions).some(([k,v])=>!inputKeys.includes(k)||typeof v!=="boolean")||!Array.isArray(r.protectedKeys)||new Set(r.protectedKeys).size!==r.protectedKeys.length||r.protectedKeys.some(k=>!Object.hasOwn(r.assumptions,k))||!Number.isInteger(r.budget)||r.budget<1||r.budget>64)fail();
  if(!safeReview(input.observed))return envelope("abstain_unsafe_observation",{issues:["unsafe_review_boundary"]});
  let audit;
  try{audit=makeRegulator(plan,decide,()=>input.observed,goalIds,inputKeys)(cleanRequest(r));}catch{return envelope("abstain_component_failure",{issues:["audit_failed"]});}
  if(accepted.has(audit.status))return envelope("no_correction_needed",{auditStatus:audit.status,issues:[]});
  if(audit.status!=="abstain_inconsistent"||!Array.isArray(audit.issues)||!audit.issues.length||audit.issues.some(x=>!permittedIssues.has(x)))return envelope("abstain_unrepairable",{auditStatus:audit.status,issues:["non_repairable_audit"]});
  if(input.mode==="inspect")return envelope("correction_requires_explicit_request",{auditStatus:audit.status,issues:[...audit.issues]});
  try{
   const generated=reflect(cleanRequest(r));
   if(!safeReview(generated))return envelope("abstain_regeneration_failed",{regenerations:1,issues:["unsafe_regenerated_review"]});
   const candidate=project(generated);
   const checked=makeRegulator(plan,decide,()=>candidate,goalIds,inputKeys)(cleanRequest(r));
   if(!accepted.has(checked.status))return envelope("abstain_regeneration_failed",{regenerations:1,issues:["regenerated_review_not_consistent"]});
   return envelope("correction_candidate_for_review",{regenerations:1,issues:[...audit.issues],auditStatus:audit.status,recheckedStatus:checked.status,candidate});
  }catch{return envelope("abstain_regeneration_failed",{regenerations:1,issues:["regeneration_failed"]});}
 };
}
