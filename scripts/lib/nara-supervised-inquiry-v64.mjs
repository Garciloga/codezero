/** Offline bounded transition audit. No persistent log or authenticated session. */
export function createSupervisedInquiry({start}){
 const fail=()=>{throw Error("V64_INVALID_SUPERVISION")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 const exact=(x,ks)=>plain(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
 if(typeof start!=="function")fail();
 const clone=x=>JSON.parse(JSON.stringify(x));
 const terminal=["no_unresolved_effects","protected_unknowns_hold","budget_hold","no_informative_question","round_limit","cancelled","expired","evaluation_fault_hold"];
 const integer=x=>Number.isSafeInteger(x)&&x>=0;
 return config=>{
  if(!plain(config)||!integer(config.budget)||!integer(config.maxRounds)||!Array.isArray(config.protectedKeys))fail();
  const budget=config.budget,maxRounds=config.maxRounds,protectedKeys=new Set(config.protectedKeys),session=start(clone(config));
  let history=[],dropped=0,sequence=0,held=false,busy=false,current;
  function validate(r){
   if(r?.id!=="nara-coordinated-inquiry-v63"||r.hypothetical!==true||r.liveFactEstablished!==false||r.probability!==null||r.productionApproved!==false||r.requiresIndependentReview!==true||r.requiresLiveSourceCheck!==true||r.permissionDecision!==null||r.answer!==null||!Array.isArray(r.actions)||r.actions.length||r.totalComputeCostKnown!==false||r.comparisonMaxChanges!==0||!["awaiting_hypothesis",...terminal,"invalid_premise","stale_or_closed"].includes(r.status)||![r.revision,r.rounds,r.examinedCompletions,r.remainingBudget].every(integer)||r.rounds>maxRounds||r.rounds>r.revision||r.examinedCompletions+r.remainingBudget>budget||typeof r.requiresRestart!=="boolean"||r.unaccountedEvaluationCost!==r.requiresRestart||!Array.isArray(r.bestKeys)||new Set(r.bestKeys).size!==r.bestKeys.length||r.bestKeys.some(k=>typeof k!=="string"||protectedKeys.has(k)))fail();
   if(r.requiresRestart?r.remainingBudget!==0:r.examinedCompletions+r.remainingBudget!==budget)fail();
   if(r.status==="awaiting_hypothesis"){if(r.requiresRestart||!r.bestKeys.length||r.bestKeys.length===1&&(typeof r.question!=="string"||!r.question.startsWith("En el escenario hipotético"))||r.bestKeys.length>1&&r.question!==null)fail();}
   else if(r.bestKeys.length||r.question!==null)fail();
   return {status:r.status,revision:r.revision,rounds:r.rounds,examinedCompletions:r.examinedCompletions,remainingBudget:r.remainingBudget,requiresRestart:r.requiresRestart,unaccountedEvaluationCost:r.unaccountedEvaluationCost,bestKeys:[...r.bestKeys],question:r.question,ambiguity:r.ambiguity===null?null:integer(r.ambiguity)&&r.ambiguity<=4?r.ambiguity:fail()};
  }
  function record(event,outcome){
   history.push({sequence:++sequence,event,outcome,status:current.status,revision:current.revision,rounds:current.rounds,examinedCompletions:current.examinedCompletions,remainingBudget:current.remainingBudget});
   if(history.length>16){history.shift();dropped++;}
  }
  function view(outcome="state"){return {id:"nara-supervised-inquiry-v64",schema:1,outcome,...clone(current),audit:{retained:history.length,dropped,entries:clone(history)},hypothetical:true,liveFactEstablished:false,probability:null,productionApproved:false,requiresIndependentReview:true,requiresLiveSourceCheck:true,permissionDecision:null,actions:[],answer:null,subjectiveConsciousness:"not_demonstrated"};}
  current=validate(session.initial);
  if(current.revision!==0||current.rounds!==0||current.requiresRestart||["invalid_premise","stale_or_closed","expired","cancelled","evaluation_fault_hold"].includes(current.status))fail();
  record("start","accepted");
  /** An audit of an open session must not report it as waiting once its time has run out. Nothing else is changed. */
  function refreshExpiry(){
   if(held||current.status!=="awaiting_hypothesis")return;
   const before=current;
   busy=true;
   try{
    const after=validate(session.dispatch({kind:"inspect"}));
    if(after.status!=="expired"){if(JSON.stringify(after)!==JSON.stringify(before))fail();return;}
    if(after.revision!==before.revision||after.rounds!==before.rounds||after.examinedCompletions!==before.examinedCompletions||after.remainingBudget!==before.remainingBudget||after.requiresRestart!==before.requiresRestart)fail();
    current=after;record("audit","accepted");
   }catch{
    held=true;current={...before,status:"supervision_fault_hold",remainingBudget:0,requiresRestart:true,unaccountedEvaluationCost:true,bestKeys:[],question:null,ambiguity:null};
    record("audit","supervision_fault_hold");
   }finally{busy=false;}
  }
  function dispatch(request){
   if(busy||!plain(request))fail();
   const kind=request.kind;
   if(kind==="audit"){if(!exact(request,["kind"]))fail();refreshExpiry();return view();}
   if(kind==="inspect"){if(!exact(request,["kind"]))fail();}
   else if(kind==="cancel"){if(!exact(request,["kind","expectedRevision"])||!integer(request.expectedRevision))fail();}
   else if(kind==="hypothesis"){if(!exact(request,["kind","expectedRevision","key","value"])||!integer(request.expectedRevision)||typeof request.key!=="string"||typeof request.value!=="boolean")fail();}
   else fail();
   if(held)return view("supervisor_closed");
   const before=current;
   busy=true;
   try{
    const after=validate(session.dispatch({...request}));
    const unchanged=after.revision===before.revision&&after.rounds===before.rounds&&after.examinedCompletions===before.examinedCompletions&&after.remainingBudget===before.remainingBudget&&after.requiresRestart===before.requiresRestart;
    const eligible=before.status==="awaiting_hypothesis"&&request.expectedRevision===before.revision;
    let outcome="accepted";
    if(after.status==="expired"){if(!unchanged)fail();}
    else if(kind==="inspect"){if(JSON.stringify(after)!==JSON.stringify(before))fail();}
    else if(!eligible){if(after.status!=="stale_or_closed"||!unchanged)fail();outcome="stale_or_closed";}
    else if(kind==="cancel"){if(after.status!=="cancelled"||after.revision!==before.revision+1||after.rounds!==before.rounds||after.examinedCompletions!==before.examinedCompletions||after.remainingBudget!==before.remainingBudget||after.requiresRestart)fail();}
    else if(!before.bestKeys.includes(request.key)){if(after.status!=="invalid_premise"||!unchanged)fail();outcome="invalid_premise";}
    else if(after.status==="evaluation_fault_hold"){if(after.revision!==before.revision+1||after.rounds!==before.rounds||after.examinedCompletions!==before.examinedCompletions||after.remainingBudget!==0||!after.requiresRestart)fail();}
    else {if(!["awaiting_hypothesis",...terminal.filter(x=>!["expired","cancelled","evaluation_fault_hold"].includes(x))].includes(after.status)||after.revision!==before.revision+1||after.rounds!==before.rounds+1||after.examinedCompletions<before.examinedCompletions||after.requiresRestart||after.bestKeys.includes(request.key))fail();}
    if(outcome==="accepted")current=after;
    record(kind,outcome);
    return view(outcome);
   }catch{
    held=true;current={...before,status:"supervision_fault_hold",remainingBudget:0,requiresRestart:true,unaccountedEvaluationCost:true,bestKeys:[],question:null,ambiguity:null};
    record(kind,"supervision_fault_hold");return view("supervision_fault_hold");
   }finally{busy=false;}
  }
  return {initial:view(),dispatch};
 };
}
