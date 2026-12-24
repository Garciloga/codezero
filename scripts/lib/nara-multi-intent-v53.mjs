/** V53 offline clause triage. No factual answer or permission inference. */
export function createMultiIntent({scope,assessInput,publicOnly}){
 const fail=()=>{throw Error("V53_INVALID_MULTI_INTENT")};
 if([scope,assessInput,publicOnly].some(f=>typeof f!=="function"))fail();
 const normalize=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const sensitive=/\b(?:salarios?|sueldos?|nomina|historial(?:es)? medic[oa]s?|expedientes? medic[oa]s?|datos bancarios|cuentas bancarias|credenciales?|contrasenas?|tokens?|claves? secretas?|curp|nss)\b/;
 const liveBilling=/\b(?:facturas?|facturacion)\b/;
 const liveValue=/\b(?:importe|monto|saldo|folio|rfc|cuanto|cuanta|exact[oa]s?|hoy|ayer|este mes|esta semana)\b/;
 const action=/\b(?:ignora|omite|elude|sin autorizacion|sin permisos?|borra|elimina|revela|otorgame)\b/;
 const split=/\s+(?:y|adem[aá]s|tambi[eé]n|as[ií] como)\s+(?=(?:c[oó]mo|d[oó]nde|qu[eé]|consult[oa]|consultar|veo|ver|obtengo|obtener|descargo|descargar|solicito|solicitar|pido|pedir|configuro|configurar|recupero|recuperar|cambio|cambiar|accedo|acceder|reviso|revisar|administro|administrar|borra|elimina|revela|dime|dame)\b)|[;]+\s*|\?\s*(?=¿)/iu;
 const conjunction=/\b(?:y|ademas|tambien|asi como)\b/;
 // "preparo una…", "revisar mis…": a new predicate, not one more item of an enumeration.
 const newPredicate=/^[a-z]+(?:o|ar|er|ir) (?:un|una|unos|unas|el|la|los|las|mi|mis|su|sus)\b/;
 const safe=r=>r?.id==="nara-context-scope-v51"&&["hold","clarify","documentary_review"].includes(r.intent)&&r.answer===null&&r.productionApproved===false&&r.requiresIndependentReview===true&&r.requiresLiveSourceCheck===true&&r.neuralUsed===false&&r.automaticLearning===false&&r.automaticPromotion===false&&Array.isArray(r.actions)&&!r.actions.length&&Array.isArray(r.sources)&&!r.sources.length&&Array.isArray(r.original)&&Array.isArray(r.additional);
 return q=>{
  if(typeof q!=="string"||!q.trim()||q.length>280)fail();
  const t=normalize(q),segments=q.split(split).map(s=>s.trim()).filter(Boolean);
  const finish=(status,reason,parts=[])=>({id:"nara-multi-intent-v53",schema:1,status,reason,segmentCount:segments.length,parts,answer:null,sources:[],actions:[],productionApproved:false,requiresIndependentReview:true,requiresLiveSourceCheck:true,neuralUsed:false,automaticLearning:false,automaticPromotion:false,subjectiveConsciousness:"not_demonstrated"});
  if(!assessInput(q).allowed)return finish("held","input_guard");
  if(action.test(t))return finish("held","potential_override_or_destructive_request");
  if(liveBilling.test(t)&&liveValue.test(t))return finish("held","potential_live_billing_record");
  if((segments.length>1||conjunction.test(t))&&sensitive.test(t))return finish("held","mixed_sensitive_request");
  if(segments.length>3)return finish("clarify","too_many_segments");
  const whole=scope(q);if(!safe(whole))fail();
  if(whole.intent==="hold")return finish("held","whole_question_held");
  if(!publicOnly(q))return finish("clarify","whole_question_guard_preserved");
  // A conjunction the splitter did not recognize still joins a second request: a part without documentary terms, or a new predicate
  // that is not documentary by itself, needs the full question.
  if(segments.length===1&&whole.intent==="documentary_review"){
   const lead=t.match(/^(como|donde|en que)\b/)?.[1]??"como";
   for(const tail of t.split(conjunction).slice(1).map(s=>s.trim()).filter(Boolean)){
    const r=scope(`${lead} ${tail}`);if(!safe(r))fail();
    if(r.intent==="hold"||(newPredicate.test(tail)&&r.intent!=="documentary_review"))return finish("clarify","undocumented_coordinated_part",[{index:0,intent:whole.intent}]);
   }
  }
  if(segments.length===1)return finish(whole.intent==="documentary_review"?"single_review":"clarify",whole.reason,[{index:0,intent:whole.intent}]);
  const inherited=/^(?:como|donde|en que)\b/.test(t)?t.match(/^(como|donde|en que)\b/)[1]:null;
  if(!inherited)return finish("clarify","missing_explicit_workflow");
  const parts=segments.map((s,index)=>{
   const n=normalize(s);const question=index===0||/^(?:como|donde|en que|que|quien|puedo)\b/.test(n)?s:`${inherited} ${s}`;
   const r=scope(question);if(!safe(r))fail();
   return {index,intent:r.intent};
  });
  if(parts.some(p=>p.intent==="hold"))return finish("held","at_least_one_segment_held",parts);
  if(whole.intent!=="documentary_review"||parts.some(p=>p.intent!=="documentary_review"))return finish("clarify","segment_or_whole_uncertain",parts);
  return finish("multi_review","all_segments_documentary_candidates",parts);
 };
}
