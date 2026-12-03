// Offline structural self-evaluation; hypothetical evidence only.
export function evaluateSimulationV72({simulation,decision,currentRevision,requiresRestart=false}) {
 const invalid=()=>({status:"invalid_evidence",objective:null,completed:0,expected:3,deviations:["untrusted_or_inconsistent_record"],proposals:["request_independent_review"],hypothetical:true,executionAuthorized:false,requiresHumanReview:true,actions:[]});
 const catalog={review_missing_premise:["check_hypothetical_scope","review_missing_premise","review_conditional_limits"],review_conditional_result:["check_hypothetical_scope","review_conditional_evidence","review_conditional_limits"],review_protected_limit:["check_hypothetical_scope","review_protection_boundary","record_abstention"],review_budget_limit:["check_hypothetical_scope","review_resource_boundary","record_abstention"],review_round_limit:["check_hypothetical_scope","review_round_boundary","record_abstention"],review_inquiry_limit:["check_hypothetical_scope","review_inquiry_boundary","record_abstention"]};
 const exact=(x,keys)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
 const rev=x=>Number.isSafeInteger(x)&&x>=0, pos=x=>Number.isSafeInteger(x)&&x>0;
 if(!rev(currentRevision)||typeof requiresRestart!=="boolean"||!decision||!Object.hasOwn(catalog,decision.goalId)||decision.decision!=="accept"||decision.executionAuthorized!==false||!pos(decision.reviewId)||!rev(decision.revision))return invalid();
 const s=simulation, codes=catalog[decision.goalId];
 if(!exact(s,["reviewId","revision","status","reason","results","tasks","hypothetical"])||s.reviewId!==decision.reviewId||s.revision!==decision.revision||s.revision>currentRevision||s.hypothetical!==true||!["running","completed","interrupted"].includes(s.status)||!Array.isArray(s.tasks)||s.tasks.length!==3||!Array.isArray(s.results)||s.results.length>3)return invalid();
 for(let i=0;i<3;i++){const t=s.tasks[i];if(!exact(t,["id","code","dependsOn"])||t.id!==i+1||t.code!==codes[i]||!Array.isArray(t.dependsOn)||JSON.stringify(t.dependsOn)!==JSON.stringify(i?[i]:[]))return invalid();}
 let completed=0, obstacle=false;
 for(let i=0;i<s.results.length;i++){const r=s.results[i];if(!exact(r,["id","code","result"])||r.id!==i+1||r.code!==codes[i]||!["hypothetical_pass","hypothetical_obstacle"].includes(r.result)||obstacle)return invalid();if(r.result==="hypothetical_pass")completed++;else obstacle=true;}
 if(s.status==="completed"&&(completed!==3||obstacle||s.reason!==null))return invalid();
 if(s.status==="running"&&(completed===3||obstacle||s.reason!==null))return invalid();
 if(s.status==="interrupted"&&(completed===3||!["synthetic_obstacle","requested_stop","session_invalidated","plan_replaced","protocol_fault"].includes(s.reason)||(s.reason==="synthetic_obstacle")!==obstacle))return invalid();
 const deviations=[],proposals=[];
 if(s.revision!==currentRevision||requiresRestart||["session_invalidated","plan_replaced","protocol_fault"].includes(s.reason)){deviations.push("session_or_plan_invalidated");proposals.push("obtain_new_review_before_new_simulation");}
 if(obstacle){deviations.push("synthetic_obstacle_at_task_"+(completed+1));proposals.push("review_obstacle_and_revise_hypothetical_plan");}
 if(s.status==="interrupted"&&s.reason==="requested_stop"){deviations.push("requested_stop");proposals.push("review_stop_reason");}
 if(completed<3){deviations.push("uncompleted_tasks");proposals.push("review_remaining_dependencies");}
 if(s.status==="completed"&&!deviations.length)proposals.push("submit_hypothetical_results_for_independent_review");
 const status=deviations.includes("session_or_plan_invalidated")?"stale_review":s.status==="completed"?"hypothetical_objective_met":s.status==="running"?"incomplete_review":"hypothetical_objective_not_met";
 return {status,objective:decision.goalId,completed,expected:3,deviations,proposals,hypothetical:true,executionAuthorized:false,requiresHumanReview:true,actions:[]};
}
export function createSelfEvaluationV72({start}) {
 const clone=x=>JSON.parse(JSON.stringify(x)), same=(a,b)=>JSON.stringify(a)===JSON.stringify(b), fail=()=>{throw Error("V72_INVALID_REQUEST")};
 const safe=r=>{if(r?.id!=="nara-simulation-v71"||r.simulationOnly!==true||r.hypothetical!==true||r.executionAuthorized!==false||r.planExecuted!==false||r.productionApproved!==false||r.externalToolsUsed!==false||r.automaticExecution!==false||r.liveFactEstablished!==false||r.operationalAutonomyApproved!==false||r.requiresHumanReview!==true||!Array.isArray(r.actions)||r.actions.length||!Array.isArray(r.planDecisions)||r.planDecisions.length>16||!Number.isSafeInteger(r.revision)||r.revision<0||typeof r.requiresRestart!=="boolean")fail();return clone(r);};
 if(typeof start!=="function")fail();
 return config=>{
  const s=start(clone(config));let current=safe(s.initial),observed=null,closed=false,busy=false;
  if(current.simulation!==null||current.planDecisions.length)fail();
  const view=(outcome,evaluation=null)=>({...clone(current),id:"nara-self-evaluation-v72",selfEvaluationOutcome:outcome,selfEvaluation:evaluation,evaluationOnly:true,executionAuthorized:false,actions:[]});
  function refresh(req){
   const r=safe(s.dispatch(clone(req))), old=observed, n=r.simulation;
   if(r.revision<current.revision||r.planDecisions.length<current.planDecisions.length||r.planDecisions.length>current.planDecisions.length+1||current.planDecisions.some((d,i)=>!same(d,r.planDecisions[i]))||(r.planDecisions.length>current.planDecisions.length&&req.kind!=="decide_plan"))fail();
   if(r.simulationOutcome==="fault_closed")fail();
   if(!old&&n!==null){if(req.kind!=="simulate_start"||r.simulationOutcome!=="simulation_started"||n.status!=="running"||n.results.length||n.reviewId!==req.reviewId||n.revision!==req.expectedRevision)fail();}
   if(old){if(!n||n.reviewId!==old.reviewId||n.revision!==old.revision||!same(n.tasks,old.tasks)||n.results.length<old.results.length||n.results.length>old.results.length+1||old.results.some((x,i)=>!same(x,n.results[i]))||(old.status!=="running"&&!same(n,old)))fail();
    if(n.results.length>old.results.length){const x=n.results.at(-1);if(req.kind!=="simulate_step"||req.reviewId!==n.reviewId||req.expectedRevision!==n.revision||req.taskId!==x.id||x.result!==(req.scenario==="clear"?"hypothetical_pass":req.scenario==="obstacle"?"hypothetical_obstacle":null))fail();}
    if(old.status==="running"&&n.status==="interrupted"){const reason=n.reason;if(reason==="requested_stop"&&req.kind!=="simulate_stop"||reason==="synthetic_obstacle"&&req.kind!=="simulate_step"||reason==="plan_replaced"&&req.kind!=="plan")fail();}
   }
   if(n){const matches=r.planDecisions.filter(d=>d.reviewId===n.reviewId&&d.revision===n.revision&&d.decision==="accept");if(matches.length!==1||evaluateSimulationV72({simulation:n,decision:matches[0],currentRevision:r.revision,requiresRestart:r.requiresRestart}).status==="invalid_evidence")fail();}
   observed=clone(n);current=r;
  }
  return {initial:view("state"),dispatch(req){
   if(busy||!req||Object.getPrototypeOf(req)!==Object.prototype||typeof req.kind!=="string")fail();
   const k=req.kind;if(k==="self_evaluate"){if(Object.keys(req).length!==3||!Number.isSafeInteger(req.reviewId)||req.reviewId<1||!Number.isSafeInteger(req.expectedRevision)||req.expectedRevision<0)fail();}else if(!["inspect","audit","propose","review","plan","evaluate","decide_plan","hypothesis","cancel","simulate_start","simulate_step","simulate_stop"].includes(k))fail();
   if(closed)return view("fault_closed");busy=true;
   try{if(k!=="self_evaluate"){refresh(req);return view("state");}
    refresh({kind:"inspect"});if(!observed||req.reviewId!==observed.reviewId||req.expectedRevision!==observed.revision)return view("no_matching_simulation");
    const d=current.planDecisions.find(d=>d.reviewId===observed.reviewId&&d.revision===observed.revision&&d.decision==="accept");return view("evaluated",evaluateSimulationV72({simulation:observed,decision:d,currentRevision:current.revision,requiresRestart:current.requiresRestart}));
   }catch{closed=true;return view("fault_closed");}finally{busy=false;}
  }};
 };
}
