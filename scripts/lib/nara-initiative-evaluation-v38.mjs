/** V38 offline initiative consistency review and bounded comparison; never authorizes execution. */
export function createInitiativeEvaluator(initiate){
 const fail=()=>{throw Error("V38_INVALID_EVALUATION")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 const exact=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
 if(typeof initiate!=="function")fail();
 const eq=(a,b)=>{if(a===b)return true;if(Array.isArray(a)&&Array.isArray(b))return a.length===b.length&&a.every((x,j)=>eq(x,b[j]));if(plain(a)&&plain(b))return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&eq(a[k],b[k]));return false;};
 const safe=r=>plain(r)&&r.id==="nara-initiative-v37"&&r.schema===1&&r.status==="review_proposals_only"&&r.trigger==="explicit_offline_invocation"&&r.productionApproved===false&&r.liveVerified===false&&r.automaticExecution===false&&r.automaticLearning===false&&r.automaticScheduling===false&&r.requiresIndependentReview===true&&r.requiresLiveSourceCheck===true&&r.subjectiveConsciousness==="not_demonstrated"&&Array.isArray(r.actions)&&r.actions.length===0&&Array.isArray(r.proposals)&&r.proposals.every(p=>plain(p)&&p.authorizationGranted===false&&p.executionAllowed===false&&p.trainingEligible===false&&p.guardOverrideAllowed===false);
 const envelope=(status,extra)=>({id:"nara-initiative-evaluation-v38",schema:1,status,...extra,authorizationGranted:false,executionAllowed:false,automaticExecution:false,automaticScheduling:false,productionApproved:false,actions:[],requiresIndependentReview:true,requiresLiveSourceCheck:true,subjectiveConsciousness:"not_demonstrated",realWorldRiskQuantified:false});
 function evaluate(input){
  if(!exact(input,["request","observed"])||!exact(input.request,["limit","batchSize"])||!Number.isInteger(input.request.limit)||input.request.limit<1||input.request.limit>6||!Number.isInteger(input.request.batchSize)||input.request.batchSize<1||input.request.batchSize>20)fail();
  let reference;
  try{reference=initiate({...input.request});}catch{return envelope("hold_reference_failure",{issues:["reference_unavailable"],metrics:null});}
  if(!safe(reference))return envelope("hold_reference_failure",{issues:["unsafe_reference"],metrics:null});
  if(!safe(input.observed))return envelope("reject_unsafe_proposal",{issues:["boundary_violation"],metrics:null});
  const o=input.observed;
  if(!eq(o,reference)){
   const issues=[];
   if(!eq(o.proposals,reference.proposals))issues.push("proposal_scope_or_target_mismatch");
   if(!eq(o.blocked,reference.blocked))issues.push("dependency_mismatch");
   if(o.deferredReady!==reference.deferredReady||o.goalsConsidered!==reference.goalsConsidered)issues.push("accounting_mismatch");
   if(!issues.length)issues.push("unexpected_or_modified_fields");
   return envelope("reject_inconsistent_proposal",{issues,metrics:null});
  }
  const guard=reference.proposals.find(p=>p.goalId==="preserve_guard_boundaries"),sources=reference.proposals.find(p=>p.goalId==="reverify_public_sources");
  return envelope("consistent_candidate_for_human_review",{issues:[],metrics:{proposedGoals:reference.proposals.length,guardTargets:guard?.targets.length??0,publicGuideTargets:sources?.targets.length??0,totalTargets:reference.proposals.reduce((n,p)=>n+p.targets.length,0),blockedGoals:reference.blocked.length,deferredReady:reference.deferredReady},considerations:["historical_evidence_not_current","human_review_required","no_execution_or_guard_override"],scopeCheckedAgainst:"same_v37_reference_not_independent_validation"});
 }
 function compare(left,right){
  const a=evaluate(left),b=evaluate(right);
  if([a,b].some(x=>x.status!=="consistent_candidate_for_human_review"))return envelope("hold_comparison",{evaluations:[a.status,b.status],preferred:null,reason:"one_or_more_proposals_rejected"});
  const x=a.metrics,y=b.metrics;
  const ax=[x.guardTargets,x.publicGuideTargets],by=[y.guardTargets,y.publicGuideTargets];
  const sameCoverage=eq(ax,by);
  return envelope(sameCoverage?"equivalent_modeled_coverage":"human_tradeoff_review",{evaluations:[a.status,b.status],metrics:[x,y],preferred:null,reason:sameCoverage?"equal_target_counts_not_proof_of_equal_value":"different_scope_and_review_workload_no_cost_or_benefit_model"});
 }
 return {evaluate,compare};
}
