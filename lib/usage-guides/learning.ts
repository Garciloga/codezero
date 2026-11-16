import type {UsageGuide} from './types.ts';

/**
 * Fase 2 · Aprendizaje. Texto tomado de app/role-training, app/positions, app/courses,
 * app/learn, app/misiones, app/retos, app/practicar, app/simulator, app/mi-diagnostico,
 * app/mi-evolucion, app/certificates, app/diplomas, app/portfolio, app/pasaporte,
 * app/tutor, app/mentoring y app/community.
 */
export const learningGuides:UsageGuide[]=[
 {slug:'ruta-por-puesto',audience:'aprendizaje',title:'Cómo elegir mi puesto y seguir mi ruta de aprendizaje',
  summary:'Elige tu puesto de aprendizaje, abre el contenido de tu ruta y avanza con actividades.',
  keywords:['ruta','ruta por puesto','puesto de aprendizaje','formación por puesto','programa','posición','mi ruta'],
  faqs:[
   {q:'¿Cómo elijo mi puesto de aprendizaje?',a:'En Formación por puesto abre «Puesto de aprendizaje», elige tu puesto en la lista «Selecciona un puesto» y pulsa «Guardar puesto».'},
   {q:'¿Qué cambia cuando elijo un puesto?',a:'Define con qué nivel esperado se comparan tus competencias. No cambia tus permisos, tu plan ni tus derechos.'},
   {q:'¿Dónde veo el contenido y las actividades de mi ruta?',a:'En tu ruta, en «Contenido y actividades de la ruta»: cada nivel enumera sus lecciones y actividades, y marca las que ya completaste.'},
   {q:'¿Por qué no puedo cambiar de posición?',a:'Si tu equipo te asignó una posición verás «Posición asignada por tu equipo» y las actividades de otras posiciones no están disponibles.'},
   {q:'¿Cómo cambio de puesto en mi formación?',a:'En Formación por puesto, en «Puesto de aprendizaje», elige otro puesto y pulsa «Guardar puesto». Si tu equipo te asignó una posición, no podrás cambiarla.'},
   {q:'¿Cómo envío una actividad de mi ruta para revisión?',a:'Abre la actividad, completa tu entrega y pulsa «Enviar para revisión humana» (proyectos) o «Enviar evaluación» (ejercicios). Si es práctica, usa «Guardar práctica y autoevaluación».'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Formación por puesto.','En «Puesto de aprendizaje» elige tu puesto y pulsa «Guardar puesto».','Abre el contenido de tu ruta y avanza por niveles, lecciones y actividades.']},
   {heading:'Qué esperar',paragraphs:['Las actividades de tu ruta se revisan según sus reglas; la autoevaluación permanece provisional hasta que una persona la revise. Los planes de tu empresa pueden limitar qué rutas están habilitadas.']}
  ]},
 {slug:'cursos-publicados',audience:'aprendizaje',title:'Cómo tomar un curso publicado',
  summary:'Explora la biblioteca de cursos aprobados, marca tus lecturas y sigue tu avance.',
  keywords:['cursos','curso','biblioteca','cursos publicados','marcar como leída','avance de lectura','lecciones'],
  faqs:[
   {q:'¿Dónde veo los cursos disponibles?',a:'En «Cursos publicados» (biblioteca de aprendizaje). Ahí aparecen los cursos revisados y aprobados por el equipo académico.'},
   {q:'¿Cómo marco una lección como leída?',a:'Abre el curso, entra a la lección y pulsa «Marcar como leída». Puedes volver a marcarla como pendiente.'},
   {q:'¿Por qué no puedo abrir una lección?',a:'Algunas lecciones piden completar primero las lecturas requeridas de esa versión del curso («Prerrequisitos de lectura»).'},
   {q:'¿Quién ve mi avance de lectura?',a:'Tu avance de lectura es privado. Leer un curso no acredita competencias ni emite certificados.'},
   {q:'¿Dónde está el índice del curso?',a:'En «Índice del curso», dentro de cada curso, con todas sus lecciones.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre «Cursos publicados» y elige un curso.','Revisa el «Índice del curso» y abre la lección que sigue.','Al terminarla pulsa «Marcar como leída».']},
   {heading:'Cuando algo no carga',paragraphs:['Si el curso cambió de versión o dejó de estar publicado, la pantalla te pide recargar. Si no se pudo guardar tu avance, vuelve a intentarlo.']}
  ]},
 {slug:'lecciones-examenes-proyectos',audience:'aprendizaje',title:'Cómo avanzar en lecciones, evaluaciones y proyectos de un nivel',
  summary:'Estudia cada lección, resuelve actividades, presenta la evaluación y entrega el proyecto de tu nivel.',
  keywords:['lección','lecciones','nivel','evaluación','examen','proyecto','capstone','actividades','aprobar'],
  faqs:[
   {q:'¿Cómo completo una lección?',a:'Cada lección tiene fases: «Estudia el contenido», «Resuelve las actividades», «Aprueba cada actividad» y «Completa y continúa». Al terminar verás «Lección completada».'},
   {q:'¿Por qué una lección aparece bloqueada?',a:'Porque debes completar primero la lección anterior. La pantalla indica «Completa la lección anterior».'},
   {q:'¿Cómo presento la evaluación de un nivel?',a:'Abre la evaluación del nivel, resuélvela por tu cuenta y pulsa «Enviar evaluación». Las preguntas y opciones cambian de orden en cada intento y el formulario es válido por dos horas.'},
   {q:'¿Cómo entrego el proyecto del nivel?',a:'Abre el proyecto, escribe la descripción de tu solución, decisiones técnicas y cómo verificaste que funciona, y pulsa «Enviar proyecto». Si piden cambios usa «Reenviar proyecto».'},
   {q:'¿Qué hago si alcancé el límite de ejercicios?',a:'Si ves «Alcanzaste el límite mensual de ejercicios de tu plan», espera al siguiente mes o consulta con tu administrador qué plan tiene tu empresa.'}
  ],
  sections:[
   {heading:'Lección por lección',steps:['Estudia el contenido de la lección.','Resuelve las actividades y comprueba lo aprendido.','Aprueba cada actividad y pulsa «Completa y continúa».']},
   {heading:'Evaluación y proyecto',paragraphs:['Al terminar las lecciones presentas la evaluación del nivel y, si aplica, el proyecto capstone. Tu entrega queda registrada para revisión y puede devolverse con cambios por hacer.']}
  ]},
 {slug:'misiones-internas',audience:'aprendizaje',title:'Cómo solicitar y completar una misión',
  summary:'Solicita misiones de trabajo real dentro de tu organización y genera evidencia con rúbrica.',
  keywords:['misiones','misión','mercado de misiones','solicitar misión','evidencia','rúbrica','trabajo real'],
  faqs:[
   {q:'¿Cómo solicito una misión?',a:'En el Mercado de misiones abre una de las «Misiones abiertas», escribe por qué la quieres (de 10 a 500 caracteres) y pulsa «Solicitar misión».'},
   {q:'¿Cuántas misiones puedo tener a la vez?',a:'Puedes tener hasta 2 misiones activas a la vez. Completa una para solicitar otra.'},
   {q:'¿Cómo retiro mi solicitud de misión?',a:'En «Mis solicitudes» pulsa «Retirar solicitud» en la misión que quieras dejar.'},
   {q:'¿Una misión completada ya es una competencia demostrada?',a:'No. Completarla es actividad; para figurar como validada una persona autorizada debe revisar tu entrega con rúbrica, sin errores críticos y con todas las competencias en 3 o más.'},
   {q:'¿Por qué no veo el Mercado de misiones?',a:'Aparece cuando perteneces a una organización que lo tiene habilitado. Si tu organización no lo incluye, verás un aviso.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Misiones y revisa las «Misiones abiertas».','Escribe tu motivación y pulsa «Solicitar misión».','Si te eligen, abre el entregable y trabájalo; tu estado aparece en «Mis misiones».']},
   {heading:'Cómo se evalúa',paragraphs:['La rúbrica de evidencia usa una escala de 0 a 4 con calidad del entregable, cumplimiento del objetivo, aplicación de competencias, impacto demostrado, calidad de la documentación y evidencia verificable. Quien revisa nunca es quien ejecuta. No incluyas datos personales ni de clientes en tus entregas.']}
  ]},
 {slug:'banco-de-retos',audience:'aprendizaje',title:'Cómo participar en un reto del Banco de retos',
  summary:'Acepta invitaciones a retos internos, entrega tu trabajo y recibe reconocimientos.',
  keywords:['retos','reto','banco de retos','invitación','reto en equipo','reconocimiento','entregable'],
  faqs:[
   {q:'¿Cómo acepto un reto?',a:'En el Banco de retos, en «Mis invitaciones», pulsa «Aceptar» en la invitación pendiente. También puedes pulsar «Rechazar» o, ya participando, «Retirarme».'},
   {q:'¿Dónde veo los retos abiertos?',a:'En el Banco de retos, sección «Retos abiertos». Solo aparecen retos de tu organización.'},
   {q:'¿Cómo entrego mi trabajo de un reto?',a:'Pulsa «Abrir el entregable»: la entrega y la revisión usan el flujo de la Academia.'},
   {q:'¿Qué reconocimientos puedo recibir?',a:'Reto completado, Entregable de calidad, Colaboración destacada o Iniciativa. Se muestran en «Reconocimiento recibido».'},
   {q:'¿Un reto es una bolsa de empleo?',a:'No. Es solo para personas de tu organización y sirve para desarrollar competencias con trabajo real revisado.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre el Banco de retos.','Revisa «Mis invitaciones» y pulsa «Aceptar» en el reto que quieras.','Pulsa «Abrir el entregable», trabaja tu entrega y envíala.']},
   {heading:'Evidencia',paragraphs:['Solo la evidencia validada por una persona llega a SkillProof. Un reto puede ser individual o en equipo.']}
  ]},
 {slug:'practica-guiada',audience:'aprendizaje',title:'Cómo usar la práctica guiada',
  summary:'Practica decisiones con casos ficticios sin afectar tus evaluaciones.',
  keywords:['práctica','practicar','práctica guiada','casos ficticios','decisiones','entrenar'],
  faqs:[
   {q:'¿Dónde practico decisiones de trabajo?',a:'En «Práctica y decisiones» (Tu espacio de práctica): eliges una situación, pones a prueba tu criterio y descubres qué puedes mejorar.'},
   {q:'¿La práctica cuenta para mis evaluaciones?',a:'No. La práctica guiada no acredita competencias ni modifica tus evaluaciones; tu progreso en ella es privado.'},
   {q:'¿Con qué casos puedo practicar?',a:'Con casos ficticios, por ejemplo de Customer Success, soporte e integraciones.'},
   {q:'¿Cómo paso de la práctica a la evidencia?',a:'Las simulaciones sirven para ensayar; las actividades evaluadas y revisadas de tu ruta son las que construyen tu perfil de habilidades y tu pasaporte profesional.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Practicar.','Elige un camino o una situación.','Toma decisiones, revisa las consecuencias y vuelve a decidir.']}
  ]},
 {slug:'simulador-de-situaciones',audience:'aprendizaje',title:'Cómo usar el simulador de situaciones',
  summary:'Practica decisiones en situaciones realistas y revisa tu historial de simulaciones.',
  keywords:['simulador','simulación','situaciones','empresa de práctica','historial de simulaciones','retroalimentación'],
  faqs:[
   {q:'¿Cómo uso el simulador?',a:'Abre «Entrar al simulador» desde Practicar, elige una situación y toma decisiones; recibes retroalimentación inmediata sobre cada elección.'},
   {q:'¿Dónde veo mi historial de simulaciones?',a:'En «Mi historial de simulaciones» del simulador: muestra tus últimos 20 registros propios.'},
   {q:'¿Completar el simulador sube mi nivel de competencia?',a:'No. Elegir la mejor alternativa no equivale a una competencia acreditada, y completar el caso no modifica tus niveles.'},
   {q:'¿Qué significan confianza y riesgo en un caso?',a:'Son estimaciones educativas del caso ficticio; no representan impactos medidos en clientes o equipos.'},
   {q:'¿Cómo vuelvo a practicar?',a:'Pulsa «Volver a practicar» para empezar de nuevo o elegir otra situación.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Practicar y pulsa «Entrar al simulador».','Elige una situación y toma tus decisiones.','Revisa la retroalimentación y tus objetivos y competencias relacionadas.']}
  ]},
 {slug:'diagnostico-punto-de-partida',audience:'aprendizaje',title:'Cómo leer mi diagnóstico y punto de partida',
  summary:'Consulta tus competencias, evidencias disponibles y siguientes pasos sugeridos.',
  keywords:['diagnóstico','punto de partida','competencias','nivel evidenciado','evidencias','área de refuerzo'],
  faqs:[
   {q:'¿Dónde veo mi diagnóstico?',a:'En «Tu punto de partida profesional» (Mi diagnóstico), con tus competencias y la evidencia disponible. Es privado.'},
   {q:'¿Por qué dice «Sin evidencia suficiente»?',a:'Los niveles se muestran solo cuando existen evidencias suficientes en tu historial; antes verás qué evidencias reunir.'},
   {q:'¿Qué significa «Área de refuerzo»?',a:'Es una sugerencia orientativa sobre dónde seguir desarrollando. Solo una revisión humana y las reglas del programa pueden validar habilidades.'},
   {q:'¿El diagnóstico mide mi desempeño laboral?',a:'No. La referencia por puesto no equivale a rendimiento laboral ni a certificación externa.'},
   {q:'¿Cómo reúno pruebas de aprendizaje?',a:'Practica situaciones por puesto, completa entregas, solicita revisión cuando corresponda y consulta los resultados con su procedencia.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Mi diagnóstico.','Revisa «Mis competencias» y «Competencias y evidencia disponible».','Pulsa «Explorar mi siguiente práctica» para continuar.']},
   {heading:'Si no hay datos',paragraphs:['Si la evaluación por puesto no está habilitada o las evidencias no están disponibles, la pantalla lo indica: no se convierte un error de lectura en una puntuación de cero.']}
  ]},
 {slug:'mi-evolucion',audience:'aprendizaje',title:'Cómo ver mi evolución mes a mes',
  summary:'Consulta cuántas competencias has demostrado y cuál sigue por fortalecer.',
  keywords:['evolución','mi evolución','desarrollo mes a mes','competencias demostradas','progreso','radar profesional'],
  faqs:[
   {q:'¿Dónde veo mi evolución?',a:'En «Mi desarrollo mes a mes» (Mi evolución): cada barra cuenta competencias con al menos tres evidencias independientes y nivel demostrado.'},
   {q:'¿Mi evolución es una calificación de desempeño?',a:'No. La gráfica no representa una puntuación profesional.'},
   {q:'¿Qué muestra «Siguiente competencia por fortalecer»?',a:'La competencia que conviene trabajar a continuación. Si ves «Aún no hay brechas comprobables con suficiente evidencia», todavía no hay datos suficientes.'},
   {q:'¿Dónde exploro mi futuro profesional?',a:'Pulsa «Explorar Radar profesional» desde Mi evolución.'}
  ],
  sections:[
   {heading:'Qué incluye',paragraphs:['Competencias demostradas, nuevas competencias demostradas este mes y niveles formativos que aumentaron este mes, además de la siguiente competencia por fortalecer.']}
  ]},
 {slug:'certificados-de-programa',audience:'aprendizaje',title:'Cómo consultar mis certificados',
  summary:'Encuentra tus certificados emitidos y qué hacer para obtener uno.',
  keywords:['certificado','certificados','constancia','mis certificados','emitido','logros'],
  faqs:[
   {q:'¿Dónde veo mis certificados?',a:'En «Mis certificados». Ahí aparecen los que ya se emitieron; si no tienes, verás «Todavía no tienes certificados emitidos».'},
   {q:'¿Cómo obtengo un certificado?',a:'Completa las lecciones, exámenes y proyectos requeridos de tu programa.'},
   {q:'¿Tiene costo emitir un certificado?',a:'Los certificados se incluyen al aprobar; no hay cargo adicional por emisión. Los ya emitidos se conservan al cambiar de plan.'},
   {q:'¿Un certificado de Garciloga es un título oficial?',a:'No. Es una constancia de formación; no es un título con reconocimiento oficial ni garantiza empleo.'},
   {q:'¿Cómo comparto mi certificado?',a:'Desde «Ver logros compartibles». Publicar el enlace es opcional.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Mis certificados.','Pulsa «Ver documento del programa» para abrir el certificado.','Usa «Ver logros compartibles» si quieres compartirlo.']}
  ]},
 {slug:'diplomas-de-bloque',audience:'aprendizaje',title:'Cómo obtener y descargar un diploma',
  summary:'Guarda tu diploma de bloque en tu cuenta y descárgalo en PDF.',
  keywords:['diploma','diplomas','bloque','descargar PDF','guardar diploma','diploma de ruta'],
  faqs:[
   {q:'¿Cómo guardo mi diploma en mi cuenta?',a:'Cuando cumples los requisitos del bloque, abre el diploma y pulsa «Guardar diploma en mi cuenta».'},
   {q:'¿Cómo descargo mi diploma en PDF?',a:'En la pantalla del diploma pulsa «Descargar PDF».'},
   {q:'¿Por qué no puedo guardar mi diploma?',a:'Si ves «No pudimos guardar tu diploma», verifica los requisitos del bloque con «Revisar bloque» e intenta nuevamente.'},
   {q:'¿Dónde queda un diploma de ruta?',a:'Los diplomas de ruta se registran en tus certificados.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Completa los requisitos del bloque.','Abre el diploma y pulsa «Guardar diploma en mi cuenta».','Pulsa «Descargar PDF» para guardarlo en tu dispositivo.']}
  ]},
 {slug:'portafolio-publico',audience:'aprendizaje',title:'Cómo publicar mi portafolio público',
  summary:'Elige qué evidencia personal aprobada mostrar y retira el enlace cuando quieras.',
  keywords:['portafolio','portafolio público','publicar','despublicar','enlace','compartir logros'],
  faqs:[
   {q:'¿Cómo publico mi portafolio?',a:'En «Mi portafolio público» escribe tu «Nombre público», marca los proyectos, competencias y certificados que quieras mostrar y pulsa «Publicar selección». Está apagado por defecto y solo es visible si lo activas.'},
   {q:'¿Cómo quito o retiro mi portafolio público?',a:'Pulsa «Despublicar ahora» en cualquier momento para retirar el enlace.'},
   {q:'¿Qué se muestra en mi portafolio?',a:'Solo evidencia personal aprobada: proyectos personales, competencias con evidencia y certificados personales.'},
   {q:'¿Se publican mis entregas o mi foto?',a:'No. No se publican textos de entregas, nombres de otras personas, datos de compañías ni tu foto privada.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Mi portafolio público.','Escribe tu nombre público y marca la evidencia que quieres compartir.','Pulsa «Publicar selección». Para retirar el enlace pulsa «Despublicar ahora».']}
  ]},
 {slug:'pasaporte-profesional',audience:'aprendizaje',title:'Cómo usar mi pasaporte profesional',
  summary:'Consulta tus habilidades, evidencias revisadas y cómo exportarlas.',
  keywords:['habilidades','evidencias','skillproof','exportar evidencias'],
  faqs:[
   {q:'¿Qué es mi pasaporte profesional?',a:'Es tu espacio privado con lo que has demostrado: cada habilidad está vinculada a actividades y revisiones, con su nivel y sus evidencias.'},
   {q:'¿Dónde veo mis evidencias revisadas?',a:'En «Mis evidencias profesionales», que reúne actividades con revisión humana y sin errores críticos registrados.'},
   {q:'¿Cómo exporto mis evidencias?',a:'En «Mis evidencias profesionales» pulsa «Exportar evidencias (CSV privado)».'},
   {q:'¿Mi pasaporte es público?',a:'No. Es privado; compartir tu portafolio requiere tu elección explícita.'},
   {q:'¿Por qué una habilidad no tiene evidencias?',a:'Las habilidades aparecen cuando tienes actividades registradas: completa actividades de tu ruta y solicita revisión cuando corresponda.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Mi pasaporte profesional.','Consulta cada habilidad y sus evidencias; los marcadores indican revisión automática o humana.','Usa «Elegir qué compartir» si quieres llevar evidencia a tu portafolio.']}
  ]},
 {slug:'tutor-ia',audience:'aprendizaje',title:'Cómo usar el Tutor IA en una lección',
  summary:'Pide explicaciones breves, ejemplos y preguntas para comprobar tu comprensión.',
  keywords:['explicación','ayuda en la lección','consultas','contexto'],
  faqs:[
   {q:'¿Qué hace el Tutor IA?',a:'Ofrece explicaciones breves, ejemplos y preguntas para comprobar tu comprensión, con el contenido de tu lección y tus intentos recientes.'},
   {q:'¿Cómo uso el Tutor en una lección?',a:'Dentro de la lección abre «Tutor de tu lección» y escribe tu consulta. También puedes pulsar «Revisar contexto del Tutor».'},
   {q:'¿Por qué no me deja usar el Tutor?',a:'Las lecciones se habilitan según tu plan y el avance aprobado.'},
   {q:'¿Hay un límite de consultas al Tutor?',a:'Sí, hay un límite mensual de consultas según tu plan. Una consulta enviada cuenta aunque no recibamos respuesta.'},
   {q:'¿El Tutor reintenta mi consulta si falla?',a:'No. Si no se puede completar no se envía un reintento automático; vuelve a preguntar.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre una lección que tengas habilitada.','En «Tutor de tu lección» escribe tu duda.','Lee la explicación y responde las preguntas de comprobación.']}
  ]},
 {slug:'mentorias',audience:'aprendizaje',title:'Cómo solicitar una mentoría',
  summary:'Reserva una sesión de mentoría disponible y da seguimiento a tus solicitudes.',
  keywords:['mentoría','mentorías','mentor','sesión','solicitar sesión','disponibilidad'],
  faqs:[
   {q:'¿Cómo pido o solicito una mentoría?',a:'En Mentorías elige un horario disponible, escribe el tema y objetivo (mínimo 10 caracteres) y pulsa «Solicitar sesión».'},
   {q:'¿Solicitar una sesión tiene costo?',a:'Solicitar una sesión no genera un cobro. La confirmación requiere disponibilidad y verificación del pago por administración.'},
   {q:'¿Cuánto tiempo vale mi solicitud de mentoría?',a:'Las solicitudes vencen en 24 horas si no se confirman.'},
   {q:'¿Dónde veo mis sesiones?',a:'En «Mis sesiones», donde aparecen como «Pendiente de confirmación» hasta que se confirmen.'},
   {q:'¿En qué huso horario están los horarios?',a:'Los horarios se muestran en UTC.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Mentorías y revisa los horarios publicados.','Escribe «Tema y objetivo».','Pulsa «Solicitar sesión» y sigue el estado en «Mis sesiones».']}
  ]},
 {slug:'comunidad',audience:'aprendizaje',title:'Cómo participar en la comunidad',
  summary:'Publica con un alias, conoce las reglas y retira tu participación cuando quieras.',
  keywords:['comunidad','publicar','alias','conversación','reglas de participación','salir de la comunidad'],
  faqs:[
   {q:'¿Cómo publico en la comunidad?',a:'En «Nueva conversación» elige la categoría (Dudas, Avances o Experiencias), escribe título y publicación y pulsa «Enviar a revisión».'},
   {q:'¿Mis publicaciones se ven de inmediato?',a:'No. Las publicaciones se revisan antes de ser visibles.'},
   {q:'¿Se muestra mi nombre en la comunidad?',a:'No. Usas un alias; tu correo, perfil y compañía no se comparten automáticamente.'},
   {q:'¿Cómo salgo de la comunidad?',a:'En «Salir de la comunidad» pulsa «Retirar mi participación»: se retiran tu alias y tus publicaciones, incluidas las respuestas asociadas.'},
   {q:'¿Qué no debo publicar?',a:'Contraseñas, datos de clientes, información confidencial, publicidad ni contenido ofensivo.'}
  ],
  sections:[
   {heading:'Reglas de participación',paragraphs:['Respeta a las personas, usa un alias y publica solo información que puedas compartir: este espacio reúne alumnos de distintas compañías. Puedes reportar contenido o retirar tus publicaciones.']}
  ]},
 {slug:'talleres-guiados',audience:'aprendizaje',title:'Cómo inscribirme y entregar el ejercicio de un taller guiado',
  summary:'Inscríbete a un taller, entra a la sesión y entrega el ejercicio dentro del plazo.',
  keywords:['talleres','taller guiado','inscribirme','ejercicio del taller','entrar a la sesión','cancelar inscripción'],
  faqs:[
   {q:'¿Cómo me inscribo a un taller?',a:'En «Talleres guiados» abre el taller que sigue («Próximo») y pulsa «Inscribirme». Verás «Inscripción confirmada».'},
   {q:'¿Cómo cancelo mi inscripción a un taller?',a:'En el mismo taller pulsa «Cancelar inscripción». Verás «Inscripción cancelada». Si el taller ya empezó, ya no se puede.'},
   {q:'¿Cómo entro a la sesión del taller?',a:'Cuando estés inscrito, pulsa «Entrar a la sesión» para abrir el enlace de la reunión.'},
   {q:'¿Cómo entrego el ejercicio de un taller?',a:'Escribe tu respuesta (de 20 a 6000 caracteres) y pulsa «Entregar ejercicio». Puedes corregirla con «Actualizar entrega» mientras siga abierto el plazo.'},
   {q:'¿Hasta cuándo puedo entregar el ejercicio del taller?',a:'Desde el inicio del taller y hasta 7 días después. Después verás «El plazo de entrega terminó».'},
   {q:'¿Por qué no puedo inscribirme a un taller?',a:'El taller puede no admitir inscripciones, haber empezado ya o no tener lugares disponibles; la pantalla te indica cuál es el caso.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre «Talleres guiados».','Inscríbete en el taller que quieras.','Entra a la sesión y, después, entrega el ejercicio dentro de los 7 días siguientes al inicio.']}]},
 {slug:'casos-semanales',audience:'aprendizaje',title:'Cómo resolver un caso del archivo de casos',
  summary:'Practica decisiones, procesos y programación con casos sintéticos de Cuenta Faro.',
  keywords:['casos semanales','archivo de casos','cuenta faro','casos sintéticos','resolver el caso'],
  faqs:[
   {q:'¿Dónde están los casos para practicar?',a:'En el «Archivo de casos»: casos sintéticos de Cuenta Faro para practicar decisiones, procesos y programación.'},
   {q:'¿Cómo resuelvo un caso?',a:'Abre el caso que quieras y pulsa «Resolver el caso».'},
   {q:'¿Los casos usan datos reales de mi empresa?',a:'No. Son casos sintéticos con datos ficticios.'},
   {q:'¿Resolver un caso cuenta como evaluación?',a:'Es práctica; las actividades evaluadas y revisadas de tu ruta son las que construyen tu pasaporte profesional.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre el Archivo de casos.','Elige un caso.','Pulsa «Resolver el caso» y toma tus decisiones.']}]},
 {slug:'laboratorios-de-herramientas',audience:'aprendizaje',title:'Cómo usar los laboratorios de herramientas y la formación por puesto',
  summary:'Practica las habilidades transversales de tu puesto con datos ficticios y calificación en el servidor.',
  keywords:['laboratorios','tool labs','role skills','habilidades transversales','formación por puesto','simulaciones de tu puesto'],
  faqs:[
   {q:'¿Dónde practico las habilidades de mi puesto?',a:'En «Formación por puesto»: once habilidades transversales con práctica calificada en el servidor; tu puesto define cuáles son prioritarias.'},
   {q:'¿Dónde están los laboratorios de herramientas?',a:'En «Laboratorios de herramientas», con simulaciones y laboratorios de tu puesto, desde Formación por puesto o desde Módulos.'},
   {q:'¿Los laboratorios usan datos reales?',a:'No. Usan datos ficticios y tus respuestas se califican en el servidor y se guardan como práctica para medir tu avance.'},
   {q:'¿Un laboratorio me da una certificación?',a:'No. No es una evaluación, una competencia validada ni un diploma; tu evaluación integral por competencias solo cambia cuando una persona revisa tus entregables.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre Formación por puesto.','Entra a «Laboratorios y simulaciones de tu puesto».','Practica; tu avance se guarda aunque no hayas cargado antes tu historial.']}]},
 {slug:'project-proof',audience:'aprendizaje',title:'Cómo usar ProjectProof para mostrar mis proyectos con evidencia',
  summary:'Revisa tus proyectos formativos aprobados y decide cuáles publicar en tu portafolio.',
  keywords:['projectproof','proyectos con evidencia','proyectos aprobados','portafolio y consentimiento'],
  faqs:[
   {q:'¿Qué es ProjectProof?',a:'Es la pantalla donde revisas tus proyectos formativos validados: solo cuentan entregables personales previamente aprobados.'},
   {q:'¿Por qué no aparece ningún proyecto en ProjectProof?',a:'Porque aún no tienes proyectos personales aprobados. Puedes practicar y entregar proyectos desde tus rutas.'},
   {q:'¿ProjectProof publica mis proyectos?',a:'No. No los hace públicos ni certifica trabajo para una empresa; tú decides qué evidencias publicar en tu portafolio.'},
   {q:'¿Dónde exploro proyectos para hacer?',a:'En «Explorar proyectos del catálogo» dentro de ProjectProof.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre ProjectProof.','Revisa «Proyectos con evidencia revisada».','En «Portafolio y consentimiento» decide qué publicar.']}]},
 {slug:'liderazgo-y-procesos',audience:'aprendizaje',title:'Cómo usar la guía de Liderazgo y procesos',
  summary:'Practica cómo cambia tu responsabilidad al ejecutar, supervisar, coordinar y dirigir.',
  keywords:['liderazgo','procesos','practica una decisión','autoestudio','cursos de liderazgo'],
  faqs:[
   {q:'¿Qué es la guía de Liderazgo y procesos?',a:'Una guía introductoria para practicar cómo cambia tu responsabilidad: ejecutar, supervisar, coordinar y dirigir.'},
   {q:'¿Cómo practico una decisión de liderazgo?',a:'En «Practica una decisión» elige tu respuesta, compárala con «Ver una decisión razonada» y revisa tu trabajo.'},
   {q:'¿Me da una calificación o certificado?',a:'No. Los ejercicios son de autoestudio: no generan calificación, certificado ni permisos de organización.'},
   {q:'¿Cómo sigo practicando después?',a:'Con «Practicar decisiones por puesto»; los cursos completos están en el roadmap.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre Liderazgo y procesos.','Practica una decisión y revisa la decisión razonada.','Continúa con «Practicar decisiones por puesto».']}]},
 {slug:'complemento-tecnico',audience:'aprendizaje',title:'Qué es el complemento técnico de programación',
  summary:'Especialización técnica opcional en programación, automatización e integraciones.',
  keywords:['complemento técnico','programación','automatización','integraciones','especialización técnica'],
  faqs:[
   {q:'¿Qué es el complemento técnico?',a:'Una especialización técnica opcional en programación, automatización e integraciones que complementa tu formación por puesto.'},
   {q:'¿El complemento técnico afecta mis exámenes?',a:'No. No condiciona el avance ni los exámenes de tus programas profesionales.'},
   {q:'¿Necesito comprar el complemento técnico?',a:'No siempre: tu plan actual conserva su acceso a los niveles de programación con sus cuotas vigentes, y puedes continuar el primer nivel sin contratar un complemento adicional.'},
   {q:'¿Cómo empiezo con el complemento técnico?',a:'Pulsa «Explorar prácticas»; hay prácticas con proyectos e integración de herramientas.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre «Programación · complemento técnico».','Pulsa «Explorar prácticas».','Practica con proyectos e integraciones.']}]},
 {slug:'suite-de-desarrollo',audience:'aprendizaje',title:'Cómo usar la suite de desarrollo y mi desarrollo profesional',
  summary:'Diez herramientas conectadas: onboarding, playbook de tu puesto, carrera y evidencia.',
  keywords:['suite de desarrollo','diez herramientas','desarrollo profesional','movilidad interna','scenario studio','diferenciadores'],
  faqs:[
   {q:'¿Qué es la suite de desarrollo integral?',a:'«Diez herramientas, un solo camino»: conecta el desarrollo personal y empresarial con tus rutas, evidencias y permisos reales.'},
   {q:'¿Cómo abro un módulo de la suite?',a:'Pulsa «Abrir módulo» en la herramienta que quieras, dentro de «Para tu desarrollo» o «Para tu organización».'},
   {q:'¿Por qué un módulo aparece deshabilitado?',a:'Verás «Deshabilitado en este entorno» o «No disponible para tu rol o empresa»; depende de tu rol y de lo que active tu empresa.'},
   {q:'¿Qué incluye Desarrollo profesional?',a:'Tu onboarding, el playbook de tu puesto, tus siguientes pasos de carrera y la evidencia que puedes mostrar, calculados con tu práctica real. También hay Movilidad interna.'},
   {q:'¿Mis resultados son públicos?',a:'No. Son privados y no equivalen a un título, certificado ni evaluación laboral.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre Desarrollo integral.','Elige una herramienta y pulsa «Abrir módulo».']}]},
 {slug:'skillproof-verificable',audience:'aprendizaje',title:'Cómo solicitar y compartir una SkillProof verificable',
  summary:'Convierte evidencias validadas en una prueba revisada por otra persona y compártela con enlaces que caducan.',
  keywords:['skillproof','prueba verificable','enlace de verificación','revocar enlace','solicitar revisión'],
  faqs:[
   {q:'¿Qué es una SkillProof?',a:'Es una validación humana de evidencias de aprendizaje, revisada por una persona independiente. No es una certificación formal ni una simulación.'},
   {q:'¿Cómo solicito una SkillProof?',a:'En «Competencias que puedes solicitar» elige la competencia y pulsa «Solicitar revisión». Requiere al menos 2 evidencias validadas por otra persona, de casos distintos.'},
   {q:'¿Cómo comparto mi SkillProof?',a:'Una vez validada, pulsa «Crear enlace para compartir» y copia el enlace en ese momento: por seguridad no vuelve a mostrarse. Hay máximo 5 enlaces activos por SkillProof.'},
   {q:'¿Cómo retiro un enlace de SkillProof?',a:'En «Enlaces» pulsa «Revocar enlace». Los enlaces también caducan solos.'},
   {q:'¿Cómo reviso las SkillProof de mi equipo?',a:'En «Revisiones pendientes de tu equipo» elige «Aprobar» o «No aprobar» con un motivo. No puedes aprobar evidencias que tú mismo revisaste.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre SkillProof (disponible cuando perteneces a una organización).','Solicita revisión de una competencia elegible.','Cuando esté validada, crea un enlace para compartir.']}]},
 {slug:'decisiones-profesionales-faro',audience:'aprendizaje',title:'Cómo resolver el caso Decisiones profesionales · Faro',
  summary:'Ocho retos con restricciones reales: decide, justifica y guarda tu entrega para revisión humana.',
  keywords:['decisiones profesionales','faro','evaluación avanzada','reto','entrega para revisión','caso sintético'],
  faqs:[
   {q:'¿Qué es Decisiones profesionales · Faro?',a:'Ocho retos con restricciones reales, alternativas defendibles y consecuencias, en un caso sintético. Debes fundamentar con datos, reconocer costos y definir cómo verificar el resultado.'},
   {q:'¿Cómo avanzo al siguiente reto?',a:'Elige tu estrategia, escribe tus hechos, el costo de la alternativa y la verificación, pulsa «Confirmar decisión» y luego «Continuar al siguiente reto».'},
   {q:'¿Cómo guardo mi entrega?',a:'Al final pulsa «Guardar entrega para revisión». Debes aceptar compartirla con los revisores autorizados de tu compañía.'},
   {q:'¿Me dan una calificación o certificado al terminar?',a:'No automáticamente. La puntuación de opciones no califica tu razonamiento escrito: un manager o supervisor autorizado debe validar las competencias.'},
   {q:'¿Puedo reiniciar el caso?',a:'Sí, con «Reiniciar caso». No escribas datos de clientes reales.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre el caso desde tus cursos.','Resuelve cada reto con su justificación.','Guarda la entrega para revisión humana.']}]},
 {slug:'dashboard-ruta-de-aprendizaje',audience:'aprendizaje',title:'Cómo leer mi panel de ruta de aprendizaje',
  summary:'Consulta tu avance por niveles, tus competencias, tu diploma y tu certificación.',
  keywords:['dashboard','mi ruta','mapa de carrera','mis competencias','ruta técnica','niveles','certificación'],
  faqs:[
   {q:'¿Dónde veo cómo voy en mi ruta?',a:'En el panel «Así vas en tu ruta», con tu avance por niveles, «Mapa de carrera» y «Mis competencias».'},
   {q:'¿Cómo entro a un nivel?',a:'Pulsa «Entrar al nivel» (o «Repasar nivel» si ya lo completaste). Si ves «Requiere plan», ese nivel depende de tu plan.'},
   {q:'¿Qué pasa cuando completo los 15 niveles?',a:'Al completar los 15 niveles y aprobar la evaluación final, el panel muestra «Tu certificación Garciloga está disponible» con el botón «Ver certificado».'},
   {q:'¿Cómo veo el estado de mi suscripción o pago?',a:'El panel avisa si el checkout está en verificación, si hubo un problema con tu último pago o si tu suscripción está programada para cancelarse.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre tu panel de ruta.','Revisa tus niveles y el diploma del bloque.','Pulsa «Entrar al nivel» para continuar.']}]}
];
