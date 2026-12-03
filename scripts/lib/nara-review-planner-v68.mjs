/** Offline planning for human review only; closed task catalog, no executor. */
export function createReviewPlannerV68({start}){
 const fail=()=>{throw Error("V68_INVALID_REVIEW_PLAN")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype,exact=(x,ks)=>plain(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k)),copy=x=>JSON.parse(JSON.stringify(x));
 const catalog={
 awaiting_hypothesis:{goal:"review_missing_premise",tasks:["check_hypothetical_scope","review_missing_premise","review_conditional_limits"]},
 no_unresolved_effects:{goal:"review_conditional_result",tasks:["check_hypothetical_scope","review_conditional_evidence","review_conditional_limits"]},
 protected_unknowns_hold:{goal:"review_protected_limit",tasks:["check_hypothetical_scope","review_protection_boundary","record_abstention"]},
 budget_hold:{goal:"review_budget_limit",tasks:["check_hypothetical_scope","review_resource_boundary","record_abstention"]},
 round_limit:{goal:"review_round_limit",tasks:["check_hypothetical_scope","review_round_boundary","record_abstention"]},
 no_informative_question:{goal:"review_inquiry_limit",tasks:["check_hypothetical_scope","review_inquiry_boundary","record_abstention"]}
 };
 if(typeof start!=="function")fail();
 function safe(r){
  if(r?.id!=="nara-goal-review-v67"||r.hypothetical!==true||r.productionApproved!==false||r.liveFactEstablished!==false||r.requiresIndependentReview!==true||r.requiresLiveSourceCheck!==true||r.permissionDecision!==null||r.probability!==null||r.answer!==null||!Array.isArray(r.actions)||r.actions.length||r.reviewOnly!==true||r.executionAuthorized!==false||r.automaticExecution!==false||r.externalToolsUsed!==false||r.operationalAutonomyApproved!==false||typeof r.requiresRestart!=="boolean"||!Number.isSafeInteger(r.revision)||r.revision<0||!Array.isArray(r.decisions)||r.decisions.length>16)fail();
  if(r.decisions.some(d=>!exact(d,["ticket","revision","goalId","decision"])||!Number.isSafeInteger(d.ticket)||d.ticket<1||!Number.isSafeInteger(d.revision)||d.revision<0||d.revision>r.revision||!Object.values(catalog).some(c=>c.goal===d.goalId)||!["accept","reject"].includes(d.decision))||new Set(r.decisions.map(d=>d.ticket)).size!==r.decisions.length)fail();
  return r;
 }
 return config=>{
  const session=start(copy(config));let current=safe(session.initial),closed=false,busy=false,accepted=new Map();
  if(current.decisions.length)fail();
  const view=(outcome,plan=null)=>({...copy(current),id:"nara-review-planner-v68",planOutcome:outcome,plan,planningOnly:true,planExecuted:false,executionAuthorized:false,requiresHumanReview:true});
  function refresh(request){
   const previous=current;
   const r=safe(session.dispatch(copy(request)));
   if(r.revision<previous.revision||r.decisions.length<previous.decisions.length||previous.decisions.some((d,i)=>JSON.stringify(d)!==JSON.stringify(r.decisions[i]))||r.decisions.length>previous.decisions.length+1)fail();
   if(r.decisions.length>previous.decisions.length){
    const d=r.decisions.at(-1);
    if(request.kind!=="review"||request.ticket!==d.ticket||request.expectedRevision!==d.revision||request.decision!==d.decision||d.revision!==r.revision||previous.pending?.ticket!==d.ticket||previous.pending?.goalId!==d.goalId||!Object.hasOwn(catalog,r.status)||catalog[r.status].goal!==d.goalId||r.requiresRestart||r.outcome!==(d.decision==="accept"?"accepted_for_review_only":"rejected"))fail();
    if(d.decision==="accept")accepted.set(d.ticket,copy(d));
   }
   current=r;
  }
  return {initial:view("state"),dispatch(request){
   if(busy||!plain(request))fail();
   const kind=request.kind;
   if(kind==="plan"){if(!exact(request,["kind","ticket","expectedRevision","maxTasks"])||!Number.isSafeInteger(request.ticket)||request.ticket<1||!Number.isSafeInteger(request.expectedRevision)||request.expectedRevision<0||!Number.isSafeInteger(request.maxTasks)||request.maxTasks<1||request.maxTasks>5)fail();}
   else if(["propose","inspect","audit"].includes(kind)){if(!exact(request,["kind"]))fail();}
   else if(kind==="review"){if(!exact(request,["kind","ticket","expectedRevision","decision"])||!Number.isSafeInteger(request.ticket)||request.ticket<1||!Number.isSafeInteger(request.expectedRevision)||request.expectedRevision<0||!["accept","reject"].includes(request.decision))fail();}
   else if(kind==="hypothesis"){if(!exact(request,["kind","expectedRevision","key","value"])||!Number.isSafeInteger(request.expectedRevision)||request.expectedRevision<0||typeof request.key!=="string"||typeof request.value!=="boolean")fail();}
   else if(kind==="cancel"){if(!exact(request,["kind","expectedRevision"])||!Number.isSafeInteger(request.expectedRevision)||request.expectedRevision<0)fail();}
   else fail();
   if(closed)return view("planner_fault_closed");
   busy=true;
   try{
    if(kind!=="plan"){refresh(request);return view("state");}
    refresh({kind:"inspect"});
    if(current.requiresRestart||!Object.hasOwn(catalog,current.status))return view("session_unavailable");
    const d=accepted.get(request.ticket),c=catalog[current.status];
    if(!d||d.revision!==request.expectedRevision||d.revision!==current.revision||d.goalId!==c.goal||!current.decisions.some(x=>JSON.stringify(x)===JSON.stringify(d)))return view("no_current_accepted_goal");
    if(c.tasks.length>request.maxTasks)return view("task_limit_hold");
    const tasks=c.tasks.map((code,i)=>({id:i+1,code,dependsOn:i?[i]:[],priority:i+1,status:"proposed_for_human_review",executionAuthorized:false}));
    return view("plan_proposed",{goalId:d.goalId,ticket:d.ticket,revision:d.revision,tasks,requirements:["current_accepted_review_goal","human_review","offline_hypothetical_scope"],feasibility:"structural_only_not_operational",executionAuthorized:false,requiresHumanReview:true});
   }catch{
    closed=true;accepted.clear();current={...current,status:"planner_fault_hold",pending:null,requiresRestart:true,bestKeys:[],question:null,remainingBudget:0,unaccountedEvaluationCost:true};return view("planner_fault_closed");
   }finally{busy=false;}
  }};
 };
}
