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
  required:['necesitas iniciar sesion','preguntar']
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
