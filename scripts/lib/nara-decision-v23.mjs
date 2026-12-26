/** V23 offline multi-goal comparison. Trusted V22 planner only; no execution, permissions or real-world guarantees. */
export function createDecisionEngine(plan,goalIds){
 const fail=()=>{throw Error("V23_INVALID_DECISION_INPUT")};
 if(typeof plan!=="function"||!Array.isArray(goalIds)||!goalIds.length||goalIds.length>20||new Set(goalIds).size!==goalIds.length||goalIds.some(g=>typeof g!=="string"||!/^[a-z][a-z0-9_]{0,79}$/.test(g)))fail();
 const allowed=new Set(goalIds);
 const states={modeled_blocker_present:"adverse",modeled_blocker_not_established:"conditional_favorable",documented_effect_conditional:"conditional_favorable",documented_effect_not_established:"adverse",more_information_required:"unknown"};
 const severity={adverse:0,unknown:1,conditional_favorable:2};
 return function decide(request){
  if(!request||!Array.isArray(request.goals)||!request.goals.length||new Set(request.goals).size!==request.goals.length||request.goals.some(g=>!allowed.has(g))||!request.assumptions||Object.getPrototypeOf(request.assumptions)!==Object.prototype||Object.values(request.assumptions).some(v=>typeof v!=="boolean")||!Array.isArray(request.protectedKeys)||new Set(request.protectedKeys).size!==request.protectedKeys.length||request.protectedKeys.some(k=>!Object.hasOwn(request.assumptions,k)))fail();
  const {goals,assumptions,protectedKeys}=request;
  const read=(goal,input)=>{
   const r=plan(goal,{...input});
   if(!r||r.goalId!==goal||!Object.hasOwn(states,r.status)||r.productionApproved!==false||r.goalCompletionGuaranteed!==false||r.permissionDecision!==null||r.requiresLiveSourceCheck!==true||r.requiresIndependentReview!==true||!Array.isArray(r.actions)||r.actions.length||!Array.isArray(r.trace)||!r.trace.length||!Array.isArray(r.requiredChecks)||!Array.isArray(r.alternatives)||r.alternatives.length>20||!r.trace.every(t=>t.evidence?.url==="https://garciloga.com/guias/"+t.evidence?.slug&&/^[a-f0-9]{40}$/.test(t.evidence?.blobSha??"")))fail();
   return r;
  };
  const baseline=goals.map(g=>read(g,assumptions)), candidates=new Map();
  for(const r of baseline)for(const a of r.alternatives){
   const c=a?.changedAssumption;
   if(r.status!=="modeled_blocker_present"||!c||typeof c.key!=="string"||!Object.hasOwn(assumptions,c.key)||c.from!==assumptions[c.key]||typeof c.to!=="boolean"||c.to===c.from||typeof a.check!=="string"||a.classification!=="hypothetical_only"||a.goalCompletionGuaranteed!==false||a.modeledResult!=="condition_not_met")fail();
   const key=JSON.stringify([c.key,c.to]),item=candidates.get(key)??{change:{...c},checks:new Set(),originGoals:new Set()};
   item.checks.add(a.check);item.originGoals.add(r.goalId);candidates.set(key,item);
  }
  const options=[];
  for(const item of candidates.values()){
   const {change}=item,blocked=protectedKeys.includes(change.key),input={...assumptions,[change.key]:change.to};
   const outcomes=baseline.map(b=>{const a=read(b.goalId,input),before=states[b.status],after=states[a.status];return {goal:b.goalId,before:b.status,after:a.status,change:severity[after]-severity[before],sources:[...new Set(a.trace.map(t=>t.evidence.url))]};});
   const improved=outcomes.filter(o=>o.change>0).map(o=>o.goal),worsened=outcomes.filter(o=>o.change<0).map(o=>o.goal),unknown=outcomes.filter(o=>states[o.after]==="unknown").map(o=>o.goal),remainingBlockers=outcomes.filter(o=>states[o.after]==="adverse").map(o=>o.goal);
   const reasons=[];if(blocked)reasons.push("protected_assumption");if(worsened.length)reasons.push("goal_tradeoff");if(unknown.length)reasons.push("unresolved_information");if(!improved.length)reasons.push("no_modeled_improvement");
   options.push({change,checks:[...item.checks].sort(),originGoals:[...item.originGoals],outcomes,improved,worsened,unknown,remainingBlockers,reasons,status:blocked||worsened.length?"held_for_review":unknown.length||!improved.length?"insufficient_evidence":"conditional_review_candidate"});
  }
  const eligible=options.filter(o=>o.status==="conditional_review_candidate").sort((a,b)=>b.improved.length-a.improved.length);
  const leaders=eligible.length?eligible.filter(o=>o.improved.length===eligible[0].improved.length):[];
  const status=leaders.length>1?"tied_candidates_require_human_choice":leaders.length===1?"conditional_recommendation":options.length?"no_unconflicted_candidate":"no_documented_alternative";
  return {id:"nara-contextual-decision-v23",status,baseline:baseline.map(r=>({goal:r.goalId,status:r.status,requiredChecks:r.requiredChecks,sources:[...new Set(r.trace.map(t=>t.evidence.url))]})),options,preferred:leaders.length===1?{...leaders[0].change}:null,assumptions:{...assumptions},goalCompletionGuaranteed:false,permissionDecision:null,requiresLiveSourceCheck:true,requiresIndependentReview:true,productionApproved:false,actions:[]};
 };
}
