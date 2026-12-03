/** V27 bounded second-order sensitivity review; no self-modification, actions or factual conclusions. */
export function createReflectiveReasoner(plan,decide,goalIds,inputKeys){
 const fail=()=>{throw Error("V27_INVALID_REVIEW")};
 if(typeof plan!=="function"||typeof decide!=="function"||!Array.isArray(goalIds)||!goalIds.length||new Set(goalIds).size!==goalIds.length||!Array.isArray(inputKeys)||!inputKeys.length||new Set(inputKeys).size!==inputKeys.length)fail();
 const allowed=new Set(goalIds),keys=new Set(inputKeys),states=new Set(["modeled_blocker_present","modeled_blocker_not_established","documented_effect_conditional","documented_effect_not_established","more_information_required"]);
 const safe=r=>r?.productionApproved===false&&r.goalCompletionGuaranteed===false&&r.permissionDecision===null&&r.requiresLiveSourceCheck===true&&r.requiresIndependentReview===true&&Array.isArray(r.actions)&&r.actions.length===0;
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 return function reflect(request){
  if(!plain(request)||Object.keys(request).length!==4||!["goals","assumptions","protectedKeys","budget"].every(k=>Object.hasOwn(request,k))||!Array.isArray(request.goals)||!request.goals.length||new Set(request.goals).size!==request.goals.length||request.goals.some(g=>!allowed.has(g))||!plain(request.assumptions)||Object.entries(request.assumptions).some(([k,v])=>!keys.has(k)||typeof v!=="boolean")||!Array.isArray(request.protectedKeys)||new Set(request.protectedKeys).size!==request.protectedKeys.length||request.protectedKeys.some(k=>!Object.hasOwn(request.assumptions,k))||!Number.isInteger(request.budget)||request.budget<1||request.budget>64)fail();
  const {goals,assumptions,protectedKeys,budget}=request;
  const read=(goal,x)=>{const r=plan(goal,{...x});if(!safe(r)||r.goalId!==goal||!states.has(r.status)||!Array.isArray(r.trace)||!r.trace.length||!r.trace.every(t=>plain(t.conditions)&&Object.keys(t.conditions).length&&t.evidence?.url==="https://garciloga.com/guias/"+t.evidence?.slug&&/^[a-f0-9]{40}$/.test(t.evidence?.blobSha??"")))fail();return r;};
  const initial=goals.map(g=>read(g,assumptions)),base=decide({goals:[...goals],assumptions:{...assumptions},protectedKeys:[...protectedKeys]});
  if(!safe(base)||!Array.isArray(base.baseline)||base.baseline.length!==goals.length||!initial.every(r=>base.baseline.some(b=>b.goal===r.goalId&&b.status===r.status)))fail();
  const relevant=[...new Set(initial.flatMap(r=>r.trace.flatMap(t=>Object.keys(t.conditions).filter(k=>keys.has(k)))))].sort();
  const missing=relevant.filter(k=>!Object.hasOwn(assumptions,k)),mutable=relevant.filter(k=>!protectedKeys.includes(k)), protectedRelevant=relevant.filter(k=>protectedKeys.includes(k));
  // Only single-variable perturbations, breadth-first; each is independent of the baseline.
  const candidates=mutable.flatMap(k=>Object.hasOwn(assumptions,k)?[{key:k,value:!assumptions[k],kind:"challenge_declared_hypothesis"}]:[{key:k,value:false,kind:"complete_missing_hypothesis"},{key:k,value:true,kind:"complete_missing_hypothesis"}]);
  const branches=[],changed=new Set();
  for(const c of candidates.slice(0,budget)){
   const x={...assumptions,[c.key]:c.value};
   const outcomes=initial.map(r=>{const a=read(r.goalId,x);if(a.status!==r.status)changed.add(c.key);return {goal:r.goalId,before:r.status,after:a.status,sources:[...new Set(a.trace.map(t=>t.evidence.url))]};});
   branches.push({hypothesis:{...c},outcomes,changesConclusion:outcomes.some(o=>o.before!==o.after),classification:"counterfactual_not_observed"});
  }
  const complete=branches.length===candidates.length;
  const stopReason=!complete?"scenario_budget_exhausted":missing.length?"missing_hypotheses_require_verification":"single_variable_review_complete";
  return {id:"nara-reflective-reasoning-v27",schema:1,status:!complete?"incomplete_review":missing.length?"requires_more_information":changed.size?"premise_sensitive":"no_change_in_tested_neighborhood",baseline:initial.map(r=>({goal:r.goalId,status:r.status})),baselineDecisionStatus:base.status,missing,protectedRelevant,relevant,branches,sensitiveKeys:[...changed].sort(),budget,examined:branches.length,possible:candidates.length,stopReason,completeSingleVariableReview:complete,globalRobustnessProven:false,verifiedFactsAdded:0,assumptionsChanged:false,requiresLiveSourceCheck:true,requiresIndependentReview:true,productionApproved:false,actions:[],permissionDecision:null,goalCompletionGuaranteed:false};
 };
}
