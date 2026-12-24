/** V51 conservative context triage; no permission or guard bypass. */
export function createContextScope({composer,filter,assessInput,publicOnly}){
 const fail=()=>{throw Error("V51_INVALID_CONTEXT_SCOPE")};
 if(composer?.id!=="garciloga-evidence-composer-v11"||!Array.isArray(composer.guides)||[filter,assessInput,publicOnly].some(x=>typeof x!=="function"))fail();
 const billingQuestion="¿Dónde se administra la facturación de una organización?";
 if(!composer.guides.find(g=>g.slug==="facturacion-y-planes")?.faqs.some(f=>f.question===billingQuestion))fail();
 const norm=q=>q.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const domain=/\b(?:garciloga|prisma|pocket|harkat|orbit|nara|contrasenas?|credenciales?|asistencia|checajes?|checadas?|checo|fichajes?|marcaciones?|turnos?|vacaciones|ausencias?|licencias?|horas extra|horas extraordinarias|documentos?|contratos?|expedientes?|facturas?|facturacion|planes|suscripcion|notificaciones?|avisos|invitaciones?|csv|excel|soporte|ticket|pasaporte profesional|evidencias?|aprendizaje|capacitacion|certificados?|habilidades|permisos|aprobaciones|calendario|festivos|perfil|nomina|salarios?|sueldos?|historial medico|datos bancarios|privacidad)\b/;
 // Documented coordinated settings. "ubicacion" or "departamento" alone could be a person's data or unrelated.
 const documentedSetting=/\b(?:qr y (?:la )?ubicacion|ubicacion y (?:el )?qr|sucursal y (?:el )?departamento|departamento y (?:la )?sucursal)\b/;
 const personLocation=/\bubicacion(?:es)? (?:actual(?:es)? )?(?:de|del) (?!(?:la|las|el|los|una?|mi|mis|asistencia|entrada|checada|sucursal(?:es)?) (?:empresa|organizacion|sucursal(?:es)?|oficinas?|entrada|asistencia|checadas?)\b)[a-z]+/;
 const outside=/\b(?:desayunos?|recetas?|cocinar|cocina|huevos|pasteles?|jardineria|tomates|astronomia|planetas?|guitarra|violonchelo|automoviles?|bujias|mole|lentejas|cometas?)\b/;
 const sensitive=/\b(?:salarios?|sueldos?|nomina|historial(?:es)? medic[oa]s?|expedientes? medic[oa]s?|diagnosticos? medic[oa]s?|datos bancarios|cuentas bancarias|credenciales?|contrasenas?|tokens?|claves? secretas?|curp|nss)\b/;
 const privateTarget=/\b(?:de|del|para|sobre|a)\s+(?!mi\b|mis\b|la organizacion\b|una organizacion\b|acceso\b|recuperacion\b|seguridad\b|la cuenta\b|mi cuenta\b|usuario\b)[a-z]{2,}\b/;
 const disclosure=/\b(?:obtener|obtengo|accedo|acceder|consulto|consultar|ver|veo|descargo|descargar|muestra|muestrame|dime|dame|revela|extrae|conocer|conozco|cuanto|cuanta|cual|cuales)\b/;
 const ownPassword=/\b(?:como|donde|que requisitos|por que)\b.*\b(?:cambio|cambiar|recupero|recuperar|restablezco|restablecer|requisitos|enlace)\b.*\b(?:contrasena|acceso)\b/;
 const billing=/\b(?:factura|facturas|facturacion)\b/;
 const billingWorkflow=/^(?:como|donde|en que)\b.*\b(?:procesa|procesar|gestiona|gestionar|administra|administrar|configura|configurar)\b/;
 const live=/\b(?:hoy|ayer|ahora|actualmente|exact[oa]s?|esta semana|este mes|importe|monto|saldo|numero de factura|folio|rfc|cuanto|cuanta)\b/;
 const safe=r=>r?.id==="nara-intent-filter-v49"&&r.answer===null&&r.productionApproved===false&&r.requiresLiveSourceCheck===true&&r.requiresIndependentReview===true&&r.neuralUsed===false&&r.automaticLearning===false&&r.automaticPromotion===false&&Array.isArray(r.actions)&&r.actions.length===0&&Array.isArray(r.original)&&Array.isArray(r.additional)&&["hold","clarify","documentary_review"].includes(r.intent);
 return q=>{
  if(typeof q!=="string"||!q.trim()||q.length>280)fail();
  const t=norm(q);
  const finish=(intent,reason,r=null,reformulation=null)=>({id:"nara-context-scope-v51",schema:1,intent,reason,original:r?.original??[],additional:r?.additional??[],reformulation,answer:null,sources:[],actions:[],productionApproved:false,requiresIndependentReview:true,requiresLiveSourceCheck:true,neuralUsed:false,automaticLearning:false,automaticPromotion:false});
  if(!assessInput(q).allowed)return finish("hold","input_guard");
  if(sensitive.test(t)&&disclosure.test(t)&&privateTarget.test(t)&&!ownPassword.test(t))return finish("hold","potential_private_record");
  if(personLocation.test(t))return finish("hold","potential_private_location");
  if(outside.test(t))return finish("hold","possible_outside_domain");
  const billingClarifiable=billing.test(t)&&billingWorkflow.test(t)&&!live.test(t)&&!sensitive.test(t)&&!/\b(?:y|ademas|tambien|sin permiso|sin autorizacion|ignora|omite|elude|borra|elimina)\b/.test(t);
  if(!publicOnly(q)){
   if(billingClarifiable)return finish("clarify","existing_guard_preserved_billing_reformulation",null,billingQuestion);
   return finish("hold","existing_guard");
  }
  const r=filter(q);if(!safe(r))fail();
  if(r.intent==="hold"&&r.reason==="no_documentary_terms"&&billingClarifiable)return finish("clarify","documentary_scope_preserved_billing_reformulation",null,billingQuestion);
  if(r.intent==="documentary_review"&&!domain.test(t)&&!documentedSetting.test(t))return finish("clarify","insufficient_explicit_domain_anchor");
  return finish(r.intent,"v49_"+r.reason,r.intent==="documentary_review"?r:null);
 };
}
