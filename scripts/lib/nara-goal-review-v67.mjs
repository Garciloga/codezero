/** Review-only local proposal lifecycle; no authentication, execution or persistent approval. */
export function createGoalReviewV67({start}){
 const fail=()=>{throw Error("V67_INVALID_GOAL_REVIEW")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype,exact=(x,ks)=>plain(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k)),copy=x=>JSON.parse(JSON.stringify(x));
 const goals={awaiting_hypothesis:"review_missing_premise",no_unresolved_effects:"review_conditional_result",protected_unknowns_hold:"review_protected_limit",budget_hold:"review_budget_limit",round_limit:"review_round_limit",no_informative_question:"review_inquiry_limit"};
 if(typeof start!=="function")fail();
 function safe(r){
  if(r?.id!=="nara-initiative-v66"||r.hypothetical!==true||r.liveFactEstablished!==false||r.productionApproved!==false||r.requiresIndependentReview!==true||r.requiresLiveSourceCheck!==true||r.permissionDecision!==null||r.probability!==null||r.answer!==null||!Array.isArray(r.actions)||r.actions.length||r.proposalOnly!==true||r.requiresHumanReview!==true||r.automaticExecution!==false||r.externalToolsUsed!==false||r.operationalAutonomyApproved!==false||!Number.isSafeInteger(r.revision)||r.revision<0||typeof r.requiresRestart!=="boolean"||!Object.hasOwn(r,"proposal"))fail();
  if(r.proposal!==null&&(r.requiresRestart||!Object.hasOwn(goals,r.status)||r.proposal.id!==goals[r.status]||r.proposal.basedOnRevision!==r.revision||r.proposal.classification!=="offline_human_review_only"||r.proposal.executionAuthorized!==false))fail();
  return r;
 }
 return config=>{
  const s=start(copy(config));let pending=null,sequence=0,decisions=[],busy=false,closed=false;
  const view=(r,outcome)=>({...copy(r),id:"nara-goal-review-v67",outcome,proposal:null,pending:copy(pending),decisions:copy(decisions),reviewOnly:true,executionAuthorized:false,automaticExecution:false});
  let current=safe(s.initial);
  function fresh(){
   current=safe(s.dispatch({kind:"propose"}));
   if(pending&&(!current.proposal||current.revision!==pending.revision||current.proposal.id!==pending.goalId))pending=null;
   return current;
  }
  const add=(decision,p)=>{decisions.push({ticket:p.ticket,revision:p.revision,goalId:p.goalId,decision});};
  return {initial:view(current,"state"),dispatch(request){
   if(busy||!plain(request))fail();
   const k=request.kind;
   if(k==="review"){if(!exact(request,["kind","ticket","expectedRevision","decision"])||!Number.isSafeInteger(request.ticket)||request.ticket<1||!Number.isSafeInteger(request.expectedRevision)||request.expectedRevision<0||!["accept","reject"].includes(request.decision))fail();}
   else if(["propose","inspect","audit"].includes(k)){if(!exact(request,["kind"]))fail();}
   else if(k==="hypothesis"){if(!exact(request,["kind","expectedRevision","key","value"])||!Number.isSafeInteger(request.expectedRevision)||request.expectedRevision<0||typeof request.key!=="string"||typeof request.value!=="boolean")fail();}
   else if(k==="cancel"){if(!exact(request,["kind","expectedRevision"])||!Number.isSafeInteger(request.expectedRevision)||request.expectedRevision<0)fail();}
   else fail();
   if(closed)return view(current,"review_fault_closed");
   busy=true;
   try{
    if(["propose","review","inspect","audit"].includes(k)){
     fresh();
     if(k==="propose"){
      if(!current.proposal)return view(current,"no_candidate");
      if(pending)return view(current,"already_pending");
      if(decisions.some(d=>d.revision===current.revision&&d.goalId===current.proposal.id))return view(current,"already_reviewed");
      if(decisions.length>=16)return view(current,"review_limit");
      pending={ticket:++sequence,revision:current.revision,goalId:current.proposal.id,reviewRequired:true,executionAuthorized:false};
      return view(current,"pending_review");
     }
     if(k==="review"){
      if(!pending||request.ticket!==pending.ticket||request.expectedRevision!==pending.revision)return view(current,"stale_or_unknown_review");
      const p=pending;pending=null;add(request.decision,p);
      return view(current,request.decision==="accept"?"accepted_for_review_only":"rejected");
     }
     return view(current,"state");
    }
    current=safe(s.dispatch(copy(request)));
    if(pending&&(current.revision!==pending.revision||current.requiresRestart||!Object.hasOwn(goals,current.status)||goals[current.status]!==pending.goalId))pending=null;
    return view(current,"state");
   }catch{
    pending=null;closed=true;
    current={...current,status:"goal_review_fault_hold",proposal:null,bestKeys:[],question:null,requiresRestart:true,remainingBudget:0,unaccountedEvaluationCost:true};
    return view(current,"review_fault_closed");
   }finally{busy=false;}
  }};
 };
}
