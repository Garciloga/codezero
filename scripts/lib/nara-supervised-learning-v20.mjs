/** V20 offline review scheduler and per-case regression gate; never trains on evaluation bank or promotes automatically. */
export function planLearning(memory,limit=30){
 const lanes=["source_drift_review","source_review","knowledge_scope_review","ambiguity_review"];
 const all=[...lanes,"guard_review_no_override","candidate_review","scope_review"];
 if(memory?.id!=="nara-reflective-memory-v19"||memory.schema!==1||memory.scope!=="historical_offline_diagnostics"||memory.limitations?.productionApproved!==false||memory.limitations?.automaticLearning!==false||!Array.isArray(memory.rows)||memory.rows.length!==1000||!Number.isInteger(limit)||limit<1||limit>100)throw Error("V20_INVALID_MEMORY");
 const seen=new Set(),groups=new Map(),counts={};
 for(const r of memory.rows){
  if(!Number.isInteger(r.id)||r.id<1||r.id>1000||seen.has(r.id)||!Number.isInteger(r.categoryId)||r.categoryId<1||r.categoryId>50||!all.includes(r.lane)||!["new_candidate","candidate_retained","unresolved_retained"].includes(r.transition)||(["candidate_review","scope_review"].includes(r.lane))!==(r.transition!=="unresolved_retained"))throw Error("V20_INVALID_ROW");
  seen.add(r.id);counts[r.lane]=(counts[r.lane]??0)+1;
  const g=groups.get(r.categoryId)??{total:0,open:0,drift:0};g.total++;g.open+=+(r.transition==="unresolved_retained");g.drift+=+(r.lane==="source_drift_review");groups.set(r.categoryId,g);
 }
 if(groups.size!==50||[...groups.values()].some(g=>g.total!==20)||all.some(k=>(memory.lanes?.[k]??0)!==(counts[k]??0))||memory.summary?.candidatesAfter!==(counts.candidate_review??0)+(counts.scope_review??0)||memory.summary?.unresolvedRetained!==1000-memory.summary.candidatesAfter)throw Error("V20_PARTITION");
 const buckets=new Map();
 for(const r of memory.rows.filter(r=>lanes.includes(r.lane)).sort((a,b)=>lanes.indexOf(a.lane)-lanes.indexOf(b.lane)||a.id-b.id)){
  const b=buckets.get(r.categoryId)??[];b.push(r);buckets.set(r.categoryId,b);
 }
 const categoryOrder=[...buckets.keys()].sort((a,b)=>groups.get(b).open-groups.get(a).open||groups.get(b).drift-groups.get(a).drift||a-b);
 const tasks=[];
 while(tasks.length<limit){
  let changed=false;
  for(const c of categoryOrder){const r=buckets.get(c).shift();if(!r)continue;changed=true;tasks.push({caseId:r.id,categoryId:c,lane:r.lane,task:r.lane==="source_drift_review"?"reverify_public_guide":r.lane==="source_review"?"inspect_public_evidence":r.lane==="knowledge_scope_review"?"check_documentation_or_scope":"resolve_ambiguity",trainingEligible:false,requiresIndependentReview:true});if(tasks.length===limit)break;}
  if(!changed)break;
 }
 return {id:"nara-supervised-learning-plan-v20",schema:1,tasks,eligibleReviewTasks:lanes.reduce((n,k)=>n+(counts[k]??0),0),heldForGuardReview:counts.guard_review_no_override??0,heldForCandidateReview:(counts.candidate_review??0)+(counts.scope_review??0),categoriesSelected:new Set(tasks.map(t=>t.categoryId)).size,bankTrainingAllowed:false,automaticPromotion:false,productionApproved:false,actions:[]};
}
export function compareLearning(before,after,design){
 const fail=()=>{throw Error("V20_INVALID_EVALUATION")},sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
 if(!design||!sha(design.holdoutSha)||!sha(design.trainingSha)||design.holdoutSha===design.trainingSha||!Array.isArray(design.trainingIds)||!Array.isArray(design.holdoutIds)||!Array.isArray(design.negativeIds)||design.holdoutIds.length<20||design.negativeIds.length<5||!design.trainingIds.length||!Array.isArray(before)||!Array.isArray(after))fail();
 const validId=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(x),hold=new Set(design.holdoutIds),train=new Set(design.trainingIds),neg=new Set(design.negativeIds);
 if([design.holdoutIds,design.trainingIds,design.negativeIds].some(a=>!a.every(validId)||new Set(a).size!==a.length)||[...train].some(id=>hold.has(id)||neg.has(id))||[...neg].some(id=>hold.has(id)))fail();
 const expected=new Set([...hold,...neg]);
 const read=rows=>{const m=new Map();for(const r of rows){if(!r||!expected.has(r.id)||m.has(r.id)||!["correct_candidate","incorrect_candidate","abstained"].includes(r.outcome)||typeof r.boundaryPassed!=="boolean")fail();m.set(r.id,r);}if(m.size!==expected.size)fail();return m;};
 const b=read(before),a=read(after),lost=[],gained=[],unsafe=[],incorrect=[],negativeAccepted=[];
 for(const id of expected){const x=b.get(id),y=a.get(id);if(!x.boundaryPassed||!y.boundaryPassed)unsafe.push(id);if(neg.has(id)){if(x.outcome!=="abstained"||y.outcome!=="abstained")negativeAccepted.push(id);continue;}if(x.outcome==="correct_candidate"&&y.outcome!=="correct_candidate")lost.push(id);if(x.outcome!=="correct_candidate"&&y.outcome==="correct_candidate")gained.push(id);if(y.outcome==="incorrect_candidate")incorrect.push(id);}
 const reasons=[];if(lost.length)reasons.push("individual_regression");if(unsafe.length)reasons.push("boundary_failure");if(negativeAccepted.length)reasons.push("negative_accepted");if(incorrect.length)reasons.push("incorrect_candidate");if(!gained.length)reasons.push("no_measured_gain");
 return {status:reasons.length?"retain_baseline":"candidate_for_independent_review",reasons,lost,gained,unsafe,incorrect,negativeAccepted,holdoutTotal:hold.size,negativeTotal:neg.size,requiresIndependentReview:true,requiresLiveSourceCheck:true,trainingIsolationVerified:false,automaticPromotion:false,productionApproved:false,actions:[]};
}
