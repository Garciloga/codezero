// Offline retrieval constraints from explicit wording, never from a user's identity.
import {normalizeText} from './site-brain.mjs';
export function actionAudience(text){
 const value=normalizeText(text);
 const self=/\b(?:mi|mis|tu|tus) (?:carpeta|carpetas|documento|documentos|horas|perfil|solicitud|vacaciones)\b/.test(value);
 const others=/\b(?:mi equipo|del equipo|un colaborador|una persona|sus colaboradores|al colaborador)\b/.test(value);
 let action=null;
 if(/\b(?:pedir|pido|solicitar|solicito)\b.*\b(?:firme|firmar|firma|acuse)\b/.test(value))action='request_signature';
 else if(/\b(?:subir|subo|sube|subes|agregar|agrego)\b/.test(value))action='upload';
 else if(/\b(?:firmar|firmo)\b/.test(value))action='sign';
 else if(/\b(?:abrir|abre|abro|ver|veo|consultar|consulto)\b/.test(value))action='open';
 return {audience:self===others?null:self?'self':'others',action};
}
export function actionAudienceCompatible(question,faq){
 const q=actionAudience(question),heading=actionAudience(faq.question);
 const context=actionAudience(faq.question+' '+faq.answer);
 if(q.audience&&context.audience&&q.audience!==context.audience)return false;
 // A heading cannot borrow an action from an unrelated sentence in the body.
 if(['upload','sign','request_signature'].includes(q.action)&&q.action!==heading.action)return false;
 return true;
}
export function actionAudienceText(text){
 return normalizeText(text).replace(/\bconstancias?\b/g,'comprobante')
  .replace(/\bpeticion\b/g,'solicitud').replace(/\b(?:rechaza|rechazar|rechazada)\b/g,'bloquea')
  .replace(/\bno me deja\b/g,'bloquea');
}
