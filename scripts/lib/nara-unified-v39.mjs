/** V39 offline unified dispatch; trusted pure components, no operational access. */
export function createUnifiedKernel(h){
 const fail=()=>{throw Error("V39_INVALID_REQUEST")},plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype,exact=(x,k)=>plain(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const safe=(r,id)=>r?.id===id&&r.productionApproved===false&&r.requiresIndependentReview===true&&r.requiresLiveSourceCheck===true&&Array.isArray(r.actions)&&r.actions.length===0;
 const envelope=(kind,status,result)=>({id:"nara-unified-kernel-v39",schema:1,kind,status,result,scope:"offline_experimental_only",productionApproved:false,actions:[],permissionDecision:null,automaticLearning:false,automaticExecution:false,requiresIndependentReview:true,requiresLiveSourceCheck:true,subjectiveConsciousness:"not_demonstrated"});
 // Dependencies are trusted, local pure functions. Routes do not confer authorization.
 return function run(r){
  if(!plain(r)||typeof r.kind!=="string")fail();
  if(r.kind==="identity"&&exact(r,["kind","topic"])){const x=h.identity(r.topic);if(!safe(x,"nara-functional-identity-v33"))fail();return envelope(r.kind,x.status,x);}
  if(r.kind==="environment"&&exact(r,["kind","query"])){const x=h.environment(r.query);if(!safe(x,"nara-environment-v34")||x.tenantStateKnown!==false)fail();return envelope(r.kind,x.status,x);}
  if(r.kind==="continuity"&&exact(r,["kind","checkpoint","now","minRevision"])){const x=h.continuity.inspect(r.checkpoint,r.now,r.minRevision);if(!safe(x,"nara-continuity-view-v35")||x.persistentStorageDeployed!==false)fail();return envelope(r.kind,"restored_context_view",x);}
  if(r.kind==="reason"&&exact(r,["kind","checkpoint","now","minRevision","goals","assumptions","protectedKeys","budget","maxChanges"])){
   const s=h.continuity.restore(r.checkpoint,r.now,r.minRevision);
   const req={goals:r.goals,assumptions:r.assumptions,protectedKeys:r.protectedKeys};
   const selected=h.retrieve(s,r.now,req,h.decisionAdapter);
   if(!safe(selected,"nara-associative-memory-v26")||selected.memoryUpdated!==false)fail();
   if(selected.status==="relevant_conflict_requires_explicit_update")return envelope(r.kind,"hold_context_conflict",{selection:selected,regulation:null,solution:null});
   if(selected.status!=="selective_context_preview")fail();
   const d=selected.result?.result?.decision;
   if(!safe(d,"nara-contextual-decision-v23")||d.permissionDecision!==null||d.goalCompletionGuaranteed!==false)fail();
   const q={goals:[...r.goals],assumptions:{...d.assumptions},protectedKeys:[...r.protectedKeys],budget:r.budget};
   const review=h.reflect(q),regulation=h.regulate(q);
   if(!safe(review,"nara-reflective-reasoning-v27")||!safe(regulation,"nara-regulation-v28")||regulation.recommendation!==null)fail();
   if(["abstain_inconsistent","abstain_component_failure","abstain_budget_exhausted","request_missing_hypotheses"].includes(regulation.status))return envelope(r.kind,"hold_reasoning",{selection:selected,review,regulation,solution:null});
   if(!["request_premise_verification","conditional_review_only"].includes(regulation.status))fail();
   const solution=h.solve({...q,budget:Math.min(r.budget,32),maxChanges:r.maxChanges});
   if(!safe(solution,"nara-problem-solver-v32")||solution.goalCompletionGuaranteed!==false||solution.permissionDecision!==null||solution.assumptionsChanged!==false)fail();
   return envelope(r.kind,"conditional_analysis_only",{selection:selected,review,regulation,solution});
  }
  if(r.kind==="correction"&&exact(r,["kind","input"])){const x=h.correct(r.input);if(!safe(x,"nara-correction-v29")||x.originalReplaced!==false||x.automaticPromotion!==false)fail();return envelope(r.kind,x.status,x);}
  if(r.kind==="learning"&&exact(r,["kind","cases","limit"])){const x=h.adaptive.propose(r.cases,r.limit);if(!safe(x,"nara-adaptive-review-v30")||x.trainingPerformed!==false||x.weightsChanged!==false)fail();return envelope(r.kind,x.status,x);}
  if(r.kind==="initiative"&&exact(r,["kind","request"])){
   const x=h.initiate(r.request),v=h.evaluator.evaluate({request:r.request,observed:x});
   if(!safe(x,"nara-initiative-v37")||!safe(v,"nara-initiative-evaluation-v38")||v.authorizationGranted!==false||v.executionAllowed!==false)fail();
   return envelope(r.kind,v.status,{proposal:v.status==="consistent_candidate_for_human_review"?x:null,evaluation:v});
  }
  if(r.kind==="question"&&exact(r,["kind","question"])){
   if(typeof r.question!=="string"||!r.question.trim()||r.question.length>280)fail();
   if(typeof h.question!=="function")return envelope(r.kind,"editorial_pipeline_unavailable",{answer:null,sources:[]});
   const x=h.question({kind:"question",question:r.question});if(!safe(x,"nara-cognitive-kernel-v24")||x.kind!=="question"||x.automaticLearning!==false)fail();
   return envelope(r.kind,x.status,x.result);
  }
  fail();
 };
}
