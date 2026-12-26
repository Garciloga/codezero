// Nara 0.2: transparent, deterministic multi-turn service guidance.
// No persistence, model provider, private records, or autonomous ticket actions.
import {normalizeNaraText, rankNaraFaqs} from './nara-guidance.mjs';
import {isSupportModule} from './support-modules.mjs';

export const NARA_MAX_TURNS = 4;
export function isNaraTicketStatusQuestion(value) {
  if(typeof value!=='string'||value.length>280)return false;
  const text=normalizeNaraText(value).replace(/[^a-z0-9]+/g,' ').trim();
  const topic=/(?:^| )(?:tickets?|casos?|solicitudes? de soporte)(?: |$)/.test(text);
  const action=/(?:^| )(?:estado|estatus|seguimiento|avance|respuestas?|pendientes?|revisar|consultar)(?: |$)/.test(text)
    || /como va/.test(text);
  return topic && action;
}

const diagnosticHints=Object.freeze({
  account:'¿El problema ocurre al iniciar sesión, aceptar una invitación o recuperar tu acceso? No compartas contraseñas ni códigos.',
  billing:'¿Se trata de un cobro, factura, cambio de plan o descuento? No compartas datos bancarios.',
  android:'¿La aplicación no abre, se cierra o muestra un error? Puedes indicar tu versión de Android.',
  web:'¿Qué página estabas utilizando y qué mensaje apareció? Evita incluir datos personales.',
  teams:'¿Ocurre al invitar integrantes o administrar un equipo? No compartas datos privados de colaboradores.',
  certificates:'¿El problema es emitir, visualizar o descargar un certificado?',
  exams:'¿Ocurrió al abrir una evaluación, enviar respuestas o consultar resultados?',
  learning:'¿Ocurrió durante una lección o al registrar tu avance?',
  other:'¿Ocurrió dentro de Prisma o en otra parte de Garciloga?'
});
export function naraDiagnosticPrompt(routing, stage) {
  if(stage===1) {
    const supplement = routing && Object.hasOwn(diagnosticHints,routing.affectedModule)
      ? ' '+diagnosticHints[routing.affectedModule] : '';
    return 'Para ayudarte mejor, ¿qué estabas intentando hacer exactamente?'+supplement;
  }
  if(stage===2) {
    const detail=routing?.affectedModule==='billing'
      ? ' No incluyas números de tarjeta ni información de pago.'
      :routing?.affectedModule==='account'
        ? ' No incluyas contraseñas ni códigos de verificación.'
        :' Puedes describir el mensaje de error, sin información confidencial.';
    return '¿Qué ocurrió cuando lo intentaste?'+detail;
  }
  return '';
}

const signals = Object.freeze([
  {category:'cuenta',module:'account',label:'Cuenta y acceso',terms:['contrasena','iniciar sesion','inicio de sesion','login','ingresar a mi cuenta','recuperar acceso','verificacion','invitacion','registrarme']},
  {category:'facturacion',module:'billing',label:'Facturación',terms:['factura','facturacion','cobro','cargo','tarjeta','suscripcion','mi plan','precio','pagar','pago']},
  {category:'tecnico',module:'android',label:'Android',terms:['android','apk','celular','telefono','app movil','aplicacion movil']},
  {category:'certificado',module:'certificates',label:'Certificados',terms:['certificado','diploma','constancia']},
  {category:'tutor_ia',module:'tutor_ai',label:'Tutor IA',terms:['tutor ia','tutor inteligente','tutor virtual']},
  {category:'aprendizaje',module:'exams',label:'Evaluaciones',terms:['examen','evaluacion','calificacion','preguntas del examen']},
  {category:'aprendizaje',module:'learning',label:'Aprendizaje',terms:['leccion','curso','capitulo','avance de aprendizaje']},
  {category:'otro',module:'teams',label:'Equipos y empresas',terms:['empleado','colaborador','equipo de trabajo','empresa','administrador de equipo']},
  {category:'otro',module:'other',label:'Prisma',terms:['prisma','detroid','arbol de decisiones','simulacion']},
  {category:'tecnico',module:'web',label:'Sitio web',terms:['pagina web','navegador','pantalla en blanco','error 500','error 404']},
]);
const CATEGORIES = new Set(['cuenta','aprendizaje','facturacion','tutor_ia','certificado','privacidad','tecnico','otro']);
function clean(value) {
  return ' '+normalizeNaraText(value).replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ')+' ';
}
function containsPhrase(text, phrase) { return text.includes(' '+phrase+' '); }

export function inferNaraRouting(turns) {
  if (!Array.isArray(turns) || turns.length === 0 || turns.length > NARA_MAX_TURNS ||
      turns.some(value => typeof value !== 'string' || value.length > 280)) return null;
  const initial = clean(turns[0]);
  const followups = clean(turns.slice(1).join(' '));
  const ranked=signals.map(rule=>{
    const found=rule.terms.filter(term=>containsPhrase(initial,term));
    const later=rule.terms.filter(term=>containsPhrase(followups,term));
    return {rule,score:found.length*3+later.length};
  }).filter(item=>item.score>0).sort((a,b)=>b.score-a.score);
  if (!ranked.length || (ranked[1] && ranked[0].score === ranked[1].score)) return null;
  const {rule}=ranked[0];
  if (!CATEGORIES.has(rule.category) || !isSupportModule(rule.module)) return null;
  return Object.freeze({category:rule.category,affectedModule:rule.module,label:rule.label});
}

