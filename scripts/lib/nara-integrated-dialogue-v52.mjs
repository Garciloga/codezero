/** V52 offline, process-local dialogue integration. Not authorization or production persistence. */
export function createIntegratedDialogue({composer,scope,createClarificationFlow,assessInput,publicOnly,session,clock=Date.now}){
 const fail=()=>{throw Error("V52_INVALID_DIALOGUE")};
 const exact=(x,ks)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
 if(!/^[A-Za-z0-9_-]{8,80}$/.test(session??"")||typeof session!=="string"||[scope,createClarificationFlow,assessInput,publicOnly,clock].some(x=>typeof x!=="function"))fail();
 const billing="¿Dónde se administra la facturación de una organización?";
 if(!composer?.guides?.find(g=>g.slug==="facturacion-y-planes")?.faqs?.some(f=>f.question===billing))fail();
 // Billing of one's own organization: confirm the documented general guidance instead of implying access to its records.
 const ownBilling=/^(?:como|donde|en que)\b(?=.*\b(?:administra|administrar|administro|gestiona|gestionar|gestiono|configura|configurar|configuro)\b)(?=.*\b(?:facturas?|facturacion)\b).*\b(?:mi|nuestra) (?:organizacion|empresa)$/;
 const plain=q=>q.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const validated=q=>{
  const r=scope(q);
  if(r?.id!=="nara-context-scope-v51"||!["hold","clarify","documentary_review"].includes(r.intent)||r.answer!==null||r.productionApproved!==false||r.requiresIndependentReview!==true||r.requiresLiveSourceCheck!==true||r.neuralUsed!==false||r.automaticLearning!==false||r.automaticPromotion!==false||!Array.isArray(r.actions)||r.actions.length||!Array.isArray(r.sources)||r.sources.length||!Array.isArray(r.original)||!Array.isArray(r.additional)||(r.intent!=="documentary_review"&&(r.original.length||r.additional.length))||(r.reformulation!==null&&(r.intent!=="clarify"||r.reformulation!==billing)))fail();
  return r;
 };
 // Adapter only for the historical V50 contract. V51 still decides every classification.
 const v50=createClarificationFlow({composer,filter:q=>({...validated(q),id:"nara-intent-filter-v49"}),assessInput,publicOnly});
 let pending=null,revision=0,lastTime=-1;
 const now=()=>{const t=clock();if(!Number.isSafeInteger(t)||t<lastTime||t<0||t>Number.MAX_SAFE_INTEGER-300000)fail();lastTime=t;return t;};
 const issue=()=>{if(revision>=Number.MAX_SAFE_INTEGER-1)fail();return ++revision;};
 const result=(status,extra={})=>({id:"nara-integrated-dialogue-v52",schema:1,status,revision,selectedTopic:null,clarification:null,review:null,...extra,answer:null,sources:[],actions:[],productionApproved:false,requiresIndependentReview:true,requiresLiveSourceCheck:true,neuralUsed:false,automaticLearning:false,automaticPromotion:false,subjectiveConsciousness:"not_demonstrated"});
 const safe50=r=>r?.id==="nara-clarification-v50"&&r.answer===null&&r.productionApproved===false&&r.requiresIndependentReview===true&&r.requiresLiveSourceCheck===true&&r.neuralUsed===false&&r.automaticLearning===false&&r.automaticPromotion===false&&Array.isArray(r.actions)&&r.actions.length===0;
 function question(q,t,topic=null){
  if(typeof q!=="string"||!q.trim()||q.length>280)fail();
  pending=null;issue();
  const r=validated(q);
  if(r.intent==="hold")return result("held");
  const confirmBilling=r.reformulation===billing||(r.intent==="documentary_review"&&ownBilling.test(plain(q)));
  if(r.intent==="documentary_review"&&!confirmBilling)return result("documentary_review_only",{review:r,selectedTopic:null});
  if(confirmBilling){
   pending={stage:"billing",expiresAt:t+300000,revision};
   return result("billing_confirmation_required",{clarification:{prompt:"¿Te refieres a dónde se administra la facturación de una organización?",options:[{id:"confirm_billing",label:"Sí, orientación general"},{id:"cancel",label:"Cancelar"}]}});
  }
  const b=v50.start({question:q,session,now:t});if(!safe50(b)||b.status!=="clarification_required"||!b.context||!Array.isArray(b.clarification?.options))fail();
  pending={stage:"topic",expiresAt:t+300000,revision,context:b.context};
  return result("clarification_required",{clarification:b.clarification});
 }
 function dispatch(request){
  if(!request||typeof request!=="object")fail();
  if(request.kind==="question"){
   if(!exact(request,["kind","question"]))fail();
   return question(request.question,now());
  }
  if(request.kind!=="choice"||!exact(request,["kind","expectedRevision","choice"])||!Number.isSafeInteger(request.expectedRevision)||typeof request.choice!=="string")fail();
  const t=now();
  if(!pending||pending.revision!==request.expectedRevision)return result("stale_or_missing_context");
  const p=pending;pending=null;issue();
  if(t>=p.expiresAt)return result("expired");
  if(request.choice==="cancel")return result("cancelled");
  if(p.stage==="billing"){
   if(request.choice!=="confirm_billing")return result("invalid_choice");
   const r=validated(billing);
   return r.intent==="documentary_review"?result("documentary_review_only",{review:r,selectedTopic:"billing"}):result("held_after_clarification");
  }
  const b=v50.continueDialogue({context:p.context,session,now:t,topic:request.choice});
  if(!safe50(b))fail();
  if(b.status!=="topic_review_only")return result(b.status);
  // The selected topic is not added to subsequent text or used to infer authorization.
  return result("topic_selected",{selectedTopic:b.selectedTopic,clarification:b.clarification});
 }
 return {dispatch};
}
