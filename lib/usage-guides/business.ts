import type {UsageGuide} from './types.ts';

/**
 * Business Operations, Business Intelligence y Nara sobre Knowledge. Texto tomado de
 * app/business/operations, app/business/intelligence y lib/business-operations/i18n.ts.
 * Solo se muestran a empresas con esos módulos habilitados.
 */
export const businessGuides:UsageGuide[]=[
 {slug:'business-operations',audience:'lider',title:'Cómo usar Business Operations: transferencias, procesos, incorporaciones y cobertura',
  summary:'Handoff, Operations, Team Pulse, Onboarding y Coverage para empresas con Business Operations habilitado.',
  keywords:['business operations','handoff','transferencia de trabajo','proceso','plantilla de proceso','team pulse','coverage','puesto crítico','hito 30/60/90','escalar vencidas'],
  faqs:[
   {q:'¿Cómo creo un Handoff para entregar mi trabajo a otra persona?',a:'En Business Operations abre «Handoff», llena «Nueva transferencia» con título, «Responsable entrante» y fecha límite, y pulsa «Crear». Agrega los elementos del checklist y pulsa «Enviar». La otra persona pulsa «Confirmar recepción» o «Marcar incompleta» con un motivo.'},
   {q:'¿Cómo inicio un proceso desde una plantilla en Business Operations?',a:'Una persona líder guarda la «Plantilla reutilizable» en «Operations» y después llena «Iniciar proceso desde plantilla» y pulsa «Iniciar». Cada paso se convierte en una tarea con responsable, fecha y dependencias.'},
   {q:'¿Cuándo avisa Business Operations de una tarea vencida?',a:'La revisión automática corre una vez al día y avisa como máximo una vez por elemento y por día. Incluye tareas, transferencias, incorporaciones y artículos por revisar. Una persona líder también puede pulsar «Revisar plazos y escalar vencidas» en «Resumen».'},
   {q:'¿Cómo enlazo una tarea de Onboarding con un hito 30/60/90?',a:'En la incorporación, abre «Enlazar con un hito 30/60/90» en la tarea, elige el hito y pulsa «Guardar». Al confirmarlo en Onboarding o en Personas aparece confirmado en los dos lados, con el nombre de quien lo confirmó. Solo puede confirmarlo quien ya tenía permiso.'},
   {q:'¿Cómo registro los suplentes de un puesto crítico en Coverage?',a:'Una persona líder abre «Coverage», llena «Mapear puesto crítico», elige uno o varios «Suplentes designados» y pulsa «Guardar». Coverage sugiere y alerta; nunca cambia puestos ni asignaciones por sí solo.'},
   {q:'¿Qué mide Team Pulse?',a:'Carga, tareas abiertas, vencidas y bloqueadas, y ausencias registradas en Garciloga. Lo ven solo las personas líderes. No mide bienestar, emociones ni salud. «Registrar corte de hoy» guarda las cifras para compararlas después.'}
  ],
  sections:[
   {heading:'Quién puede usar Business Operations',paragraphs:['Tu empresa necesita tener el módulo habilitado. Cada persona ve lo que le corresponde por su rol; las personas líderes ven además «Team Pulse» y el enlace «Descargar reporte CSV».']},
   {heading:'Aprobaciones',paragraphs:['Cuando una tarea requiere aprobación, la persona responsable pulsa «Solicitar aprobación» y otra persona líder pulsa «Completar / aprobar».']}
  ]},
 {slug:'business-intelligence',audience:'lider',title:'Cómo usar Business Intelligence: calidad, clientes, oportunidades, Voice y servicios',
  summary:'Quality, Customer Health, Talent Match, Process Intelligence, Voice y Business Services con datos registrados por tu empresa.',
  keywords:['business intelligence','quality','customer health','talent match','process intelligence','voice','business services','revisión de calidad'],
  faqs:[
   {q:'¿Quién puede leer mi comentario de Voice?',a:'Si no marcas «Compartir explícitamente con líderes de mi organización», solo tú puedes leerlo. Si la marcas, también lo leen las personas líderes de tu empresa. Tu autoría queda registrada: Voice no es anónimo.'},
   {q:'¿Cómo registro una revisión de calidad en Quality?',a:'Una persona líder elige la «Tarea observada» y el «Resultado», escribe la «Evidencia o motivo» y pulsa «Guardar revisión». Las tareas vienen de Business Operations.'},
   {q:'¿Cómo expreso interés en una oportunidad de Talent Match?',a:'Abre «Talent Match» y pulsa «Me interesa» en la oportunidad. Verás «Interés registrado». No es una postulación ni garantiza el puesto. Las personas líderes publican oportunidades y pulsan «Cerrar» cuando terminan.'},
   {q:'¿Cómo pido un servicio en Business Services?',a:'Elige el «Tipo de solicitud», escribe el «Asunto» y la «Necesidad y alcance», y pulsa «Crear solicitud». Registrarla no genera un cobro ni un contrato. Una persona líder la marca «En curso» o «Resuelta».'},
   {q:'¿Cómo registro la situación de un cliente en Customer Health?',a:'Una persona líder escribe la «Referencia de cliente», elige la «Situación documentada», agrega la «Evidencia o fuente» y pulsa «Registrar observación». La situación la decide una persona, no un cálculo automático.'},
   {q:'¿De dónde salen las cifras de Process Intelligence?',a:'De las tareas reales registradas en Business Operations: observadas, completadas, vencidas abiertas y pendientes de aprobación. No miden satisfacción, productividad individual ni retorno financiero.'}
  ],
  sections:[
   {heading:'Quién puede usar Business Intelligence',paragraphs:['Tu empresa necesita tener el módulo habilitado. Quality, Customer Health y Process Intelligence son para personas líderes. Talent Match, Voice y Business Services están abiertos a todo el equipo.']}
  ]},
 {slug:'nara-y-knowledge',audience:'empleado',title:'Cómo preguntarle a Nara sobre los artículos de Knowledge de mi empresa',
  summary:'Consulta los artículos publicados por tu empresa en Business Knowledge y abre la fuente de cada respuesta.',
  keywords:['knowledge','artículos de mi empresa','procedimientos internos','manual interno','nara de mi empresa','publicar artículo','base de conocimiento'],
  faqs:[
   {q:'¿Cómo le pregunto a Nara sobre los artículos de Knowledge de mi empresa?',a:'En Business Operations abre «Knowledge», escribe tu duda en «Pregúntale a Nara sobre tu empresa» y pulsa «Preguntar». Verás el fragmento literal del artículo y su enlace. Tu empresa necesita tener Business Operations habilitado.'},
   {q:'¿Qué artículos de Knowledge puede consultar Nara?',a:'Solo los artículos publicados de tu empresa que tú puedes ver. No usa borradores ni artículos de otras empresas, y los marcados «Sólo líderes» solo aparecen a las personas líderes.'},
   {q:'¿Qué pasa si Nara no encuentra un artículo de Knowledge sobre mi duda?',a:'Te dice que no encontró evidencia suficiente y no inventa una respuesta. Prueba con otras palabras o pregunta a tu líder.'},
   {q:'¿Cómo publico un artículo en Knowledge?',a:'Llena «Nuevo documento» en «Knowledge» y pulsa «Crear». Después pulsa «Enviar a revisión». Una persona líder distinta de quien lo escribió pulsa «Aprobar y publicar»; quien administra la empresa también puede publicar lo suyo.'},
   {q:'¿Se guarda lo que le pregunto a Nara en Knowledge?',a:'No. La pregunta a Nara en Knowledge no se guarda. Aun así, no escribas contraseñas, códigos ni datos de pago: Nara rechaza esas preguntas.'}
  ],
  sections:[
   {heading:'Dos lugares distintos para preguntar',paragraphs:['La Nara del Centro de ayuda responde solo con páginas públicas de Garciloga y nunca consulta artículos de empresas. Los artículos de tu empresa se consultan únicamente en «Knowledge», con tu sesión iniciada.']}
  ]}
];
