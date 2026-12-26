/** V37 offline bounded review initiatives; no authorization, scheduling or execution. */
export function createInitiativeEngine(propose,reflection,manifest){
 const fail=()=>{throw Error("V37_INVALID_INITIATIVE")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 if(typeof propose!=="function"||reflection?.id!=="nara-reflective-memory-v19"||reflection.limitations?.productionApproved!==false||reflection.limitations?.automaticLearning!==false||!Array.isArray(reflection.rows)||manifest?.source!=="read_only_supabase_public_nara_site_pages"||manifest.schema!==1||!Array.isArray(manifest.rows)||!/^[a-f0-9]{40}$/.test(manifest.candidateBlobSha??""))fail();
 const catalog={
 preserve_guard_boundaries:{task:"review_without_override",unit:"guarded_cases",deliverable:"guard_review_record",deps:[]},
 reverify_public_sources:{task:"independent_public_source_reverification",unit:"historical_guides_not_live_reverified",deliverable:"dated_public_source_review",deps:[]},
 resolve_index_discrepancies:{task:"inspect_and_reconcile_documentary_drift",unit:"historical_faq_mismatches",deliverable:"documentary_discrepancy_review",deps:["reverify_public_sources"]},
 review_documentary_cases:{task:"review_evidence_and_scope",unit:"eligible_historical_review_cases",deliverable:"case_evidence_review",deps:["reverify_public_sources"]},
 run_integrated_bank:{task:"run_full_integrated_regression",unit:"evaluation_cases",deliverable:"full_bank_regression_report",deps:["reverify_public_sources","resolve_index_discrepancies"]},
 certify_candidates:{task:"independent_candidate_certification",unit:"uncertified_historical_candidates",deliverable:"independent_certification_record",deps:["run_integrated_bank"]}
 };
 const ids=new Set(),guards=[];
 for(const r of reflection.rows){if(!Number.isInteger(r.id)||r.id<1||r.id>1000||ids.has(r.id))fail();ids.add(r.id);if(r.lane==="guard_review_no_override")guards.push(r.id);}
 if(ids.size!==1000)fail();
 const slugs=new Set();let discrepancies=0;
 for(const row of manifest.rows){if(typeof row.slug!=="string"||!/^[a-z0-9-]{1,100}$/.test(row.slug)||slugs.has(row.slug)||!Number.isInteger(Number(row.total))||!Number.isInteger(Number(row.exact_pairs))||Number(row.exact_pairs)<0||Number(row.exact_pairs)>Number(row.total))fail();slugs.add(row.slug);discrepancies+=Number(row.total)-Number(row.exact_pairs);}
 const docs=[...slugs].sort(),guardIds=guards.sort((a,b)=>a-b);
 return function initiate(request){
  if(!plain(request)||Object.keys(request).length!==2||!Object.hasOwn(request,"limit")||!Object.hasOwn(request,"batchSize")||!Number.isInteger(request.limit)||request.limit<1||request.limit>6||!Number.isInteger(request.batchSize)||request.batchSize<1||request.batchSize>20)fail();
  const a=propose({limit:20});
  if(a?.id!=="nara-goal-agenda-v36"||a.schema!==1||a.status!=="proposed_goals_only"||a.policy!=="fixed_editorial_priority_guard_sources_regression"||a.productionApproved!==false||a.automaticExecution!==false||a.automaticLearning!==false||a.liveVerified!==false||a.requiresIndependentReview!==true||a.requiresLiveSourceCheck!==true||a.subjectiveConsciousness!=="not_demonstrated"||!Array.isArray(a.actions)||a.actions.length||!Array.isArray(a.goals)||a.goals.length!==a.goalCount||a.deferredGoalCount!==0)fail();
  const counts={preserve_guard_boundaries:guardIds.length,reverify_public_sources:docs.length,resolve_index_discrepancies:discrepancies,review_documentary_cases:reflection.summary.unresolvedRetained-guardIds.length,run_integrated_bank:ids.size,certify_candidates:reflection.summary.candidatesAfter-reflection.summary.independentCertified};
  const expected=Object.keys(catalog).filter(id=>counts[id]>0);
  if(a.goals.length!==expected.length)fail();
  const active=new Set(expected),safeGoals=[];
  for(let j=0;j<expected.length;j++){
   const g=a.goals[j],id=expected[j],spec=catalog[id],deps=spec.deps.filter(k=>active.has(k));
   if(g?.id!==id||g.priority!==Object.keys(catalog).indexOf(id)||g.count!==counts[id]||g.unit!==spec.unit||g.task!==spec.task||!Array.isArray(g.dependsOn)||JSON.stringify(g.dependsOn)!==JSON.stringify(deps)||g.state!==(deps.length?"blocked_by_review_dependencies":"proposed_for_review")||g.executionAllowed!==false||g.trainingEligible!==false||g.requiresIndependentReview!==true)fail();
   safeGoals.push({id,count:g.count,unit:spec.unit,dependsOn:deps,deliverable:spec.deliverable});
  }
  const proposals=safeGoals.filter(g=>!g.dependsOn.length).slice(0,request.limit).map(g=>{
   const targets=g.id==="preserve_guard_boundaries"?guardIds.slice(0,request.batchSize).map(caseId=>({caseId})):g.id==="reverify_public_sources"?docs.slice(0,request.batchSize).map(slug=>({slug,url:"https://garciloga.com/guias/"+slug})):[];
   return {goalId:g.id,deliverable:g.deliverable,targets,remaining:g.count-targets.length,status:"awaiting_human_review",authorizationGranted:false,executionAllowed:false,trainingEligible:false,guardOverrideAllowed:false};
  });
  return {id:"nara-initiative-v37",schema:1,status:"review_proposals_only",trigger:"explicit_offline_invocation",proposals,blocked:safeGoals.filter(g=>g.dependsOn.length).map(g=>({goalId:g.id,dependsOn:g.dependsOn,status:"held_pending_review_dependencies"})),deferredReady:Math.max(0,safeGoals.filter(g=>!g.dependsOn.length).length-proposals.length),goalsConsidered:safeGoals.length,liveVerified:false,automaticExecution:false,automaticLearning:false,automaticScheduling:false,productionApproved:false,actions:[],requiresIndependentReview:true,requiresLiveSourceCheck:true,subjectiveConsciousness:"not_demonstrated"};
 };
}
