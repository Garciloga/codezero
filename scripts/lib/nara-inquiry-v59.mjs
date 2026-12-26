/** Offline strategic premise questions; no live data or probabilistic inference. */
export function createInquiryReasoner({model,uncertainty}){
 const fail=()=>{throw Error("V59_INVALID_INQUIRY")};
 const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
 if(model?.id!=="nara-causal-preview-v21"||model.productionApproved!==false||!Array.isArray(model.inputs)||!Array.isArray(model.edges)||typeof uncertainty!=="function")fail();
 const labels={licenseAvailable:"hay una licencia disponible",bulkOffboarding:"se intenta una baja masiva",openShift:"existe una jornada abierta",entryWithoutValidatedPresence:"la entrada carece de presencia validada",connectionFailed:"falló la conexión",pocketAssigned:"está asignado Pocket",employeeRole:"el rol es empleado",overtimeApproved:"las horas extra están aprobadas",signatureDocumentCompleted:"el documento de firma está completado",cancelAbsence:"se solicita cancelar una ausencia",absenceStarted:"la ausencia ya comenzó",overtimeApprovalConfigChanged:"cambió la configuración de aprobación de horas extra",requireCenterPresence:"se requiere presencia en el centro",centerPresenceShieldActive:"Presence Shield está activo en el centro"};
 const keys=new Set(model.inputs),effectsKnown=new Set(model.edges.map(e=>e.then));if(keys.size!==model.inputs.length||model.inputs.some(k=>!Object.hasOwn(labels,k)))fail();
 const read=(effects,assumptions,budget)=>{
  const r=uncertainty({effects:[...effects],assumptions:{...assumptions},budget});
  if(r?.id!=="nara-uncertainty-v58"||r.fixture!==false||r.productionApproved!==false||r.probability!==null||r.liveFactEstablished!==false||r.oppositeEstablished!==false||r.assumptionsChanged!==false||r.permissionDecision!==null||r.answer!==null||r.requiresIndependentReview!==true||r.requiresLiveSourceCheck!==true||!Array.isArray(r.actions)||r.actions.length||!Array.isArray(r.unknown)||new Set(r.unknown).size!==r.unknown.length||r.unknown.some(k=>!keys.has(k)||Object.hasOwn(assumptions,k))||r.possibleCompletions!==2**r.unknown.length)fail();
  if(r.status==="budget_hold"){if(r.complete||r.examined!==0)fail();return r;}
  if(r.status!=="completed"||!r.complete||r.examined!==r.possibleCompletions||!Array.isArray(r.effects)||r.effects.length!==effects.length||!r.joint)fail();
  const valid=n=>Number.isInteger(n)&&n>=0&&n<=r.examined;
  if(r.effects.some((x,i)=>x.effect!==effects[i]||!valid(x.supportedCompletions))||!valid(r.joint.allSupportedCompletions)||!valid(r.joint.anySupportedCompletions)||r.joint.allSupportedCompletions>r.joint.anySupportedCompletions)fail();
  return r;
 };
 const ambiguity=r=>r.effects.filter(x=>x.supportedCompletions>0&&x.supportedCompletions<r.examined).length;
 return request=>{
  if(!plain(request)||Object.keys(request).length!==4||!["effects","assumptions","protectedKeys","budget"].every(k=>Object.hasOwn(request,k))||!Array.isArray(request.effects)||!request.effects.length||request.effects.length>4||new Set(request.effects).size!==request.effects.length||request.effects.some(e=>!effectsKnown.has(e))||!plain(request.assumptions)||Object.entries(request.assumptions).some(([k,v])=>!keys.has(k)||typeof v!=="boolean")||!Array.isArray(request.protectedKeys)||new Set(request.protectedKeys).size!==request.protectedKeys.length||request.protectedKeys.some(k=>!keys.has(k))||!Number.isInteger(request.budget)||request.budget<1||request.budget>2304)fail();
  const {effects,assumptions,protectedKeys,budget}=request,b=read(effects,assumptions,Math.min(budget,256)),eligible=b.unknown.filter(k=>!protectedKeys.includes(k));
  const finish=(status,extra={})=>({id:"nara-inquiry-v59",schema:1,status,unknown:[...b.unknown],protectedUnknown:b.unknown.filter(k=>protectedKeys.includes(k)),baseAmbiguity:b.complete?ambiguity(b):null,examinedCompletions:b.examined,ranked:[],bestKeys:[],question:null,...extra,hypothetical:true,probability:null,liveFactEstablished:false,assumptionsChanged:false,productionApproved:false,requiresIndependentReview:true,requiresLiveSourceCheck:true,permissionDecision:null,actions:[],answer:null,subjectiveConsciousness:"not_demonstrated"});
  if(!b.complete)return finish("budget_hold");
  const base=ambiguity(b);
  if(base===0)return finish("no_unresolved_effects");
  if(!eligible.length)return finish("protected_unknowns_hold");
  if(b.examined*(1+eligible.length)>budget)return finish("budget_hold");
  const ranked=eligible.map(key=>{
   const branches=[false,true].map(value=>read(effects,{...assumptions,[key]:value},Math.min(256,b.examined)));
   if(branches.some(r=>!r.complete||r.examined*2!==b.examined||JSON.stringify(r.unknown)!==JSON.stringify(b.unknown.filter(k=>k!==key)))||b.effects.some((x,i)=>branches[0].effects[i].supportedCompletions+branches[1].effects[i].supportedCompletions!==x.supportedCompletions)||["allSupportedCompletions","anySupportedCompletions"].some(k=>branches[0].joint[k]+branches[1].joint[k]!==b.joint[k]))fail();
   const counts=branches.map(ambiguity);
   return {key,falseAmbiguity:counts[0],trueAmbiguity:counts[1],worstRemaining:Math.max(...counts),sumRemaining:counts[0]+counts[1]};
  }).sort((a,b)=>a.worstRemaining-b.worstRemaining||a.sumRemaining-b.sumRemaining||a.key.localeCompare(b.key));
  const best=ranked[0],examinedCompletions=b.examined*(1+eligible.length);
  if(best.worstRemaining>=base&&best.sumRemaining>=2*base)return finish("no_informative_question",{ranked,examinedCompletions});
  const bestKeys=ranked.filter(x=>x.worstRemaining===best.worstRemaining&&x.sumRemaining===best.sumRemaining).map(x=>x.key);
  return finish(bestKeys.length===1?"question_candidate":"tied_question_candidates",{ranked,bestKeys,examinedCompletions,question:bestKeys.length===1?"En el escenario hipotético, ¿se supone que "+labels[best.key]+"?":null});
 };
}
