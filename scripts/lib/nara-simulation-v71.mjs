// Offline deterministic task simulation; no executor or operational permissions.
export function createSimulationV71({start}) {
 const copy=x=>JSON.parse(JSON.stringify(x)), same=(a,b)=>JSON.stringify(a)===JSON.stringify(b), fail=()=>{throw Error("V71_INVALID_SIMULATION_REQUEST")};
 const exact=(x,keys)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
 const catalog={awaiting_hypothesis:["review_missing_premise","check_hypothetical_scope","review_missing_premise","review_conditional_limits"],no_unresolved_effects:["review_conditional_result","check_hypothetical_scope","review_conditional_evidence","review_conditional_limits"],protected_unknowns_hold:["review_protected_limit","check_hypothetical_scope","review_protection_boundary","record_abstention"],budget_hold:["review_budget_limit","check_hypothetical_scope","review_resource_boundary","record_abstention"],round_limit:["review_round_limit","check_hypothetical_scope","review_round_boundary","record_abstention"],no_informative_question:["review_inquiry_limit","check_hypothetical_scope","review_inquiry_boundary","record_abstention"]};
 const pos=x=>Number.isSafeInteger(x)&&x>0, rev=x=>Number.isSafeInteger(x)&&x>=0;
 function safe(r){if(r?.id!=="nara-plan-decision-v70"||r.hypothetical!==true||r.requiresHumanReview!==true||r.decisionOnly!==true||r.productionApproved!==false||r.liveFactEstablished!==false||r.executionAuthorized!==false||r.planExecuted!==false||r.automaticExecution!==false||r.externalToolsUsed!==false||r.operationalAutonomyApproved!==false||!Array.isArray(r.actions)||r.actions.length||!Array.isArray(r.planDecisions)||r.planDecisions.length>16||!rev(r.revision)||typeof r.requiresRestart!=="boolean")fail();return copy(r);}
 if(typeof start!=="function")fail();
 return config=>{
  const s=start(copy(config));let current=safe(s.initial),candidate=null,review=null,accepted=null,run=null,closed=false,busy=false;
  if(current.planDecisions.length)fail();
  const view=outcome=>({...copy(current),id:"nara-simulation-v71",simulationOutcome:outcome,simulation:copy(run),simulationOnly:true,executionAuthorized:false,planExecuted:false,actions:[]});
  const valid=(p,r)=>{const c=catalog[r.status];return p&&c&&!r.requiresRestart&&p.revision===r.revision&&p.goalId===c[0]&&p.executionAuthorized===false&&p.requiresHumanReview===true&&p.feasibility==="structural_only_not_operational"&&same(p.requirements,["current_accepted_review_goal","human_review","offline_hypothetical_scope"])&&Array.isArray(p.tasks)&&p.tasks.length===3&&p.tasks.every((t,i)=>same(t,{id:i+1,code:c[i+1],dependsOn:i?[i]:[],priority:i+1,status:"proposed_for_human_review",executionAuthorized:false}));};
  const active=()=>accepted&&valid(accepted.plan,current)&&current.planDecisions.some(d=>same(d,accepted.decision));
  const stop=reason=>{if(run?.status==="running"){run.status="interrupted";run.reason=reason;}};
  function refresh(req){const r=safe(s.dispatch(copy(req)));if(r.revision<current.revision||r.planDecisions.length<current.planDecisions.length||r.planDecisions.length>current.planDecisions.length+1||current.planDecisions.some((d,i)=>!same(d,r.planDecisions[i])))fail();if(r.planDecisions.length>current.planDecisions.length&&req.kind!=="decide_plan")fail();current=r;if(accepted&&!active()){stop("session_invalidated");accepted=null;}return r;}
  function fault(){closed=true;stop("protocol_fault");candidate=review=accepted=null;return view("fault_closed");}
  return {initial:view("state"),dispatch(req){
   if(busy||!req||typeof req.kind!=="string")fail();
   const k=req.kind,sim=k.startsWith("simulate_");
   if(sim){const fields={simulate_start:["kind","reviewId","expectedRevision"],simulate_step:["kind","reviewId","expectedRevision","taskId","scenario"],simulate_stop:["kind","reviewId","expectedRevision"]}[k];if(!fields||!exact(req,fields)||!pos(req.reviewId)||!rev(req.expectedRevision)||(k==="simulate_step"&&(!pos(req.taskId)||!["clear","obstacle"].includes(req.scenario))))fail();}
   else if(!["inspect","audit","propose","review","plan","evaluate","decide_plan","hypothesis","cancel"].includes(k))fail();
   if(closed)return view("fault_closed");busy=true;
   try{
    if(sim){
     refresh({kind:"inspect"});
     if(!active()||req.reviewId!==accepted.decision.reviewId||req.expectedRevision!==current.revision)return view("no_current_accepted_plan");
     if(k==="simulate_start"){if(run)return view("simulation_already_used");run={reviewId:req.reviewId,revision:req.expectedRevision,status:"running",reason:null,results:[],tasks:accepted.plan.tasks.map(t=>({id:t.id,code:t.code,dependsOn:copy(t.dependsOn)})),hypothetical:true};return view("simulation_started");}
     if(!run||run.status!=="running")return view("simulation_not_running");
     if(k==="simulate_stop"){stop("requested_stop");return view("simulation_stopped");}
     const task=run.tasks[run.results.length];
     if(!task||task.id!==req.taskId||!task.dependsOn.every(id=>run.results.some(t=>t.id===id&&t.result==="hypothetical_pass")))return view("dependency_hold");
     run.results.push({id:task.id,code:task.code,result:req.scenario==="clear"?"hypothetical_pass":"hypothetical_obstacle"});
     if(req.scenario==="obstacle"){stop("synthetic_obstacle");return view("simulation_stopped");}
     if(run.results.length===run.tasks.length)run.status="completed";
     return view(run.status==="completed"?"simulation_completed":"simulation_step_recorded");
    }
    const prev=current,r=refresh(req);
    if(k==="plan"){stop("plan_replaced");accepted=review=candidate=null;const e=r.evaluation;if(r.evaluationOutcome==="candidate_available"){if(!e||!pos(e.planId)||!valid(e.candidate,r)||e.candidate.ticket!==req.ticket||e.candidate.revision!==req.expectedRevision)return fault();candidate={planId:e.planId,plan:copy(e.candidate)};}}
    if(k==="evaluate"){review=null;if(r.decisionOutcome==="awaiting_plan_decision"){const t=r.reviewTicket;if(!candidate||!valid(candidate.plan,r)||req.planId!==candidate.planId||!same(req.candidate,candidate.plan)||!t||!pos(t.reviewId)||t.planId!==candidate.planId||t.goalId!==candidate.plan.goalId||t.goalTicket!==candidate.plan.ticket||t.revision!==candidate.plan.revision||t.executionAuthorized!==false)return fault();review={ticket:copy(t),plan:copy(candidate.plan)};}candidate=null;}
    if(k==="decide_plan"&&r.planDecisions.length>prev.planDecisions.length){const d=r.planDecisions.at(-1);if(!review||!same(d,{...review.ticket,decision:req.decision,reason:req.reason,executionAuthorized:false})||d.reviewId!==req.reviewId||d.revision!==req.expectedRevision||!valid(review.plan,r))return fault();if(d.decision==="accept"&&r.decisionOutcome==="accepted_for_simulated_review_only")accepted={decision:copy(d),plan:copy(review.plan)};else if(d.decision!=="reject"||r.decisionOutcome!=="plan_rejected")return fault();review=null;}
    if(r.requiresRestart||r.revision!==prev.revision||k==="cancel"){stop("session_invalidated");accepted=review=candidate=null;}
    if(r.status==="plan_decision_fault_hold")return fault();
    return view("state");
   }catch{return fault();}finally{busy=false;}
  }};
 };
}
