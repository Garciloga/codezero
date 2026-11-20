import type {UsageGuide} from './types.ts';

/**
 * Fase 5 · Carreras. Texto tomado de app/oportunidades, app/components/opportunities-board.tsx,
 * app/(public)/buscar-trabajo, app/employment-kit, app/radar-profesional, app/talent/consentimiento,
 * app/talent/candidate y app/(public)/garciloga-talent. Garciloga no garantiza contrataciones.
 */
export const careerGuides:UsageGuide[]=[
 {slug:'kit-de-empleabilidad',audience:'carreras',title:'Cómo usar el kit de empleabilidad',
  summary:'Plantillas para CV con evidencia, entrevista STAR, portafolio y seguimiento de candidaturas.',
  keywords:['kit de empleabilidad','CV','currículum','entrevista STAR','portafolio de proyecto','presentación profesional','plantillas'],
  faqs:[
   {q:'¿Qué incluye el kit de empleabilidad?',a:'Plantillas de CV con evidencia, entrevista STAR, portafolio de un proyecto, seguimiento de candidaturas y presentación profesional, más una guía de salida laboral.'},
   {q:'¿Cómo uso las plantillas del kit?',a:'Cópialas a tu editor y usa únicamente datos propios que puedas respaldar. El kit no envía candidaturas.'},
   {q:'¿Cómo preparo una entrevista STAR?',a:'Prepara dos respuestas STAR: un logro y una corrección. Practica explicar una decisión técnica a una persona no técnica.'},
   {q:'¿Puedo inventar experiencia en mi CV?',a:'No. Ajusta tu CV al puesto sin inventar experiencia; si empiezas desde cero, presenta un proyecto de aprendizaje como proyecto, no como un puesto que no desempeñaste.'},
   {q:'¿El kit garantiza que me contraten?',a:'No. Este recurso no garantiza empleo ni calcula una probabilidad de contratación.'}
  ],
  sections:[
   {heading:'Guía de salida laboral en tres pasos',steps:['Define tu puesto objetivo y dos capacidades que puedas demostrar con evidencia revisada.','Elige una entrega revisada, prepárala como proyecto formativo y solicita permiso antes de compartir trabajo real.','Ajusta CV y presentación al puesto sin inventar experiencia y prepara dos respuestas STAR.']},
   {heading:'Acceso',paragraphs:['El kit aparece como incluido en los planes Pro y Enterprise. Revisa tu plan para confirmar el acceso.']}
  ]},
 {slug:'radar-profesional',audience:'carreras',title:'Cómo usar el Radar de futuro profesional',
  summary:'Explora las competencias de un puesto y descubre qué practicar después.',
  keywords:['radar profesional','futuro profesional','objetivo profesional','comparar competencias','mi carrera','puesto objetivo'],
  faqs:[
   {q:'¿Qué es el Radar de futuro profesional?',a:'Es una vista de tu trayectoria explicada con evidencias: muestra tu puesto actual, tu objetivo profesional, tu ruta formativa asignada y la referencia de aprendizaje.'},
   {q:'¿Cómo comparo mis competencias con otro puesto?',a:'Pulsa «Explorar otro puesto» y «Comparar competencias» para ver las competencias de esa posición.'},
   {q:'¿Cómo defino mi objetivo profesional?',a:'En el Radar aparece «Tu objetivo profesional»; si dice «Aún no definido», todavía no hay un objetivo registrado.'},
   {q:'¿Por qué no hay perfiles para comparar?',a:'Si ves «No hay perfiles formativos publicados para comparar», todavía no hay programas publicados para ese puesto.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre el Radar de futuro profesional.','Revisa tu puesto actual, objetivo y ruta formativa.','Explora otro puesto y compara competencias para decidir qué practicar.']}
  ]},
 {slug:'garciloga-talent-candidato',audience:'carreras',title:'Cómo funciona Garciloga Talent para candidatos',
  summary:'Cómo decides si se presenta tu perfil en un proceso privado y qué permisos controlas.',
  keywords:['talent','candidato','consentimiento','headhunting','invitación privada','oferta laboral','autorizar presentación'],
  faqs:[
   {q:'¿Cómo me postulo en Garciloga Talent?',a:'No hay registro abierto ni bolsa de trabajo. Talent funciona por invitación privada: Garciloga te contacta para un proceso específico.'},
   {q:'¿Cómo acepto una invitación de Talent?',a:'Inicia sesión con el correo al que llegó la invitación, revisa la información y pulsa «Autorizar presentación» o «Rechazar invitación». Tú decides si se presenta tu perfil.'},
   {q:'¿Cómo retiro mi consentimiento?',a:'En tu invitación pulsa «Retirar consentimiento y ocultar mi perfil» o «Retirar permiso de evidencias» en cualquier momento. En tu portal también puedes usar «Retirarme del proceso»; se conserva el historial exigible.'},
   {q:'¿Qué datos se comparten con la empresa?',a:'Un resumen de habilidades con la empresa específica. El resumen de entrevistas, evaluaciones o roleplays requiere tu permiso adicional; no se comparten documentos privados ni transcripciones.'},
   {q:'¿Cómo respondo una oferta laboral de Talent?',a:'En «Ofertas privadas» marca que leíste las condiciones y pulsa «Aceptar oferta» o «Rechazar oferta». No supone postulación pública, alta laboral automática ni firma de contrato.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre la invitación con el correo al que Garciloga la envió.','Lee la información y decide: «Autorizar presentación» o «Rechazar invitación».','En tu portal consulta «Mis procesos», «Tus entrevistas» y «Casos prácticos».']},
   {heading:'Importante',paragraphs:['Garciloga Talent no garantiza contrataciones ni retención y trata los datos de candidatos con consentimiento. Las recomendaciones son revisadas por personas.']}
  ]},
 {slug:'garciloga-talent-empresas',audience:'carreras',title:'Qué es Garciloga Talent para empresas',
  summary:'Búsqueda especializada, evaluaciones y talento conectados con la formación por puesto.',
  keywords:['talent empresarial','headhunting','evaluaciones','scorecards','contratar con evidencia','talent on demand'],
  faqs:[
   {q:'¿Qué es Garciloga Talent?',a:'Es una oferta de búsqueda especializada, assessment, scorecards e inteligencia de talento conectados con la formación por puesto.'},
   {q:'¿Cómo contrato Garciloga Talent para mi empresa?',a:'En la página de Garciloga Talent pulsa «Solicitar Talent empresarial» o revisa los «Planes de Talent». También puedes hablar con el equipo de Garciloga Talent.'},
   {q:'¿Qué es HeadHunting On Demand?',a:'Además de Talent empresarial recurrente, puedes contratar HeadHunting por éxito o evaluaciones por uso con consentimiento individual.'},
   {q:'¿Garciloga Talent garantiza contrataciones?',a:'No. Garciloga Talent no garantiza contrataciones ni retención; las recomendaciones son revisadas por personas y se evalúa con criterios visibles.'}
  ],
  sections:[
   {heading:'Cómo empezar',steps:['Abre la página de Garciloga Talent.','Pulsa «Solicitar Talent empresarial» o consulta los planes.','Habla con el equipo de Garciloga Talent para definir el alcance.']}
  ]},
 {slug:'responder-retroalimentacion-externa',audience:'carreras',title:'Cómo responder una retroalimentación externa',
  summary:'Si una empresa te invitó a evaluar a alguien de su equipo, responde cuatro preguntas desde el enlace que te enviaron.',
  keywords:['responder evaluación','me invitaron a evaluar','enlace de evaluación','retroalimentación externa','opinión sobre','evaluador externo'],
  faqs:[
   {q:'¿Cómo respondo la evaluación a la que me invitaron?',a:'Abre el enlace que te enviaron. Califica del 1 al 5 comunicación, colaboración, entrega y profesionalismo; si quieres, agrega un comentario sin datos personales, y pulsa «Enviar respuesta».'},
   {q:'¿Mi respuesta de evaluación externa es anónima?',a:'Tus respuestas son confidenciales: la empresa solo ve promedios de 3 o más personas al cerrar el periodo, nunca tu respuesta individual.'},
   {q:'¿Por qué dice que el enlace de evaluación no está disponible?',a:'El enlace es de un solo uso: ya se usó, venció o fue revocado. Si crees que es un error, pide una nueva invitación a quien te escribió.'},
   {q:'¿Necesito una cuenta para responder la evaluación externa?',a:'No. Solo necesitas el enlace que te enviaron; no hace falta crear cuenta.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre el enlace de la invitación.','Califica las cuatro preguntas del 1 al 5.','Pulsa «Enviar respuesta». Después puedes cerrar la página.']}]},
 {slug:'consentimiento-verificacion-antecedentes',audience:'carreras',title:'Cómo responder una solicitud de verificación de antecedentes',
  summary:'Autoriza, rechaza o cancela en cualquier momento la verificación de antecedentes que una empresa te pidió en un proceso de selección.',
  keywords:['consentimiento de verificación de antecedentes','verificación de antecedentes','background check','autorizo la verificación','no autorizo la verificación'],
  faqs:[
   {q:'¿Cómo autorizo la verificación de antecedentes que me pidió una empresa?',a:'Abre el enlace que te envió la empresa, revisa «Qué autorizas» y pulsa «Autorizo». Si no estás de acuerdo, pulsa «No autorizo» y el proceso se cancela.'},
   {q:'¿Cómo cancelo una verificación de antecedentes que ya autoricé?',a:'Abre el mismo enlace y pulsa «Retirar mi consentimiento». Funciona aunque el enlace haya vencido. La empresa ya no podrá continuar la verificación y tus datos se suprimen a más tardar 30 días después.'},
   {q:'¿Qué revisa la empresa en la verificación de antecedentes?',a:'Solo la información y los documentos que tú le entregues para ese proceso y las referencias que tú indiques. La empresa no hace consultas automáticas a autoridades ni usa una calificación automática; cada control lo revisa una persona.'},
   {q:'¿Debo enviar mis documentos por correo para la verificación?',a:'No. No envíes documentos personales por correo ni por formularios sin protección.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre el enlace de consentimiento que te envió la empresa.','Revisa qué autorizas.','Pulsa «Autorizo» o «No autorizo». Puedes retirar tu consentimiento en cualquier momento desde el mismo enlace.']}]},
];
