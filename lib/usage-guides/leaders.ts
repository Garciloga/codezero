import type {UsageGuide} from './types.ts';

/**
 * Fase 3 · Team leaders y managers. Texto tomado de app/asistencia/ausencias, app/time-off,
 * app/asistencia/equipo, app/documentos, app/one-on-one, app/desempeno, app/offboarding,
 * app/primeros-pasos y app/plan-90. Lo que cada persona puede hacer depende de su rol y
 * de la configuración de su empresa.
 */
export const leaderGuides:UsageGuide[]=[
 {slug:'turnos-rotativos',audience:'lider',title:'Cómo crear una rotación de turnos rotativos',
  summary:'Crea una rotación de patrones que avanza cada semana o cada mes y publica los turnos de tu equipo.',
  keywords:['turnos rotativos','rotación de turnos','crear rotación','rotación','rotaciones','rotar turnos','patrones de turno','cobertura','fines de semana','publicar turnos'],
  faqs:[
   {q:'¿Cómo creo una rotación de turnos?',a:'En Asistencia › Configuración › Turnos programados pulsa «Turnos rotativos» y luego «+ Nueva rotación». Define los patrones (días y horario), marca quién rota y en qué patrón arranca cada persona, y pulsa «Crear rotación».'},
   {q:'¿Cada cuánto cambian de turno las personas en una rotación?',a:'Lo eliges en «Avanzan de patrón cada»: semana o mes. En cada cambio todas las personas pasan al siguiente patrón, así los fines de semana se reparten parejo.'},
   {q:'¿Cómo sé si un día se queda sin cobertura?',a:'En «Vista previa» del mes, los días por debajo del «Mínimo de personas en turno por día» aparecen marcados y listados en un aviso. Los días de descanso obligatorio aparecen como «Cerrado».'},
   {q:'¿Cómo publico los turnos de la rotación?',a:'En «Publicar turnos» elige «Desde» y «Hasta» (máximo 92 días) y pulsa «Publicar turnos». Los turnos aparecen en la jornada de cada persona. Si vuelves a publicar el mismo rango, se reemplazan solo los turnos aún programados de esa rotación.'},
   {q:'¿Cómo registro una emergencia o incapacidad en una rotación?',a:'Abre la rotación y busca «Solicitudes de la rotación». Elige «Persona» y «Fecha de la solicitud» y, en «Tipo de solicitud», selecciona Emergencia o Incapacidad/enfermedad. Pulsa «Registrar solicitud». La fecha y el tipo se ven en «Calendario de cobertura» y se cuentan en los totales del mes.'},
   {q:'¿Cómo sé si una ausencia deja a mi equipo sin cobertura?',a:'En la «Vista previa» del mes aparece «Avisos de cobertura» cuando, por las solicitudes registradas, un día quedaría por debajo del «Mínimo de personas en turno por día». El aviso dice quién falta y quién de la rotación está libre ese día. Los de Emergencia e Incapacidad/enfermedad se marcan como «Urgente».'},
   {q:'¿Cómo pauso una rotación?',a:'Pulsa «Pausar» en la rotación. Los turnos ya publicados se conservan; para volver a publicar pulsa «Reactivar».'}
  ],
  sections:[
   {heading:'¿Cómo creo una rotación de turnos?',steps:['Abre Asistencia › Configuración › Turnos programados › «Turnos rotativos». Pulsa «+ Nueva rotación».','Define los patrones y asigna a cada persona su patrón inicial. Pulsa «Crear rotación».','Revisa la «Vista previa» del mes.','Publica los turnos.']},
   {heading:'Solicitudes y avisos',paragraphs:['Permiso, Vacaciones, Emergencia e Incapacidad/enfermedad aparecen en los totales del mes. Si por una solicitud un día queda por debajo del mínimo, aparece en «Avisos de cobertura». Para borrar una solicitud registrada por error, pulsa «Quitar». Para aprobar una ausencia o cambiar un turno publicado, usa el flujo correspondiente de Asistencia.']},
   {heading:'Quién puede usarlo',paragraphs:['Supervisores y administradores con el módulo de asistencia. Las coberturas e intercambios se gestionan con los turnos abiertos y la revisión de cambios de turno, según la política de tu empresa.']}
  ]},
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
 {slug:'transferencias-de-personal',audience:'lider',title:'Cómo transferir personas a otra sucursal o departamento',
  summary:'Transferencias individuales o en lote, permanentes o temporales, con aprobación e historial de asignaciones.',
  keywords:['transferencia','transferir empleado','cambio de sucursal','cambio de departamento','transferencia temporal','mover personal','reubicar'],
  faqs:[
   {q:'¿Cómo transfiero a una persona a otra sucursal?',a:'En «Asistencia del equipo» pulsa «Transferencias de personal». Marca a la persona, elige la sucursal o el departamento de destino, el tipo, la fecha de inicio y el motivo, y pulsa «Solicitar transferencia». Un responsable o administrador debe aprobarla.'},
   {q:'¿Cómo transfiero a varias personas a la vez?',a:'En «Nueva transferencia» marca hasta 100 personas; todas irán al mismo destino con las mismas fechas. Si alguna ya está en ese destino, está inactiva o tiene otra transferencia abierta, la solicitud completa se rechaza.'},
   {q:'¿Cómo funciona una transferencia temporal?',a:'Elige «Temporal» y el «Último día de la temporal». Al día siguiente la persona regresa a su sucursal y departamento de origen. Si su asignación cambió durante la temporal, no se regresa automáticamente y la solicitud lo indica.'},
   {q:'¿Quién aprueba una transferencia?',a:'Un responsable o administrador distinto de quien la solicitó pulsa «Aprobar» o «Rechazar»; para rechazar hay que escribir un comentario. Si la empresa solo tiene una persona con ese rol, puede aprobar lo suyo y queda marcado. Las transferencias con fecha futura se aplican solas en su fecha.'},
   {q:'¿Dónde veo el historial de sucursales de una persona?',a:'En «Transferencias de personal», la sección «Historial de asignaciones» muestra cada cambio de sucursal o departamento, también los hechos fuera de una transferencia. El historial no se puede editar ni borrar.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre «Asistencia del equipo» › «Transferencias de personal».','Marca a las personas y elige destino, tipo, fechas y motivo.','Pulsa «Solicitar transferencia».','Un responsable o administrador pulsa «Aprobar»; se aplica en la fecha de inicio.']},{heading:'Qué no cambia',paragraphs:['Una transferencia no es una baja: la persona conserva su cuenta, su contrato y su historial de asistencia, y no cuenta en la rotación de personal. Pueden solicitarla el responsable, un administrador o un gerente.']}]
 },
 {slug:'asistencia-del-equipo',audience:'lider',title:'Cómo ver la asistencia de mi equipo',
  summary:'Consulta quién está en turno, las anomalías por resolver y el historial de cada persona.',
  keywords:['asistencia del equipo','quién está en turno','anomalías','historial de asistencia','periodo de nómina','cierre de periodo','equipo'],
  faqs:[
   {q:'¿Dónde veo la asistencia de mi equipo?',a:'En «Asistencia del equipo»: muestra quién está en turno, las anomalías por resolver, las correcciones pendientes y el cierre de nómina.'},
   {q:'¿Cómo reviso las horas de una persona a mi cargo?',a:'En el tablero del equipo, en la lista de personas con historial, pulsa «Ver historial» junto a su nombre.'},
   {q:'¿Cómo resuelvo una anomalía de asistencia?',a:'En la lista de anomalías pendientes selecciona las que corresponda y resuélvelas con «Justificar», «Aprobar y pagar», «Aprobar sin pago» o «Rechazar». Las que dicen «Bloquea aprobación» deben resolverse antes del cierre.'},
   {q:'¿Cómo cierro el periodo y descargo su reporte?',a:'En «Periodo de nómina» pulsa «Cerrar periodo y exportar». El cierre es definitivo: después solo habrá ajustes retroactivos. Para el reporte pulsa «Descargar CSV»; si falló la exportación, usa «Reintentar exportación».'},
   {q:'¿Cómo reviso entradas registradas sin conexión?',a:'En la bandeja de entradas provisionales usa «Confirmar revisión» o «Disputar entrada» (con motivo). Confirmar no modifica las horas trabajadas. Una entrada con señal de ubicación simulada también puede quedar provisional.'},
   {q:'¿Dónde veo la cobertura de turnos de hoy?',a:'En «Resumen detallado de asistencia», consulta «Cobertura de turnos de hoy». Muestra los turnos iniciados con entrada registrada, los turnos en curso o terminados sin entrada vinculada, los turnos por iniciar y los terminados sin salida. Se aplican los mismos filtros del resumen.'},
   {q:'¿Cómo solicito, recupero o reintento un reporte de asistencia en cola?',a:'En «Reporte de tarjetas de asistencia» selecciona el periodo y los filtros. Si ves «Generar en cola», actívalo y pulsa «Solicitar CSV», «Solicitar Excel» o «Solicitar PDF». En «Historial de exportaciones» pulsa «Actualizar historial». Cuando indique «Listo», usa «Descargar manifiesto» y «Descargar parte». Si el reporte indica «Falló», pulsa «Reintentar exportación»: se crea una solicitud nueva con los mismos filtros y datos vigentes al generarse. Si ves «En espera de reintento», actualiza el historial para consultar el avance automático.'}
  ],
  sections:[
   {heading:'Qué encuentras',paragraphs:['El tablero muestra quién está en turno, turnos abiertos, anomalías, alertas de tope de horas extra y los periodos de nómina con las firmas de cada persona. Si no ves una persona, no está dentro de tus reportes directos o tu rol es solo de consulta.']},
   {heading:'¿Dónde veo el resumen de asistencia de la empresa?',paragraphs:['Si administras la empresa, abre «Asistencia del equipo» y busca «Resumen detallado de asistencia». Ahí aparecen colaboradores activos, personas en sesión, personas en descanso o comida, provisionales pendientes, anomalías, correcciones y turnos por cubrir. Cuando una lista solo muestra una parte, el aviso indica cuántos registros se ven y cuál es el total. «No disponible» indica que el recuento no pudo confirmarse.']},
   {heading:'¿Dónde veo los retardos y ausencias de hoy en el resumen de asistencia?',paragraphs:['En «Asistencia del equipo», abre «Resumen detallado de asistencia» y revisa «Personas con retardo hoy» y «Personas con ausencia registrada para cobertura hoy». Se usa la fecha y la zona horaria que muestra el resumen. Las ausencias cuentan cuando hay un turno con cobertura registrada por ausencia o inasistencia. Cada indicador cuenta personas distintas. «Personas con entrada verificada hoy» usa la evidencia de Presence Shield vinculada a una entrada aceptada.']},
   {heading:'¿Cómo filtro los totales del resumen de asistencia?',paragraphs:['En «Indicadores de asistencia de la empresa», selecciona «Sucursal actual», «Departamento actual», «Equipo actual» o «Supervisor directo actual» y pulsa «Filtrar indicadores». Se actualizan los totales del resumen y los indicadores de hoy. Las listas de trabajo se consultan por separado. Usa «Quitar filtros» para volver a consultar toda la empresa.']},
   {heading:'¿Dónde veo las entradas verificadas por sucursal?',paragraphs:['En «Resumen detallado de asistencia», consulta «Entradas verificadas por sucursal». Cada fila muestra cuántas personas tienen una entrada verificada por Presence Shield en esa sucursal. Si una persona marcó en varias sucursales, aparece una vez en cada una y solo una vez en el total de personas con entrada verificada.']},
   {heading:'¿Cómo filtro las tarjetas con incidencias pendientes?',paragraphs:['En «Reporte de tarjetas de asistencia», elige «Solo con incidencias pendientes» en «Incidencias». La vista previa, la descarga y el reporte en cola incluyen las tarjetas con al menos una incidencia pendiente vinculada.']},
   {heading:'Reporte de tarjetas de asistencia',paragraphs:['Si administras la empresa, en Asistencia del equipo abre «Reporte de tarjetas de asistencia», selecciona «Desde», «Hasta» y «Estado» y pulsa «Exportar CSV», «Exportar Excel» o «Exportar PDF». Filtra por el turno con «Sucursal del turno» o por la evidencia GPS y QR con «Sucursal verificada de entrada». Para el departamento, elige uno en «Departamento» y en «Departamento según» indica «El actual de cada persona» o «El que tenía en la fecha de la tarjeta»; la segunda opción respeta las transferencias. El reporte incluye las columnas «Departamento actual» y «Departamento en la fecha». Pulsa «Vista previa» para revisar las primeras 25 tarjetas y el total antes de exportar. El reporte muestra horarios efectivos y minutos calculados. Consulta «Entrada original UTC», «Recepción de entrada UTC» y «Zona horaria de entrada» para distinguir la hora del dispositivo de la recepción de la marcación original en el servidor. La salida tiene sus propias columnas. Revisa «Presencia de entrada» y «Sucursal verificada de entrada» para saber qué sucursal acreditó Presence Shield. Si indica provisional, la revisión de una persona responsable no equivale a verificación GPS y QR. Si la descarga directa supera el límite, usa «Generar en cola» cuando la opción esté habilitada o acorta el periodo.']},
   {heading:'¿Cómo filtro el reporte de asistencia por empleado o rotación?',paragraphs:['En «Reporte de tarjetas de asistencia» escribe el «Número de empleado» exacto, incluidos los ceros iniciales, o selecciona «Rotación del turno». La rotación corresponde al turno programado vinculado con la tarjeta. Pulsa «Vista previa» para comprobar el alcance antes de exportar. Los mismos filtros se aplican al solicitar un reporte en cola.']},
   {heading:'¿Cómo filtro el reporte de asistencia por equipo o supervisor?',paragraphs:['En «Reporte de tarjetas de asistencia», selecciona «Equipo actual» o «Supervisor directo actual». Puedes combinar ambos filtros. La selección usa las asignaciones vigentes en la empresa al consultar o generar el reporte. Pulsa «Vista previa» para comprobar el alcance antes de exportar.']},
   {heading:'¿Cómo filtro el reporte de asistencia por sucursal verificada de entrada?',paragraphs:['En «Reporte de tarjetas de asistencia», elige la ubicación en «Sucursal verificada de entrada». El filtro usa la evidencia GPS y QR de la entrada registrada. Pulsa «Vista previa» para revisar el resultado.']},
   {heading:'¿Dónde reviso las marcas sin conexión de una persona dada de baja?',paragraphs:['Si administras la empresa, en «Asistencia del equipo» abre «Marcas sin conexión de personas dadas de baja». Ahí llegan las marcas que el dispositivo de una persona conservaba cuando perdió acceso y que envió desde «Recuperar marcas sin conexión». Pulsa «Ver marcas» para revisar tipo, hora y ubicación; escribe el motivo y elige «Marcar como atendido» o «Descartar con motivo». La decisión se registra una sola vez y no crea entradas, salidas ni horas: documenta en el motivo cualquier ajuste que se haga por separado. Otro administrador revisa tus propias marcas.']},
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
   {q:'¿Quién puede borrar un documento con firma pendiente?',a:'Nadie mientras exista la solicitud: el documento queda visible para la persona y bloqueado, y lo que se firma es esa versión exacta.'},
   {q:'¿Cómo pido de nuevo una firma rechazada?',a:'Recibes un aviso y la solicitud aparece como «Rechazada». En el archivero de la persona, dentro de «Firmas y acuses», lees el «Motivo del rechazo». Con «Pedir de nuevo» se prepara una solicitud nueva con el mismo documento; la rechazada se conserva y no se puede reabrir.'}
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
  summary:'Inicia la salida de un empleado con el checklist de salida, comparte tareas con la persona y cierra la salida.',
  keywords:['offboarding','salida','baja','salida de un empleado','iniciar una salida','checklist de salida','finiquito','traspaso','entrevista de salida'],
  faqs:[
   {q:'¿Cómo inicio la salida de un empleado?',a:'En «Checklist de salida» pulsa «Iniciar una salida», elige a la persona y pulsa «Crear checklist con tareas sugeridas».'},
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
 {slug:'abrir-inscripcion-formacion-propia',audience:'lider',title:'Cómo abrir la inscripción de una formación propia',
  summary:'Decide si cualquier persona activa de tu empresa puede inscribirse por su cuenta en un curso propio.',
  keywords:['cursos de la empresa','curso propio','abierto a inscripción','inscripción abierta'],
  faqs:[
   {q:'¿Cómo abro la inscripción de un curso propio?',a:'Entra a «Cursos de tu empresa», abre el curso y, en «Abierto a inscripción», pulsa «Abrir a inscripción». Está apagado por defecto.'},
   {q:'¿Quién puede abrir o cerrar la inscripción de un curso propio?',a:'Quien creó el curso, mientras conserve un rol que gestiona formación, y las personas con rol de Owner o Admin de la empresa.'},
   {q:'¿Qué pasa con los inscritos si cierro la inscripción?',a:'Conservan su acceso y su avance. Solo deja de recibir inscripciones nuevas.'},
   {q:'¿Qué pasa si asigno un curso a alguien que ya se había inscrito?',a:'Su avance pasa a la asignación y ya no puede darse de baja por su cuenta: verá «Asignado por tu empresa». Si retiras la asignación, conserva su avance.'}
  ],
  sections:[
   {heading:'Dónde se cambia',paragraphs:['La inscripción se abre desde la academia privada de tu empresa. Al entrar al detalle verás el apartado «Abierto a inscripción» con el botón «Abrir a inscripción» o «Cerrar la inscripción», según su estado actual. Mientras no esté «Publicado» nadie puede inscribirse, aunque lo dejes abierto.']}
  ]},
 {slug:'aprobar-gastos-equipo',audience:'lider',title:'Cómo aprobar gastos y configurar categorías',
  summary:'Revisa los gastos que te toca decidir, consulta totales por moneda y ajusta categorías y recibo obligatorio.',
  keywords:['aprobar gastos','rechazar gasto','devolver gasto','categorías de gastos','recibo obligatorio'],
  faqs:[
   {q:'¿Cómo apruebo o rechazo un gasto de mi equipo?',a:'Entra a «Gastos por aprobar», abre el gasto y revisa sus recibos. Pulsa «Aprobar», «Devolver» o «Rechazar». Para devolver o rechazar debes escribir el motivo.'},
   {q:'¿Qué gastos puede ver un team leader?',a:'Los que envió su equipo directo. Las personas administradoras ven los de toda la empresa en «Empresa». Los borradores solo los ve quien los creó.'},
   {q:'¿Cómo hago obligatorio el recibo en los gastos?',a:'Si administras la empresa, abre «Categorías y recibos» dentro de Gastos y enciende «Pedir al menos un recibo para enviar un gasto».'},
   {q:'¿Cómo agrego o apago una categoría de gastos?',a:'En «Categorías y recibos» escribe el nombre y pulsa «Agregar categoría». Para dejar de ofrecer una, apaga su interruptor; los gastos que ya la usan la conservan.'},
   {q:'¿Los totales de gastos convierten monedas?',a:'No. «Totales por moneda» muestra cada moneda por separado, sin convertir ni sumar unas con otras.'}
  ],
  sections:[
   {heading:'Antes de decidir',steps:['Comprueba que el recibo corresponda al monto y a la fecha.','Aprobar autoriza el gasto; no hace ningún pago.','No puedes decidir sobre tus propios gastos: los revisa otra persona.']}
  ]},
 {slug:'aprobar-viajes-equipo',audience:'lider',title:'Cómo aprobar viajes de tu equipo',
  summary:'Revisa solicitudes de viaje, compara presupuesto y gastos y decide con motivo cuando haga falta.',
  keywords:['aprobar viaje','rechazar viaje','viajes del equipo','presupuesto de viaje'],
  faqs:[
   {q:'¿Cómo apruebo o rechazo un viaje de mi equipo?',a:'Entra a «Viajes por aprobar», abre la solicitud y pulsa «Aprobar», «Devolver» o «Rechazar». Devolver y rechazar exigen un motivo que verá la persona.'},
   {q:'¿Por qué un viaje que ya aprobé volvió a pedir aprobación?',a:'Porque la persona cambió el destino, las fechas, el presupuesto o la moneda. En «Historial» verás que regresó a aprobación.'},
   {q:'¿Dónde comparo el presupuesto de un viaje con sus gastos?',a:'Abre el viaje y revisa «Presupuesto y gastos». Cada moneda aparece por separado y solo se compara la moneda del presupuesto.'},
   {q:'¿Aprobar un viaje compra las reservaciones?',a:'No. Aprobar autoriza el viaje y su presupuesto. No compra, no aparta y no paga nada.'}
  ],
  sections:[
   {heading:'Antes de decidir sobre un viaje',steps:['Revisa fechas, motivo y presupuesto.','Mira si hay un aviso de cruce con una ausencia aprobada.','No puedes decidir sobre tus propios viajes: los revisa otra persona.']}
  ]}
];
