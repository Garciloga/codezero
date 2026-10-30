// Only verified, exact-matched local workflow answers can show a navigation action.
// Never derive href from FAQ text, database content, keywords or user input.
import {getNaraVerifiedSupportTopics} from './nara-verified-support-topics.mjs';

const ACTIONS=Object.freeze({
  '¿Cómo puedo abrir un ticket de soporte?':Object.freeze({
    href:'/help/tickets',label:'Abrir formulario sin copiar la conversación'
  }),
  '¿Dónde consulto el estado de mis tickets?':Object.freeze({
    href:'/help/tickets',label:'Ver mis tickets'
  }),
  '¿Cómo respondo al equipo de soporte en un ticket?':Object.freeze({
    href:'/help/tickets',label:'Continuar en mis tickets'
  }),
  '¿Cómo recupero un ticket antiguo por su número?':Object.freeze({
    href:'/help/tickets',label:'Consultar todos mis casos'
  })
});

export function getNaraVerifiedArticleAction(faq){
  if(!faq||typeof faq!=='object'||typeof faq.question!=='string'||
    !Object.hasOwn(ACTIONS,faq.question))return null;
  const reviewed=getNaraVerifiedSupportTopics().find(topic=>topic.question===faq.question);
  if(!reviewed||faq.category!==reviewed.category||faq.answer!==reviewed.answer)return null;
  return ACTIONS[faq.question];
}
