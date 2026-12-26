/**
 * Narrow, source-bound FAQ disambiguation for ambiguity observed in the
 * independently versioned usage challenge. This is NOT a content generator:
 * every response is an unchanged question+answer paragraph from a currently
 * indexed, safe, public Garciloga page. A matched intent without that paragraph
 * must abstain instead of falling through to an unrelated guide.
 */
import {normalizeText,siteUrl} from './site-brain.mjs';
import {publicSiteTextSafe} from './site-evidence-safety.mjs';

const rules=[
 {
  id:'personal-attendance-history-export',
  slug:'registrar-asistencia',
  faq:'¿Cómo exporto mi historial de asistencia a Excel o PDF?',
  matches:q=>/\b(?:historial|registro)\b/.test(q)&&/\basistencia\b/.test(q)&&
   /\b(?:exporto|exportar|descargo|descargar)\b/.test(q)&&/\b(?:excel|pdf)\b/.test(q),
  required:['historial mensual','exportar excel','exportar pdf']
 },
 {
  id:'prisma-own-point-of-no-return',
  slug:'simulador-prisma',
  faq:'¿Dónde veo el punto de no retorno de mi simulación en Prisma?',
  matches:q=>/\bpunto de no retorno\b/.test(q)&&
    /\b(?:prisma|simulacion|simulador)\b/.test(q)&&
    /\b(?:donde|veo|ver|encuentro|consultar)\b/.test(q)&&
    !/\b(?:equipo|lider|personas|colaboradores|compartida|compartidas)\b/.test(q),
  required:['debrief','punto de no retorno']
 },
 {
  id:'attendance-correction-fields',
  slug:'corregir-asistencia',
  faq:'¿Cómo corrijo una checada que olvidé?',
  matches:q=>/\b(?:datos|informacion|campos)\b/.test(q)&&
   /\b(?:correccion|corregir|correcciones)\b/.test(q)&&
   /\b(?:asistencia|checada|registro)\b/.test(q),
  required:['marca','jornada','fecha','hora','motivo']
 },
 {
  id:'attendance-correction-recipient',
  slug:'corregir-asistencia',
  faq:'¿Quién aprueba mi corrección de asistencia?',
  matches:q=>/\b(?:correccion|correcciones)\b/.test(q)&&
   /\b(?:asistencia|checada|registro)\b/.test(q)&&
   /\b(?:a quien llega|a quien se envia|quien revisa|quien aprueba|quien autoriza)\b/.test(q),
  required:['solicitud','supervisor']
 },
 {
  id:'nara-login-required',
  slug:'preguntarle-a-nara',
  faq:'¿Cómo le pregunto algo a Nara?',
  matches:q=>/\bnara\b/.test(q)&&
   /\b(?:preguntar|pregunta|consultar|consulta)\b/.test(q)&&
   /\b(?:iniciar sesion|iniciada la sesion|tener una cuenta)\b/.test(q),
  required:['necesitas iniciar sesion','escribe tu pregunta']
 }

 ,{
  id:'attendance-clock-out-confirmation',
  slug:'registrar-asistencia',
  faq:'¿Cómo registro mi salida?',
  matches:q=>/\b(?:confirmar|confirmo|confirmacion)\b/.test(q)&&
   /\bsalida\b/.test(q)&&/\b(?:registro|registrar|marcar)\b/.test(q),
  required:['registrar salida','confirmar salida']
 },
 {
  id:'period-timesheet-confirmation',
  slug:'firmar-horas-periodo',
  faq:'¿Cómo firmo mis horas del periodo?',
  matches:q=>/\b(?:confirmar|confirmo|confirmacion)\b/.test(q)&&
   /\bhoras\b/.test(q)&&/\bperiodo\b/.test(q)&&
   /\b(?:correctas|correctos|coinciden|apartado|seccion)\b/.test(q),
  required:['firma de periodo','firmar mis horas','correctas']
 },
 {
  id:'signed-document-receipt-open',
  slug:'comprobantes-de-firma',
  faq:'¿Dónde veo el comprobante de mi firma?',
  matches:q=>/\b(?:abrir|abro|veo|consultar|ver)\b/.test(q)&&
   /\bcomprobante\b/.test(q)&&
   /\b(?:documento|firma|firmado)\b/.test(q),
  required:['firmas y acuses','comprobante']
 },
 {
  id:'profile-save-name',
  slug:'editar-perfil',
  faq:'¿Cómo cambio mi nombre o el nombre de mi perfil?',
  matches:q=>/\b(?:boton|opcion|donde)\b/.test(q)&&
   /\b(?:guardar|guarda|cambio|cambiar)\b/.test(q)&&
   /\bnombre\b/.test(q)&&/\bperfil\b/.test(q),
  required:['guardar nombre','perfil actualizado']
 }

 ,{
  id:'time-off-request-steps',
  slug:'pedir-vacaciones',
  faq:'¿Cómo pido vacaciones?',
  matches:q=>/\b(?:pasos?|procedimiento)\b/.test(q)&&
   /\b(?:pedir|pido|solicitar|solicito|tomar)\b/.test(q)&&
   /\b(?:vacaciones|dias libres)\b/.test(q),
  required:['time off','solicitar dias','enviar solicitud','vacaciones']
 },
 {
  id:'time-off-blocked-request',
  slug:'pedir-vacaciones',
  faq:'¿Por qué no me deja enviar mi solicitud de vacaciones?',
  matches:q=>/\b(?:vacaciones|dias libres)\b/.test(q)&&
   /\b(?:envio|enviar|solicitud|solicitar)\b/.test(q)&&
   /\b(?:bloquearse|bloqueo|bloquea|bloqueado|no me deja|no puedo|rechazan|rechazada)\b/.test(q),
  required:['antiguedad minima','anticipacion requerida','periodo restringido','duracion no permitida']
 },
 {
  id:'overtime-approval-before-work',
  slug:'solicitar-horas-extra',
  faq:'¿Cómo pido horas extra?',
  matches:q=>/\b(?:horas extra|tiempo extra|overtime)\b/.test(q)&&
   /\b(?:antes|previamente)\b/.test(q)&&
   /\b(?:trabajar|trabajarlas|trabajarlos|hacerlas|realizarlas)\b/.test(q)&&
   /\b(?:solicitar|autorizacion|pedir|aprobar)\b/.test(q),
  required:['solicitar horas extra','enviar solicitud','autorizacion antes']
 },
 {
  id:'overtime-allowed-range',
  slug:'solicitar-horas-extra',
  faq:'¿Cuántas horas extra puedo solicitar?',
  matches:q=>/\b(?:horas extra|tiempo extra|overtime)\b/.test(q)&&
   /\b(?:rango|limite|limites|maximo|maxima|minimo|minima|cuantas|cuantos|cantidad|duracion)\b/.test(q)&&
   /\b(?:solicitud|solicitar|pedir|admite)\b/.test(q),
  required:['15 minutos','12 horas','por solicitud']
 },
 {
  id:'employee-upload-into-own-folder',
  slug:'mis-documentos',
  faq:'¿Cómo subo un documento?',
  matches:q=>/\b(?:agrego|agregar|subo|subir|cargo|cargar|adjunto|adjuntar)\b/.test(q)&&
   /\b(?:archivo|documento)\b/.test(q)&&
   /\b(?:mi carpeta|carpeta personal|mis documentos|mi expediente)\b/.test(q),
  required:['documentos','tu carpeta','subir un archivo']
 },
 {
  id:'employee-sign-received-document',
  slug:'firmar-documentos',
  faq:'¿Cómo firmo un documento que me mandó mi empresa?',
  matches:q=>/\b(?:pasos?|procedimiento|como)\b/.test(q)&&
   /\b(?:firmar|firma)\b/.test(q)&&
   /\b(?:documento|archivo)\b/.test(q)&&
   /\b(?:recibido|me mandaron|me enviaron|pendiente|para firmar)\b/.test(q),
  required:['firmas y acuses','firmar documento','acepta la declaracion','confirma']
 },
 {
  id:'signed-receipt-fields',
  slug:'comprobantes-de-firma',
  faq:'¿Qué muestra el comprobante de firma?',
  matches:q=>/\b(?:informacion|datos|campos|detalles)\b/.test(q)&&
   /\b(?:incluye|contiene|muestra|aparece|figura)\b/.test(q)&&
   /\bcomprobante\b/.test(q)&&
   /\b(?:acuse|firma|recibo)\b/.test(q),
  required:['nombre escrito','fecha y hora','quien lo solicito','huella sha 256']
 },
 {
  id:'offline-punch-synchronization',
  slug:'modo-sin-conexion',
  faq:'¿Puedo checar entrada sin internet?',
  matches:q=>/\b(?:marca|registro|entrada|salida|fichaje)\b/.test(q)&&
   /\b(?:sin internet|sin conexion|offline)\b/.test(q)&&
   /\b(?:reconectar|reconectarse|sincroniza|envia|manda|en linea)\b/.test(q),
  required:['sin conexion','guarda tu marca','en cuanto vuelvas a estar en linea']
 }

 ,{
  id:'employee-clock-in-entry-screen',
  slug:'registrar-asistencia',
  faq:'¿Cómo checo mi entrada?',
  matches:q=>/\b(?:desde que pantalla|donde|en que pantalla)\b/.test(q)&&
   /\b(?:entrada|checar|fichar)\b/.test(q)&&
   /\b(?:jornada|registrar|registro|trabajo)\b/.test(q),
  required:['asistencia','registrar entrada']
 },
 {
  id:'employee-shared-document-folders',
  slug:'mis-documentos',
  faq:'¿Dónde están mis documentos?',
  matches:q=>/\b(?:donde|en que lugar|como encuentro)\b/.test(q)&&
   /\b(?:carpetas?|documentos)\b/.test(q)&&
   /\b(?:compartieron|compartidas|compartidos|me compartieron)\b/.test(q),
  required:['seccion documentos','tu carpeta','carpetas']
 },
 {
  id:'employee-mobile-profile-location',
  slug:'editar-perfil',
  faq:'¿Dónde está mi perfil?',
  matches:q=>/\b(?:desde el telefono|en mi celular|movil|telefono)\b/.test(q)&&
   /\bperfil\b/.test(q)&&
   /\b(?:donde|abrir|accedo|encuentro)\b/.test(q),
  required:['pestana perfil','telefono']
 },
 {
  id:'forgot-password-account-recovery',
  slug:'recuperar-contrasena',
  faq:'¿Olvidé mi contraseña, qué hago?',
  matches:q=>/\b(?:recupero|recuperar|restablecer|recuperacion)\b/.test(q)&&
   /\b(?:olvide|olvidada|no recuerdo|perdi)\b/.test(q)&&
   /\b(?:contrasena|acceso)\b/.test(q),
  required:['inicio de sesion','olvide mi contrasena','enlace']
 },
 {
  id:'iphone-safari-home-screen-install',
  slug:'instalar-app-android',
  faq:'¿Cómo instalo la aplicación en mi iPhone?',
  matches:q=>/\b(?:iphone|ipad)\b/.test(q)&&
   /\bsafari\b/.test(q)&&
   /\b(?:agrego|agregar|inicio|instalo|instalar)\b/.test(q),
  required:['safari','compartir','agregar a inicio']
 },
 {
  id:'unsubscribe-is-not-account-closure',
  slug:'darse-de-baja-de-correos',
  faq:'¿Cancelar la suscripción cierra mi cuenta?',
  matches:q=>/\b(?:cancelar|cancelo|darme de baja)\b/.test(q)&&
   /\b(?:correos comerciales|suscripcion|novedades|promocionales)\b/.test(q)&&
   /\b(?:cerrar mi cuenta|cierra mi cuenta|eliminar mi cuenta)\b/.test(q),
  required:['no cancela tu cuenta','avisos operativos']
 }

 ,{
  id:'fixed-term-employment-contract',
  slug:'administrar-contratos-laborales',
  faq:'¿Cómo registro un contrato por tiempo determinado?',
  matches:q=>/\bcontrato\b/.test(q)&&/\b(?:tiempo|plazo) determinado\b/.test(q),
  required:['plazo determinado','fecha de finalizacion']
 }
 ,{
  id:'employee-find-own-contract',
  slug:'mis-documentos',
  faq:'¿Dónde está mi contrato?',
  matches:q=>/\bmi contrato\b/.test(q)&&
   /\b(?:donde|encuentro|veo|ver|consulto)\b/.test(q)&&
   !/\b(?:empleado|colaborador|integrante|cargo|registro|registrar)\b/.test(q),
  required:['documentos','mis contratos laborales']
 },
 {
  id:'employee-download-own-contract',
  slug:'mis-documentos',
  faq:'¿Cómo descargo un documento o mi contrato?',
  matches:q=>/\bmi contrato\b/.test(q)&&
   /\b(?:descargo|descargar|bajo|bajar)\b/.test(q)&&
   !/\b(?:empleado|colaborador|integrante)\b/.test(q),
  required:['descargar','contrato']
 }
 ,{
  id:'expired-password-reset-link',
  slug:'recuperar-contrasena',
  faq:'¿Por qué el enlace de recuperación no funciona?',
  matches:q=>/\b(?:enlace|link)\b/.test(q)&&
   /\b(?:recuperacion|restablecer|contrasena)\b/.test(q)&&
   /\b(?:expiro|expirado|caducado|caduco|no funciona)\b/.test(q),
  required:['puede haber expirado','iniciar sesion','solicita uno nuevo']
 },
 {
  id:'find-personal-profile',
  slug:'editar-perfil',
  faq:'¿Dónde está mi perfil?',
  matches:q=>/\b(?:donde|encuentro|accedo|abro)\b/.test(q)&&
   /\bperfil personal\b/.test(q),
  required:['mi perfil','pestana perfil','telefono']
 },
 {
  id:'who-approves-attendance-correction',
  slug:'corregir-asistencia',
  faq:'¿Quién aprueba mi corrección de asistencia?',
  matches:q=>/\bquien\b/.test(q)&&
   /\b(?:aprobar|aprueba|autorizar|autoriza)\b/.test(q)&&
   /\bcorreccion\b/.test(q)&&/\basistencia\b/.test(q),
  required:['solicitud','supervisor']
 },
 {
  id:'how-request-overtime-authorisation',
  slug:'solicitar-horas-extra',
  faq:'¿Cómo pido horas extra?',
  matches:q=>/\b(?:como|donde)\b/.test(q)&&
   /\b(?:solicito|solicitar|pido|pedir)\b/.test(q)&&
   /\bautorizacion\b/.test(q)&&
   /\b(?:trabajar tiempo extra|horas extra|tiempo extra)\b/.test(q),
  required:['solicitar horas extra','enviar solicitud','autorizacion antes']
 },
 {
  id:'who-approves-or-rejects-overtime',
  slug:'solicitar-horas-extra',
  faq:'¿Quién autoriza mis horas extra?',
  matches:q=>/\bquien\b/.test(q)&&
   /\b(?:aprueba|rechaza|autoriza)\b/.test(q)&&
   /\bsolicitud\b/.test(q)&&
   /\b(?:tiempo extra|horas extra)\b/.test(q),
  required:['inbox','responsable','autorizarse']
 },
 {
  id:'upgrade-free-organization-to-paid-plan',
  slug:'organizacion-gratuita',
  faq:'¿Cómo mejoro mi organización a un plan de pago?',
  matches:q=>/\b(?:como|donde)\b/.test(q)&&
   /\b(?:contrato|contratar|mejoro|mejorar)\b/.test(q)&&
   /\b(?:plan de pago|plan empresarial|organizacion a un plan)\b/.test(q)&&
   !/\b(?:seats|usuarios extra|ampliar puestos)\b/.test(q),
  required:['mejorar mi organizacion','conocer planes empresariales','confirme el pago']
 },
 {
  id:'time-off-policy-with-or-without-accrual-balance',
  slug:'politicas-time-off',
  faq:'¿Puedo configurar permisos con o sin saldo?',
  matches:q=>/\b(?:permiso|permisos)\b/.test(q)&&
   /\bsaldo\b/.test(q)&&
   /\b(?:configurar|configuro|configura|crear|creo)\b/.test(q)&&
   /\b(?:con|sin)\b/.test(q),
  required:['como se acumula el beneficio','sin saldo acumulable','guardar y agregar a politicas','no concede saldos']
 },
 {
  id:'create-shift-rotation',
  slug:'turnos-rotativos',
  faq:'¿Cómo creo una rotación de turnos?',
  matches:q=>/\bcomo\b/.test(q)&&/\b(?:creo|crear|configuro|configurar)\b/.test(q)&&/\brotacion de turnos\b/.test(q),
  required:['nueva rotacion','patrones','crear rotacion']
 },
 {
  id:'where-upload-personal-work-documents',
  slug:'mis-documentos',
  faq:'¿Cómo subo un documento?',
  matches:q=>/\b(?:donde|en donde)\b/.test(q)&&
   /\b(?:subo|subir|cargo|cargar|adjunto)\b/.test(q)&&
   /\bdocumentos\b/.test(q)&&
   /\b(?:personales|laborales)\b/.test(q),
  required:['documentos','tu carpeta','subir un archivo']
 }
];
/**
 * @returns {null | {ruleId:string,faq:null | {url:string,title:string,excerpt:string}}}
 */
export function findVerifiedFaqIntent(pages,question){
 if(typeof question!=='string'||question.length>280)return null;
 const normalized=normalizeText(question);
 const rule=rules.find(item=>item.matches(normalized));
 if(!rule)return null;
 const url='https://garciloga.com/guias/'+rule.slug;
 const page=Array.isArray(pages)?pages.find(item=>
  item&&item.url===url&&siteUrl(item.url)===url&&
  typeof item.title==='string'&&typeof item.text==='string'&&
  publicSiteTextSafe(item.title)&&publicSiteTextSafe(item.text)):null;
 if(!page)return {ruleId:rule.id,faq:null};
 const expected=normalizeText(rule.faq);
 const excerpt=page.text.split(/\n+/).map(s=>s.trim()).find(line=>{
  const text=normalizeText(line);
  return text.startsWith(expected+' ')&&rule.required.every(word=>text.includes(word));
 });
 return {ruleId:rule.id,faq:excerpt?{url,title:page.title,excerpt}:null};
}
