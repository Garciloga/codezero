// Nara 0.1/0.2: local, one-time, account-bound support handoff.
// This content is untrusted client input. The server still validates every ticket.
import {isSupportModule} from './support-modules.mjs';
import {inspectNaraSensitiveDetails} from './nara-privacy-check.mjs';
export const NARA_TICKET_DRAFT_KEY='garciloga:nara-ticket-draft';
export const NARA_TICKET_DRAFT_TTL_MS=20*60*1000;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CATEGORIES=new Set(['cuenta','aprendizaje','facturacion','tutor_ia','certificado','privacidad','tecnico','otro']);
const clean=value=>typeof value==='string'?value.trim().replace(/\s+/g,' '):'';

export function createNaraTicketDraft(userId,question,now=Date.now(),context) {
  if(typeof userId!=='string'||!UUID.test(userId)||typeof question!=='string'||!Number.isSafeInteger(now)||now<0)return null;
  const original=clean(question);
  if(!original||original.length>280||inspectNaraSensitiveDetails([original]).length>0)return null;
  if(context===undefined)return JSON.stringify({version:1,userId,question:original,createdAt:now});
  if(!context||typeof context!=='object'||Array.isArray(context)||
      !Array.isArray(context.details)||context.details.length>3||
      context.details.some(value=>typeof value!=='string'||!clean(value)||clean(value).length>280))return null;
  const category=context.category??null, affectedModule=context.affectedModule??null;
  if(category!==null&&!CATEGORIES.has(category))return null;
  if(affectedModule!==null&&!isSupportModule(affectedModule))return null;
  if(inspectNaraSensitiveDetails([original,...context.details]).length>0)return null;
  return JSON.stringify({version:2,userId,question:original,createdAt:now,
    details:context.details.map(clean),category,affectedModule});
}

export function parseNaraTicketDraft(raw,expectedUserId,now=Date.now()) {
  if(typeof raw!=='string'||raw.length>2200||typeof expectedUserId!=='string'||!UUID.test(expectedUserId)||!Number.isSafeInteger(now))return null;
  let record;
  try{record=JSON.parse(raw)}catch{return null}
  if(!record||typeof record!=='object'||Array.isArray(record)||
      (record.version!==1&&record.version!==2)||record.userId!==expectedUserId||
      typeof record.question!=='string'||!Number.isSafeInteger(record.createdAt)||
      record.createdAt>now||now-record.createdAt>NARA_TICKET_DRAFT_TTL_MS)return null;
  const question=clean(record.question);
  if(!question||question.length>280||inspectNaraSensitiveDetails([question]).length>0)return null;
  if(record.version===1)return Object.freeze({
    subject:('Consulta: '+question).slice(0,180),
    description:'Solicito ayuda con esta consulta:\n\n'+question+
      '\n\nLa revisé con Nara 0.1 y necesito atención del equipo de soporte.'
  });
  if(!Array.isArray(record.details)||record.details.length>3||
      record.details.some(value=>typeof value!=='string'||!clean(value)||clean(value).length>280)||
      !(record.category===null||CATEGORIES.has(record.category))||
      !(record.affectedModule===null||isSupportModule(record.affectedModule)))return null;
  if(inspectNaraSensitiveDetails([question,...record.details]).length>0)return null;
  const extras=record.details.map((value,index)=>'Detalle '+(index+1)+': '+clean(value));
  const description=['Solicito ayuda con esta consulta:',question,...extras,
    'Conversación guiada con Nara 0.2. Solicito revisión del equipo de soporte.'].join('\n\n');
  return Object.freeze({subject:('Consulta: '+question).slice(0,180),description,
    category:record.category,affectedModule:record.affectedModule});
}
