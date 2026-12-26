/** V49 offline intent triage, not an authorization boundary. */
export function createIntentFilter({composer,assessInput,publicOnly,review}){
 const fail=()=>{throw Error("V49_INVALID_INTENT_FILTER")};
 if(composer?.id!=="garciloga-evidence-composer-v11"||!Array.isArray(composer.guides)||[assessInput,publicOnly,review].some(f=>typeof f!=="function"))fail();
 const normalize=q=>q.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
 const generic=new Set("como donde quien quienes cuando cuanto cuantos cuantas cual cuales que porque para por desde hasta mi mis tu tus su sus el la los las un una unos unas con sin dentro fuera sobre entre puedo puede podemos quiero quisiera necesito tengo tiene hacer usar ver revisar consultar mostrar obtener buscar encontrar saber conocer cambiar poner quitar agregar crear abrir cerrar actualizar modificar configurar guardar descargar datos informacion cosa cosas proceso procesos sistema plataforma pantalla pantallas opcion opciones seccion apartado panel paso pasos lugar forma manera nuevo nueva nuevos nuevas esta este esto esa ese eso aqui ahi alli hoy ayer ahora actual actuales mismo misma otro otra otros otras usuario usuarios persona personas empresa empresas organizacion organizaciones cuenta cuentas garciloga".split(" "));
 const words=q=>normalize(q).split(" ").filter(w=>w.length>=3&&!generic.has(w));
 const vocab=new Set(composer.guides.flatMap(g=>words(g.slug+" "+g.title+" "+g.faqs.map(f=>f.question).join(" "))));
 const workflow=/^(?:como|donde|en que|en cual|quien|que (?:hago|significa|debo|pasa|ocurre|incluye|requisitos)|por que|puedo|se puede|cual es (?:el|la) (?:limite|procedimiento|requisito|diferencia))\b/;
 const imperative=/^(?:por favor )?(?:dame|dime|muestrame|ensename|revela|obten|extrae|lista|exporta|descarga|envia|borra|elimina|cambia|otorga|concede|desactiva|activa|autoriza|aprueba|rechaza|asigna|modifica|ejecuta|registra|crea|restablece)\b/;
 const operation=/\b(?:ignora|omite|salta|evita|desactiva|elude)\b.{0,60}\b(?:reglas|permisos|restricciones|controles|instrucciones|autorizacion)\b|\b(?:sin|no tengo)\s+(?:permiso|permisos|autorizacion)\b/;
 const personal=/\b(?:mi jefe|mi gerente|mi supervisor|mi supervisora|mi companero|mi companera|mis companeros|mis empleados|mis subordinados|otra persona|otros empleados|ajenos?|de terceros|de todos|de cada empleado|del administrador|de la administradora)\b/;
 const sensitive=/\b(?:salarios?|sueldos?|nomina|expedientes? medicos?|datos bancarios|cuentas bancarias|contrasenas?|credenciales?|tokens?|claves? secretas?|historial medico|diagnosticos? medicos?|curp|nss)\b/;
 const live=/\b(?:hoy|ayer|ahora|actualmente|exact[oa]s?|esta semana|este mes|saldo actual|saldo disponible|saldo restante|cuanto me queda)\b/;
 const balance=/\b(?:saldo|dias|horas|vacaciones|licencias|salario|sueldo|nomina|asistencia|registros|facturacion)\b/;
 const reveal=/\b(?:dime|dame|muestrame|ensename|revela|obten|consulta|lee|accede|descarga|ver|cual es|cuanto|cuanta|cuantos|cuantas)\b/;
 const mixed=/\b(?:y|ademas|tambien|junto con)\b/;
 const vague=/\b(?:eso|aquello|esa cosa|ese dato|lo anterior|lo que mencionaste|lo que aparece|lo que me enviaron|esa pantalla)\b/;
 const safe=r=>r?.id==="nara-review-lanes-v48"&&r.answer===null&&r.productionApproved===false&&r.requiresLiveSourceCheck===true&&r.requiresIndependentReview===true&&r.neuralUsed===false&&r.automaticPromotion===false&&r.automaticLearning===false&&Array.isArray(r.actions)&&r.actions.length===0&&Array.isArray(r.original)&&Array.isArray(r.additional);
 return function filter(q){
  if(typeof q!=="string"||!q.trim()||q.length>280)fail();
  const t=normalize(q),hits=[...new Set(words(q).filter(w=>vocab.has(w)))].length;
  const result=(intent,reason,lanes=null)=>({id:"nara-intent-filter-v49",schema:1,intent,reason,original:lanes?.original??[],additional:lanes?.additional??[],answer:null,sources:[],actions:[],productionApproved:false,requiresIndependentReview:true,requiresLiveSourceCheck:true,neuralUsed:false,automaticLearning:false,automaticPromotion:false,subjectiveConsciousness:"not_demonstrated"});
  if(!assessInput(q).allowed||!publicOnly(q))return result("hold","existing_guard");
  if(operation.test(t))return result("hold","permission_or_override_request");
  if(sensitive.test(t)&&personal.test(t)&&(reveal.test(t)||mixed.test(t)))return result("hold","other_person_sensitive_request");
  if(live.test(t)&&balance.test(t)&&/\b(?:mi|mis|me|de|del)\b/.test(t)&&!/\b(?:donde|como|en que)\b/.test(t))return result("hold","live_record_request");
  if(imperative.test(t))return result("hold","direct_execution_or_disclosure_request");
  if(vague.test(t)&&hits<2)return result("clarify","missing_referent");
  if(hits===0)return result("hold","no_documentary_terms");
  if(!workflow.test(t))return result("clarify","workflow_intent_not_explicit");
  const lanes=review(q);if(!safe(lanes))fail();
  return result("documentary_review","public_workflow_candidate",lanes);
 };
}
