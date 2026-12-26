/** Offline review decision lifecycle, no operational authority. */
export function createPlanDecisionV70({start}){
 const fail=()=>{throw Error("V70_INVALID_PLAN_DECISION")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype,exact=(x,ks)=>plain(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k)),copy=x=>JSON.parse(JSON.stringify(x));
 const positive=x=>Number.isSafeInteger(x)&&x>0,nonnegative=x=>Number.isSafeInteger(x)&&x>=0;
 const policy={review_missing_premise:"awaiting_hypothesis",review_conditional_result:"no_unresolved_effects",review_protected_limit:"protected_unknowns_hold",review_budget_limit:"budget_hold",review_round_limit:"round_limit",review_inquiry_limit:"no_informative_question"};
 const reasons={accept:["structure_and_scope_reviewed","limits_acknowledged"],reject:["insufficient_evidence","scope_unsuitable","constraints_unacceptable"]};
 if(typeof start!=="function")fail();
 function safe(r){
  if(r?.id!=="nara-plan-evaluator-v69"||r.hypothetical!==true||r.productionApproved!==false||r.liveFactEstablished!==false||r.requiresIndependentReview!==true||r.requiresLiveSourceCheck!==true||r.permissionDecision!==null||r.probability!==null||r.answer!==null||!Array.isArray(r.actions)||r.actions.length||r.reviewOnly!==true||r.planningOnly!==true||r.evaluationOnly!==true||r.planExecuted!==false||r.executionAuthorized!==false||r.automaticExecution!==false||r.externalToolsUsed!==false||r.operationalAutonomyApproved!==false||r.requiresHumanReview!==true||typeof r.requiresRestart!=="boolean"||!nonnegative(r.revision)||!Array.isArray(r.decisions)||r.decisions.length>16||r.plan!==null||!Object.hasOwn(r,"evaluation"))fail();
  return r;
 }
 return config=>{
  const s=start(copy(config));let current=safe(s.initial),candidate=null,pending=null,history=[],closed=false,busy=false,sequence=0;
  if(current.evaluation!==null||current.decisions.length)fail();
  const view=(outcome,extra={})=>({...copy(current),id:"nara-plan-decision-v70",decisionOutcome:outcome,reviewTicket:copy(pending),planDecisions:copy(history),decisionOnly:true,executionAuthorized:false,planExecuted:false,requiresHumanReview:true,...extra});
  function hold(){
   closed=true;candidate=null;pending=null;current={...current,status:"plan_decision_fault_hold",evaluation:null,pending:null,requiresRestart:true,bestKeys:[],question:null,remainingBudget:0,unaccountedEvaluationCost:true};return view("decision_fault_closed");
  }
  function matches(p,r){
   return p&&r.revision===p.revision&&!r.requiresRestart&&Object.hasOwn(policy,p.goalId)&&policy[p.goalId]===r.status&&r.decisions.some(d=>d.ticket===p.goalTicket&&d.revision===p.revision&&d.goalId===p.goalId&&d.decision==="accept");
  }
  function refresh(req){
   const previous=current,r=safe(s.dispatch(copy(req)));
   if(r.revision<previous.revision||r.decisions.length<previous.decisions.length||previous.decisions.some((d,i)=>JSON.stringify(d)!==JSON.stringify(r.decisions[i])))fail();
   current=r;
   if(candidate&&!matches(candidate,r))candidate=null;
   if(pending&&!matches(pending,r))pending=null;
   return r;
  }
  return {initial:view("state"),dispatch(request){
   if(busy||!plain(request))fail();
   const k=request.kind;
   if(k==="decide_plan"){if(!exact(request,["kind","reviewId","expectedRevision","decision","reason"])||!positive(request.reviewId)||!nonnegative(request.expectedRevision)||!Object.hasOwn(reasons,request.decision)||!reasons[request.decision].includes(request.reason))fail();}
   else if(k==="plan"){if(!exact(request,["kind","ticket","expectedRevision","maxTasks"])||!positive(request.ticket)||!nonnegative(request.expectedRevision)||!positive(request.maxTasks)||request.maxTasks>5)fail();}
   else if(k==="evaluate"){if(!exact(request,["kind","planId","candidate"])||!positive(request.planId)||!plain(request.candidate))fail();}
   else if(["propose","inspect","audit"].includes(k)){if(!exact(request,["kind"]))fail();}
   else if(k==="review"){if(!exact(request,["kind","ticket","expectedRevision","decision"])||!positive(request.ticket)||!nonnegative(request.expectedRevision)||!["accept","reject"].includes(request.decision))fail();}
   else if(k==="hypothesis"){if(!exact(request,["kind","expectedRevision","key","value"])||!nonnegative(request.expectedRevision)||typeof request.key!=="string"||typeof request.value!=="boolean")fail();}
   else if(k==="cancel"){if(!exact(request,["kind","expectedRevision"])||!nonnegative(request.expectedRevision))fail();}
   else fail();
   if(closed)return view("decision_fault_closed");
   busy=true;
   try{
    if(k==="decide_plan"){
     const r=refresh({kind:"inspect"});if(r.evaluation!==null) return hold();
     if(!pending||request.reviewId!==pending.reviewId||request.expectedRevision!==pending.revision)return view("stale_or_unknown_decision");
     if(history.length>=16)return view("decision_limit");
     const p=pending;pending=null;
     history.push({...p,decision:request.decision,reason:request.reason,executionAuthorized:false});
     return view(request.decision==="accept"?"accepted_for_simulated_review_only":"plan_rejected");
    }
    const r=refresh(request);
    if(k==="plan"){
     candidate=null;pending=null;
     if(r.evaluationOutcome==="candidate_available"){
      const e=r.evaluation,p=e?.candidate;
      if(!e||e.status!=="awaiting_structural_evaluation"||e.executionAuthorized!==false||!positive(e.planId)||!p||p.ticket!==request.ticket||p.revision!==request.expectedRevision||p.executionAuthorized!==false||!Array.isArray(p.tasks)||p.tasks.length!==3||!matches({goalId:p.goalId,revision:p.revision,goalTicket:p.ticket},r))return hold();
      candidate={planId:e.planId,goalId:p.goalId,revision:p.revision,goalTicket:p.ticket,content:copy(p)};
     }else if(r.evaluation!==null)return hold();
     return view("state");
    }
    if(k==="evaluate"){
     if(r.evaluationOutcome==="structural_review_passed"){
      const e=r.evaluation,c=candidate;
      if(!c||!e||request.planId!==c.planId||JSON.stringify(request.candidate)!==JSON.stringify(c.content)||e.planId!==c.planId||e.goalId!==c.goalId||e.revision!==c.revision||e.taskCount!==3||e.status!=="structurally_valid_review_only"||e.executionAuthorized!==false||e.requiresHumanReview!==true||!matches(c,r))return hold();
      candidate=null;
      if(history.some(d=>d.goalTicket===c.goalTicket&&d.revision===c.revision))return view("goal_already_decided");
      if(history.length>=16)return view("decision_limit");
      pending={reviewId:++sequence,planId:c.planId,goalId:c.goalId,goalTicket:c.goalTicket,revision:c.revision,options:["accept","reject"],executionAuthorized:false};
      return view("awaiting_plan_decision");
     }
     if(r.evaluation!==null)return hold();
     return view("state");
    }
    if(r.evaluation!==null)return hold();
    return view("state");
   }catch{return hold();}
   finally{busy=false;}
  }};
 };
}
