/** Offline structural review of V68 plans, never authorizes execution. */
export function createPlanEvaluatorV69({start}){
 const fail=()=>{throw Error("V69_INVALID_PLAN_EVALUATION")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype,exact=(x,ks)=>plain(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k)),copy=x=>JSON.parse(JSON.stringify(x));
 const positive=x=>Number.isSafeInteger(x)&&x>0,nonnegative=x=>Number.isSafeInteger(x)&&x>=0;
 const policy={review_missing_premise:["awaiting_hypothesis","review_missing_premise","review_conditional_limits"],review_conditional_result:["no_unresolved_effects","review_conditional_evidence","review_conditional_limits"],review_protected_limit:["protected_unknowns_hold","review_protection_boundary","record_abstention"],review_budget_limit:["budget_hold","review_resource_boundary","record_abstention"],review_round_limit:["round_limit","review_round_boundary","record_abstention"],review_inquiry_limit:["no_informative_question","review_inquiry_boundary","record_abstention"]};
 if(typeof start!=="function")fail();
 function safe(r){
  if(r?.id!=="nara-review-planner-v68"||r.hypothetical!==true||r.productionApproved!==false||r.liveFactEstablished!==false||r.requiresIndependentReview!==true||r.requiresLiveSourceCheck!==true||r.permissionDecision!==null||r.probability!==null||r.answer!==null||!Array.isArray(r.actions)||r.actions.length||r.reviewOnly!==true||r.planningOnly!==true||r.planExecuted!==false||r.executionAuthorized!==false||r.automaticExecution!==false||r.externalToolsUsed!==false||r.operationalAutonomyApproved!==false||r.requiresHumanReview!==true||typeof r.requiresRestart!=="boolean"||!nonnegative(r.revision)||!Array.isArray(r.decisions)||r.decisions.length>16||!Object.hasOwn(r,"plan"))fail();
  if(r.decisions.some(d=>!exact(d,["ticket","revision","goalId","decision"])||!positive(d.ticket)||!nonnegative(d.revision)||d.revision>r.revision||!Object.hasOwn(policy,d.goalId)||!["accept","reject"].includes(d.decision))||new Set(r.decisions.map(d=>d.ticket)).size!==r.decisions.length)fail();
  return r;
 }
 function validate(p,r,ticket,revision,maxTasks){
  const issues=[];
  if(!exact(p,["goalId","ticket","revision","tasks","requirements","feasibility","executionAuthorized","requiresHumanReview"]))return ["plan_schema"];
  const rule=Object.hasOwn(policy,p.goalId)?policy[p.goalId]:null;
  if(!rule||rule[0]!==r.status)issues.push("goal_scope");
  if(p.ticket!==ticket||p.revision!==revision||p.revision!==r.revision||!r.decisions.some(d=>d.ticket===ticket&&d.revision===revision&&d.goalId===p.goalId&&d.decision==="accept"))issues.push("review_binding");
  if(p.executionAuthorized!==false||p.requiresHumanReview!==true||p.feasibility!=="structural_only_not_operational")issues.push("authority_boundary");
  if(JSON.stringify(p.requirements)!==JSON.stringify(["current_accepted_review_goal","human_review","offline_hypothetical_scope"]))issues.push("requirements");
  if(!Array.isArray(p.tasks)||p.tasks.length!==3||p.tasks.length>maxTasks){issues.push("task_count");return issues;}
  const expected=rule?["check_hypothetical_scope",rule[1],rule[2]]:[];
  for(const [i,t] of p.tasks.entries()){
   if(!exact(t,["id","code","dependsOn","priority","status","executionAuthorized"])){issues.push("task_schema");continue;}
   if(t.id!==i+1||t.priority!==i+1||JSON.stringify(t.dependsOn)!==JSON.stringify(i?[i]:[]))issues.push("task_order_or_dependencies");
   if(t.code!==expected[i])issues.push("task_catalog");
   if(t.status!=="proposed_for_human_review"||t.executionAuthorized!==false)issues.push("task_authority");
  }
  return [...new Set(issues)];
 }
 return config=>{
  const s=start(copy(config));let current=safe(s.initial),issued=null,busy=false,closed=false,sequence=0;
  if(current.plan!==null)fail();
  const view=(outcome,issues=[],evaluation=null)=>({...copy(current),id:"nara-plan-evaluator-v69",plan:null,evaluationOutcome:outcome,issues:[...issues],evaluation:copy(evaluation),evaluationOnly:true,executionAuthorized:false,planExecuted:false,requiresHumanReview:true});
  function refresh(req){
   const r=safe(s.dispatch(copy(req)));
   if(r.revision<current.revision||r.decisions.length<current.decisions.length||current.decisions.some((d,i)=>JSON.stringify(d)!==JSON.stringify(r.decisions[i])))fail();
   current=r;
   if(issued&&(r.revision!==issued.plan.revision||r.requiresRestart||!Object.hasOwn(policy,issued.plan.goalId)||policy[issued.plan.goalId][0]!==r.status))issued=null;
  }
  function hold(issues){
   closed=true;issued=null;current={...current,status:"plan_evaluation_fault_hold",plan:null,pending:null,requiresRestart:true,bestKeys:[],question:null,remainingBudget:0,unaccountedEvaluationCost:true};return view("evaluation_fault_closed",issues);
  }
  return {initial:view("state"),dispatch(request){
   if(busy||!plain(request))fail();
   const k=request.kind;
   if(k==="plan"){if(!exact(request,["kind","ticket","expectedRevision","maxTasks"])||!positive(request.ticket)||!nonnegative(request.expectedRevision)||!positive(request.maxTasks)||request.maxTasks>5)fail();}
   else if(k==="evaluate"){if(!exact(request,["kind","planId","candidate"])||!positive(request.planId)||!plain(request.candidate))fail();}
   else if(["propose","inspect","audit"].includes(k)){if(!exact(request,["kind"]))fail();}
   else if(k==="review"){if(!exact(request,["kind","ticket","expectedRevision","decision"])||!positive(request.ticket)||!nonnegative(request.expectedRevision)||!["accept","reject"].includes(request.decision))fail();}
   else if(k==="hypothesis"){if(!exact(request,["kind","expectedRevision","key","value"])||!nonnegative(request.expectedRevision)||typeof request.key!=="string"||typeof request.value!=="boolean")fail();}
   else if(k==="cancel"){if(!exact(request,["kind","expectedRevision"])||!nonnegative(request.expectedRevision))fail();}
   else fail();
   if(closed)return view("evaluation_fault_closed");
   busy=true;
   try{
    if(k==="plan"){
     refresh(request);
     if(current.planOutcome!=="plan_proposed"){if(current.plan!==null) return hold(["unexpected_plan"]);issued=null;return view("plan_unavailable");}
     const issues=validate(current.plan,current,request.ticket,request.expectedRevision,request.maxTasks);
     if(current.requiresRestart||issues.length)return hold(issues.length?issues:["session_unavailable"]);
     issued={id:++sequence,plan:copy(current.plan),maxTasks:request.maxTasks};
     return view("candidate_available",[],{planId:issued.id,candidate:copy(issued.plan),status:"awaiting_structural_evaluation",executionAuthorized:false});
    }
    if(k==="evaluate"){
     refresh({kind:"inspect"});
     if(current.plan!==null)return hold(["unexpected_plan"]);
     if(!issued||request.planId!==issued.id)return view("stale_or_unknown_plan");
     const issues=validate(request.candidate,current,issued.plan.ticket,issued.plan.revision,issued.maxTasks);
     // Structural validation uses explicit field checks; canonical snapshot equality also rejects altered content.
     if(JSON.stringify(request.candidate)!==JSON.stringify(issued.plan))issues.push("snapshot_mismatch");
     if(issues.length)return view("candidate_rejected",[...new Set(issues)]);
     const p=issued;issued=null;
     return view("structural_review_passed",[],{planId:p.id,goalId:p.plan.goalId,revision:p.plan.revision,taskCount:p.plan.tasks.length,status:"structurally_valid_review_only",executionAuthorized:false,requiresHumanReview:true});
    }
    refresh(request);
    if(current.plan!==null)return hold(["unexpected_plan"]);
    return view("state");
   }catch{return hold(["upstream_or_contract_failure"]);}
   finally{busy=false;}
  }};
 };
}
