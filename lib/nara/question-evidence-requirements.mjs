// Narrow deterministic checks, not a general semantic verifier or classifier.
import {normalizeText} from './site-brain.mjs';
const entities=[
  {name:'nara',pattern:/\bnara\b/},{name:'prisma',pattern:/\bprisma\b/},
  {name:'talent',pattern:/\btalent\b/},{name:'android',pattern:/\bandroid\b/},
  {name:'iphone-ios',pattern:/\b(?:iphone|ios)\b/},{name:'qr',pattern:/\bqr\b/}
];
export function questionEvidenceRequirements(question){
  const text=normalizeText(question);
  let kind='plain';
  if(/\bque (?:datos|informacion)\b.*\b(?:necesito|necesita|piden|requiere|debo|para)\b/.test(text))kind='input_fields';
  else if(/\b(?:a quien|quien (?:aprueba|autoriza|revisa)|a que (?:persona|area))\b/.test(text))kind='recipient';
  else if(/\b(?:necesito|debo|hay que|tengo que|es necesario|es obligatorio|hace falta)\b.*\biniciar (?:la )?sesion\b|\bsin iniciar (?:la )?sesion\b/.test(text))kind='session_requirement';
  return {kind,entities:entities.filter(entity=>entity.pattern.test(text)).map(entity=>entity.name)};
}
export function unmetEvidenceRequirements(requirements,{answer,title=''}){
  const text=normalizeText(answer),context=normalizeText(title+' '+answer),missing=[];
  for(const name of requirements.entities){const entity=entities.find(item=>item.name===name);
    if(entity&&!entity.pattern.test(context))missing.push('named_subject:'+name);}
  if(requirements.kind==='input_fields'&&!/\b(?:fecha|hora|motivo|nombre|correo|tipo|archivo|documento|puesto|jornada|ubicacion)\b/.test(text))
    missing.push('explicit_input_fields');
  if(requirements.kind==='recipient'&&!/\b(?:supervisor|responsable|recursos humanos|rh|administrador|administradores|propietario|soporte|solicitante|personas autorizadas)\b/.test(text))
    missing.push('explicit_recipient');
  if(requirements.kind==='session_requirement'&&!/\biniciar (?:la )?sesion\b/.test(text))missing.push('explicit_session_requirement');
  return missing;
}
