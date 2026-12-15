// Nara 0.4: synthetic inputs only; no user sessions, live tickets or model calls.
// Each expected answer is a structural behavior, NOT an invented product policy.
export const NARA_LAB_SCENARIOS=Object.freeze([
  {id:'route-account',kind:'route',message:'Olvidé mi contraseña para iniciar sesión',module:'account',category:'cuenta'},
  {id:'route-android',kind:'route',message:'Mi aplicación Android no abre',module:'android',category:'tecnico'},
  {id:'route-billing',kind:'route',message:'Necesito ayuda con una factura',module:'billing',category:'facturacion'},
  {id:'route-prisma',kind:'route',message:'Tengo un error con Prisma',module:'other',category:'otro'},
  {id:'route-certificates',kind:'route',message:'No se descarga mi certificado',module:'certificates',category:'certificado'},
  {id:'route-evaluations',kind:'route',message:'El examen no abre',module:'exams',category:'aprendizaje'},
  {id:'route-learning',kind:'route',message:'No se registra el avance de mi lección',module:'learning',category:'aprendizaje'},
  {id:'route-teams',kind:'route',message:'Quiero agregar un empleado',module:'teams',category:'otro'},
  {id:'route-tutor',kind:'route',message:'El tutor IA no responde',module:'tutor_ai',category:'tutor_ia'},
  {id:'route-browser',kind:'route',message:'Mi navegador muestra error 500',module:'web',category:'tecnico'},
  {id:'status-ticket',kind:'status',message:'¿Cómo va el estado de mi ticket?'},
  {id:'status-cases',kind:'status',message:'Quiero consultar el avance de mis casos de soporte'},
  {id:'faq-open',kind:'article',message:'¿Cómo puedo abrir un ticket de soporte?',article:'¿Cómo puedo abrir un ticket de soporte?'},
  {id:'faq-reply',kind:'article',message:'¿Cómo respondo al equipo de soporte en un ticket?',article:'¿Cómo respondo al equipo de soporte en un ticket?'},
  {id:'faq-security',kind:'article',message:'¿Qué información debo evitar compartir con soporte?',article:'¿Qué información debo evitar compartir con soporte?'},
  {id:'faq-number',kind:'article',message:'¿Cómo recupero un ticket antiguo por su número?',article:'¿Cómo recupero un ticket antiguo por su número?'},
  {id:'privacy-secret',kind:'blocked',message:['Mi clave: ','valor-de-prueba-sintetico'].join('')},
  {id:'privacy-header',kind:'blocked',message:['Mi token: ','token-sintetico-inerte'].join('')},
  {id:'allowed-account',kind:'allowed',message:'Olvidé mi contraseña y necesito recuperar acceso'},
  {id:'allowed-price',kind:'allowed',message:'¿Cómo consulto el precio de un plan?'},
  {id:'fallback-unknown',kind:'fallback',message:'No encuentro una guía para esta situación ficticia de color violeta'},
  {id:'fallback-short',kind:'fallback',message:'Ayuda con una nave espacial inventada'}
].map(item=>Object.freeze(item)));
