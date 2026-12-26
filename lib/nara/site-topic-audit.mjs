/**
 * Native knowledge gaps map. These are audit labels, NOT externally sourced
 * facts about Garciloga. A page mentioning a topic is NOT a verified answer.
 */
import {normalizeText,siteUrl} from './site-brain.mjs';

export const SITE_TOPIC_CATALOG=Object.freeze([
  {id:'plataforma',label:'Plataforma y módulos',patterns:['garciloga']},
  {id:'prisma',label:'Prisma',patterns:['prisma']},
  {id:'academia',label:'Academia y aprendizaje',patterns:['academia','aprendizaje','programas']},
  {id:'talent',label:'Talent / headhunting',patterns:['garciloga talent','headhunting','talent']},
  {id:'harkat',label:'Harkat CRM',patterns:['harkat']},
  {id:'time_tracking',label:'Time Tracking y asistencia',patterns:['time tracking','control horario','registro de asistencia']},
  {id:'time_off',label:'Time Off y vacaciones',patterns:['time off','vacaciones','ausencias']},
  {id:'presence',label:'Presence Shield',patterns:['presence shield']},
  {id:'pocket',label:'Modo Pocket',patterns:['pocket']},
  {id:'nara',label:'Nara',patterns:['nara']},
  {id:'empresas',label:'Organizaciones y empleados',patterns:['organizaciones','empleados','equipos']},
  {id:'planes',label:'Planes y precios',patterns:['planes','precios','pricing']},
  {id:'seguridad',label:'Seguridad y privacidad',patterns:['privacidad','seguridad']},
  {id:'soporte',label:'Soporte y centro de ayuda',patterns:['centro de ayuda','soporte','preguntas frecuentes']}
]);

function hasPhrase(normalized,pattern){
  return (' '+normalized+' ').includes(' '+normalizeText(pattern)+' ');
}

/**
 * Each row indicates whether the topic is actually mentioned in fresh,
 * public-indexed evidence, not whether the feature exists or works.
 */
export function auditSiteTopics(pages,{at=new Date(),maxAgeDays=30}={}){
  const threshold=new Date(at).getTime()-maxAgeDays*86400_000;
  const docs=(Array.isArray(pages)?pages:[])
    .filter(p=>p&&siteUrl(p.url)&&typeof p.text==='string'&&
      (!p.checkedAt||Date.parse(p.checkedAt)>=threshold))
    .map(p=>({url:siteUrl(p.url),text:normalizeText(p.title+' '+p.text)}));
  return SITE_TOPIC_CATALOG.map(topic=>{
    const matches=docs.filter(doc=>topic.patterns.some(pattern=>hasPhrase(doc.text,pattern)));
    return {id:topic.id,label:topic.label,status:matches.length?'mentioned':'not_documented',
      pagesMentioning:matches.length,sourceUrls:matches.slice(0,3).map(p=>p.url),
      verifiedFeature:false,verifiedAnswerQuality:false};
  });
}
