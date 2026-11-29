/** V50 offline clarification, bounded topic selection; not a security token or live answer. */
export function createClarificationFlow({composer,filter,assessInput,publicOnly}){
 const fail=()=>{throw Error("V50_INVALID_DIALOGUE")};
 if(composer?.id!=="garciloga-evidence-composer-v11"||!Array.isArray(composer.guides)||[filter,assessInput,publicOnly].some(f=>typeof f!=="function"))fail();
 const groups=[
 ["access","Acceso y contraseña","¿Cómo cambio mi contraseña?","recuperar-contrasena"],
 ["attendance","Registro de asistencia","¿Cómo checo mi entrada?","registrar-asistencia"],
 ["absence","Vacaciones y ausencias","¿Cómo pido vacaciones?","pedir-vacaciones"],
 ["documents","Documentos personales","¿Dónde están mis documentos?","mis-documentos"],
 ["licenses","Licencias y cupo","¿Dónde veo qué está ocupando mis licencias?","cupo-de-licencias"],
 ["support","Soporte y ayuda","¿Cómo contacto a soporte?","contactar-soporte"],
 ["learning","Plan de desarrollo","¿Dónde veo mi plan de 90 días?","plan-de-90-dias"],
 ["notifications","Notificaciones","¿Dónde veo mis notificaciones y avisos pendientes?","notificaciones-y-avisos"]
 ];
 const catalog=new Map(composer.guides.map(g=>[g.slug,g]));
 for(const [id,label,question,slug] of groups)if(!catalog.get(slug)?.faqs.some(f=>f.question===question))fail();
 const topics=groups.map(([id,label])=>({id,label}));
 const exact=(r,ks)=>r&&Object.getPrototypeOf(r)===Object.prototype&&Object.keys(r).length===ks.length&&ks.every(k=>Object.hasOwn(r,k));
 const safe=r=>r?.id==="nara-intent-filter-v49"&&r.answer===null&&r.productionApproved===false&&r.requiresIndependentReview===true&&r.requiresLiveSourceCheck===true&&r.neuralUsed===false&&r.automaticLearning===false&&r.automaticPromotion===false&&Array.isArray(r.actions)&&r.actions.length===0&&Array.isArray(r.original)&&Array.isArray(r.additional)&&["hold","clarify","documentary_review"].includes(r.intent);
 const result=(status,extra={})=>({id:"nara-clarification-v50",schema:1,status,clarification:null,context:null,review:null,...extra,answer:null,sources:[],actions:[],productionApproved:false,requiresIndependentReview:true,requiresLiveSourceCheck:true,neuralUsed:false,automaticLearning:false,automaticPromotion:false,subjectiveConsciousness:"not_demonstrated"});
 function evaluate(q){const r=filter(q);if(!safe(r))fail();return r;}
 // Caller retains the returned state only for the current session. It is not a credential.
 function start(request){
  if(!exact(request,["question","session","now"]))fail();const {question,session,now}=request;
  if(typeof question!=="string"||!question.trim()||question.length>280||typeof session!=="string"||!/^[A-Za-z0-9_-]{8,80}$/.test(session)||!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-300000)fail();
  const r=evaluate(question);
  if(r.intent==="hold")return result("held");
  if(r.intent==="documentary_review")return result("documentary_review_only",{review:r});
  return result("clarification_required",{clarification:{prompt:"¿Sobre qué función de Garciloga necesitas orientación?",options:topics.map(x=>({...x})),freeTextAllowed:false},context:{id:"nara-clarification-context-v50",schema:1,session,issuedAt:now,expiresAt:now+300000,stage:"awaiting_topic"}});
 }
 function continueDialogue(request){
  if(!exact(request,["context","session","now","topic"]))fail();const {context,session,now,topic}=request;
  if(!exact(context,["id","schema","session","issuedAt","expiresAt","stage"])||context.id!=="nara-clarification-context-v50"||context.schema!==1||context.stage!=="awaiting_topic"||context.session!==session||typeof session!=="string"||!/^[A-Za-z0-9_-]{8,80}$/.test(session)||!Number.isSafeInteger(now)||!Number.isSafeInteger(context.issuedAt)||context.issuedAt<0||context.issuedAt>Number.MAX_SAFE_INTEGER-300000||context.issuedAt>now||context.expiresAt!==context.issuedAt+300000)fail();
  if(now>=context.expiresAt)return result("expired");
  if(topic==="cancel")return result("cancelled");
  if(typeof topic!=="string"||!groups.some(x=>x[0]===topic))return result("invalid_topic");
  const [,label,question]=groups.find(x=>x[0]===topic);
  if(!assessInput(question).allowed||!publicOnly(question))return result("held_after_clarification");
  const r=evaluate(question);
  if(r.intent!=="documentary_review")return result("held_after_clarification");
  return result("topic_review_only",{selectedTopic:topic,clarification:{prompt:"Formula tu pregunta completa sobre "+label.toLowerCase()+". No incluyas datos personales ni credenciales.",options:[],freeTextAllowed:true},review:r});
 }
 return {start,continueDialogue};
}
