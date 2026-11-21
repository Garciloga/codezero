import type {UsageGuide} from './types.ts';

/**
 * Fase 3 · Team leaders y managers. Texto tomado de app/asistencia/ausencias, app/time-off,
 * app/asistencia/equipo, app/documentos, app/one-on-one, app/desempeno, app/offboarding,
 * app/primeros-pasos y app/plan-90. Lo que cada persona puede hacer depende de su rol y
 * de la configuración de su empresa.
 */
export const leaderGuides:UsageGuide[]=[
 {slug:'aprobar-ausencias-del-equipo',audience:'lider',title:'Cómo aprobar o rechazar las ausencias de mi equipo',
  summary:'Revisa las solicitudes de Time Off de tu equipo y delega tu aprobación durante una ausencia.',
  keywords:['aprobar ausencias','aprobar vacaciones','rechazar solicitud','aprobaciones','delegar aprobación','time off equipo','responsable directo'],
  faqs:[
   {q:'¿Cómo apruebo las vacaciones de mi equipo?',a:'Abre «Aprobaciones y delegaciones» en Time Off, revisa la solicitud y pulsa «Aprobar». Si tu empresa exige otra etapa, verás «Primera aprobación registrada. Pendiente de Recursos Humanos».'},
   {q:'¿Cómo rechazo una solicitud de ausencia?',a:'Pulsa «Rechazar» en la solicitud y escribe el motivo del rechazo. La reserva de días se libera y la persona ve el motivo.'},
   {q:'¿Cómo delego mis aprobaciones si me ausento?',a:'En «Delegar aprobaciones durante una ausencia» elige a un responsable de la empresa, indica cuándo «Comienza» y «Termina», escribe el motivo y pulsa «Registrar delegación». Solo concede aprobación de responsable directo, nunca de Recursos Humanos.'},
   {q:'¿Cómo revoco una delegación?',a:'En «Delegados de aprobación temporales» revócala indicando un motivo de al menos 10 caracteres. El historial se conserva y el acceso queda invalidado.'},
   {q:'¿Por qué no puedo aprobar una solicitud?',a:'Puede ser que no tengas autorización para esa solicitud, que sea tuya (la revisa otra persona) o que haya cambiado el responsable del empleado; Recursos Humanos puede reasignarla.'}
  ],
  sections:[
   {heading:'Pasos para aprobar',steps:['Abre Time Off › «Aprobaciones y delegaciones».','Revisa tipo de ausencia, fechas y saldo de la solicitud.','Pulsa «Aprobar» o «Rechazar» (con motivo).']},
   {heading:'Quién aprueba',paragraphs:['Depende de la política de tu empresa: puede aprobar solo el responsable directo o también Recursos Humanos como segunda etapa. Tu administrador define el flujo.']}
  ]},
 {slug:'asistencia-del-equipo',audience:'lider',title:'Cómo ver la asistencia de mi equipo',
  summary:'Consulta quién está en turno, las anomalías por resolver y el historial de cada persona.',
  keywords:['asistencia del equipo','quién está en turno','anomalías','historial de asistencia','periodo de nómina','cierre de periodo','equipo'],
  faqs:[
   {q:'¿Dónde veo la asistencia de mi equipo?',a:'En «Asistencia del equipo»: muestra quién está en turno, las anomalías por resolver, las correcciones pendientes y el cierre de nómina.'},
   {q:'¿Cómo reviso las horas de una persona a mi cargo?',a:'En el tablero del equipo, en la lista de personas con historial, pulsa «Ver historial» junto a su nombre.'},
   {q:'¿Cómo resuelvo una anomalía de asistencia?',a:'En la lista de anomalías pendientes selecciona las que corresponda y resuélvelas con «Justificar», «Aprobar y pagar», «Aprobar sin pago» o «Rechazar». Las que dicen «Bloquea aprobación» deben resolverse antes del cierre.'},
   {q:'¿Cómo cierro el periodo de nómina?',a:'En «Periodo de nómina» pulsa «Cerrar periodo y exportar». El cierre es definitivo: después solo habrá ajustes retroactivos.'},
   {q:'¿Cómo descargo el reporte del periodo?',a:'Pulsa «Descargar CSV» en el periodo de nómina. Si falló la exportación usa «Reintentar exportación».'},
   {q:'¿Cómo reviso entradas registradas sin conexión?',a:'En la bandeja de entradas provisionales usa «Confirmar revisión» o «Disputar entrada» (con motivo). Confirmar no modifica las horas trabajadas.'}
  ],
  sections:[
   {heading:'Qué encuentras',paragraphs:['El tablero muestra quién está en turno, turnos abiertos, anomalías, alertas de tope de horas extra y los periodos de nómina con las firmas de cada persona. Si no ves una persona, no está dentro de tus reportes directos o tu rol es solo de consulta.']},
   {heading:'Aprobar horas de un periodo',paragraphs:['Cuando la persona firmó sus horas, aprueba la hoja con «Aprobar». Si hay que corregir algo, usa «Reabrir con motivo» y la persona deberá volver a firmar.']}
  ]},
 {slug:'horas-extra-y-correcciones-del-equipo',audience:'lider',title:'Cómo autorizar horas extra y correcciones de mi equipo',
  summary:'Resuelve las solicitudes de horas extra y las correcciones de asistencia que te asignaron.',
  keywords:['autorizar horas extra','inbox de horas extra','corrección de asistencia','aprobador','tope de horas extra'],
  faqs:[
   {q:'¿Dónde autorizo las horas extra de mi equipo?',a:'En «Inbox de horas extra», dentro de Asistencia del equipo. Ahí resuelves las solicitudes pendientes que te asignaron.'},
   {q:'¿Por qué no puedo resolver una solicitud de horas extra?',a:'Solo puedes resolver etapas asignadas a ti. El segundo y tercer aprobador reciben la solicitud después de la autorización anterior.'},
   {q:'¿Cómo sé si alguien está cerca del tope de horas extra?',a:'En «Dashboard · Horas extra por empleado» verás «Cerca del tope» o «Tope alcanzado» junto a cada persona, además de las horas aprobadas futuras.'},
   {q:'¿Quién revisa mi propia solicitud?',a:'Otro supervisor. Si la solicitud es tuya verás «Tu propia solicitud: la revisa otro supervisor».'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Asistencia › «Asistencia del equipo».','Entra al «Inbox de horas extra» y revisa fecha, horas y motivo.','Resuelve cada solicitud según el flujo de tu empresa.']}
  ]},
 {slug:'carpetas-y-documentos-del-equipo',audience:'lider',title:'Cómo gestionar carpetas y documentos de mi equipo',
  summary:'Abre el archivero de cada persona, crea carpetas, sube documentos y pide acuses o firmas.',
  keywords:['archivero','carpetas','documentos del equipo','pedir firma','pedir acuse','subir documento','bloquear documento'],
  faqs:[
   {q:'¿Dónde veo los documentos de mi equipo?',a:'En «Archiveros del equipo» (Documentos). Con «Buscar persona» abres el archivero de cada integrante de tu equipo directo.'},
   {q:'¿Cómo creo una carpeta?',a:'Dentro del archivero escribe el nombre y pulsa «Crear carpeta». Las carpetas llegan hasta 3 niveles y el nombre tiene de 1 a 80 caracteres, sin diagonales.'},
   {q:'¿Cómo se organizan documentos por empleado?',a:'Abre Documentos › «Archiveros del equipo» y selecciona una persona. El archivero separa los documentos por empleado, con carpetas que el responsable autorizado puede crear, renombrar o archivar. El gerente o supervisor solo ve su equipo directo; un administrador puede ver personas de su organización según permisos.'},
   {q:'¿Cómo subo un documento al archivero de una persona?',a:'Usa el botón de subir archivo dentro del archivero. Se aceptan PDF, Word, Excel, JPG, PNG o HEIC, con un tamaño máximo según tu rol.'},
   {q:'¿Cómo pido a un colaborador que firme o acuse un documento?',a:'Sube el documento y luego, en «Pedir acuse o firma», elige el documento y «Qué necesitas» (Acuse de recibo o Firma electrónica simple) y pulsa «Enviar solicitud».'},
   {q:'¿Quién puede borrar un documento con firma pendiente?',a:'Nadie mientras exista la solicitud: el documento queda visible para la persona y bloqueado, y lo que se firma es esa versión exacta.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Documentos › «Archiveros del equipo».','Busca a la persona y abre su archivero.','Crea carpetas, sube el documento y, si hace falta, pide acuse o firma.']},
   {heading:'Seguimiento',paragraphs:['En «Firmas y acuses» ves quién ya firmó, quién falta y qué venció, y puedes abrir el comprobante de cada documento completado. El archivero registra la actividad (subir, descargar, mover, bloquear o firmar).']}
  ]},
 {slug:'one-on-one',audience:'lider',title:'Cómo preparar una conversación uno a uno',
  summary:'Prepara una agenda estructurada para tu one-on-one y solicita feedback 180°.',
  keywords:['one on one','uno a uno','1:1','conversación de desarrollo','agenda','feedback 180','acuerdos'],
  faqs:[
   {q:'¿Cómo preparo un uno a uno?',a:'En «One-on-One · conversaciones de desarrollo» llena: Objetivo para conversar, Qué observé y qué evidencia tengo, Qué apoyo necesito y Próximo acuerdo propuesto.'},
   {q:'¿Cómo comparto la agenda de mi one-on-one?',a:'Pulsa «Copiar agenda a mi dispositivo» y compártela cuando tú decidas. El borrador es local: no se guarda ni se envía a tu líder.'},
   {q:'¿Cómo pido feedback 180° a mi líder?',a:'Escribe el tema en «Tema y situación que quiero revisar con mi líder» y pulsa «Enviar solicitud de feedback». Requiere tener un líder asignado y no programa una reunión automáticamente.'},
   {q:'¿Dónde veo los acuerdos y planes de desarrollo?',a:'Pulsa «Ver acuerdos y planes de desarrollo» en la misma pantalla.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre One-on-One.','Escribe tu agenda sin datos confidenciales.','Copia la agenda y compártela en la conversación.']},
   {heading:'Importante',paragraphs:['Es solo una agenda privada: para registrar una evaluación, feedback o mentoría interna usa el módulo empresarial autorizado.']}
  ]},
 {slug:'offboarding-checklist',audience:'lider',title:'Cómo gestionar una salida con el checklist de offboarding',
  summary:'Inicia el checklist de salida, comparte tareas con la persona y cierra la salida.',
  keywords:['offboarding','salida','baja','checklist de salida','finiquito','traspaso','entrevista de salida'],
  faqs:[
   {q:'¿Cómo inicio la salida de una persona?',a:'En «Checklist de salida» pulsa «Iniciar una salida», elige a la persona y pulsa «Crear checklist con tareas sugeridas».'},
   {q:'¿Por qué no puedo iniciar una salida?',a:'Necesitas la concesión de bajas sobre tu equipo; un administrador puede dártela. Verás «Todavía no puedes gestionar la salida de nadie».'},
   {q:'¿La persona ve el checklist de inmediato?',a:'No. Queda en preparación hasta que pulses «Compartir con la persona»; entonces verá solo las tareas que le tocan y no podrás deshacerlo.'},
   {q:'¿Cómo marco una tarea del checklist?',a:'Pulsa «Marcar hecha». Si no aplica, usa «Omitir tarea» con un «Motivo para omitir».'},
   {q:'¿Cómo cierro la salida?',a:'Pulsa «Cerrar salida» después de resolver o justificar las tareas obligatorias pendientes. También puedes «Cancelar salida»; las tareas quedan como historial.'}
  ],
  sections:[
   {heading:'Qué cubre',paragraphs:['Equipo, accesos, traspaso, entrevista de salida y finiquito, cada uno con responsable y fecha. Puedes «Agregar una tarea» y marcarla como obligatoria para poder cerrar la salida.']}
  ]},
 {slug:'onboarding-primeros-pasos',audience:'lider',title:'Cómo usar la guía de primeros pasos y bienvenida',
  summary:'Recorre en diez minutos tu equipo, prioridades, evidencias y programas disponibles.',
  keywords:['onboarding','primeros pasos','bienvenida','guía de bienvenida','recorrido','nuevo ingreso'],
  faqs:[
   {q:'¿Dónde está la guía de primeros pasos?',a:'En «Mis primeros pasos»: «Tu primer recorrido», diez minutos para encontrar valor, con pasos sugeridos según tu cuenta y organización.'},
   {q:'¿Cómo completo la bienvenida?',a:'En el menú de Orientación y primeros pasos pulsa «Completar bienvenida» o «Ver guía de bienvenida».'},
   {q:'¿Qué incluye el recorrido de primeros pasos?',a:'Reconocer tu equipo, identificar prioridades, consultar la evidencia mensual, explorar tus puestos, descubrir tu punto de partida y conocer tu pasaporte.'},
   {q:'¿Los primeros pasos cambian mis permisos?',a:'No. La guía no cambia permisos ni registra tus elecciones.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre «Mis primeros pasos».','Sigue cada tarjeta: Ver mi equipo, Ver sugerencias, Abrir reporte, Explorar programas, Mi diagnóstico con evidencia, Abrir pasaporte.']}
  ]},
 {slug:'plan-de-90-dias',audience:'lider',title:'Cómo usar mi GrowthPlan de 90 días',
  summary:'Consulta una propuesta de desarrollo a 90 días basada en tus competencias revisadas.',
  keywords:['plan de 90 días','growthplan','plan personal','objetivos sugeridos','desarrollo','puntos de revisión'],
  faqs:[
   {q:'¿Dónde veo mi plan de 90 días?',a:'En «GrowthPlan · 90 días». Es una propuesta de desarrollo basada en tus competencias revisadas.'},
   {q:'¿El plan de 90 días se guarda o es oficial?',a:'No. Es una guía calculada en esa sesión, no un plan persistido o aprobado; una meta sugerida no equivale a un objetivo asignado ni a una calificación laboral.'},
   {q:'¿Qué incluye mi plan de 90 días?',a:'Competencias demostradas, objetivos sugeridos con el nivel de referencia de tu ruta y tres puntos de revisión a lo largo de los 90 días.'},
   {q:'¿Por qué mi plan está vacío?',a:'Si no hay un perfil de puesto con metas publicadas, primero elige una ruta. Si no se pueden leer tus evidencias, no se muestra un plan.'},
   {q:'¿Qué hago después de ver mi plan?',a:'Usa «Continuar formación» o «Explorar opciones de carrera».'}
  ],
  sections:[
   {heading:'Los tres puntos de revisión',steps:['Revisa evidencias actuales, elige un objetivo y registra por qué es importante.','Practica decisiones y entrega evidencia propia; solicita revisión cuando corresponda.','Revisa los resultados disponibles y adapta el siguiente plan de desarrollo.']}
  ]},
 {slug:'analitica-orbit',audience:'lider',title:'Cómo usar la Analítica de desarrollo',
  summary:'Avance asignado, actividades completadas, competencias con evidencia y actividades pendientes.',
  keywords:['analítica','analytics','avance asignado','prisma analytics','mapa de decisiones','orbit x'],
  faqs:[
   {q:'¿Qué indicadores muestra la Analítica?',a:'Avance asignado, actividades completadas, competencias con evidencia y actividades pendientes, dentro del alcance autorizado de tu rol.'},
   {q:'¿Por qué dice «Acceso restringido»?',a:'Los datos empresariales solo se muestran a quien tiene el alcance autorizado; las demás personas ven «Mi desarrollo profesional».'},
   {q:'¿Qué hago si la Analítica dice que los datos no están disponibles?',a:'Si ves «Los datos empresariales autorizados no están disponibles» o «No fue posible consultar la información personal», vuelve a intentar más tarde o abre un ticket en Soporte.'},
   {q:'¿La Analítica incluye datos de Prisma en las competencias?',a:'No: las competencias con evidencia usan el modelo canónico y no incluyen Prisma.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre Analítica.','Elige la sección y aplica filtros de alcance.']}]},
 {slug:'simulaciones-compartidas-prisma',audience:'lider',title:'Cómo ver las simulaciones Prisma que comparte mi equipo',
  summary:'Revisa cómo terminaron las simulaciones que cada persona decidió compartir contigo, su punto de no retorno y las competencias que practicó.',
  keywords:['simulaciones compartidas','prisma','simulador','resultados del simulador','resultados del equipo','compartir resultados','punto de no retorno','líder','equipo'],
  faqs:[
   {q:'¿Dónde veo los resultados del simulador Prisma de las personas de mi equipo?',a:'En la página de tu equipo pulsa «Simulaciones compartidas · Prisma». Verás un resumen del equipo y, por persona, cada simulación compartida.'},
   {q:'¿Por qué no aparece la simulación de una persona de mi equipo?',a:'Solo aparecen simulaciones terminadas que la persona compartió con tu organización y que puedes ver por jerarquía, o porque eres owner o admin. Si deja de compartir, desaparece.'},
   {q:'¿Qué veo de cada simulación compartida?',a:'El escenario y el puesto, cómo terminó, el punto de no retorno, la industria, la dificultad, la situación de la industria y las competencias practicadas. No ves cada respuesta.'},
   {q:'¿Las simulaciones compartidas sirven para evaluar el desempeño?',a:'No. Son práctica: sirven para conversar sobre decisiones y no cuentan como evidencia de competencia. Cada consulta queda registrada.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre la página de tu equipo.','Pulsa «Simulaciones compartidas · Prisma».','Revisa el resumen del equipo y las simulaciones de cada persona.']}]},
 {slug:'evaluacion-de-desempeno',audience:'lider',title:'Cómo usar la evaluación de desempeño',
  summary:'Autoevaluación, evaluación de tu equipo, evaluaciones 360° entre compañeros, brechas de competencias y plan de desarrollo.',
  keywords:['evaluación de desempeño','autoevaluación','evaluar a mi equipo','evaluación 360','evaluación entre pares','skills gap','brechas de competencias','plan de desarrollo','abrir período de evaluación','ciclo de evaluación'],
  faqs:[
   {q:'¿Cómo hago mi autoevaluación de desempeño?',a:'En Evaluación de desempeño, tarjeta «Mi autoevaluación», pulsa «Iniciar evaluación». Califica cada competencia de tu puesto, agrega evidencia si quieres y usa «Guardar borrador» o «Enviar evaluación». Solo se puede mientras el ciclo esté abierto.'},
   {q:'¿Cómo evalúo a las personas de mi equipo?',a:'En «Mi equipo» aparece cada persona que te reporta. Pulsa «Iniciar evaluación» junto a su nombre, califica sus competencias y pulsa «Enviar evaluación». Si ya la empezaste, pulsa «Continuar».'},
   {q:'¿Cómo funcionan las evaluaciones 360° entre compañeros?',a:'Si el ciclo incluye 360°, en «Evaluaciones 360° de mi organización» puedes evaluar a compañeros autorizados y dar retroalimentación ascendente a tu líder. Los resultados de pares se muestran agregados cuando hay dos o más evaluaciones; no se comparten las evaluaciones individuales con la persona evaluada.'},
   {q:'¿Dónde veo mis brechas de competencias?',a:'Al enviar tu autoevaluación aparece «Ver mi Skills Gap». El análisis compara tu nivel actual (líder 50% · auto 20% · 360° 30%) con el nivel requerido por el puesto y marca las brechas críticas.'},
   {q:'¿Cómo creo un plan de desarrollo después de la evaluación?',a:'Desde «Mi plan de carrera» pulsa «Ver objetivos y resultados clave →» y luego «Nuevo objetivo». Define el objetivo, sus resultados clave con valor inicial y fecha límite, y pulsa «Activar plan».'},
   {q:'¿Cómo abro un período de evaluación para mi empresa?',a:'Solo responsables autorizados: en «Administrar ciclos de evaluación» escribe el «Nombre del período», las fechas y si incluye 360°, y pulsa «Abrir período». Para terminarlo usa «Cerrar período»; cerrar el ciclo impide guardar nuevas evaluaciones. Quién administra los ciclos depende de la política de tu empresa.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Evaluación de desempeño y elige el ciclo.','Haz tu autoevaluación y, si lideras un equipo, evalúa a cada persona.','Completa las evaluaciones 360° que te correspondan.','Revisa tu Skills Gap y crea tu plan de desarrollo.']},
   {heading:'Importante',paragraphs:['Cada evaluación usa las competencias del puesto asignado. Las fechas, quién evalúa a quién y si hay 360° dependen de cómo tu empresa configure el ciclo.']}
  ]},
];
