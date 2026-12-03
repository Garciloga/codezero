/** V28 offline independent replay of bounded review; no operational recommendation or retries. */
export function createRegulator(plan,decide,reflect,goalIds,inputKeys){
 const fail=()=>{throw Error("V28_INVALID_REVIEW")};
 if([plan,decide,reflect].some(f=>typeof f!=="function")||!Array.isArray(goalIds)||!goalIds.length||new Set(goalIds).size!==goalIds.length||!Array.isArray(inputKeys)||!inputKeys.length||new Set(inputKeys).size!==inputKeys.length)fail();
 const allowed=new Set(goalIds),keys=new Set(inputKeys),states=new Set(["modeled_blocker_present","modeled_blocker_not_established","documented_effect_conditional","documented_effect_not_established","more_information_required"]);
 const safe=r=>r?.productionApproved===false&&r.goalCompletionGuaranteed===false&&r.permissionDecision===null&&r.requiresLiveSourceCheck===true&&r.requiresIndependentReview===true&&Array.isArray(r.actions)&&r.actions.length===0;
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 return function regulate(request){
  if(!plain(request)||Object.keys(request).length!==4||!["goals","assumptions","protectedKeys","budget"].every(k=>Object.hasOwn(request,k))||!Array.isArray(request.goals)||!request.goals.length||new Set(request.goals).size!==request.goals.length||request.goals.some(g=>!allowed.has(g))||!plain(request.assumptions)||Object.entries(request.assumptions).some(([k,v])=>!keys.has(k)||typeof v!=="boolean")||!Array.isArray(request.protectedKeys)||new Set(request.protectedKeys).size!==request.protectedKeys.length||request.protectedKeys.some(k=>!Object.hasOwn(request.assumptions,k))||!Number.isInteger(request.budget)||request.budget<1||request.budget>64)fail();
  const {goals,assumptions,protectedKeys,budget}=request,issues=[];
  const envelope=(status,extra={})=>({id:"nara-regulation-v28",schema:1,status,...extra,productionApproved:false,actions:[],permissionDecision:null,goalCompletionGuaranteed:false,requiresLiveSourceCheck:true,requiresIndependentReview:true,automaticRetry:false,globalRobustnessProven:false});
  const read=(goal,x)=>{const r=plan(goal,{...x});if(!safe(r)||r.goalId!==goal||!states.has(r.status)||!Array.isArray(r.trace)||!r.trace.length||!r.trace.every(t=>plain(t.conditions)&&t.evidence?.url==="https://garciloga.com/guias/"+t.evidence?.slug&&/^[a-f0-9]{40}$/.test(t.evidence?.blobSha??"")))throw Error("invalid_plan");return r;};
  try{
   const initial=goals.map(g=>read(g,assumptions)),base=initial.map(r=>({goal:r.goalId,status:r.status}));
   const relevant=[...new Set(initial.flatMap(r=>r.trace.flatMap(t=>Object.keys(t.conditions).filter(k=>keys.has(k)))))].sort();
   const missing=relevant.filter(k=>!Object.hasOwn(assumptions,k)),locked=relevant.filter(k=>protectedKeys.includes(k));
   const scenarios=relevant.filter(k=>!locked.includes(k)).flatMap(k=>Object.hasOwn(assumptions,k)?[{key:k,value:!assumptions[k],kind:"challenge_declared_hypothesis"}]:[{key:k,value:false,kind:"complete_missing_hypothesis"},{key:k,value:true,kind:"complete_missing_hypothesis"}]);
   const expected=scenarios.slice(0,budget);
   const decision=decide({goals:[...goals],assumptions:{...assumptions},protectedKeys:[...protectedKeys]});
   const review=reflect({goals:[...goals],assumptions:{...assumptions},protectedKeys:[...protectedKeys],budget});
   if(!safe(decision)||decision.id!=="nara-contextual-decision-v23"||!safe(review)||review.id!=="nara-reflective-reasoning-v27"||review.globalRobustnessProven!==false||review.verifiedFactsAdded!==0||review.assumptionsChanged!==false)return envelope("abstain_inconsistent",{issues:["invalid_component_boundary"],recommendation:null});
   if(!Array.isArray(decision.baseline)||!equal(decision.baseline.map(r=>({goal:r.goal,status:r.status})),base)||!equal(review.baseline,base)||review.baselineDecisionStatus!==decision.status||!plain(decision.assumptions)||Object.keys(decision.assumptions).length!==Object.keys(assumptions).length||Object.entries(assumptions).some(([k,v])=>decision.assumptions[k]!==v))issues.push("baseline_mismatch");
   if(!equal(review.relevant,relevant)||!equal(review.missing,missing)||!equal(review.protectedRelevant,locked))issues.push("premise_mismatch");
   if(review.budget!==budget||review.examined!==expected.length||review.possible!==scenarios.length||!Array.isArray(review.branches)||review.branches.length!==expected.length)issues.push("budget_or_branch_mismatch");
   const complete=expected.length===scenarios.length,changed=new Set();
   if(!issues.length)for(let j=0;j<expected.length;j++){
    const s=expected[j],b=review.branches[j],x={...assumptions,[s.key]:s.value};
    const outcomes=initial.map(r=>{const a=read(r.goalId,x);return {goal:r.goalId,before:r.status,after:a.status,sources:[...new Set(a.trace.map(t=>t.evidence.url))]};});
    const changes=outcomes.some(o=>o.before!==o.after);if(changes)changed.add(s.key);
    if(!equal(b?.hypothesis,s)||!equal(b?.outcomes,outcomes)||b?.changesConclusion!==changes||b?.classification!=="counterfactual_not_observed")issues.push("counterfactual_mismatch");
   }
   const status=!complete?"incomplete_review":missing.length?"requires_more_information":changed.size?"premise_sensitive":"no_change_in_tested_neighborhood";
   const stop=!complete?"scenario_budget_exhausted":missing.length?"missing_hypotheses_require_verification":"single_variable_review_complete";
   if(!issues.length&&(!equal(review.sensitiveKeys,[...changed].sort())||review.status!==status||review.stopReason!==stop||review.completeSingleVariableReview!==complete))issues.push("summary_mismatch");
   // A preference is not released as an operational recommendation, even when all checks agree.
   if(issues.length)return envelope("abstain_inconsistent",{issues:[...new Set(issues)],recommendation:null});
   const out={issues:[],examined:expected.length,possible:scenarios.length,missing,sensitiveKeys:[...changed].sort(),protectedRelevant:locked,reviewStatus:status,decisionStatus:decision.status,recommendation:null};
   if(!complete)return envelope("abstain_budget_exhausted",out);
   if(missing.length)return envelope("request_missing_hypotheses",out);
   if(changed.size)return envelope("request_premise_verification",out);
   return envelope("conditional_review_only",out);
  }catch{return envelope("abstain_component_failure",{issues:["component_failure"],recommendation:null});}
 };
}
