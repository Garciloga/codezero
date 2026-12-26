import type {UsageGuide} from './types.ts';

/** Desempeño (app/desempeno, app/retro). Texto tomado de las pantallas de app/desempeno y app/retro. */
export const performanceGuides:UsageGuide[]=[
 {slug:'ciclos-de-evaluacion-90-180-360',audience:'administrador',title:'Cómo crear un ciclo de evaluación 90°, 180° o 360°',
  summary:'Crea el ciclo, elige la modalidad incluida en tu plan, agrega participantes, asigna evaluadores, publícalo y consulta los resultados consolidados al cerrarlo.',
  keywords:['ciclo de evaluación','evaluación 360','evaluación 180','evaluación 90','modalidad','ponderaciones','participantes','evaluadores','publicar ciclo','cerrar ciclo','créditos 360'],
  faqs:[
   {q:'¿Cómo creo un ciclo de evaluación 360°?',a:'En Desempeño abre «Abrir el centro de ciclos 90°, 180° y 360° →». En «Nuevo ciclo» elige la modalidad, escribe el «Nombre del ciclo», las fechas y las «Ponderaciones», y pulsa «Crear borrador». La modalidad 360° solo aparece si está incluida en el plan de tu empresa.'},
   {q:'¿Qué diferencia hay entre 90°, 180° y 360°?',a:'90° es solo la evaluación del líder. 180° suma la autoevaluación. 360° suma pares, reportes directos y, si lo activas, evaluadores externos. Las ponderaciones de las fuentes deben sumar 100.'},
   {q:'¿Cómo agrego participantes y evaluadores a un ciclo?',a:'Dentro del borrador usa «Agregar participantes» (por colaboradores individuales, equipo, departamento, puesto o toda la organización). Después pulsa «Generar asignaciones según la modalidad» o «Asignar evaluador» para agregar uno manualmente. Cada persona necesita un evaluador tipo líder antes de publicar.'},
   {q:'¿Cómo publico un ciclo de evaluación?',a:'Pulsa «Publicar ciclo». Al publicar se congelan la modalidad, las ponderaciones, los participantes y su puesto, y se notifica a los evaluadores. Un ciclo 360° consume primero un ciclo incluido en el plan y después un paquete comprado con capacidad suficiente.'},
   {q:'¿Cuándo veo los resultados consolidados de un ciclo 360°?',a:'Al pulsar «Cerrar ciclo». Los resultados por grupo solo aparecen con al menos 5 personas evaluadas y las fuentes anónimas requieren 3 respuestas. Puedes descargarlos con «Exportar CSV» o «Exportar Excel».'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre el centro de ciclos desde Desempeño.','Crea el borrador con modalidad, fechas y ponderaciones.','Agrega participantes y genera o asigna evaluadores.','Pulsa «Publicar ciclo».','Da seguimiento al avance y pulsa «Cerrar ciclo» al terminar.']},
   {heading:'Quién puede usarlo',paragraphs:['Owner o administración de la empresa con el módulo de Desempeño. Las modalidades y los ciclos 360° incluidos dependen del plan contratado por tu empresa.']}
  ]},
 {slug:'evaluadores-externos',audience:'administrador',title:'Cómo invitar evaluadores externos a una evaluación de desempeño',
  summary:'Invita por correo a clientes, proveedores o consultores, individualmente o en lote, con formulario configurable, renovación y revocación.',
  keywords:['evaluador externo','evaluación externa','invitar cliente','retroalimentación externa','invitación','renovar invitación','revocar invitación','formulario externo'],
  faqs:[
   {q:'¿Cómo invito a un cliente a evaluar a un colaborador?',a:'En Desempeño › Evaluadores externos elige el ciclo y la persona evaluada, escribe el correo y el tipo de relación y envía la invitación. Recibe un enlace privado de un solo uso. El ciclo debe permitir evaluadores externos.'},
   {q:'¿Puedo invitar a varias personas externas a la vez?',a:'Sí. Usa el modo en lote y pega un correo por línea. Los correos de personas de tu empresa no se aceptan como externos.'},
   {q:'¿Qué hago si una invitación externa venció?',a:'Pulsa «Renovar» para generar un enlace nuevo. Puedes renovarla hasta 5 veces; también puedes revocarla en cualquier momento. Al cerrar el ciclo se revocan las pendientes.'},
   {q:'¿Cuándo se ven las respuestas externas?',a:'Solo al cerrar el ciclo y con al menos 3 respuestas. Se muestran como promedio por pregunta y se integran al resultado global con el peso externo del ciclo.'}
  ],
  sections:[{heading:'Quién puede usarlo',paragraphs:['Owner o administración de la empresa. Los formularios externos son configurables por empresa.']}]},
 {slug:'objetivos-y-planes-de-desarrollo',audience:'empleado',title:'Cómo registrar el avance de mis objetivos y planes de desarrollo',
  summary:'Objetivos de desarrollo, mejora, carrera u OKR con resultados clave, aprobación del líder, avances, evidencias y comentarios.',
  keywords:['objetivos','OKR','plan de desarrollo','plan de mejora','resultados clave','registrar avance','evidencia','aprobación de objetivos'],
  faqs:[
   {q:'¿Cómo registro el avance de un resultado clave?',a:'En Mi plan de desarrollo abre «Registrar avance» debajo del resultado clave, escribe el valor actual, elige el estado (En curso, En riesgo, Atrasado o Logrado), agrega una nota si quieres y pulsa «Registrar avance».'},
   {q:'¿Por qué mi objetivo dice «En aprobación»?',a:'Tu líder revisa y aprueba los objetivos antes de activarlos. Si pide cambios verás «Cambios solicitados» con su nota; ajusta el objetivo y vuelve a «Enviar a aprobación».'},
   {q:'¿Cómo adjunto una evidencia a mi objetivo?',a:'En «Evidencias» elige «Enlace» (https) o «Archivo» (PDF, imagen u Office, máximo 10 MB), escribe un título, elige el resultado clave o «Todo el objetivo» y pulsa «Agregar evidencia».'},
   {q:'¿Quién puede ver mis objetivos?',a:'Tú, el responsable del objetivo, tu líder y la administración de tu empresa.'}
  ],
  sections:[{heading:'Ciclo de vida',paragraphs:['Un objetivo pasa por Borrador, En aprobación, Activo o En riesgo, y termina Cumplido, Cancelado o Archivado. Los objetivos cerrados quedan en «Cerrados y archivados».']}]},
 {slug:'analitica-y-carrera-de-desempeno',audience:'lider',title:'Cómo ver la analítica de desempeño, las brechas y la preparación de carrera de mi equipo',
  summary:'Tableros ejecutivo y de líder, historial individual, formación recomendada desde las brechas y análisis de preparación con revisión humana.',
  keywords:['analítica de desempeño','mapa de calor','historial de desempeño','brechas','skills gap','asignar formación','preparación de carrera','prisma','exportar pdf'],
  faqs:[
   {q:'¿Dónde veo la evolución del desempeño de mi equipo?',a:'En Desempeño, abre «Gráficas y resultados» y selecciona «Analítica de mi equipo». Si tienes acceso ejecutivo, elige «Vista de líder». Puedes filtrar por agrupación, modalidad y fechas. Solo se muestran grupos con 5 o más personas evaluadas en ciclos cerrados.'},
   {q:'¿Cómo exporto la analítica de desempeño?',a:'Al final de la analítica pulsa «Descargar CSV», «Descargar Excel» o «Exportar PDF». Cada descarga queda registrada en la auditoría.'},
   {q:'¿Cómo asigno formación a partir de una brecha?',a:'En Desempeño, selecciona al colaborador en «Gráficas y resultados» y pulsa «Aplicar». Abre «Skills Gap Analysis» y, en «Formación recomendada», pulsa «Asignar formación», elige la fecha límite y, si quieres, un plan, y pulsa «Asignar». La actividad aparece en su Academia y el historial mide el nivel antes y después.'},
   {q:'¿Dónde veo la gráfica de mi resultado global por ciclo?',a:'En Desempeño, abre «Historial»: en «Resultado global por ciclo» una barra muestra el resultado de cada ciclo ya cerrado. Los ciclos que siguen abiertos aparecen como «—» porque el resultado se publica al cerrar el ciclo.'},
   {q:'¿Cómo funciona la preparación de carrera?',a:'En «Gráficas y resultados» de Desempeño, abre «Preparación de carrera» y elige el puesto objetivo y pulsa «Analizar». Verás la cobertura ponderada, la banda y por qué se obtuvo ese resultado. Es un apoyo: la recomendación queda pendiente hasta que un líder o administración la acepta o rechaza con una justificación.'}
  ],
  sections:[{heading:'Confidencialidad',paragraphs:['Las respuestas de pares, reportes directos y externos solo se muestran agregadas con al menos 3 respuestas y, en 360°, al cerrar el ciclo.']}]},
 {slug:'reuniones-1-a-1-performance',audience:'empleado',title:'Cómo usar las reuniones 1:1 desde Performance',
  summary:'Prepara una agenda privada, propone reuniones con tu responsable o colaboradores y valida acuerdos cuando la programación esté habilitada.',
  keywords:['reuniones 1:1','one-on-one','performance','agenda privada','acuerdos','confirmar reunión'],
  faqs:[
   {q:'¿Dónde encuentro las reuniones 1:1 en Performance?',a:'En Desempeño, abre «Gráficas y resultados» y pulsa «Reuniones 1:1». Puedes preparar una agenda privada y, si la programación está habilitada, proponer conversaciones con tu líder o colaboradores.'},
   {q:'¿Cómo propongo una reunión 1:1?',a:'En «Proponer una conversación», elige la persona, fecha y hora UTC, escribe los objetivos y opcionalmente un enlace de videollamada. Pulsa «Enviar invitación para confirmar». La otra persona debe pulsar «Confirmar reunión».'},
   {q:'¿Cómo cierro los acuerdos de una reunión 1:1?',a:'El líder usa «Proponer o actualizar acuerdos» para redactarlos. El colaborador pulsa «Validar acuerdos y cerrar» cuando esté de acuerdo.'},
   {q:'¿Quién puede consultar una reunión 1:1?',a:'Solo los participantes autorizados de la organización activa pueden consultar sus reuniones. La agenda privada permanece en el navegador y no se guarda ni envía automáticamente.'},
   {q:'¿Se crea automáticamente la videollamada de una reunión 1:1?',a:'No. Puedes introducir un enlace HTTPS de Google Meet, Teams o Zoom. La reunión no se sincroniza con calendarios externos.'}
  ],sections:[{heading:'Disponibilidad',paragraphs:['La programación requiere que la empresa tenga habilitada la función. Si no está disponible, puedes preparar y copiar la agenda privada.']}]}
];
