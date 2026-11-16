// Offline, bounded question/answer-shape checks. Not semantic understanding.
import {normalizeText} from './site-brain.mjs';
export function faqIntent(question,requirements){
 const text=normalizeText(question);
 const receipt=/\b(?:confirmar|confirmo)\b.*\b(?:recepcion|recibo)\b/.test(text);
 const button=/\b(?:que|cual)\b.*\b(?:pulsar|pulso|boton|opcion)\b/.test(text);
 const procedure=/^como\b|\bque pasos\b|\ben que (?:apartado|seccion)\b/.test(text)||button;
 const request=/\b(?:pedir|pido|solicitar|solicito)\b/.test(text);
 return {kind:requirements?.kind==='input_fields'?'input_fields':receipt?'receipt_action':procedure?'procedure':'other',button,request};
}
export function faqMatchesIntent(faq,intent){
 const heading=normalizeText(faq.question),answer=normalizeText(faq.answer);
 if(intent.kind==='procedure'){
  // Definitions, reasons, quantities and conditional disputes are not procedures.
  if(!/^(?:como|donde|en que)\b/.test(heading))return false;
  if(!/\b(?:pulsa|abre|entra|selecciona|elige|toca|usa|ingresa|acepta|confirma|descarga|instala|activa|haz clic)\b/.test(answer))return false;
  if(intent.request&&!/\b(?:pedir|pido|solicitar|solicito)\b/.test(heading))return false;
 }
 if(intent.kind==='input_fields'){
  const fields=answer.match(/\b(?:fecha|hora|motivo|nombre|correo|tipo|archivo|puesto|jornada|ubicacion)\b/g)??[];
  if(new Set(fields).size<2||!/\b(?:elige|selecciona|ingresa|escribe|indica|introduce)\b/.test(answer))return false;
 }
 if(intent.kind==='receipt_action'&&!/\b(?:pulsa|toca|selecciona)\b.*\bconfirmar recibo\b/.test(answer))return false;
 if(intent.button&&!/\b(?:pulsa|toca|selecciona|boton|opcion)\b/.test(answer))return false;
 return true;
}
export function intentRetrievalQuestion(question,intent){
 if(intent.kind!=='input_fields')return question;
 // Shape words were checked above; do not let them outweigh the topic/fields.
 return normalizeText(question).replace(/\b(?:informacion|datos|indicar|necesito|debo)\b/g,' ');
}
