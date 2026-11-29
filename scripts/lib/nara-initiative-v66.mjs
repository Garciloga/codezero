/** Offline review-only goal proposals, fresh audit, no scheduling or actions. */
export function createInitiativeV66({start}){
 const fail=()=>{throw Error("V66_INVALID_INITIATIVE")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 const copy=x=>JSON.parse(JSON.stringify(x));
 if(typeof start!=="function")fail();
 const catalog={
  awaiting_hypothesis:{id:"review_missing_premise",goal:"Revisar qué premisa hipotética falta antes de continuar."},
  no_unresolved_effects:{id:"review_conditional_result",goal:"Revisar el resultado condicional y sus límites documentales."},
  protected_unknowns_hold:{id:"review_protected_limit",goal:"Revisar la limitación de información sin solicitar premisas protegidas."},
  budget_hold:{id:"review_budget_limit",goal:"Revisar el alcance de la simulación sin aumentar automáticamente el presupuesto."},
  round_limit:{id:"review_round_limit",goal:"Revisar el límite de rondas sin continuar automáticamente."},
  no_informative_question:{id:"review_inquiry_limit",goal:"Revisar por qué no se identificó una pregunta informativa."}
 };
 const states=[...Object.keys(catalog),"expired","cancelled","evaluation_fault_hold","supervision_fault_hold"];
 function safe(r){
  if(r?.id!=="nara-supervised-inquiry-v64"||r.hypothetical!==true||r.productionApproved!==false||r.liveFactEstablished!==false||r.requiresIndependentReview!==true||r.requiresLiveSourceCheck!==true||r.permissionDecision!==null||r.probability!==null||r.answer!==null||!Array.isArray(r.actions)||r.actions.length||!states.includes(r.status)||!Number.isSafeInteger(r.revision)||r.revision<0||typeof r.requiresRestart!=="boolean"||!Array.isArray(r.bestKeys)||!r.audit||!Array.isArray(r.audit.entries)||r.audit.entries.length>16)fail();
  return r;
 }
 return config=>{
  const s=start(copy(config));let busy=false;
  const view=(r,proposal=null)=>({...copy(safe(r)),id:"nara-initiative-v66",proposal,proposalOnly:true,requiresHumanReview:true,automaticExecution:false,externalToolsUsed:false,operationalAutonomyApproved:false});
  return {initial:view(s.initial),dispatch(request){
   if(busy||!plain(request))fail();
   const kind=request.kind;
   if(["audit","propose"].includes(kind)&&Object.keys(request).length!==1)fail();
   busy=true;
   try{
    // A fresh inspection performs V61's expiry check before returning the audit or goal.
    if(kind==="audit"||kind==="propose"){
     const r=safe(s.dispatch({kind:"inspect"}));
     const candidate=kind==="propose"&&!r.requiresRestart&&Object.hasOwn(catalog,r.status)?{...catalog[r.status],basedOnRevision:r.revision,classification:"offline_human_review_only",executionAuthorized:false}:null;
     return view(r,candidate);
    }
    return view(s.dispatch(copy(request)));
   }finally{busy=false;}
  }};
 };
}
