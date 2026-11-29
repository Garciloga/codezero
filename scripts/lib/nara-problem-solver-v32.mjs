/** V32 offline bounded combinations of documented review alternatives; no operational plan or execution. */
export function createProblemSolver(plan,compose,goals,inputKeys){
 const fail=()=>{throw Error("V32_INVALID_PROBLEM")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 if(typeof plan!=="function"||typeof compose!=="function"||!Array.isArray(goals)||!goals.length||goals.length>12||new Set(goals.map(g=>g.id)).size!==goals.length||!Array.isArray(inputKeys)||new Set(inputKeys).size!==inputKeys.length)fail();
 const catalog=new Map(goals.map(g=>[g.id,{effect:g.effect,mode:g.mode}])),keys=new Set(inputKeys);
 const states={modeled_blocker_present:"adverse",modeled_blocker_not_established:"conditional_favorable",documented_effect_conditional:"conditional_favorable",documented_effect_not_established:"adverse",more_information_required:"unknown"};
 const safe=r=>r?.productionApproved===false&&r.goalCompletionGuaranteed===false&&r.permissionDecision===null&&r.requiresLiveSourceCheck===true&&r.requiresIndependentReview===true&&Array.isArray(r.actions)&&r.actions.length===0;
 return function solve(request){
  if(!plain(request)||Object.keys(request).length!==5||!["goals","assumptions","protectedKeys","maxChanges","budget"].every(k=>Object.hasOwn(request,k))||!Array.isArray(request.goals)||!request.goals.length||new Set(request.goals).size!==request.goals.length||request.goals.some(g=>!catalog.has(g))||!plain(request.assumptions)||Object.entries(request.assumptions).some(([k,v])=>!keys.has(k)||typeof v!=="boolean")||!Array.isArray(request.protectedKeys)||new Set(request.protectedKeys).size!==request.protectedKeys.length||request.protectedKeys.some(k=>!Object.hasOwn(request.assumptions,k))||!Number.isInteger(request.maxChanges)||request.maxChanges<1||request.maxChanges>3||!Number.isInteger(request.budget)||request.budget<1||request.budget>32)fail();
  const {assumptions,protectedKeys,maxChanges,budget}=request,goalIds=[...request.goals];
  const read=x=>{
   const rows=goalIds.map(goal=>{const r=plan(goal,{...x});if(!safe(r)||r.goalId!==goal||r.mode!==catalog.get(goal).mode||!Object.hasOwn(states,r.status)||!Array.isArray(r.trace)||!r.trace.length||!Array.isArray(r.alternatives)||!Array.isArray(r.requiredChecks)||!r.trace.every(t=>plain(t.conditions)&&t.evidence?.url==="https://garciloga.com/guias/"+t.evidence?.slug&&/^[a-f0-9]{40}$/.test(t.evidence?.blobSha??"")))fail();return r;});
   const effects=[...new Set(goalIds.map(g=>catalog.get(g).effect))],replay=compose({operator:"all",effects,assumptions:{...x}});
   if(!safe(replay)||replay.id!=="nara-composition-v31"||!Array.isArray(replay.effects)||replay.effects.length!==effects.length)fail();
   for(const row of rows){const result=replay.effects.find(e=>e.effect===catalog.get(row.goalId).effect);const expected=row.status==="more_information_required"?"insufficient_hypotheses":row.status==="modeled_blocker_present"||row.status==="documented_effect_conditional"?"conditional_effect_supported":"rule_conditions_not_met";if(result?.status!==expected)fail();}
   return rows;
  };
  const base=read(assumptions),options=new Map(),held=new Set();
  const subgoals=base.map(r=>({goal:r.goalId,status:r.status,dependencies:[...new Set(r.trace.flatMap(t=>Object.keys(t.conditions).filter(k=>keys.has(k))))].sort(),sources:[...new Set(r.trace.map(t=>t.evidence.url))]}));
  for(const r of base)for(const a of r.alternatives){
   const c=a.changedAssumption;
   if(r.status!=="modeled_blocker_present"||!c||!keys.has(c.key)||!Object.hasOwn(assumptions,c.key)||c.from!==assumptions[c.key]||typeof c.to!=="boolean"||c.to===c.from||a.classification!=="hypothetical_only"||a.goalCompletionGuaranteed!==false||a.modeledResult!=="condition_not_met"||typeof a.check!=="string")fail();
   if(protectedKeys.includes(c.key)){held.add(c.key);continue;}
   const option=options.get(c.key)??{key:c.key,from:c.from,to:c.to,checks:new Set(),goals:new Set()};
   if(option.to!==c.to)fail();option.checks.add(a.check);option.goals.add(r.goalId);options.set(c.key,option);
  }
  const changes=[...options.values()].sort((a,b)=>a.key.localeCompare(b.key)).map(o=>({key:o.key,from:o.from,to:o.to,checks:[...o.checks].sort(),originGoals:[...o.goals].sort()}));
  const combinations=[];
  function collect(start,chosen,size){if(chosen.length===size){combinations.push(chosen);return;}for(let j=start;j<=changes.length-(size-chosen.length);j++)collect(j+1,[...chosen,changes[j]],size);}
  for(let size=1;size<=Math.min(maxChanges,changes.length);size++)collect(0,[],size);
  const scenarios=combinations.slice(0,budget).map(cs=>{
   const x={...assumptions};for(const c of cs)x[c.key]=c.to;
   const after=read(x),outcomes=after.map((r,j)=>({goal:r.goalId,before:base[j].status,after:r.status,sources:[...new Set(r.trace.map(t=>t.evidence.url))]}));
   const improved=outcomes.filter(o=>states[o.before]==="adverse"&&states[o.after]==="conditional_favorable").map(o=>o.goal),worsened=outcomes.filter(o=>states[o.before]==="conditional_favorable"&&states[o.after]!=="conditional_favorable"||states[o.before]==="unknown"&&states[o.after]==="adverse").map(o=>o.goal);
   const unknown=outcomes.filter(o=>states[o.after]==="unknown").map(o=>o.goal),remaining=outcomes.filter(o=>states[o.after]==="adverse").map(o=>o.goal);
   return {changes:cs,outcomes,improved,worsened,unknown,remaining,classification:"hypothetical_not_observed",status:worsened.length?"tradeoff_hold":unknown.length?"insufficient_hypotheses":!improved.length?"no_modeled_improvement":remaining.length?"partial_modeled_improvement":"all_modeled_conditions_favorable"};
  });
  const complete=scenarios.length===combinations.length,allFavorable=scenarios.filter(s=>s.status==="all_modeled_conditions_favorable"),min=allFavorable.length?Math.min(...allFavorable.map(s=>s.changes.length)):null;
  const candidates=complete&&min!==null?allFavorable.filter(s=>s.changes.length===min).map(s=>s.changes.map(c=>c.key)):[];
  const missing=[...new Set(base.flatMap(r=>r.requiredChecks.map(x=>x.key)))].sort();
  return {id:"nara-problem-solver-v32",schema:1,status:!complete?"budget_exhausted":missing.length?"requires_more_information":candidates.length?"combined_review_candidates":scenarios.some(s=>s.status==="partial_modeled_improvement")?"partial_candidates_only":"no_combined_candidate",subgoals,sharedDependencies:[...new Set(subgoals.flatMap(g=>g.dependencies))].filter(k=>subgoals.filter(g=>g.dependencies.includes(k)).length>1).sort(),missing,heldProtectedKeys:[...held].sort(),scenarios,reviewCandidates:missing.length?[]:candidates,examined:scenarios.length,possibleWithinDepth:combinations.length,maxChanges,budget,completeWithinDepth:complete,globalOptimalityProven:false,assumptionsChanged:false,productionApproved:false,actions:[],permissionDecision:null,goalCompletionGuaranteed:false,requiresLiveSourceCheck:true,requiresIndependentReview:true};
 };
}
