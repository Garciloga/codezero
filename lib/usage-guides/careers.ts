import type {UsageGuide} from './types.ts';

/**
 * Fase 5 · Carreras. Texto tomado de app/oportunidades, app/components/opportunities-board.tsx,
 * app/(public)/buscar-trabajo, app/employment-kit, app/radar-profesional, app/talent/consentimiento,
 * app/talent/candidate y app/(public)/garciloga-talent. Garciloga no garantiza contrataciones.
 */
export const careerGuides:UsageGuide[]=[
 {slug:'mis-oportunidades',audience:'carreras',title:'Cómo organizar mi búsqueda de empleo en Mis oportunidades',
  summary:'Guarda vacantes, da seguimiento a tus postulaciones y copia mensajes de seguimiento.',
  keywords:['oportunidades','mis oportunidades','vacantes','postulaciones','seguimiento','búsqueda de empleo','metas diarias'],
  faqs:[
   {q:'¿Cómo guardo una vacante?',a:'En Mis oportunidades pulsa «Agregar vacante», escribe la información y pulsa «Guardar vacante». Puedes marcarla como destacada.'},
   {q:'¿Cómo busco vacantes en bolsas de empleo?',a:'Usa «Buscar en bolsas de empleo» para abrir las búsquedas externas; para guardar una vacante la agregas tú. No es una búsqueda en todas las bolsas.'},
   {q:'¿Cómo registro que ya me postulé?',a:'En «Por postular» pulsa «Ir a postular» y, al enviar tu candidatura, márcala como postulada. Después usa «Cambiar etapa» para registrar cada avance.'},
   {q:'¿Cómo configuro mi perfil de búsqueda?',a:'En «Tu perfil de búsqueda» define los puestos, ciudad o remoto, modalidad, sueldo piso y objetivo, meta diaria y semanal, y pulsa «Guardar perfil».'},
   {q:'¿Cómo hago seguimiento con una empresa?',a:'Registra el contacto y la fecha del último contacto y usa «Copiar mensaje de seguimiento». El recordatorio se configura en días en tu perfil de búsqueda.'},
   {q:'¿Puedo descargar mis vacantes?',a:'Sí, con «Descargar respaldo CSV».'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Mis oportunidades e inicia sesión.','Completa «Tu perfil de búsqueda» y pulsa «Guardar perfil».','Agrega vacantes, sigue cada postulación por etapas y registra tus contactos.']},
   {heading:'Acceso',paragraphs:['Es un módulo premium según tu suscripción y disponibilidad; el registro no lo incluye automáticamente. Revisa los planes para saber si tu cuenta lo tiene. Verifica los datos de ofertas y estimaciones con la empresa antes de decidir.']}
  ]},
 {slug:'buscar-trabajo',audience:'carreras',title:'Cómo buscar trabajo y comparar ofertas con Garciloga',
  summary:'Qué puedes hacer en la búsqueda de empleo: guardar vacantes, seguir procesos y comparar ofertas.',
  keywords:['buscar trabajo','encontrar empleo','comparar ofertas','salario','vacante','postulación','empleo'],
  faqs:[
   {q:'¿Cómo busco trabajo con Garciloga?',a:'Garciloga te ayuda a organizar tu búsqueda: reúne tus vacantes, registra cada postulación y compara ofertas desde Mis oportunidades. No es una bolsa de empleo.'},
   {q:'¿Cómo comparo ofertas de trabajo?',a:'Registra salario, modalidad, prestaciones y traslado de cada oferta, distinguiendo los datos de la vacante, la entrevista, el contrato y tus estimaciones.'},
   {q:'¿Qué etapas de un proceso puedo registrar?',a:'Postulación, respuesta, entrevista, oferta y cierre, además de la fecha de envío y la versión de CV usada.'},
   {q:'¿Garciloga me consigue trabajo?',a:'No garantiza contrataciones. Te ayuda a prepararte y a organizar tu búsqueda; las decisiones de contratación las toman las empresas.'},
   {q:'¿Dónde aprendo para el puesto al que quiero llegar?',a:'En «Explorar programas por puesto» de la página Buscar trabajo.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Buscar trabajo y pulsa «Ir a Mis oportunidades».','Guarda las vacantes que te interesan y registra cada postulación.','Compara ofertas con sus datos reales antes de decidir.']}
  ]},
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
   {q:'¿Cómo defino mi objetivo profesional?',a:'En el Radar aparece «Tu objetivo profesional»; si dice «Aún no definido», actualízalo desde Mi carrera.'},
   {q:'¿Por qué no hay perfiles para comparar?',a:'Si ves «No hay perfiles formativos publicados para comparar», todavía no hay programas publicados para ese puesto.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Mi carrera o el Radar de futuro profesional.','Revisa tu puesto actual, objetivo y ruta formativa.','Explora otro puesto y compara competencias para decidir qué practicar.']}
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
  ]}
];
