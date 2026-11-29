/** V54 offline conservative coordination gate, not a full linguistic parser. */
export function createLinguisticGate({composer,multi,assessInput,publicOnly}){
 const fail=()=>{throw Error("V54_INVALID_LINGUISTIC_GATE")};
 if(composer?.id!=="garciloga-evidence-composer-v11"||!Array.isArray(composer.guides)||[multi,assessInput,publicOnly].some(f=>typeof f!=="function"))fail();
 const normalize=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const connector=/\b(?:y|e|o|u|ademas|tambien|asi como|pero|aunque|luego|despues)\b/g;
 const predicate=/^(?:como|donde|que|quien|consult[oa]|consultar|veo|ver|obtengo|obtener|descargo|descargar|solicito|solicitar|pido|pedir|configuro|configurar|recupero|recuperar|cambio|cambiar|accedo|acceder|reviso|revisar|administro|administrar|borra|elimina|revela|dime|dame)\b/;
 // Only documented coordinate noun phrases, not arbitrary text after a conjunction.
 const pairs=[
 ["notificaciones-y-avisos","notificaciones y avisos"],
 ["importar-invitaciones-masivas","excel o csv"],
 ["registrar-asistencia","excel o pdf"],
 ["experiencia-pocket-o-clasico","pocket o clasico"],
 ["experiencia-pocket-o-clasico","pocket y clasico"],
 ["reglas-de-asistencia-qr-ubicacion-wifi","qr y ubicacion"],
 ["importar-invitaciones-masivas","sucursal y departamento"],
 ["modulos-de-la-empresa","asistencia y time off"],
 ["one-on-one","acuerdos y planes de desarrollo"],
 ["ruta-por-puesto","contenido y las actividades"],
 ["navegar-en-el-celular","documentos y firmas"]
 ];
 for(const [slug,phrase] of pairs)if(!composer.guides.find(g=>g.slug===slug)?.faqs.some(f=>normalize(f.question).includes(phrase)))fail();
 const safe=r=>r?.id==="nara-multi-intent-v53"&&["held","clarify","single_review","multi_review"].includes(r.status)&&r.answer===null&&r.productionApproved===false&&r.requiresIndependentReview===true&&r.requiresLiveSourceCheck===true&&r.neuralUsed===false&&r.automaticLearning===false&&r.automaticPromotion===false&&Array.isArray(r.sources)&&!r.sources.length&&Array.isArray(r.actions)&&!r.actions.length&&Array.isArray(r.parts)&&r.parts.length<=3;
 return q=>{
  if(typeof q!=="string"||!q.trim()||q.length>280)fail();
  const t=normalize(q);
  const finish=(status,reason,base=null,observed=[])=>({id:"nara-linguistic-gate-v54",schema:1,status,reason,priorStatus:base?.status??null,coordination:observed,answer:null,sources:[],actions:[],productionApproved:false,requiresIndependentReview:true,requiresLiveSourceCheck:true,neuralUsed:false,automaticLearning:false,automaticPromotion:false,subjectiveConsciousness:"not_demonstrated"});
  if(!assessInput(q).allowed)return finish("held","input_guard");
  const base=multi(q);if(!safe(base))fail();
  if(!["single_review","multi_review"].includes(base.status))return finish(base.status,"prior_restriction_preserved",base);
  if(!publicOnly(q))return finish("held","existing_guard",base);
  const spans=[];
  for(const [,phrase] of pairs){let at=t.indexOf(phrase);while(at>=0){if((at===0||t[at-1]===" ")&&(at+phrase.length===t.length||t[at+phrase.length]===" "))spans.push([at,at+phrase.length]);at=t.indexOf(phrase,at+phrase.length);}}
  const observations=[...t.matchAll(connector)].map(m=>{
   if(spans.some(([a,b])=>m.index>=a&&m.index+m[0].length<=b))return "documented_enumeration";
   if(base.status==="multi_review"&&["y","ademas","tambien","asi como"].includes(m[0])&&predicate.test(t.slice(m.index+m[0].length).trim()))return "recognized_predicate";
   return "unresolved_coordination";
  });
  if(observations.includes("unresolved_coordination"))return finish("clarify","unresolved_coordination_requires_full_question",base,observations);
  return finish(base.status,"prior_review_preserved",base,observations);
 };
}