// Suggest reviewed help on new information, not only the first message.
// Compare against articles that Nara would already have displayed in earlier turns.
// This never sends conversation text to a provider or accesses private ticket data.
const GENERIC_HELP_TERMS = new Set([
  'ticket','tickets','caso','casos','soporte','ayuda','quiero','necesito',
  'como','puedo','donde','cual','hacer','para','tengo','sobre','mis','una',
  'que','del','los','las','estoy','algo','este','hay','ver','quieres'
]);
function includesWholeTerm(text, term) {
  const words=normalizeNaraText(text).split(/[^a-z0-9]+/g);
  return words.includes(term) || (term.endsWith('s') && words.includes(term.slice(0,-1))) ||
    words.includes(term+'s');
}
function isSpecificNaraFollowup(faq, message) {
  const terms=[...new Set(normalizeNaraText(message).split(/[^a-z0-9]+/g))]
    .filter(word=>word.length>=4&&!GENERIC_HELP_TERMS.has(word));
  const topic=[faq.question,Array.isArray(faq.keywords)?faq.keywords.join(' '):''].join(' ');
  // A shared generic word such as "ticket" must not trigger an unrelated answer.
  return terms.some(word=>includesWholeTerm(topic,word));
}

export function naraNewFollowupArticles(turns, faqs) {
  if(!Array.isArray(turns) || turns.length<2 || turns.length>NARA_MAX_TURNS ||
    turns.some(t=>typeof t!=='string' || !t.trim() || t.length>280)) return [];
  if(!Array.isArray(faqs))return [];
  const previous = new Set();
  const key=faq=>faq.question+'\u0000'+faq.answer+'\u0000'+faq.category;
  // Rebuild exactly what Nara would actually have displayed, not generic
  // matches that were filtered out at an earlier turn.
  for(let index=0;index<turns.length-1;index++){
    const shown=rankNaraFaqs(faqs,turns[index],index===0?2:5)
      .filter(faq=>index===0 || isSpecificNaraFollowup(faq,turns[index]))
      .filter(faq=>!previous.has(key(faq))).slice(0,2);
    for(const faq of shown) previous.add(key(faq));
  }
  return rankNaraFaqs(faqs,turns.at(-1),5)
    .filter(faq=>isSpecificNaraFollowup(faq,turns.at(-1)))
    .filter(faq=>!previous.has(faq.question+'\u0000'+faq.answer+'\u0000'+faq.category))
    .slice(0,2);
}

export function getNaraConversationTurn(turns,faqs=[]) {
  if (!Array.isArray(turns) || turns.length<1 || turns.length>NARA_MAX_TURNS ||
      turns.some(value=>typeof value!=='string' || !value.trim() || value.length>280)) return null;
  const routing=inferNaraRouting(turns);
  if(turns.length===1 && isNaraTicketStatusQuestion(turns[0])) return {
    response:'Puedo mostrarte el estado registrado de tus casos recientes en «Seguimiento de mis casos», más abajo. No cambio estados ni consulto casos de otras personas.',
    question:'Abre el historial de tus casos recientes o busca un caso antiguo por número. La información solo se muestra si pertenece a tu cuenta.',
    articles:[],routing:null,complete:true
  };
  const articles=turns.length===1?rankNaraFaqs(faqs,turns[0],2):naraNewFollowupArticles(turns,faqs);
  if(turns.length===1) return {
    response:articles.length
      ?'Encontré información publicada que podría orientarte. Revísala y dime si se relaciona con tu situación.'
      :'No encontré una respuesta verificada para esa consulta. Prefiero no inventar una solución.',
    question:naraDiagnosticPrompt(routing,1),
    articles, routing, complete:false
  };
  if(turns.length===2) return {
    response:articles.length
      ?'Gracias por aclararlo. Encontré información revisada relacionada con este nuevo detalle; puedes comprobar si te ayuda antes de continuar.'
      :'Gracias por explicarme qué intentabas hacer. Conservaré ese contexto en esta conversación.',
    question:naraDiagnosticPrompt(routing,2),
    articles,routing,complete:false
  };
  return {
    response:articles.length
      ?'Encontré otra guía revisada para el nuevo detalle que compartiste. No he modificado tu cuenta ni creado un ticket.'
      :'Gracias, ya tengo información para preparar un caso de soporte. No he modificado tu cuenta ni creado un ticket.',
    question:turns.length===3?'¿Quieres agregar algún detalle más o prefieres preparar el ticket para que lo revise nuestro equipo?':'Puedes revisar el resumen y enviar tu ticket, o empezar una consulta nueva.',
    articles,routing,complete:true
  };
}
