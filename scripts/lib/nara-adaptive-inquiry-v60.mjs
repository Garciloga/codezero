/** V60 process-local hypothetical inquiry, no live facts, persistence or authorization. */
export function createAdaptiveInquiry({model,inquire,clock=Date.now}){
 const fail=()=>{throw Error("V60_INVALID_ADAPTIVE_INQUIRY")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 const exact=(x,ks)=>plain(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
 if(model?.id!=="nara-causal-preview-v21"||model.productionApproved!==false||model.scope!=="offline_editorial_hypotheses"||!Array.isArray(model.inputs)||!Array.isArray(model.edges)||typeof inquire!=="function"||typeof clock!=="function")fail();
 const keys=new Set(model.inputs),knownEffects=new Set(model.edges.map(e=>e.then));
 return function start(config){
  if(!exact(config,["effects","assumptions","protectedKeys","budget","maxRounds","ttlMs"])||!Array.isArray(config.effects)||!config.effects.length||config.effects.length>4||new Set(config.effects).size!==config.effects.length||config.effects.some(e=>!knownEffects.has(e))||!plain(config.assumptions)||Object.entries(config.assumptions).some(([k,v])=>!keys.has(k)||typeof v!=="boolean")||!Array.isArray(config.protectedKeys)||new Set(config.protectedKeys).size!==config.protectedKeys.length||config.protectedKeys.some(k=>!keys.has(k))||!Number.isInteger(config.budget)||config.budget<1||config.budget>2304||!Number.isInteger(config.maxRounds)||config.maxRounds<1||config.maxRounds>8||!Number.isInteger(config.ttlMs)||config.ttlMs<1||config.ttlMs>300000)fail();
  const effects=[...config.effects],protectedKeys=[...config.protectedKeys],maxRounds=config.maxRounds,initialBudget=config.budget;
  let assumptions={...config.assumptions},remaining=initialBudget,revision=0,rounds=0,last=clock(),state=null,pending=[];
  if(!Number.isSafeInteger(last)||last<0||last>Number.MAX_SAFE_INTEGER-config.ttlMs)fail();
  const expires=last+config.ttlMs;
  const result=(status,extra={})=>({id:"nara-adaptive-inquiry-v60",schema:1,status,revision,rounds,remainingBudget:remaining,examinedCompletions:initialBudget-remaining,bestKeys:[],question:null,ambiguity:null,...extra,hypothetical:true,liveFactEstablished:false,probability:null,productionApproved:false,requiresIndependentReview:true,requiresLiveSourceCheck:true,permissionDecision:null,actions:[],answer:null,subjectiveConsciousness:"not_demonstrated"});
  const allowed=["question_candidate","tied_question_candidates","no_unresolved_effects","protected_unknowns_hold","budget_hold","no_informative_question"];
  function evaluate(){
   pending=[];
   if(!remaining)return state=result("budget_hold");
   const r=inquire({effects:[...effects],assumptions:{...assumptions},protectedKeys:[...protectedKeys],budget:remaining});
   if(r?.id!=="nara-inquiry-v59"||!allowed.includes(r.status)||r.hypothetical!==true||r.probability!==null||r.liveFactEstablished!==false||r.assumptionsChanged!==false||r.productionApproved!==false||r.requiresIndependentReview!==true||r.requiresLiveSourceCheck!==true||r.permissionDecision!==null||r.answer!==null||!Array.isArray(r.actions)||r.actions.length||!Number.isInteger(r.examinedCompletions)||r.examinedCompletions<0||r.examinedCompletions>remaining||!Array.isArray(r.bestKeys)||new Set(r.bestKeys).size!==r.bestKeys.length||r.bestKeys.some(k=>!keys.has(k)||protectedKeys.includes(k)||Object.hasOwn(assumptions,k))||!Array.isArray(r.unknown)||r.bestKeys.some(k=>!r.unknown.includes(k))||!Array.isArray(r.ranked)||r.bestKeys.some(k=>!r.ranked.some(x=>x.key===k)))fail();
   const asking=["question_candidate","tied_question_candidates"].includes(r.status);
   if(asking?(r.status==="question_candidate"?r.bestKeys.length!==1||typeof r.question!=="string"||!r.question.startsWith("En el escenario hipotético"):r.bestKeys.length<2||r.question!==null):r.bestKeys.length!==0||r.question!==null)fail();
   remaining-=r.examinedCompletions;
   const ambiguity=r.baseAmbiguity;
   if(!asking)return state=result(r.status,{ambiguity});
   if(rounds>=maxRounds)return state=result("round_limit",{ambiguity});
   pending=[...r.bestKeys];
   return state=result("awaiting_hypothesis",{bestKeys:[...pending],question:r.question,ambiguity});
  }
  function dispatch(request){
   if(!plain(request))fail();
   const t=clock();if(!Number.isSafeInteger(t)||t<last)fail();last=t;
   if(t>=expires){pending=[];assumptions={};return state=result("expired");}
   if(request.kind==="inspect"&&exact(request,["kind"]))return JSON.parse(JSON.stringify(state));
   if(request.kind==="cancel"&&exact(request,["kind","expectedRevision"])){
    if(request.expectedRevision!==revision||!pending.length)return result("stale_or_closed");
    pending=[];assumptions={};revision++;state=result("cancelled");return JSON.parse(JSON.stringify(state));
   }
   if(!exact(request,["kind","expectedRevision","key","value"])||request.kind!=="hypothesis"||!Number.isInteger(request.expectedRevision)||typeof request.key!=="string"||typeof request.value!=="boolean")fail();
   if(request.expectedRevision!==revision||!pending.length)return result("stale_or_closed");
   if(!pending.includes(request.key))return result("invalid_premise");
   if(Object.hasOwn(assumptions,request.key)||protectedKeys.includes(request.key))fail();
   pending=[];assumptions={...assumptions,[request.key]:request.value};revision++;rounds++;
   evaluate();return JSON.parse(JSON.stringify(state));
  }
  evaluate();return {dispatch,initial:JSON.parse(JSON.stringify(state))};
 };
}
