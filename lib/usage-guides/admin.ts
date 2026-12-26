import type {UsageGuide} from './types.ts';

/**
 * Fase 4 · Administrador de la empresa. Texto tomado de app/asistencia/ausencias,
 * app/asistencia/configuracion, app/teams, app/modules, app/my-modules y app/privacy-requests.
 * Garciloga no define las políticas de cada empresa: cada guía explica dónde se configuran,
 * no qué valores usar.
 */
export const adminGuides:UsageGuide[]=[
 {slug:'garciloga-service-360-tickets',audience:'administrador',title:'Cómo gestionar tickets en Garciloga Service 360°',
  summary:'Abre la bandeja de atención de tu organización para registrar tickets y gestionar su seguimiento.',
  keywords:['Service 360','bandeja de tickets','notas internas','reabrir ticket','atención al cliente'],
  faqs:[
    {q:'¿Cómo creo un ticket en Garciloga Service 360°?',a:'Abre Garciloga Service 360° desde el equipo de tu organización. En «Crear ticket», escribe el asunto y la descripción, elige la prioridad y, si aplica, la marca y el departamento. Pulsa «Crear ticket».'},
    {q:'¿Cómo encuentro un ticket en Service 360°?',a:'En «Bandeja de tickets», escribe parte del asunto en «Buscar por asunto» o elige un estado o prioridad. Pulsa «Filtrar» y abre el ticket en la lista.'},
    {q:'¿Cómo agrego una nota interna a un ticket de Service 360°?',a:'Abre el ticket y escribe tu comentario en «Escribir nota interna». Pulsa «Agregar nota». La nota aparece en el historial interno del ticket.'},
    {q:'¿Cómo cierro o reabro un ticket en Service 360°?',a:'En el detalle del ticket cambia el campo «Estado» a «Cerrado» para cerrar o a «Abierto» para reabrir. Pulsa «Guardar cambios». Si supervisas la bandeja, elige un agente en «Agente responsable» y pulsa «Guardar asignación» para transferir el caso.'},
    {q:'¿Dónde gestiono las marcas y el personal de Service 360°?',a:'Si administras la organización, abre «Configuración». Usa «Agregar marca», «Agregar unidad» o «Agregar departamento» para organizar la atención. En «SLA de resolución», elige una prioridad y guarda su plazo para los tickets futuros. Usa «Acceso del personal» para elegir el miembro y su rol. Pulsa «Aplicar acceso».'},
    {q:'¿Cómo pruebo el simulador de Service 360°?',a:'Abre /service-360/demo y confirma que aparece «Demostración · datos ficticios». Filtra por marca o canal, abre un ticket y cambia su estado para ver cómo se actualizan los indicadores. En «Simular proveedor», elige un canal para probar mensajes y respuestas, o selecciona «Telefonía» y pulsa «Simular llamada entrante». La bandeja crea un ticket ficticio. Ábrelo y verás el agente elegido por departamento, canal, disponibilidad y carga, o «Sin asignar» si no hay capacidad. La llamada actualiza su estado al finalizar o marcarse como perdida. Usa «Restablecer simulación» para volver al escenario inicial.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre Garciloga Service 360° desde tu equipo.','Busca un ticket en la bandeja o regístralo en «Crear ticket».','Selecciona el ticket para revisar el estado, la prioridad y las notas.']}]},
 {slug:'garciloga-service-360-calendario-sla',audience:'administrador',title:'Cómo configurar el calendario laboral del SLA en Service 360°',
  summary:'Define cuándo corre el plazo de resolución de los tickets nuevos.',
  keywords:['Service 360','calendario laboral','SLA','días de atención','horario de atención'],
  faqs:[
    {q:'¿Cómo configuro el calendario laboral del SLA en Service 360°?',a:'Con permiso de configuración, abre «Configuración» y busca «Calendario laboral del SLA». Indica la zona horaria IANA, marca los días de atención y define el inicio y fin de atención. Pulsa «Guardar calendario».'},
    {q:'¿Cómo guardo un horario especial por fecha para el SLA en Service 360°?',a:'En «Excepciones por fecha», elige la fecha del horario especial y una franja de al menos una hora. Pulsa «Guardar horario especial». Esa fecha usa la franja indicada, aunque el día normalmente esté cerrado.'},
    {q:'¿Cómo agrego un festivo al calendario laboral del SLA en Service 360°?',a:'Con el calendario laboral activo, abre «Excepciones por fecha», elige la fecha y pulsa «Agregar cierre». Los tickets nuevos omiten ese día completo al calcular el vencimiento.'},
    {q:'¿Cómo retiro un festivo del calendario laboral del SLA?',a:'En «Excepciones por fecha», selecciona la fecha y pulsa «Retirar excepción». El horario semanal vuelve a aplicar a esa fecha para los tickets nuevos.'},
    {q:'¿Cómo vuelvo a contar minutos naturales en el SLA?',a:'En «Calendario laboral del SLA», pulsa «Usar minutos naturales». Los próximos tickets contarán el plazo completo desde su creación.'},
    {q:'¿Cómo cambia el vencimiento del SLA al guardar otro calendario?',a:'El cambio se aplica a los tickets que se creen después de guardarlo. Cada ticket existente conserva el vencimiento que recibió al crearse. Si el plazo de un ticket nuevo llega al cierre, los minutos pendientes pasan a la próxima apertura.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre «Configuración».','Elige la zona horaria, los días y el horario de atención.','Pulsa «Guardar calendario».']}]},
 {slug:'garciloga-service-360-nara-respuesta',audience:'administrador',title:"Cómo revisar una sugerencia de Nara en Service 360°",
  summary:"Busca un fragmento de un artículo publicado y revísalo antes de enviar tu respuesta.",
  keywords:['Service 360','Nara','respuesta'],
  faqs:[
    {q:"¿Cómo busco una sugerencia de Nara para responder un ticket en Service 360°?",a:"En un ticket con un canal activo, abre «Sugerencia de Nara». Escribe palabras clave en «Palabras clave» y pulsa «Buscar sugerencia»."},
    {q:"¿Dónde compruebo la fuente de una sugerencia de Nara?",a:"El resultado identifica el artículo publicado de tu organización y muestra el fragmento que coincide."},
    {q:"¿Cómo apruebo una sugerencia de Nara para enviarla?",a:"Pulsa «Insertar en la respuesta», revisa y edita el texto en el campo de respuesta y pulsa «Poner respuesta en cola» cuando esté listo."},
    {q:"¿Qué hago si Nara no encuentra una sugerencia para el ticket?",a:"Prueba con palabras clave más específicas o escribe la respuesta directamente. La administración puede consultar los artículos publicados en «Base de conocimiento»."}
  ],
  sections:[{heading:'Pasos',steps:["Pulsa «Insertar en la respuesta», revisa y edita el texto en el campo de respuesta y pulsa «Poner respuesta en cola» cuando esté listo."]}]},
 {slug:'garciloga-service-360-llamadas',audience:'administrador',title:"Cómo registrar una llamada en Service 360°",
  summary:"Registra el resultado y la duración de una llamada desde su ticket.",
  keywords:['Service 360','llamadas','duración'],
  faqs:[
    {q:"¿Cómo registro manualmente una llamada en Service 360°?",a:"Abre el ticket y, en «Llamadas», pulsa «Registrar llamada manualmente». Elige la dirección y el resultado y pulsa «Guardar»."},
    {q:"¿Cómo indico cuánto duró una llamada en Service 360°?",a:"Escribe la duración en segundos en el formulario. Una llamada atendida requiere ese valor."},
    {q:"¿Cómo registro una llamada perdida en Service 360°?",a:"En el registro manual del ticket, elige «Entrante» y «Perdida». Si desconoces la duración, deja el campo vacío."},
    {q:"¿Cómo habilito un canal para telefonía en Service 360°?",a:"Con permiso de configuración, crea un canal externo para la marca. En el canal sin tickets pulsa «Destinar a telefonía». Una persona administradora de la integración debe enlazar el proveedor con la URL de la cuenta."},
    {q:"¿Dónde consulto el historial de llamadas del ticket?",a:"Dentro del ticket, «Llamadas» muestra la fecha, dirección, resultado y duración cuando está disponible."}
  ],
  sections:[{heading:'Pasos',steps:["Abre el ticket y, en «Llamadas», pulsa «Registrar llamada manualmente». Elige la dirección y el resultado y pulsa «Guardar»."]}]},
 {slug:'garciloga-service-360-automatizaciones',audience:'administrador',title:"Cómo crear automatizaciones de tickets en Service 360°",
  summary:"Configura una regla, revisa su alcance y consulta sus ejecuciones.",
  keywords:['Service 360',"automatizaciones de tickets",'borrador'],
  faqs:[
    {q:"¿Cómo creo una automatización de tickets en Service 360°?",a:"Con permiso de configuración, abre «Automatizaciones» y completa «Nueva regla». En «Cuando», elige creación, reapertura o una fase del SLA. En «Si coincide», selecciona departamento, prioridad o ambos. En «Entonces», elige cambiar prioridad o solicitar revisión interna. Pulsa «Guardar borrador»."},
    {q:"¿Cómo previsualizo una automatización en Service 360°?",a:"En «Nueva regla», ajusta las condiciones y pulsa «Previsualizar». Se muestra cuántos tickets abiertos o pendientes coinciden hoy con el departamento y la prioridad seleccionados. Para un evento de SLA, solo cuentan los tickets en la fase elegida que aún no tienen una ejecución registrada para ese evento. La previsualización es de solo lectura."},
    {q:"¿Cómo automatizo un ticket cuando vence su SLA en Service 360°?",a:"En «Automatizaciones», abre «Nueva regla». En «Cuando», elige «El SLA vence en 30 minutos o menos» o «Vence el SLA». Pulsa «Previsualizar» para consultar los tickets elegibles. Elige la acción, guarda el borrador y pulsa «Activar». Cada evento se ejecuta una sola vez por ticket."},
    {q:"¿Cómo activo o pauso una automatización de tickets en Service 360°?",a:"En «Reglas», pulsa «Activar» junto al borrador. Pulsa «Pausar» para detener ejecuciones nuevas. Las ejecuciones anteriores siguen disponibles en el historial."},
    {q:"¿Cómo reviso un recordatorio de SLA en Service 360°?",a:"Activa una regla de vencimiento con la acción «Crear recordatorio de SLA». Con permiso de supervisión, abre «Automatizaciones», revisa el ticket en «Recordatorios pendientes» y pulsa «Marcar como revisado» para confirmar."},
    {q:"¿Dónde veo las ejecuciones de automatizaciones en Service 360°?",a:"Con permiso de supervisión, abre «Automatizaciones» y ve a «Ejecuciones recientes». Cada entrada muestra la regla, el evento y la acción y permite abrir el ticket."}
  ],
  sections:[{heading:'Pasos',steps:["Previsualiza el alcance y activa el borrador cuando esté listo."]}]},
 {slug:'garciloga-service-360-escalamiento-sla',audience:'administrador',title:"Cómo configurar el escalamiento de SLA en Service 360°",
  summary:"Elige quién revisa los tickets que siguen abiertos tras el vencimiento.",
  keywords:['Service 360','SLA',"reglas de escalamiento"],
  faqs:[
    {q:"¿Cómo configuro el escalamiento de SLA por departamento y prioridad en Service 360°?",a:"Con permiso de configuración, abre «Alertas SLA» y «Escaladas». En «Reglas de escalamiento», elige un departamento, una prioridad y un supervisor responsable. Indica los minutos tras el vencimiento y pulsa «Guardar regla»."},
    {q:"¿Dónde veo los tickets escalados por el SLA en Service 360°?",a:"En «Alertas SLA», abre «Escaladas». Los tickets que te corresponden aparecen primero con «Asignada a ti». Pulsa el asunto para abrir el ticket o «Actualizar alertas» para comprobar si hay casos nuevos."},
    {q:"¿Cómo cambio o desactivo una regla de escalamiento de SLA?",a:"En «Reglas de escalamiento», guarda una regla con el mismo departamento y prioridad para actualizarla. Para pausarla, pulsa «Desactivar regla». El historial de los tickets ya escalados se conserva."},
    {q:"¿Cómo sé quién atiende un ticket escalado por el SLA?",a:"En «Escaladas», cada caso indica el supervisor responsable de revisarlo. El agente responsable que aparece en el detalle del ticket sigue a cargo de la atención."}
  ],
  sections:[{heading:'Pasos',steps:["Abre Escaladas y configura la regla para el departamento y la prioridad."]}]},
 {slug:'garciloga-service-360-alertas-sla',audience:'administrador',title:"Cómo consultar las alertas del SLA de resolución en Service 360°",
  summary:"Revisa los tickets próximos a vencer o vencidos y abre el caso desde su alerta.",
  keywords:['Service 360','SLA',"alertas de vencimiento",'vencidas'],
  faqs:[
    {q:"¿Dónde veo las alertas de vencimiento del SLA en Service 360°?",a:"Con permiso de supervisión, pulsa «Alertas SLA» en el centro de operaciones. En «Vencidas» aparecen los tickets cuyo plazo ya venció. En «Próximas a vencer» aparecen los avisos de los 30 minutos previos al vencimiento."},
    {q:"¿Cómo actualizo las alertas SLA de Service 360°?",a:"En «Alertas SLA», pulsa «Actualizar alertas». La revisión registra avisos o vencimientos que aún no tienen una alerta y mantiene la pestaña que tienes abierta."},
    {q:"¿Cómo abro un ticket desde una alerta SLA?",a:"En «Alertas SLA», pulsa el asunto del ticket. El enlace abre el detalle del caso en la bandeja. La lista muestra el plazo y la hora de registro de la alerta en UTC."},
    {q:"¿Dónde veo el historial de una alerta SLA tras cerrar un ticket?",a:"Abre el ticket y consulta «Historial de cambios». Al cerrar o resolver el ticket, la alerta sale de la lista activa y su registro sigue en el historial. Reabrir el caso recupera el plazo original."}
  ],
  sections:[{heading:'Pasos',steps:["Elige el tipo de alerta y abre el ticket correspondiente."]}]},
 {slug:'garciloga-service-360-csat',audience:'administrador',title:"Cómo evaluar la atención y consultar CSAT en Service 360°",
  summary:"Envía una evaluación desde el portal o consulta su resultado agregado en Indicadores.",
  keywords:['Service 360','CSAT','satisfacción'],
  faqs:[
    {q:"¿Cómo evalúo la atención de una solicitud en el portal de Service 360°?",a:"Inicia sesión en «Mis solicitudes de Service 360°». Abre una solicitud resuelta o cerrada, elige un valor de 1 a 5 en «Evalúa la atención» y pulsa «Enviar evaluación»."},
    {q:"¿Dónde veo la puntuación que envié en Service 360°?",a:"La solicitud muestra tu puntuación en la misma sección después de guardar. Cada solicitud admite una evaluación."},
    {q:"¿Cómo se calcula el CSAT en Service 360°?",a:"Divide las evaluaciones con 4 o 5 por el total de evaluaciones recibidas y multiplica por 100. El cálculo usa la fecha de envío de la evaluación. Si nadie evaluó, aparece «Sin datos»."},
    {q:"¿Dónde comparo el CSAT entre períodos en Service 360°?",a:"Con permiso de supervisión, abre «Indicadores» y consulta «Satisfacción (CSAT)». Puedes filtrar por canal y marca y exportar las dos ventanas y el historial diario como CSV."}
  ],
  sections:[{heading:'Pasos',steps:["Inicia sesión en «Mis solicitudes de Service 360°». Abre una solicitud resuelta o cerrada, elige un valor de 1 a 5 en «Evalúa la atención» y pulsa «Enviar evaluación»."]}]},
 {slug:'garciloga-service-360-indicadores',audience:'administrador',title:"Cómo consultar los indicadores de Service 360°",
  summary:"Consulta los tiempos de primera respuesta y resolución y cuántos casos se usaron para calcularlos.",
  keywords:['Service 360','FRT','TTR',"tiempo de primera respuesta","tiempo de resolución","tamaño de muestra"],
  faqs:[
    {q:"¿Dónde veo el tiempo de primera respuesta en Service 360°?",a:"Si supervisas la atención, abre «Indicadores» desde la bandeja. «Tiempo de primera respuesta (FRT)» muestra los minutos medios desde el primer contacto hasta el primer envío confirmado de una respuesta humana."},
    {q:"¿Cómo se calcula el tiempo de resolución en Service 360°?",a:"En «Indicadores», el tiempo de resolución (TTR) mide los minutos desde la apertura hasta la última resolución registrada en el período. Cada ticket con una resolución registrada en el período cuenta una vez en el promedio."},
    {q:"¿Cómo exporto a CSV los indicadores de Service 360°?",a:"En «Indicadores», selecciona el período y los filtros. En «Historial diario», pulsa «Exportar CSV». El archivo incluye los dos períodos, los tramos diarios y sus tamaños de muestra en UTC. Pulsa «Ver tabla diaria» para consultar los tramos en pantalla."},
    {q:"¿Cómo se calcula el cumplimiento del SLA de resolución en Service 360°?",a:"En «Indicadores», el «Cumplimiento del SLA de resolución» divide los tickets resueltos o cerrados al vencimiento entre los tickets cuyo plazo venció en el período. Las reaperturas anteriores al vencimiento pueden cambiar el resultado. El panel muestra los tickets cumplidos, los incumplidos y el tamaño de muestra."},
    {q:"¿Cómo comparo el período actual y el anterior en los indicadores de Service 360°?",a:"En «Indicadores», elige «7 días», «30 días» o «90 días». Compara «Período actual» y «Período anterior». «Variación en minutos» resta el promedio anterior al actual y aparece como «Sin datos» cuando falta una de las muestras."},
    {q:"¿Cómo filtro los indicadores de Service 360° por marca y canal?",a:"En «Indicadores», elige «Marca», «Canal» o ambos y pulsa «Filtrar». Los dos períodos usan la misma selección. En «Canal», «Alta manual» muestra el tiempo de resolución de los tickets registrados manualmente."}
  ],
  sections:[{heading:'Pasos',steps:["Elige el período y consulta el tamaño de muestra de cada indicador."]}]},
 {slug:'garciloga-service-360-documentos-portal',audience:'administrador',title:'Cómo compartir documentos privados en el portal de Service 360°',
  summary:'Comparte y retira archivos PDF vinculados a la solicitud de un cliente.',
  keywords:['Service 360','documentos compartidos','PDF','portal de clientes'],
  faqs:[
    {q:'¿Cómo comparto un PDF con un cliente en el portal de Service 360°?',a:'Con permiso de supervisión, abre un ticket vinculado al expediente del cliente. En «Documentos compartidos», selecciona un PDF de hasta 512 KiB y pulsa «Compartir con el cliente».'},
    {q:'¿Dónde descargo un documento que me compartieron?',a:'Inicia sesión en «Mis solicitudes de Service 360°». Busca la solicitud y pulsa «Descargar PDF» junto al nombre del documento.'},
    {q:'¿Cómo retiro un documento del portal de Service 360°?',a:'Abre el ticket y pulsa «Retirar documento» junto al PDF en «Documentos compartidos». El enlace deja de servir nuevas descargas.'},
    {q:'¿Cómo compruebo quién puede bajar el PDF?',a:'El portal comprueba el acceso de la cuenta verificada al expediente que estaba vinculado al compartir el PDF. Si revocas ese acceso o desvinculas el ticket, el portal deja de entregar el archivo.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre el ticket vinculado.','Selecciona el PDF y compártelo.','El cliente puede descargarlo desde su solicitud.']}]},
 {slug:'garciloga-service-360-articulos-portal',audience:'administrador',title:'Cómo publicar artículos de ayuda en el portal de Service 360°',
  summary:'Prepara y publica artículos de ayuda para las cuentas con acceso al portal de tu empresa.',
  keywords:['Service 360','artículos de ayuda','publicar en el portal','borrador de ayuda'],
  faqs:[
    {q:'¿Cómo publico un artículo de ayuda en el portal de Service 360°?',a:'Con permiso de configuración, abre «Artículos de ayuda» en Service 360°. Despliega «Nuevo artículo», completa Título y Contenido, marca «Publicar en el portal» y guarda.'},
    {q:'¿Cómo guardo un artículo de ayuda como borrador?',a:'Escribe el título y el contenido y guarda con «Publicar en el portal» desmarcado. El artículo aparece como «Borrador» en la lista de administración.'},
    {q:'¿Cómo retiro un artículo de ayuda del portal?',a:'Abre el artículo publicado en «Artículos de ayuda», desmarca «Publicar en el portal» y guarda. El sistema conserva el borrador para editarlo.'},
    {q:'¿Cómo busco artículos de ayuda en el portal de Service 360°?',a:'En «Mis solicitudes de Service 360°», abre «Artículos de ayuda», escribe una palabra o frase en «Buscar artículos» y pulsa «Filtrar». La búsqueda revisa el título y el contenido. Pulsa «Limpiar búsqueda» para volver a la lista.'},
    {q:'¿Dónde leo los artículos de ayuda de la empresa?',a:'Entra con tu cuenta verificada en «Mis solicitudes de Service 360°» y abre «Artículos de ayuda». Selecciona un título para leerlo. La empresa debe haberte concedido acceso a su portal.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre «Artículos de ayuda».','Escribe un título y un contenido en texto simple.','Marca «Publicar en el portal» si quieres compartirlo con clientes y guarda.']}]},
 {slug:'garciloga-service-360-portal',audience:'administrador',title:'Cómo gestionar el portal autenticado de clientes de Service 360°',
  summary:'Comparte con una cuenta verificada el estado de los tickets vinculados a su expediente.',
  keywords:['Service 360','portal autenticado','correo verificado','mis solicitudes'],
  faqs:[
    {q:'¿Cómo concedo acceso al portal autenticado de clientes de Service 360°?',a:'Con permiso de supervisión, abre el expediente en Clientes y guarda el correo que coincide con la cuenta verificada del cliente. En «Acceso al portal», pulsa «Conceder acceso».'},
    {q:'¿Dónde veo mis solicitudes en el portal autenticado de Service 360°?',a:'Abre /service-360/portal y pulsa «Inicia sesión». Entra con la cuenta a la que la empresa concedió acceso para regresar a tus solicitudes. En «Mis solicitudes de Service 360°» aparecen hasta 50 solicitudes recientes con referencia y estado.'},
    {q:'¿Dónde veo la marca y la ayuda de mis solicitudes en Service 360°?',a:'En «Mis solicitudes de Service 360°», cada ticket muestra la marca cuando tiene una asignada. En «Ayuda para tus solicitudes» puedes abrir la guía del portal o la guía de chat y formularios.'},
    {q:'¿Dónde confirmo si un cliente tiene acceso vigente al portal de Service 360°?',a:'Con permiso de supervisión, abre el expediente del cliente. En «Acceso al portal» verás «Acceso verificado vigente» o «Sin acceso vigente».'},
    {q:'¿Cómo revoco el acceso al portal autenticado de un cliente?',a:'Desde el expediente del cliente, abre «Acceso al portal» y pulsa «Revocar acceso».'},
    {q:'¿Cómo comparto un ticket con un cliente que ya tiene acceso al portal?',a:'Vincula el ticket al expediente del cliente. El portal muestra su referencia y estado a la cuenta verificada con acceso a ese expediente.'}
  ],
  sections:[{heading:'Pasos',steps:['Guarda el correo en el expediente.','Pulsa «Conceder acceso».','El cliente puede abrir «Mis solicitudes de Service 360°» con su cuenta verificada.']}]},
 {slug:'garciloga-service-360-asignar-formacion',audience:'administrador',title:'Cómo asignar y seguir prácticas de Formación en Service 360°',
  summary:'Asigna una práctica al agente responsable y consulta si la registró como realizada.',
  keywords:['Service 360','mi formación','asignar formación','prácticas de calidad'],
  faqs:[
    {q:'¿Cómo asigno formación al agente responsable en Service 360°?',a:'Con permiso de supervisión, abre un ticket con revisión de Calidad y agente responsable. En «Formación recomendada», pulsa «Asignar al agente responsable» junto a la práctica que quieras asignar.'},
    {q:'¿Dónde veo mi formación asignada en Service 360°?',a:'Abre «Mi formación de Service 360°» en el espacio de tu empresa. Pulsa el título de una práctica para abrir el nivel recomendado.'},
    {q:'¿Cómo registro que realicé una práctica en Service 360°?',a:'En «Mi formación de Service 360°», busca la práctica y pulsa «Marcar como realizada». Su estado cambia a «Realizada».'},
    {q:'¿Dónde veo si el agente realizó la práctica?',a:'Con permiso de supervisión, abre el ticket y consulta «Formación recomendada». Junto a la práctica asignada al agente responsable aparece «Pendiente» o «Realizada».'}
  ],
  sections:[{heading:'Pasos',steps:['Asigna una práctica desde la revisión de Calidad.','El agente abre «Mi formación de Service 360°».','Consulta el estado desde el ticket.']}]},
 {slug:'garciloga-service-360-calidad',audience:'administrador',title:'Cómo revisar la calidad de atención en Service 360°',
  summary:'Registra y consulta una revisión de calidad por ticket resuelto o cerrado.',
  keywords:['Service 360','calidad de atención','revisión de calidad','formulario v1'],
  faqs:[
    {q:'¿Cómo registro una revisión de calidad de atención en Service 360°?',a:'Con acceso de supervisión, abre un ticket resuelto o cerrado. En «Calidad de atención», selecciona un valor del 0 al 4 en Claridad, Resolución y Protocolo. Pulsa «Registrar revisión».'},
    {q:'¿Dónde veo la puntuación de una revisión de calidad?',a:'Abre el ticket y ve a «Calidad de atención». «Revisión registrada» muestra el total sobre 100 y el detalle de cada criterio sobre 4. Cada criterio aporta la fracción de su peso que obtuvo en la escala de 0 a 4.'},
    {q:'¿Cómo personalizo los criterios de Calidad en Service 360°?',a:'En «Configuración», abre «Ponderación de Calidad». En cada criterio puedes indicar un «Nombre personalizado» y una «Guía de puntuación». Pulsa «Guardar ponderación». Las nuevas revisiones muestran el nombre y la guía que guardaste. Deja el nombre vacío para usar el nombre estándar.'},
    {q:'¿Dónde veo la formación recomendada tras una revisión de calidad en Service 360°?',a:'Abre la revisión registrada del ticket. Si Claridad, Resolución o Protocolo tiene 2 puntos o menos sobre 4, aparece «Formación recomendada» con la versión del ticket evaluada y enlaces a los niveles correspondientes del programa Customer Support. Pulsa un enlace para consultar el temario.'},
    {q:'¿Cómo apruebo una revisión de calidad en Service 360°?',a:'Si supervisas y otra persona registró la revisión, abre el ticket y pulsa «Aprobar revisión» en «Calidad de atención». El estado cambia a «Revisión aprobada» y queda en el historial.'},
    {q:'¿Cómo configuro la ponderación de Calidad en Service 360°?',a:'Con permiso de configuración, abre «Configuración» y busca «Ponderación de Calidad». Indica porcentajes enteros para Claridad, Resolución y Protocolo que sumen 100. Pulsa «Guardar ponderación». Las revisiones registradas conservan su puntuación y sus pesos.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre un ticket resuelto o cerrado.','Evalúa Claridad, Resolución y Protocolo.','Pulsa «Registrar revisión» y consulta la puntuación.']}]},
 {slug:'garciloga-service-360-canales-externos',audience:'administrador',title:'Cómo configurar la API de canales externos de Service 360°',
  summary:'Crea una cuenta de entrada por marca y consulta sus mensajes en la bandeja de tickets.',
  keywords:['Service 360','API de canales externos','cuenta de canal','huella SHA-256','mensajes recibidos'],
  faqs:[
    {q:'¿Cómo agrego una cuenta de la API de canales externos de Service 360°?',a:'En Configuración, abre «API de canales externos». Escribe el nombre de la cuenta, selecciona la marca y pega la huella SHA-256 de la credencial de tu integración. Pulsa «Agregar cuenta de canal» y despliega la cuenta para copiar su ruta.'},
    {q:'¿Cómo encuentro los mensajes de un canal en la bandeja de Service 360°?',a:'En «Bandeja de tickets», elige la cuenta en el filtro «Canal» y pulsa «Filtrar». Abre el ticket para ver los mensajes del hilo en «Mensajes recibidos».'},
    {q:'¿Cómo cambio la credencial de un canal externo de Service 360°?',a:'Despliega la cuenta en «API de canales externos», pega la huella de una nueva credencial y pulsa «Cambiar credencial». Configura la nueva credencial en el sistema emisor.'},
    {q:'¿Cómo respondo un ticket de un canal externo de Service 360°?',a:'Abre el ticket y escribe en «Escribe una respuesta». Pulsa «Poner respuesta en cola». En «Respuestas salientes» puedes ver el estado que confirma la integración.'},
    {q:'¿Dónde veo los estados de WhatsApp en Service 360°?',a:'Abre el ticket de la cuenta de WhatsApp y revisa «Respuestas salientes». Cuando Meta envía una confirmación del mensaje, aparece junto al estado de la cola y puede indicar enviado, entregado, leído o fallido.'},
    {q:'¿Cómo detengo la recepción de un canal externo de Service 360°?',a:'Abre la cuenta en «API de canales externos» y pulsa «Revocar credencial». Sus tickets y mensajes siguen disponibles en la bandeja.'}
  ],
  sections:[{heading:'Pasos',steps:['Registra la cuenta con su marca y la huella de la credencial.','Copia la ruta que muestra la cuenta configurada.','Filtra la bandeja por el canal para revisar los tickets recibidos.']}]},
 {slug:'garciloga-service-360-correo',audience:'administrador',title:'Cómo atender correos en Service 360°',
  summary:'Consulta los correos recibidos, responde desde el ticket y revisa los estados de entrega.',
  keywords:['correo de Service 360','buzón de atención','entrega de correo','rebote de correo','Resend'],
  faqs:[
    {q:'¿Dónde veo los correos recibidos en Service 360°?',a:'En «Bandeja de tickets», elige el buzón configurado en el filtro «Canal» y pulsa «Filtrar». Abre el ticket y revisa «Mensajes recibidos». Los correos HTML compatibles se convierten a texto; no se muestran imágenes externas ni formato enriquecido.'},
    {q:'¿Cómo respondo un correo en Service 360°?',a:'Abre el ticket y escribe en «Escribe una respuesta». Pulsa «Poner respuesta en cola» para que la integración de correo procese el envío.'},
    {q:'¿Dónde veo los estados de entrega del correo en Service 360°?',a:'En el ticket, abre «Respuestas salientes». El estado del proveedor aparece junto al estado de la cola cuando llega la confirmación.'},
    {q:'¿Qué pasa si un correo de Service 360° rebota?',a:'Consulta «Respuestas salientes» en el ticket. Si el proveedor confirma el rebote, la cuenta bloquea nuevos envíos a ese destinatario.'}
  ],
  sections:[{heading:'Pasos',steps:['Filtra por el buzón de atención.','Abre el ticket y escribe una respuesta de texto.','Consulta el resultado en «Respuestas salientes».']}]},
 {slug:'garciloga-service-360-chat-formularios',audience:'administrador',title:'Cómo publicar el chat y los formularios de Service 360°',
  summary:'Publica enlaces por marca que llevan los mensajes a la bandeja de atención.',
  keywords:['chat web','formulario de contacto','enlace público','bandeja de tickets','Service 360'],
  faqs:[
    {q:'¿Cómo publico el chat web de Service 360°?',a:'En Configuración, ve a «Chat web y formularios». Escribe un nombre, elige la marca y selecciona «Chat web». Pulsa «Publicar canal web» y luego «Abrir enlace público» para compartir la página.'},
    {q:'¿Cómo publico un formulario de contacto de Service 360°?',a:'En «Chat web y formularios», selecciona el tipo «Formulario de contacto» y una marca. Pulsa «Publicar canal web». Cada visitante puede enviar una solicitud y consultar las respuestas en el mismo navegador.'},
    {q:'¿Cómo respondo a un mensaje del chat web de Service 360°?',a:'Filtra la bandeja por el canal web y abre el ticket. Escribe en «Escribe una respuesta» y pulsa «Poner respuesta en cola». La respuesta aparece en el navegador donde se inició la conversación.'},
    {q:'¿Cómo consulto las respuestas de mi solicitud en el portal web de Service 360°?',a:'Abre el enlace del chat web o formulario en el navegador donde enviaste la solicitud. Pulsa «Consultar respuestas» para actualizar la conversación durante los siete días de acceso. Si el acceso vence, el portal oculta la conversación. Pulsa «Iniciar otra solicitud» si necesitas volver a contactar con atención.'},
    {q:'¿Cómo consulto las respuestas del portal de Service 360° si venció el acceso?',a:'Al vencer el acceso, el chat web o formulario oculta la conversación anterior. Pulsa «Iniciar otra solicitud» para contactar de nuevo con el equipo de atención.'},
    {q:'¿Cómo cambio los colores del chat o formulario de Service 360°?',a:'En «Configuración», abre «Apariencia de los canales web». Elige Esmeralda, Océano o Ciruela en la paleta de la marca y pulsa «Guardar». El chat y el formulario usan la paleta de su marca al abrir el enlace.'},
    {q:'¿Cómo desactivo un enlace público en Service 360°?',a:'En «Chat web y formularios», despliega el canal y pulsa «Desactivar enlace público». El enlace deja de recibir mensajes y los tickets se conservan en la bandeja.'}
  ],
  sections:[{heading:'Pasos',steps:['Elige la marca y el tipo de canal web.','Publica el canal y comparte su enlace.','Consulta y responde los mensajes en la bandeja.']}]},
 {slug:'garciloga-service-360-clientes',audience:'administrador',title:'Cómo gestionar expedientes de clientes en Service 360°',
  summary:'Registra clientes, vincula sus tickets y consulta el historial de atención.',
  keywords:['expediente del cliente','vincular cliente','historial de tickets','Service 360'],
  faqs:[
    {q:'¿Cómo registro un cliente en Service 360°?',a:'En Service 360° abre «Clientes» y selecciona «Registrar cliente». Escribe el nombre y completa los datos disponibles. Pulsa «Guardar cambios».'},
    {q:'¿Cómo vinculo un cliente a un ticket en Service 360°?',a:'Abre el ticket y pulsa «Vincular cliente». Busca el cliente por nombre, abre su expediente y pulsa «Vincular cliente» para confirmar.'},
    {q:'¿Dónde veo el historial de tickets de un cliente en Service 360°?',a:'Abre «Clientes» y selecciona el expediente. En «Historial de tickets» puedes abrir un ticket para revisar sus mensajes.'},
    {q:'¿Cómo comparto los recuentos de Service 360° con Harkat?',a:'Si administras la organización, abre «Clientes» y busca «Compartir recuentos con Harkat». Pulsa «Compartir recuentos». Usa «Dejar de compartir» para retirar el acceso al resumen.'},
    {q:'¿Cómo asigno un agente responsable a un cliente en Service 360°?',a:'Si supervisas la atención, abre el expediente en «Clientes». Elige un agente en «Agente responsable» y pulsa «Guardar responsable».'},
    {q:'¿Cómo registro y completo un compromiso de cliente en Service 360°?',a:'En el expediente, escribe el compromiso y la fecha límite. Pulsa «Registrar compromiso». Abre el compromiso en «Pendientes» y pulsa «Marcar como completado». Desde «Completados» puedes reabrirlo.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre Clientes y elige un expediente.','Vincula el cliente desde el ticket.','Consulta el historial en el expediente.']}]},
 {slug:'garciloga-service-360-duplicados',audience:'administrador',title:'Cómo vincular tickets duplicados en Service 360°',
  summary:'Relaciona un ticket duplicado con su caso principal y conserva los historiales.',
  keywords:['Service 360','tickets duplicados','ticket principal','retirar vínculo'],
  faqs:[
    {q:'¿Cómo vinculo un ticket duplicado en Service 360°?',a:'Con permiso de supervisión, copia la referencia del caso principal desde «Tickets duplicados». Abre el duplicado, pega la referencia en «Ticket principal» y pulsa «Vincular como duplicado».'},
    {q:'¿Dónde encuentro la referencia de un ticket?',a:'Abre «Tickets duplicados» en el detalle del ticket y consulta «Referencia de este ticket».'},
    {q:'¿Dónde veo los tickets que se vincularon al caso principal?',a:'Abre el caso principal y revisa «Duplicados vinculados» en «Tickets duplicados». Cada referencia enlaza a su ticket.'},
    {q:'¿Dónde veo posibles duplicados por asunto en Service 360°?',a:'Abre «Tickets duplicados» con permiso de supervisión. Si hay coincidencias, «Posibles duplicados por asunto» muestra hasta cinco tickets anteriores de la misma marca y de los últimos 30 días. Abre el enlace y verifica el caso antes de vincularlo.'},
    {q:'¿Cómo retiro un vínculo de duplicado?',a:'Abre el ticket duplicado con acceso de supervisión y pulsa «Retirar vínculo» en «Tickets duplicados».'}
  ],
  sections:[{heading:'Pasos',steps:['Copia la referencia del caso principal.','Abre el duplicado y vincúlalo.','Consulta ambos historiales desde los enlaces.']}]},
 {slug:'garciloga-service-360-categorias',audience:'administrador',title:'Cómo clasificar tickets por categoría en Service 360°',
  summary:'Clasifica los tickets y filtra la bandeja por categoría.',
  keywords:['Service 360','categoría de ticket','filtrar por categoría'],
  faqs:[
    {q:'¿Cómo cambio la categoría de un ticket en Service 360°?',a:'Abre el ticket. En «Categoría», elige Incidente, Solicitud, Consulta o Queja y pulsa «Guardar cambios».'},
    {q:'¿Cómo filtro la bandeja por categoría?',a:'Elige una opción en «Categoría» en la bandeja y pulsa «Filtrar».'},
    {q:'¿Cómo dejo un ticket sin categoría?',a:'Abre el ticket, selecciona «Sin categoría» y pulsa «Guardar cambios».'},
    {q:'¿Dónde veo los cambios de categoría?',a:'Con acceso de supervisión, abre el historial de auditoría del ticket y revisa los eventos que muestran «Categoría».'}
  ],
  sections:[{heading:'Pasos',steps:['Abre el ticket.','Selecciona la categoría y guarda.','Usa el filtro de la bandeja para encontrar tickets de esa categoría.']}]},
 {slug:'garciloga-service-360-fuentes-respuesta',audience:'administrador',title:'Cómo consultar fuentes para responder tickets de Service 360°',
  summary:'Consulta los artículos publicados por tu empresa mientras preparas una respuesta.',
  keywords:['Service 360','fuentes para responder','artículos publicados','preparar respuesta'],
  faqs:[
    {q:'¿Cómo consulto fuentes para responder un ticket de Service 360°?',a:'Abre el ticket, despliega «Fuentes para responder», escribe una palabra o frase y pulsa «Filtrar».'},
    {q:'¿Dónde leo el artículo que encontré?',a:'Abre su título dentro de «Fuentes para responder» para leer el contenido publicado por tu empresa.'},
    {q:'¿Cómo preparo la respuesta con un artículo?',a:'Revisa si la fuente corresponde al caso y escribe la respuesta en el campo del ticket. Si el canal permite responder, usa «Poner respuesta en cola» cuando esté lista.'},
    {q:'¿Qué hago si la consulta no encuentra resultados?',a:'Prueba una frase más corta o una palabra del proceso. El buscador revisa el título y el texto de los artículos publicados.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre el ticket.','Busca y lee una fuente publicada.','Revisa el contenido antes de preparar la respuesta.']}]},
 {slug:'garciloga-service-360-acceso-contractual',audience:'administrador',title:'Cómo funciona el acceso por contrato a Service 360°',
  summary:'Consulta cómo se relacionan el contrato, el asiento y el rol de atención.',
  keywords:['Service 360','acceso por contrato','asientos de servicio'],
  faqs:[
    {q:'¿Cómo se contrata el acceso a Service 360°?',a:'El catálogo registra Service 360° como módulo por contrato y por asiento. Consulta con la administración de tu organización si su contrato contiene el módulo.'},
    {q:'¿Cómo sé si puedo trabajar en la bandeja de Service 360°?',a:'Abre el espacio de Service 360° de tu organización. Para atender tickets necesitas un contrato vigente, el asiento correspondiente y un rol con acceso de atención.'},
    {q:'¿Dónde asigno un rol de atención?',a:'En Configuración de Service 360°, abre «Acceso del personal», elige el miembro y su rol, y pulsa «Aplicar acceso».'},
    {q:'¿Cómo se distingue un rol de atención de un asiento?',a:'El asiento cubre el acceso contratado de una persona. El rol define si puede consultar, atender o supervisar la bandeja.'}
  ],
  sections:[{heading:'Pasos',steps:['Confirma la vigencia del módulo en tu organización.','Abre Service 360° y administra el rol desde «Acceso del personal».']}]},
 {slug:'garciloga-service-360-demanda',audience:'administrador',title:'Cómo consultar la demanda de atención en Service 360°',
  summary:'Revisa los tickets recibidos y la estimación de entradas próximas.',
  keywords:['Service 360','demanda de atención','tickets estimados','historial de demanda'],
  faqs:[
    {q:'¿Dónde veo la demanda de atención en Service 360°?',a:'Con acceso de supervisión, abre «Distribución automática» y busca «Demanda de atención».'},
    {q:'¿Cómo veo cuántos tickets llegaron en los últimos días?',a:'En «Demanda de atención», despliega «Historial de 28 días» para consultar los tickets recibidos por fecha UTC.'},
    {q:'¿Cómo se calcula la estimación de demanda?',a:'La lista «Tickets estimados» cubre siete días. Para cada fecha usa el promedio del mismo día de la semana en los 28 días completos anteriores, incluidos los días con cero entradas.'},
    {q:'¿Dónde consulto la capacidad disponible junto a la demanda?',a:'En la misma pantalla de «Distribución automática», abre «Carga y capacidad» para comparar la estimación con los cupos disponibles en el momento.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre «Distribución automática».','Consulta «Demanda de atención».','Despliega el historial para comparar con los tickets recibidos.']}]},
 {slug:'garciloga-service-360-distribucion',audience:'administrador',title:'Cómo distribuir tickets automáticamente en Service 360°',
  summary:'Configura la capacidad de los agentes y distribuye los tickets de la cola.',
  keywords:['distribución automática','capacidad de agentes','distribuir cola','Service 360'],
  faqs:[
    {q:'¿Cómo activo la distribución automática en Service 360°?',a:'Si supervisas la atención, abre «Distribución automática» y pulsa «Activar distribución». Los tickets nuevos pueden asignarse a los agentes disponibles que tengan capacidad.'},
    {q:'¿Cómo configuro la disponibilidad de un agente en Service 360°?',a:'En «Disponibilidad de agentes», despliega su nombre. Indica la «Capacidad máxima», elige la ventana en «Disponibilidad» y pulsa «Guardar cambios». Selecciona «No disponible» para pausar el reparto a ese agente.'},
    {q:'¿Cómo distribuyo la cola de tickets en Service 360°?',a:'Abre «Distribución automática» y pulsa «Distribuir cola». Se atienden primero los tickets de mayor prioridad. Los tickets siguen en la cola si se agota la capacidad disponible. Consulta «Carga y capacidad» para ver pendientes sin asignar, agentes disponibles y cupos libres antes de aplicar los requisitos de cada ticket.'},
    {q:'¿Cómo pauso la distribución automática de tickets en Service 360°?',a:'En «Distribución automática», pulsa «Desactivar distribución». Los agentes conservan los tickets que ya tienen asignados.'},
    {q:'¿Cómo exijo un departamento, habilidades e idioma al distribuir tickets en Service 360°?',a:'En «Reglas por departamento», activa «Exigir pertenencia al departamento». Elige el idioma y escribe los códigos de habilidades separados por comas. Usa los mismos códigos al configurar «Elegibilidad del agente».'},
    {q:'¿Cómo cambio el idioma de un ticket sin asignar en Service 360°?',a:'Si supervisas la atención, abre el ticket y despliega «Requisitos de distribución». Elige el departamento y el idioma del ticket, luego pulsa «Guardar cambios». Puedes pulsar «Distribuir cola» para procesarlo.'}
  ],
  sections:[{heading:'Pasos',steps:['Configura la capacidad y disponibilidad de los agentes.','Activa la distribución desde la bandeja.','Distribuye la cola para asignar tickets pendientes.']}]},
 {slug:'garciloga-service-360-asistencia',audience:'administrador',title:'Cómo usar turnos y asistencia en Service 360°',
  summary:'Selecciona qué evidencia determina la disponibilidad de los agentes para recibir tickets.',
  keywords:['turnos programados','fuente de disponibilidad','asistencia activa','Presence Shield','Service 360'],
  faqs:[
    {q:'¿Cómo uso turnos programados para distribuir tickets en Service 360°?',a:'Como administrador, abre «Distribución automática», busca «Fuente de disponibilidad», selecciona «Turno programado» y pulsa «Guardar cambios». Los agentes necesitan una licencia de Time Tracking y un turno vigente.'},
    {q:'¿Cómo excluyo de la distribución a agentes en descanso o sin fichaje activo?',a:'En «Fuente de disponibilidad» elige «Turno y asistencia activa». Solo se considera disponible a un agente que está dentro de su turno y tiene una sesión de trabajo activa, sin descanso ni revisión pendiente.'},
    {q:'¿Cómo exijo una entrada verificada por Presence Shield en Service 360°?',a:'Elige «Turno y entrada verificada por Presence Shield» y pulsa «Guardar cambios». La distribución comprueba la verificación de la entrada de la sesión activa. Un fichaje provisional no cumple ese requisito.'},
    {q:'¿Cómo recupero las ventanas manuales de disponibilidad en Service 360°?',a:'En «Fuente de disponibilidad», selecciona «Ventana manual» y pulsa «Guardar cambios». Se aplican las ventanas manuales que sigan vigentes.'},
    {q:'¿Cómo evito asignar tickets a agentes de vacaciones en Service 360°?',a:'Como administrador, abre «Distribución automática». En «Ausencias de Time Off», selecciona «Considerar ausencias aprobadas» y pulsa «Guardar cambios». Requiere una licencia vigente de Time Off. Se aplica durante las vacaciones y los permisos parciales aprobados en cualquier fuente de disponibilidad.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre Distribución automática desde la bandeja.','Elige la fuente de disponibilidad y guarda.','Consulta los agentes disponibles en Carga y capacidad.']}]},
  {slug:'laboratorio-cognitivo-nara-v100',audience:'administrador',title:'Cómo ejecutar escenarios del núcleo cognitivo experimental V100',summary:'Laboratorio reservado al propietario; disponible si está habilitado.',keywords:['núcleo cognitivo experimental','escenarios V100','Nara V100'],faqs:[{q:'¿Cómo ejecuto un escenario V100 de Nara?',a:'Como propietario, abre Aprendizaje de Garciloga. Si está habilitado el Núcleo cognitivo experimental, elige un escenario y pulsa «Ejecutar escenario V100».'},{q:'¿El núcleo V100 utiliza datos de clientes?',a:'No. Usa escenarios sintéticos fijos y pesos preparados fuera de línea.'},{q:'¿Puedo activar ciclos persistentes con el laboratorio V100?',a:'No. La activación persistente permanece bloqueada y las operaciones reales no están autorizadas.'},{q:'¿Qué significan las métricas del núcleo cognitivo V100?',a:'Son resultados de evaluación sintética, no certificación independiente ni precisión del soporte.'}],sections:[{heading:'Pasos',steps:['Abre Aprendizaje de Garciloga como propietario.','Selecciona un escenario en Núcleo cognitivo experimental.','Pulsa «Ejecutar escenario V100».','Revisa las métricas y advertencias del resultado.']}]},
{slug:'laboratorio-experimental-nara',audience:'administrador',title:'Cómo usar el laboratorio experimental de Nara',summary:'Prueba escenarios ficticios de razonamiento y autoevaluación de Nara en el panel reservado al propietario.',keywords:['laboratorio experimental nara','V72','simulación hipotética','autoevaluación'],faqs:[
 {q:'¿Dónde está el laboratorio experimental de Nara?',a:'Si el módulo de conocimiento está habilitado y tienes acceso de propietario, abre Aprendizaje de Garciloga en Administración y busca «Laboratorio de razonamiento».'},
 {q:'¿Cómo pruebo el laboratorio experimental de Nara?',a:'Elige un escenario y pulsa «Aceptar revisión y simular». El laboratorio muestra las tareas ficticias y su autoevaluación.'},
 {q:'¿Cómo pruebo un obstáculo en el laboratorio de Nara?',a:'Elige «Obstáculo en tarea 2» y pulsa «Aceptar revisión y simular». Revisa las desviaciones y las propuestas de revisión.'},
 {q:'¿La simulación experimental de Nara cambia datos reales?',a:'No. La aceptación es solo para la simulación, sin acciones operativas ni cambios de permisos. El motor de soporte permanece separado.'}
 ],sections:[{heading:'Pasos',steps:['Abre Aprendizaje de Garciloga como propietario.','Selecciona un escenario en Laboratorio de razonamiento.','Pulsa «Aceptar revisión y simular».','Consulta tareas, desviaciones y propuestas de revisión.']}]},

 {slug:'politicas-time-off',audience:'administrador',title:'Cómo crear y asignar políticas de Time Off',
  summary:'Crea políticas de vacaciones y ausencias propias de tu empresa y asígnalas a las personas.',
  keywords:['política de vacaciones','políticas time off','constructor de políticas','saldo','asignar política','antigüedad','días personales'],
  faqs:[
   {q:'¿Cómo creo una política de vacaciones?',a:'En Time Off › Configuración selecciona «Vacaciones» en «Tipos de ausencia disponibles» y pulsa «Agregar seleccionadas a políticas», o elige «Personalizar sus reglas» y después «Guardar y agregar a políticas». La creación no asigna empleados ni concede saldos.'},
   {q:'¿Cómo personalizo una política existente?',a:'Pulsa «Copiar para personalizar». Se crea una política nueva y la anterior conserva su historial; asigna la nueva cuando esté lista.'},
   {q:'¿Cómo asigno una política a mis empleados?',a:'Los derechos y saldos solo se aplican al asignarla y contabilizarlos. Hazlo desde «Administración de Time Off»; la asignación queda registrada en auditoría.'},
   {q:'¿Qué reglas puedo configurar en una política?',a:'Configura medios días, permisos por horas y calendario directamente. Abre «Derechos y acumulación», «Ciclos y prorrateos», «Transferencia y vencimientos», «Solicitudes y comprobantes» o «Aprobaciones y equipo» solo si necesitas cambiar esas reglas.'},
   {q:'¿Puedo dar más días que la ley?',a:'Sí. La normativa es una referencia mínima; tu organización puede crear más días, permisos y reglas propias sin afectar a otras empresas. La revisión legal es responsabilidad de cada empresa.'},
   {q:'¿Puedo agregar varias ausencias y configurar permisos con o sin saldo?',a:'Sí. En Time Off › Configuración marca varias casillas en «Tipos de ausencia disponibles» y pulsa «Agregar seleccionadas a políticas»: cada tipo se crea como una política independiente y asignable. Para definir un saldo, entra en «Personalizar sus reglas», abre «Derechos y acumulación» y elige cómo se acumula; «Sin saldo acumulable / sin límite anual» no devenga automáticamente días. Asigna los derechos que correspondan desde administración.'},
   {q:'¿Puedo configurar permisos con o sin saldo?',a:'En Time Off › Configuración abre «Personalizar sus reglas» y después «Derechos y acumulación». En «Cómo se acumula el beneficio» elige la modalidad de saldo o «Sin saldo acumulable / sin límite anual». Pulsa «Guardar y agregar a políticas». Crear la política no concede saldos.'}
  ],
  sections:[
   {heading:'¿Cómo agrego varios tipos de ausencia directamente a las políticas de mi empresa?',paragraphs:['Abre Time Off › Configuración. En «Tipos de ausencia disponibles» marca las casillas y pulsa «Agregar seleccionadas a políticas». Cada tipo queda como una política independiente y asignable.']},

   {heading:'Pasos',steps:['Abre Time Off › Configuración y selecciona los tipos de ausencia que tu organización necesita.','Pulsa «Agregar seleccionadas a políticas» o personaliza uno mediante «Personalizar sus reglas».','Guarda y asigna cada política a las personas que correspondan; guardar no concede saldos.']},
   {heading:'Importante',paragraphs:['Los saldos, aprobadores y plazos dependen de la política que configures. Garciloga no define esos valores por tu empresa.']}
  ]},
 {slug:'calendarios-festivos',audience:'administrador',title:'Cómo configurar calendarios de festivos',
  summary:'Publica calendarios de días festivos por país y región con historial de cambios.',
  keywords:['festivos','días festivos','calendario festivo','calendarios por región','feriados','añadir festivo'],
  faqs:[
   {q:'¿Cómo agrego un día festivo?',a:'En «Calendarios por país y región» abre el calendario, pulsa «Editar nueva revisión», usa «Añadir festivo» y publica con «Publicar con auditoría».'},
   {q:'¿Cómo creo un calendario de festivos nuevo?',a:'En «Calendarios por país y región» crea un nuevo calendario, escribe el «Nombre del calendario» y añade sus festivos.'},
   {q:'¿Un cambio de festivos modifica las ausencias ya aprobadas?',a:'No. Los días publicados se consideran al calcular nuevas solicitudes según su política; cada cambio queda versionado y no recalcula ni borra ausencias aprobadas.'},
   {q:'¿Qué debo escribir en el motivo de publicación?',a:'Describe por qué publicas o cambias el calendario: queda en el historial de auditoría.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre la administración de Time Off › Calendarios por país y región.','Elige el calendario y pulsa «Editar nueva revisión».','Añade o ajusta festivos, escribe el motivo y pulsa «Publicar con auditoría».']}
  ]},
 {slug:'reglas-de-asistencia-qr-ubicacion-wifi',audience:'administrador',title:'Cómo configurar QR, ubicación y Wi‑Fi para registrar asistencia',
  summary:'Activa Garciloga Presence Shield por sucursal con geocercas, QR temporal y redes autorizadas.',
  keywords:['presence shield','geocerca','qr','ubicación','wifi','bssid','gps','sucursal','validar presencia'],
  faqs:[
   {q:'¿Cómo exijo QR y ubicación para checar entrada?',a:'En Configuración de asistencia, en «Garciloga Presence Shield», marca «Requerir GPS + QR para Clock In» en la sucursal y pulsa «Guardar». Se activa por oficina para no interrumpir marcaciones existentes.'},
   {q:'¿Cómo creo una geocerca para mi oficina?',a:'En «Geocercas» elige la sucursal, escribe el nombre, la latitud y longitud y el radio en metros, y pulsa «Agregar geocerca». Sin geocerca no se valida ubicación.'},
   {q:'¿Cómo autorizo una red Wi‑Fi?',a:'Al agregar la geocerca escribe el BSSID de la red en «Wi-Fi autorizadas (BSSID, opcional)». También puedes indicar rangos de IP pública.'},
   {q:'¿Dónde muestro el QR de la oficina?',a:'Con la validación activa aparece el botón «Pantalla QR» en la sucursal; ábrelo en una pantalla de la oficina. El QR es temporal.'},
   {q:'¿Qué radio puedo configurar?',a:'En Presence Shield el radio permitido va de 25 a 300 metros (inicia en 50). Cada geocerca también define su propio radio.'},
   {q:'¿Qué pasa si alguien registra su entrada sin presencia validada?',a:'La marca queda para revisión y, si la conexión falló, se conserva como provisional. Activa «Avisar a RH de marcaciones sin presencia validada» para recibir el aviso.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Crea la sucursal y su geocerca en Configuración de asistencia.','Activa «Requerir GPS + QR para Clock In» y ajusta el radio.','Abre «Pantalla QR» en la oficina para que las personas escaneen al registrar su entrada.']},
   {heading:'Importante',paragraphs:['La verificación presencial no sustituye el registro de tiempo trabajado. Si la persona no cumple una regla, la marca puede quedar para revisión de RH según tu configuración.']}
  ]},
 {slug:'configurar-asistencia-y-horas-extra',audience:'administrador',title:'Cómo configurar sucursales, empleados y flujos de horas extra',
  summary:'Da de alta personas, sucursales y turnos, y define los aprobadores y alertas de horas extra.',
  keywords:['configuración de asistencia','sucursales','dar de alta empleados','turnos','zona horaria','frecuencia de nómina','aprobadores de horas extra','tope semanal'],
  faqs:[
   {q:'¿Cómo doy de alta a un empleado en asistencia?',a:'En Configuración de asistencia agrega a la persona en empleados con «Dar de alta», con su fecha de ingreso y, si quieres que registre desde su cuenta, vincúlala a una persona de la empresa.'},
   {q:'¿Cómo agrego una sucursal?',a:'En Configuración de asistencia pulsa «Agregar sucursal» y define su zona horaria.'},
   {q:'¿Cómo configuro quién aprueba las horas extra?',a:'En «Horas extra · Alertas y flujos de aprobación» elige los niveles (responsable directo, responsable de ausencias o RH, o sin aprobaciones) y pulsa «Guardar alertas y aprobadores». Solo aplica a solicitudes nuevas.'},
   {q:'¿La aprobación de horas extra tiene varios niveles?',a:'Sí, es secuencial: pasa al siguiente nivel solo cuando el anterior aprueba, y un rechazo termina el flujo.'},
   {q:'¿Cómo defino la frecuencia de nómina y la zona horaria?',a:'En los ajustes generales de asistencia: «Zona horaria (IANA)», «La semana inicia» y «Frecuencia de nómina»; luego «Guardar ajustes».'},
   {q:'¿Dónde configuro la política de entrada, descansos y horas extra?',a:'En Asistencia › Configuración baja a «Políticas de asistencia». Crea la política indicando el nombre y «País y plantilla de referencia», luego abre «Entrada, salida y retardos», «Comida y descansos», «Horas extra y banco de tiempo» o «Verificación y controles» para ajustar las reglas. Después guarda y asigna la política a empresa, sucursal o empleado.'}
  ],
  sections:[
   {heading:'Quién puede configurar',paragraphs:['Como supervisor puedes programar turnos; el resto lo configura un administrador. Las reglas laborales dependen de la política y la jurisdicción de tu empresa, y su revisión legal es responsabilidad de cada empresa.']}
  ]},
 {slug:'modulos-de-la-empresa',audience:'administrador',title:'Cómo ver y abrir los módulos de mi empresa',
  summary:'Consulta qué módulos están activos en tu organización y abre cada uno.',
  keywords:['módulos','mis módulos','suite','complementos','módulos de mi organización','activar módulo','acceso'],
  faqs:[
   {q:'¿Dónde veo los módulos de mi organización?',a:'En «Módulos de mi organización» dentro de Mis equipos: lista las áreas disponibles, como Control de asistencia y tiempo, Time Off, Academia empresarial y Desempeño y evaluaciones.'},
   {q:'¿Cómo abro un módulo activo?',a:'Usa el acceso directo de la tarjeta de cada módulo, por ejemplo «Clock In · Time Tracking» o «Time Off · Vacaciones y ausencias».'},
   {q:'¿Por qué no veo un módulo?',a:'Tu acceso depende del plan, la organización y los permisos. Los módulos en preparación permiten registrar interés sin cargos.'},
   {q:'¿Dónde configuro las reglas de asistencia y Time Off?',a:'En «Configurar en Ajustes» y «Configurar políticas de Time Off» dentro de la tarjeta de cada módulo.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Mis equipos y entra a tu organización.','Abre «Módulos».','Elige el módulo y pulsa su acceso.']}
  ]},
 {slug:'invitar-personas',audience:'administrador',title:'Cómo invitar personas a mi organización',
  summary:'Prepara una invitación con correo, puesto y rol de acceso, y comparte el enlace.',
  keywords:['invitar','invitación','agregar empleados','nuevo usuario','correo de invitación','equipo interno','alta de persona'],
  faqs:[
   {q:'¿Cómo invito a una persona a mi empresa?',a:'En «Invitar personas» escribe su correo, su puesto y el rol de acceso, elige un equipo interno si aplica y pulsa «Preparar invitación».'},
   {q:'¿Quién puede invitar personas?',a:'Solo el responsable de la compañía y los administradores.'},
   {q:'¿Cómo recibe la invitación la persona?',a:'Recibe un correo si el proveedor lo acepta; si no está confirmado, comparte el enlace. La persona debe iniciar sesión con el correo invitado y pulsar «Aceptar invitación».'},
   {q:'¿Cuántas personas puedo invitar?',a:'Depende del plan y de los usuarios contratados. La organización gratuita admite hasta 5 empleados; para más, contrata usuarios.'},
   {q:'¿El puesto que escribo cambia los permisos de la persona?',a:'No. El puesto actual no equivale al rol de acceso; el objetivo de carrera es una aspiración, no un ascenso.'},
   {q:'¿Cómo encuentro a una persona cuando hay muchas licencias?',a:'En «Licencias y bajas» consulta «Personas disponibles para gestionar» y usa «Anterior» o «Siguiente» para recorrer páginas de 50 personas. «Invitaciones que reservan asiento» tiene sus propias páginas de 50 invitaciones vigentes.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre tu organización › «Invitar personas».','Escribe correo, puesto y rol de acceso.','Pulsa «Preparar invitación» y comparte el enlace si el correo no está confirmado.']}
  ]},
 {slug:'importar-invitaciones-masivas',audience:'administrador',title:'Cómo cargar una plantilla de invitaciones masivas',
  summary:'Revisa un archivo de hasta 5000 personas y guarda las filas válidas como pendientes para aprobar su envío después.',
  keywords:['alta masiva','importar invitaciones','plantilla de personal','lotes','errores por fila','numero de empleado','sucursal al importar'],
  faqs:[
   {q:'¿Cómo importo invitaciones de personal por Excel o CSV?',a:'En tu organización abre «Alta masiva por Excel» y pulsa «Descargar plantilla». Llena la columna «correo» y, si aplica, nombre, rol, puesto, equipo, correo del jefe directo, número de empleado, sucursal (su código), departamento y fecha de ingreso. Selecciona un archivo .xlsx o .csv.'},
   {q:'¿Cómo reviso el archivo antes de guardarlo?',a:'Pulsa «Revisar archivo». La pantalla muestra cuántas personas se pueden invitar, los asientos disponibles, errores por fila y las primeras 50 filas válidas. «Descargar errores en Excel» entrega el reporte completo de errores y duplicados.'},
   {q:'¿Cuántas personas puedo importar en un archivo?',a:'El archivo puede contener hasta 5000 personas y 6 MB. «Guardar filas válidas como pendientes» procesa lotes de hasta 500; la barra muestra cuántos lotes se guardaron.'},
   {q:'¿Qué hago si se interrumpe la importación?',a:'Con el mismo archivo aún seleccionado, vuelve a pulsar «Guardar filas válidas como pendientes». Los lotes ya confirmados se reconocen por su solicitud y no se duplican. Si el archivo o los registros cambiaron, usa «Revisar archivo» otra vez.'},
   {q:'¿Cómo asigno sucursal y departamento a las personas que importo?',a:'Escribe su «numero de empleado» y, en la misma fila, la «sucursal», el «departamento» o la «fecha de ingreso». Cuando la persona acepta la invitación se crea su expediente de asistencia con esos datos; si ya existía una ficha sin correo con ese número, se vincula a su cuenta y conserva su historial. Quien ya trabajó en la compañía aparece como omitida: recontrátala desde «Recontratación».'},
   {q:'¿Guardar las filas pendientes envía correos o reserva licencias?',a:'No. Guardar deja filas pendientes sin enviar correos ni reservar asientos. En «Invitaciones pendientes» selecciona las personas y confirma el envío; allí se comprueban los cupos.'}
  ],
  sections:[{heading:'Pasos',steps:['Descarga la plantilla y completa el archivo.','Pulsa «Revisar archivo» y descarga los errores si aparecen.','Pulsa «Guardar filas válidas como pendientes» y observa el progreso por lotes.','Abre «Invitaciones pendientes» para aprobar el envío con comprobación de cupos.']}]
 },
 {slug:'experiencia-pocket-o-clasico',audience:'administrador',title:'Cómo elegir la experiencia Pocket o Clásico para tus empleados',
  summary:'Asigna a los empleados de cada empresa la experiencia Clásico (la actual) o Pocket (Mi día, Clock In y módulos en el celular).',
  keywords:['pocket','clásico','experiencia móvil','modalidad de acceso','app para empleados','cambiar a pocket'],
  faqs:[
   {q:'¿Cómo asigno Pocket o Clásico a mis empleados?',a:'Abre «Configuración de empresa y equipos» o tu perfil, en «Experiencia móvil para mis empresas». En «Asignar experiencia a empleados» elige «Clásico · Experiencia actual» o «Pocket · Nueva experiencia operativa» y pulsa «Guardar experiencia móvil».'},
   {q:'¿Qué diferencia hay entre Pocket y Clásico?',a:'Clásico conserva el diseño y la navegación que ya conocen tus empleados. Pocket les da acceso directo a Inicio, Mi jornada, Módulos y Perfil, con Clock In para registrar entrada, descanso y salida.'},
   {q:'¿Mis empleados pueden volver a Clásico si asigno Pocket?',a:'No. Mientras Pocket esté asignado, los empleados no pueden cambiar a Clásico. Los dueños y administradores conservan la gestión empresarial y pueden cambiar esta configuración.'},
   {q:'¿La experiencia aplica a todas mis empresas?',a:'No. La elección es independiente para cada empresa y aplica a sus empleados en cualquier dispositivo. Las cuentas personales conservan sus preferencias.'},
   {q:'¿Qué significa que la experiencia experimental está pausada?',a:'Si ves ese aviso, la selección Pocket se guarda pero surtirá efecto cuando se reactive. Mientras tanto tus empleados siguen con Clásico.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre tu organización › «Configuración de empresa y equipos».','En «Asignar experiencia a empleados» elige Clásico o Pocket.','Pulsa «Guardar experiencia móvil» y espera «Se guardó la experiencia móvil para esta empresa».']},{heading:'Acceso',paragraphs:['Solo el responsable o un administrador de la empresa puede cambiar la experiencia. No modifica permisos ni datos de los empleados.']}]
 },
 {slug:'cupo-de-licencias',audience:'administrador',title:'Cómo se reparte el cupo de licencias de tu empresa',
  summary:'Consulta qué ocupa cada licencia (miembros, invitaciones, reservas y fichas sin cuenta) y el historial de movimientos del cupo.',
  keywords:['cupo de licencias','asientos ocupados','licencias disponibles','fichas sin cuenta','historial del cupo','reutilizar licencias'],
  faqs:[
   {q:'¿Dónde veo qué está ocupando mis licencias?',a:'En tu organización abre «Licencias y bajas». La sección «De dónde sale el uso» muestra cuántos lugares ocupan los miembros activos, las invitaciones vigentes, las reservas y las fichas sin cuenta.'},
   {q:'¿Las fichas de personal sin correo ocupan licencia?',a:'Sí. Cada ficha activa sin cuenta ocupa un lugar del mismo cupo que las licencias. Si el cupo está lleno, no se puede invitar, importar, reservar ni crear otra ficha sin correo hasta liberar un lugar o ampliar el contrato.'},
   {q:'¿Cómo libero una licencia para reutilizarla?',a:'Da de baja a la persona, revoca una invitación vigente o desactiva una ficha sin cuenta. El lugar queda libre para otra alta. Cuando una ficha sin correo se vincula a la cuenta de la persona, sigue ocupando un solo lugar.'},
   {q:'¿Dónde veo el historial de movimientos del cupo?',a:'En «Licencias y bajas», la sección «Historial del cupo» lista los últimos 30 movimientos: invitaciones, importaciones, bajas, recontrataciones, fichas sin correo y cambios de contrato, con si ocupan o liberan lugar.'},
   {q:'¿Qué hago si dice «Expediente pendiente de revisar»?',a:'La persona aceptó su invitación, pero su número de empleado ya pertenecía a otra cuenta o ya tenía expediente. Su acceso funciona; revisa la ficha de asistencia y corrige el número manualmente.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre tu organización › «Licencias y bajas».','Revisa «De dónde sale el uso» para ver qué ocupa el cupo.','Consulta «Historial del cupo» para ver altas y liberaciones recientes.']},{heading:'Acceso',paragraphs:['Solo el responsable o un administrador de la empresa ve esta pantalla. Las reglas de cupo dependen del contrato de tu empresa.']}]
 },
 {slug:'bajas-masivas-de-licencias',audience:'administrador',title:'Cómo dar de baja a varias personas de una empresa',
  summary:'Selecciona personas o importa un Excel/CSV, revisa el lote y confirma las bajas en una sola operación.',
  keywords:['baja masiva','bajas de empleados','importar bajas por Excel','liberar varias licencias','dar de baja varias personas','recibo de bajas'],
  faqs:[
   {q:'¿Cómo doy de baja a varias personas a la vez?',a:'En «Licencias y bajas», marca hasta 50 personas de la página visible en «Baja masiva», elige el motivo y pulsa «Revisar bajas». Comprueba los nombres y los cupos; después pulsa «Confirmar bajas masivas».'},
   {q:'¿Dónde veo el historial y descargo el resultado de una baja masiva?',a:'En «Licencias y bajas» abre «Historial de bajas masivas». Usa «Anterior» o «Siguiente» para recorrer lotes de 50 y «Descargar resultado CSV» para guardar las filas, el motivo, el sucesor y el resultado del lote. Pulsa «Actualizar historial» si acabas de confirmar una baja.'},
   {q:'¿Cómo importo bajas de empleados por Excel o CSV?',a:'En «Baja masiva» descarga la plantilla CSV o elige un archivo .xlsx o .csv con las columnas correo, motivo y sucesor_correo. Admite hasta 100 personas por lote. Pulsa «Revisar archivo»; si hay errores por fila, pulsa «Descargar errores CSV», corrige el archivo y vuelve a revisarlo antes de confirmar.'},
   {q:'¿Qué hago si una persona tiene reportes directos?',a:'Elige un responsable en «Sucesor de reportes directos». Si hay reportes que permanecerán activos y no eliges sucesor, la revisión rechaza el lote.'},
   {q:'¿Se dan de baja algunas personas si falla una fila?',a:'La confirmación aplica todas las bajas en una sola transacción. Si una fila cambió o alguien tiene una jornada de asistencia abierta, el lote se rechaza sin bajas parciales. Recursos Humanos debe revisar y cerrar la jornada antes de volver a confirmar.'},
   {q:'¿Qué hago si se pierde la conexión al confirmar bajas masivas?',a:'La pantalla intenta consultar el recibo con la misma solicitud. Si aún no puede confirmar el resultado, conserva el identificador mostrado y pide revisar ese recibo antes de repetir la operación.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre tu organización › «Licencias y bajas».','Marca las personas visibles o selecciona un archivo Excel/CSV.','Pulsa «Revisar bajas» o «Revisar archivo»; verifica nombres, errores y cupos.','Pulsa «Confirmar bajas masivas» y espera el resultado.']},{heading:'Acceso',paragraphs:['Solo el responsable o un administrador de la empresa puede usar esta operación. La baja retira el acceso empresarial y conserva el historial personal.']}]
 },
 {slug:'personal-sin-correo',audience:'administrador',title:'Cómo registrar la asistencia de personal sin correo',
  summary:'Alta masiva de fichas sin cuenta, PIN personal para el quiosco, vinculación posterior y cupo del contrato.',
  keywords:['personal sin correo','empleados sin correo','sin cuenta','quiosco','kiosco','PIN','checar sin celular','alta masiva de empleados','vincular cuenta'],
  faqs:[
   {q:'¿Cómo doy de alta a personas que no tienen correo?',a:'En Asistencia abre «Configuración» › «Empleados» y pulsa «Personal sin correo: alta masiva, PIN y vinculación». Pulsa «Descargar plantilla CSV», llena número y nombre (y si quieres sucursal, departamento y fecha de ingreso), elige el archivo y pulsa «Dar de alta». Si una fila falla, no se da de alta ninguna.'},
   {q:'¿Cómo checa una persona sin correo?',a:'Un responsable abre «Quiosco de asistencia» desde «Asistencia del equipo». La persona escribe su número de empleado y su PIN de 6 dígitos y pulsa «Entrada», «Inicio de comida», «Fin de comida» o «Salida».'},
   {q:'¿Cómo asigno o cambio el PIN del quiosco?',a:'En «Personal sin correo», junto a la ficha escribe un PIN de 6 dígitos y pulsa «Asignar PIN» o «Cambiar PIN». Entrégalo en persona. No se aceptan secuencias ni números repetidos, y tras cinco PIN incorrectos seguidos la persona queda bloqueada 15 minutos; cambiar el PIN la desbloquea.'},
   {q:'¿Cómo vinculo una ficha sin correo con su cuenta?',a:'Cuando la persona ya aceptó una invitación a la empresa, en «Personal sin correo» elige su cuenta en «Vincular con una cuenta…» y pulsa «Vincular cuenta». Conserva su número, su historial de asistencia y su expediente.'},
   {q:'¿El personal sin correo ocupa licencias?',a:'Sí. Cada ficha activa sin cuenta ocupa un lugar del contrato además de las licencias usadas. «Cupo del contrato» muestra las licencias usadas, las fichas sin cuenta y el límite; si no hay cupo, el alta se rechaza completa.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre «Configuración» › «Empleados» › «Personal sin correo: alta masiva, PIN y vinculación».','Da de alta las fichas con la plantilla CSV.','Asigna un PIN a cada persona y entrégaselo en persona.','La persona checa en el «Quiosco de asistencia» de su responsable.']},{heading:'Quién puede usarlo',paragraphs:['El alta, los PIN y la vinculación los hace el responsable o un administrador. El quiosco lo abre un responsable, gerente o supervisor en su propio dispositivo; cada registro queda auditado como checada de quiosco identificada con PIN.']}]
 },
 {slug:'presencia-multicentro',audience:'administrador',title:'Cómo autorizar varios centros de trabajo para checar',
  summary:'Políticas de presencia por empresa, departamento o persona, con varios centros autorizados e historial de cambios.',
  keywords:['multicentro','varios centros','multifrente','varias sucursales','checar en otra sucursal','presencia','geolocalización','Presence Shield','centros autorizados'],
  faqs:[
   {q:'¿Cómo permito que una persona cheque en varias sucursales?',a:'En Asistencia › «Configuración» pulsa «Presencia multicentro». En «Definir política» elige el nivel «Persona» o «Departamento», marca «Presencia GPS + QR obligatoria», selecciona los centros autorizados y pulsa «Guardar política». La persona escanea el QR del centro donde está y se valida con GPS.'},
   {q:'¿Qué política se aplica si hay varias?',a:'La de la persona tiene prioridad sobre la de su departamento, y esta sobre la de toda la empresa. Si no hay ninguna, se usa la sucursal base de la ficha, como antes.'},
   {q:'¿Por qué no puedo elegir una sucursal como centro autorizado?',a:'Para exigir presencia en un centro, ese centro debe tener Presence Shield activo con su punto GPS. Actívalo en «Configuración» › «Presence Shield» y vuelve a «Presencia multicentro».'},
   {q:'¿Cómo exento a alguien de comprobar presencia?',a:'En «Definir política» elige su nivel, marca «Sin comprobación de presencia» y pulsa «Guardar política». Para volver a heredar la regla superior pulsa «Quitar política de este nivel».'},
   {q:'¿Dónde veo quién cambió las políticas de presencia?',a:'En «Presencia multicentro», la sección «Historial de cambios» muestra cada cambio con su valor anterior y fecha. No se puede editar ni borrar.'}
  ],
  sections:[{heading:'Pasos',steps:['Activa Presence Shield en cada centro que vayas a autorizar.','Abre «Configuración» › «Presencia multicentro».','Elige nivel, comprobación y centros; pulsa «Guardar política».','Revisa «Políticas vigentes» y «Historial de cambios».']},{heading:'Cómo se decide el centro',paragraphs:['El centro de cada entrada lo determina el servidor con el QR rotativo de la estación, no la persona. Si el QR es de un centro que no está autorizado, la entrada se rechaza con un mensaje claro. Solo el responsable o un administrador de la empresa puede cambiar estas políticas.']}]
 },
 {slug:'recontratar-exempleados',audience:'administrador',title:'Cómo recontratar a una persona que ya trabajó en tu empresa',
  summary:'Recontrata a un exempleado con su misma cuenta e historial, permisos mínimos y un contrato nuevo en su expediente.',
  keywords:['recontratar','recontratación','reingreso','exempleado','volver a contratar','reactivar empleado','rehire'],
  faqs:[
   {q:'¿Cómo recontrato a una persona que ya trabajó en la empresa?',a:'En «Licencias y bajas» pulsa «Recontratación». Busca a la persona en «Exempleados», elige la fecha de inicio, escribe el puesto, elige el rol al volver y pulsa «Recontratar». La persona recibe una invitación en su correo verificado y vuelve cuando la acepta.'},
   {q:'¿Qué conserva una persona recontratada?',a:'Vuelve con la misma cuenta, la misma ficha de asistencia y su historial. Al aceptar la invitación se abre un contrato nuevo en su expediente desde la fecha de inicio; los contratos anteriores se conservan.'},
   {q:'¿Con qué permisos vuelve una persona recontratada?',a:'Con el rol que elijas entre Colaborador, Supervisor o Gerente, sin equipos ni reportes directos. Para darle permisos de administrador o equipos, cámbialos después de forma explícita.'},
   {q:'¿Por qué no puedo recontratar a alguien?',a:'La fecha de inicio debe ser posterior a su última baja y al término de su contrato anterior, y debe haber una licencia disponible. Tampoco se puede si ya hay una recontratación pendiente o si la persona no tiene un correo verificado. El mensaje en pantalla indica la causa.'},
   {q:'¿Cómo cancelo una recontratación pendiente?',a:'En «Recontratación», en «Recontrataciones pendientes de aceptar», pulsa «Cancelar recontratación». La invitación se revoca y la persona sigue como exempleado.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre tu organización › «Licencias y bajas» › «Recontratación».','Busca a la persona en «Exempleados» y revisa su expediente.','Elige fecha de inicio, puesto y rol al volver; pulsa «Recontratar».','Pide a la persona que acepte la invitación con su correo verificado.']},{heading:'Al dar de baja',paragraphs:['La baja cierra el contrato vigente del expediente con la fecha de baja y desactiva la ficha de asistencia. Si la persona vuelve, su ficha se reactiva al aceptar la invitación. Solo el responsable o un administrador de la empresa puede recontratar.']}]
 },
 {slug:'rotacion-de-personal',audience:'administrador',title:'Cómo consultar la rotación de personal de tu empresa',
  summary:'Rotación mensual calculada con el expediente laboral, con comparación, desglose por departamento y la fórmula visible.',
  keywords:['rotación de personal','rotación','turnover','índice de rotación','bajas del mes','altas y bajas','reingresos','plantilla promedio'],
  faqs:[
   {q:'¿Dónde veo la rotación de personal de mi empresa?',a:'En «Licencias y bajas» pulsa «Rotación de personal». Elige el mes y pulsa «Ver periodo». Verás la rotación, las bajas, las altas, los reingresos y la plantilla promedio, además de la comparación con el mes anterior.'},
   {q:'¿Cómo se calcula la rotación de personal?',a:'Rotación = bajas del periodo ÷ plantilla promedio × 100. La plantilla promedio es la plantilla inicial más la final, entre dos. Las altas, reingresos y bajas salen de las fechas de inicio y término del expediente laboral de cada persona; los borradores y los cambios dentro del mismo expediente no cuentan.'},
   {q:'¿Por qué la rotación aparece como no disponible?',a:'Porque hay personas activas sin expediente laboral vigente o porque las cifras no cuadran. En ese caso no se muestra 0 %. Abre la ficha de cada persona, pulsa «Abrir contratos y documentos» y registra su contrato; después vuelve a consultar el periodo.'},
   {q:'¿Cómo veo la rotación por departamento?',a:'En «Rotación de personal», la sección «Por departamento» muestra plantilla inicial, altas, reingresos, bajas, plantilla final y rotación de cada departamento. Cada persona cuenta en el departamento de su contrato vigente al cierre del periodo o en su fecha de baja.'},
   {q:'¿Quién puede ver la rotación de personal?',a:'Solo el responsable o un administrador de la empresa. Gerentes, supervisores y colaboradores no tienen acceso a esta pantalla.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre tu organización › «Licencias y bajas».','Pulsa «Rotación de personal».','Elige el mes y pulsa «Ver periodo».','Revisa «Resumen», «Cómo se calcula» y «Por departamento».']},{heading:'Qué cuenta como alta, reingreso y baja',paragraphs:['Alta: un expediente que empieza en el periodo. Reingreso: igual, pero la persona ya tuvo un expediente anterior en la empresa. Baja: un expediente cuya fecha de término cae en el periodo. Antes de mostrar el porcentaje se comprueba que plantilla inicial + altas + reingresos − bajas = plantilla final.']}]
 },
 {slug:'roles-y-permisos',audience:'administrador',title:'Cómo funcionan los roles y permisos de la organización',
  summary:'Qué puede ver y hacer cada rol y dónde cambiar puestos y permisos.',
  keywords:['roles','permisos','puestos y permisos','responsable de compañía','administrador','gerente','supervisor','colaborador','organigrama'],
  faqs:[
   {q:'¿Qué roles existen en la organización?',a:'Responsable de compañía, Administrador, Gerente, Supervisor y Colaborador.'},
   {q:'¿Cuál es la diferencia entre propietario, administrador, gerente y empleado?',a:'Los permisos dependen del rol. El Responsable de compañía puede acceder a Facturación; el Responsable y el Administrador acceden a «Puestos y permisos» y «Historial de cambios»; Gerente y Supervisor tienen vistas y tareas de equipo según su alcance, y Colaborador consulta su propio avance. En la organización abre «Puestos y permisos» y revisa «Qué puede ver cada puesto». Otros módulos pueden tener controles específicos.'},
   {q:'¿Dónde cambio el rol o la jerarquía de una persona?',a:'En «Puestos y permisos»: ahí actualizas el puesto, el rol de acceso y la jefatura. Cada cambio queda en «Historial de cambios».'},
   {q:'¿Qué puede ver cada puesto?',a:'La tabla «Qué puede ver cada puesto» lo resume: su propio avance, el avance de sus reportes directos o de toda su rama, las fortalezas del equipo y quién puede asignar aprendizaje o invitar personas.'},
   {q:'¿Dónde veo el organigrama?',a:'En «Organigrama», dentro de tu organización.'},
   {q:'¿Quién puede cambiar permisos?',a:'Quienes tienen permiso para invitar personas y editar el organigrama, y para ver puestos, permisos e historial de cambios; depende del rol de cada persona.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre tu organización › «Puestos y permisos».','Elige a la persona y actualiza su rol de acceso o puesto.','Revisa el cambio en «Historial de cambios».']},
   {heading:'Importante',paragraphs:['Los permisos de acceso se comprueban de nuevo en cada pantalla. Revisa quién ve qué antes de dar acceso amplio.']}
  ]},
 {slug:'facturacion-y-planes',audience:'administrador',title:'Cómo contratar usuarios y revisar facturación y planes',
  summary:'Contrata o ajusta los usuarios de tu organización y entiende qué incluye cada plan.',
  keywords:['facturación','planes','seats','usuarios','suscripción','stripe','contratar usuarios','factura','cambiar plan'],
  faqs:[
   {q:'¿Cómo contrato más usuarios para mi organización?',a:'Para una nueva contratación, abre Planes y pulsa «Solicitar una propuesta comercial». Para usuarios ya contratados, consulta la Facturación de tu organización y las condiciones de tu contrato.'},
   {q:'¿Cuál es el mínimo de usuarios?',a:'El mínimo es tu usuario más cuatro seats adicionales: cinco usuarios en total. Cada persona cuenta una vez dentro de la compañía.'},
   {q:'¿Cómo se cobra un cambio de usuarios?',a:'La ampliación se factura proporcionalmente y no afecta renovaciones futuras; verifica el importe en la factura de Stripe. El cambio se habilita después de confirmar el pago.'},
   {q:'¿Dónde veo precios de los planes?',a:'En la página pública de Planes, busca «Planes empresariales Garciloga 360°». Compara los precios mensuales y anuales de los planes empresariales y el equivalente mensual si pagas el año por adelantado. Las tarifas por usuario se muestran en MXN antes de impuestos. Cada tarjeta enumera los módulos que agrega el plan. Pulsa el nombre de un módulo para leer qué puedes hacer con él. Abre el grupo de módulos de los planes anteriores para consultar también los heredados. Free muestra los módulos con acceso limitado. La propuesta comercial confirma la disponibilidad, los límites y el importe final. Enterprise requiere cotización personalizada.'},
   {q:'¿Dónde se administra la facturación de una organización?',a:'En la sección Facturación de la organización; si aún no tiene cuenta de facturación vinculada, se indica y tu suscripción personal se administra por separado.'},
   {q:'¿Cómo contrato Enterprise Base con cinco empleados?',a:'La oferta empresarial está en transición. Abre Planes y pulsa «Solicitar una propuesta comercial». Indica cuántos usuarios necesitas y qué módulos te interesan. Si ya tienes Enterprise Base, consulta las condiciones de tu contrato en Facturación.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre la página pública de Planes.','Pulsa «Solicitar una propuesta comercial» e indica las necesidades de tu organización.','Si ya tienes una suscripción, revisa tu contrato y las facturas en Facturación.']},
   {heading:'Importante',paragraphs:['Debes asignar roles y configurar permisos de visibilidad en tu organización después de contratar. Las cuotas de ejercicios, exámenes y proyectos se mantienen por persona según el plan elegido.']}
  ]},
 {slug:'privacidad-y-exportacion-de-datos',audience:'administrador',title:'Cómo gestionar privacidad y exportación de datos',
  summary:'Solicitudes de acceso, rectificación, cancelación u oposición, y exportaciones disponibles.',
  keywords:['privacidad','datos personales','ARCO','exportar datos','descargar mis datos','eliminar datos','aviso de privacidad','exportar reporte'],
  faqs:[
   {q:'¿Cómo solicito que eliminen mis datos?',a:'Abre «Mis solicitudes de privacidad» en Privacidad, elige qué deseas solicitar (acceso, rectificación, cancelación u oposición), describe cómo localizar tus datos y pulsa «Enviar solicitud de privacidad». No compartas documentos de identidad ahí.'},
   {q:'¿Cómo descargo mis datos?',a:'En tu Perfil pulsa «Descargar mis datos». Es una descarga de tu propia cuenta.'},
   {q:'¿Cómo exporto reportes de mi empresa?',a:'Hay exportaciones por módulo: «Exportar reporte» del resumen mensual, «Descargar CSV» del periodo de nómina o «Exportar evidencias (CSV privado)» de cada persona.'},
   {q:'¿Dónde veo el estado de mi solicitud de privacidad?',a:'En «Mis casos de soporte», donde también llegan las respuestas.'},
   {q:'¿Dónde está el aviso de privacidad?',a:'En la página pública de Aviso de privacidad de Garciloga.'},
   {q:'¿Dónde puedo consultar la política de privacidad?',a:'En el «Aviso de privacidad» público de Garciloga, en /privacy. Ahí se describen el tratamiento y las finalidades de los datos personales y cómo presentar una solicitud de acceso, rectificación, cancelación u oposición. Para iniciar una solicitud desde tu cuenta entra en «Mis solicitudes de privacidad».'}
  ],
  sections:[
   {heading:'Pasos para una solicitud',steps:['Abre «Mis solicitudes de privacidad».','Elige el tipo de solicitud y describe tu caso.','Pulsa «Enviar solicitud de privacidad» y da seguimiento en Soporte.']},
   {heading:'Importante',paragraphs:['No compartas contraseñas ni documentos de identidad en una solicitud. Las exportaciones incluyen solo lo que tu rol tiene permiso de ver.']}
  ]},
 {slug:'privacidad-y-seguridad',audience:'administrador',title:'Cómo consultar seguridad y privacidad de los datos',
  summary:'Revisa las declaraciones públicas sobre conservación, proveedores y tratamiento, y reporta preocupaciones de seguridad sin promesas no verificadas.',
  keywords:['seguridad','privacidad','conservación','retención','alojamiento de datos','proveedores','filtración','incidente','ISO','confianza'],
  faqs:[
   {q:'¿Puedo conocer cuánto tiempo se conserva un documento?',a:'Consulta «Aviso de privacidad» en /privacy, sección «Conservación y seguridad». La conservación depende de la categoría, la finalidad, la relación contractual y las obligaciones legales; no hay un plazo único confirmado para todos los documentos. El inventario y la ejecución efectiva de la retención y eliminación todavía están en verificación. Solicita detalles para tu caso por el contacto de privacidad publicado.'},
   {q:'¿Qué hago si sospecho de una filtración de información?',a:'Consulta /privacy y utiliza el correo de contacto y privacidad publicado ahí para reportar lo ocurrido y solicitar revisión. Indica qué detectaste y cómo localizar el caso, sin enviar contraseñas, datos de tarjeta ni documentos de identidad. También puedes abrir un caso de soporte desde tu cuenta. El registro del reporte no garantiza un plazo de resolución ni confirma que se haya producido una filtración.'},
   {q:'¿Puedo consultar dónde se alojan los datos de mi organización?',a:'En /privacy, lee «Proveedores» y «Transferencias y procesamiento técnico». Allí se indican proveedores de infraestructura y se advierte que parte del tratamiento puede realizarse fuera de México. No se confirma una región exacta para cada organización; solicita información específica mediante el contacto de privacidad publicado.'},
   {q:'¿Qué información ofrece Garciloga para evaluar sus prácticas de seguridad?',a:'Consulta las páginas públicas /confianza y /privacy. Explican el enfoque de permisos, privacidad y referencias a normas, pero aclaran que no se anuncia una certificación ISO ni auditoría de seguridad independiente completada. Si necesitas evidencia verificable sobre un control particular, solicítala mediante el contacto del Aviso de privacidad.'},
  ],
  sections:[
   {heading:'Dónde consultar información verificada',steps:['Abre /privacy para revisar conservación de datos, proveedores y el canal de contacto.','Abre /confianza para conocer los límites declarados de las prácticas de seguridad.','Si necesitas información específica o quieres reportar una preocupación, utiliza el contacto del Aviso de privacidad sin enviar contraseñas ni documentos de identidad.']},
   {heading:'Límites de la información',paragraphs:['La página pública describe controles y compromisos, pero no acredita por sí misma pruebas de penetración, certificaciones técnicas, restauración de respaldos ni regiones exactas de almacenamiento por empresa.','Las solicitudes se revisan; enviar un reporte no demuestra automáticamente que exista un incidente ni asegura un tiempo de resolución.']}
  ]},
 {slug:'organizacion-gratuita',audience:'administrador',title:'Cómo administrar mi organización gratuita',
  summary:'Invita hasta 5 personas sin costo, revisa tus lugares y decide cuándo mejorar el plan.',
  keywords:['organización gratuita','plan gratis','invitar empleados gratis','cupo gratuito','mejorar mi organización'],
  faqs:[
   {q:'¿Cuál es el cupo gratuito de empleados de la organización gratuita?',a:'Hasta 5 empleados sin costo; el responsable no cuenta dentro de esos cinco.'},
   {q:'¿Cómo invito a alguien a mi organización gratuita?',a:'Escribe su correo y pulsa «Crear invitación gratuita»; comparte el enlace con la persona. Las invitaciones expiran en siete días.'},
   {q:'¿Cómo libero un lugar del cupo gratuito?',a:'Usa «Revocar invitación» en las pendientes o «Retirar» a un empleado.'},
   {q:'¿Cómo mejoro mi organización a un plan de pago?',a:'Pulsa «Mejorar mi organización» o «Conocer planes empresariales». La organización sigue gratuita hasta que se confirme el pago.'},
   {q:'¿Qué incluye la operación básica gratuita?',a:'Incluye sin costo el registro de asistencia y Time Off desde «Abrir Clock In · Time Tracking · Time Off».'}
  ],
  sections:[{heading:'Pasos',steps:['Abre «Mis organizaciones gratuitas».','Crea una invitación gratuita con el correo de la persona.','Comparte el enlace y revisa «Cupo gratuito».']}]},
 {slug:'tablero-ejecutivo-bi',audience:'administrador',title:'Cómo leer el tablero ejecutivo de Business Intelligence',
  summary:'Consulta indicadores reales autorizados de la empresa y distingue una demostración simulada.',
  keywords:['business intelligence','bi','tablero ejecutivo','uso y adopción','ingresos confirmados','demostración simulada'],
  faqs:[
   {q:'¿Dónde veo el tablero ejecutivo?',a:'En «Business Intelligence», el «Tablero ejecutivo» de tu organización.'},
   {q:'¿Cómo sé si los datos son reales o simulados?',a:'Verás «Datos reales autorizados» (fuente real autorizada) o «Demostración simulada» con el aviso «DEMOSTRACIÓN — TODOS LOS VALORES SON SIMULADOS».'},
   {q:'¿Por qué no aparecen indicadores?',a:'Si los indicadores reales no están disponibles, el tablero lo indica y no los sustituye por cifras simuladas; muestra un código de diagnóstico para Soporte.'},
   {q:'¿Cómo filtro el tablero?',a:'Elige tus filtros y pulsa «Aplicar filtros». Los cortes desactualizados se marcan como tales.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre Business Intelligence de tu organización.','Aplica filtros.','Revisa uso y adopción y los demás indicadores.']}]},
 {slug:'administrar-contratos-laborales',audience:'administrador',title:'Cómo registrar contratos y condiciones laborales de empleados',
  summary:'Registra contratos por empleado, fechas, tipos y documentos privados; consulta quién puede descargarlos.',
  keywords:['contratos laborales','contrato empleado','contrato de trabajo','contrato por tiempo determinado','fecha de inicio del contrato','adjuntar contrato','expediente laboral','versiones de condiciones','documento contractual'],
  faqs:[
   {q:'¿Cómo cargo el contrato de un empleado?',a:'Con rol de Responsable de compañía o Administrador, abre el perfil del integrante y entra en «Contratos» › «Registrar nuevo contrato». Completa tipo, puesto y fechas, y pulsa «Crear contrato y primera versión». Luego abre «Adjuntar contrato firmado o anexo», selecciona el PDF o DOCX y pulsa «Guardar documento privado». La carga del archivo no crea ni valida una firma.'},
   {q:'¿Puedo vincular distintos contratos a una misma persona?',a:'Sí, el expediente admite contratos consecutivos por empleado, pero no dos contratos con fechas superpuestas. Si ya existe un contrato vigente sin fecha de fin, usa «Promover o actualizar condiciones» para registrar cambios en una nueva versión, no otro contrato simultáneo.'},
   {q:'¿Dónde establezco la fecha de inicio de un contrato?',a:'En el perfil del empleado abre «Contratos» y «Registrar nuevo contrato». En el formulario completa «Fecha de inicio» y, cuando corresponda, «Fecha de finalización». Si después necesitas corregir la fecha original, usa el flujo «Corregir fecha inicial de ingreso», que puede exigir conciliación de registros históricos.'},
   {q:'¿Cómo registro un contrato por tiempo determinado?',a:'En el perfil del empleado entra a «Contratos» › «Registrar nuevo contrato». En «Tipo de contrato» elige «Plazo determinado», completa «Fecha de inicio» y «Fecha de finalización», y pulsa «Crear contrato y primera versión». El sistema rechaza fechas inválidas y periodos superpuestos con otros contratos de esa persona.'},
   {q:'¿Quién está autorizado para descargar contratos laborales?',a:'Los documentos del expediente contractual de RR. HH. pueden consultarlos el propio empleado y el Responsable de compañía o Administrador de su organización. Un gerente o supervisor no obtiene acceso por ser responsable del equipo. La descarga comprueba la sesión y entrega un enlace temporal; no compartas ese enlace fuera del alcance autorizado.'},
   {q:'¿Qué formatos de archivo admite el módulo de contratos?',a:'En «Adjuntar contrato firmado o anexo» se aceptan PDF y DOCX de hasta 10 MB por archivo. Pulsa «Guardar documento privado»; el sistema comprueba tipo y contenido. Los archivos del expediente de RR. HH. son de consulta y descarga desde el archivero, no de edición allí.'}
  ],
  sections:[
   {heading:'Registrar el expediente',steps:['Abre la organización y el perfil de la persona.','Entra a «Contratos» y pulsa «Registrar nuevo contrato».','Elige puesto, tipo, fechas y condiciones, y pulsa «Crear contrato y primera versión».','En el contrato registrado abre «Adjuntar contrato firmado o anexo» para subir PDF o DOCX.']},
   {heading:'Historial, privacidad y límites',paragraphs:['«Promover o actualizar condiciones» crea una nueva versión con fecha efectiva y conserva las anteriores; adjuntar un documento no lo firma digitalmente ni acredita cumplimiento laboral.','Los documentos de RR. HH. se descargan solo por el empleado o la administración autorizada. Para acuses y firmas simples de otros documentos existe un flujo distinto en el archivero general; no debe confundirse con e.firma o firma laboral certificada.','La fecha inicial de ingreso requiere revisión antes de modificar fichajes, saldos, turnos o documentos históricos; no se deben sobrescribir datos sin conciliación.']}
  ]},
 {slug:'seguimiento-de-prospectos-por-correo',audience:'administrador',title:'Cómo avanza el pipeline de prospectos después de un correo',
  summary:'Distingue un envío confirmado de una respuesta humana y consulta el avance comercial sin confundir entrega con contacto.',
  keywords:['pipeline de prospectos','intentando contactar','contactado','correo enviado','respuesta humana','Harkat','Centro de comunicaciones','siguiente prospecto','presentación comercial con dossier','envío automático individual'],
  faqs:[
   {q:'¿Cómo cambia el pipeline después de enviar un correo a un prospecto?',a:'Con la integración habilitada, un envío confirmado por el proveedor cambia Prospecto a Intentando contactar. Preparar o encolar un correo no cambia la etapa. Los fallos no marcan Perdido y las etapas avanzadas, pausas y cierres se conservan.'},
   {q:'¿Cuándo pasa un prospecto a Contactado?',a:'Cuando el lector de correo autorizado verifica una respuesta humana del mismo remitente e hilo. Un correo entregado, abierto o con un clic no basta para marcar Contactado.'},
   {q:'¿Por qué el botón Enviar al siguiente prospecto no envía y dónde veo el motivo?',a:'El recuadro Enviar presentación con dossier comprueba contactos, permisos, país/idioma y configuración antes de habilitar el botón. El motivo y los contadores se ven dentro del mismo recuadro. Usa Registrar permisos reales, Confirmar país e idioma y Volver a comprobar para resolver datos pendientes. Durante un intento muestra Comprobando y enviando; después muestra el resultado allí, sin saltarlo fuera de la pantalla. No inventa correos ni confirma permisos por pulsar.'},
   {q:'¿Cómo envío la presentación comercial con dossier a un solo prospecto?',a:'En la ficha de Harkat selecciona el correo y pulsa Enviar presentación comercial con dossier. Ver presentación y dossier permite revisar sin enviar. Si esa empresa no tiene correo, los botones quedan visibles deshabilitados: usa Enviar al siguiente prospecto, arriba de Harkat, para que seleccione otro contacto habilitado.'},
   {q:'¿Cómo envío al siguiente prospecto sin elegir manualmente empresa y contacto?',a:'El propietario revisa la comprobación arriba de Harkat y, si está habilitado, pulsa Enviar al siguiente prospecto. Elige un contacto con correo, permiso e idioma español registrados y envía la plantilla aprobada, siete imágenes y dossier, uno por clic. Omite pausas, bajas y reservas anteriores. El resultado aparece junto al botón. Si falta algún dato, lo explica y no envía. También se conserva la elección manual en la ficha.'},
   {q:'¿Dónde reviso la trazabilidad del cambio de etapa?',a:'El propietario de Garciloga consulta Harkat, su pipeline y las actividades de la cuenta. La actividad indica la etapa anterior, la nueva y la evidencia de envío o respuesta; el Centro de comunicaciones es privado del propietario.'}
  ],
  sections:[{heading:'Comprobar el estado',steps:['El propietario abre el Centro de comunicaciones y revisa el resultado del lote.','Distingue la aceptación del envío, la entrega y la respuesta humana.','Consulta las actividades de la cuenta antes de hacer un cambio manual.'],paragraphs:['La migración y las integraciones deben estar instaladas y habilitadas. Sin lector de respuestas verificado no se atribuyen respuestas automáticamente. Los mensajes de correo no pueden ordenar cambios al sistema.']}]},

 {slug:'inventario-auditoria-patrimonial',audience:'administrador',title:'Programar conteos y valorar activos',summary:'Programar conteos y valorar activos desde Inventory 360° con los permisos de la ubicación activa.',keywords:['inventario','Inventory 360','Programar conteos y valorar activos'],faqs:[
   {q:'¿Cómo programo un conteo cíclico o extraordinario?',a:'En Auditorías abre Calendario y auditoría patrimonial. Con permiso de aprobación elige un producto sin lote, la fecha y el intervalo en días. Usa cero para un conteo extraordinario y pulsa Programar conteo.'},
   {q:'¿Cómo inicio el conteo programado?',a:'Al llegar la fecha pulsa Iniciar conteo. Captura en la sesión abierta y envía el resultado para conciliación. Otra persona autorizada revisa la diferencia y aprueba el ajuste.'},
   {q:'¿Cómo configuro la depreciación de un activo?',a:'En Calendario y auditoría patrimonial, con aprobación y acceso a costos, indica código, fecha, moneda, valor original y residual en la unidad monetaria mínima, meses de vida útil y método. Pulsa Guardar valoración.'},
   {q:'¿Cómo registro la obsolescencia de un activo?',a:'En Auditorías abre Calendario y auditoría patrimonial. Si puedes aprobar, escribe el código del activo, elige Obsoleto o Vigente, indica el motivo y pulsa Registrar dictamen. La ficha del activo permite adjuntar evidencia. Exporta Obsolescencia desde el registro para revisar el historial.'},
   {q:'¿Dónde veo pérdidas, daños y vida útil agotada?',a:'En el registro de activos abre Importar y exportar y elige Daños y pérdidas o Vida útil agotada según tus permisos. Agotar la vida útil no implica una baja automática.'},
  ],sections:[{heading:'Acceso',steps:['Abre Inventory 360° y elige la empresa, el módulo y la ubicación.','Comprueba los permisos antes de registrar cambios.']}]},
 {slug:'inventario-sin-conexion',audience:'administrador',title:'Capturar movimientos y conteos sin internet',summary:'Capturar movimientos y conteos sin internet desde Inventory 360° con los permisos de la ubicación activa.',keywords:['inventario','Inventory 360','Capturar movimientos y conteos sin internet'],faqs:[
   {q:'¿Cómo preparo Inventory 360° para volver a abrirlo sin conexión?',a:'En Captura provisional escribe una clave local de al menos 12 caracteres y pulsa Preparar para abrir sin red. Solo se conserva el último catálogo preparado. Abre /inventario y usa Desbloquear captura con la misma clave. Eliminar catálogo local quita esa copia, no los movimientos pendientes.'},
   {q:'¿Cómo capturo una entrada sin internet?',a:'Con la ubicación ya abierta, despliega Captura provisional. Elige Entrada o Salida, selecciona un producto o escanea el SKU, indica el código exacto del lote si corresponde, cantidad y motivo y pulsa Guardar provisional.'},
   {q:'¿Cómo hago un conteo físico sin conexión?',a:'Abre la sesión de conteo con conexión antes de salir. En Captura provisional selecciona Conteo abierto, elige la sesión, indica la cantidad física y guarda. La conciliación requiere conexión.'},
   {q:'¿Cómo sincronizo los movimientos pendientes?',a:'Abre la misma ubicación con tu cuenta. Al recuperar la conexión se reintenta automáticamente. También puedes pulsar Sincronizar. Solo el servidor confirma los movimientos.'},
   {q:'¿Cómo resuelvo un rechazo de sincronización?',a:'Comprueba permisos y existencias. Reintenta con Sincronizar o utiliza Descartar rechazo si necesitas capturar de nuevo. No registres otra vez una operación pendiente de respuesta.'},
  ],sections:[{heading:'Acceso',steps:['Abre Inventory 360° y elige la empresa, el módulo y la ubicación.','Comprueba los permisos antes de registrar cambios.']}]},
 {slug:'inventario-produccion',audience:'administrador',title:'Producir kits y administrar recetas',summary:'Producir kits y administrar recetas desde Inventory 360° con los permisos de la ubicación activa.',keywords:['inventario','Inventory 360','Producir kits y administrar recetas'],faqs:[
   {q:'¿Cómo creo un kit o una receta de producción?',a:'En Operaciones abre Kits y recetas. Con configuración y acceso a costos, elige el producto final sin lote, producción por ciclo, moneda y componentes. Indica cantidad, merma y costo por unidad en la fracción monetaria mínima. Pulsa Guardar versión.'},
   {q:'¿Cómo consulto los componentes faltantes de un kit?',a:'Abre Disponibilidad y faltantes en Intelligence. Cada versión indica los ciclos disponibles y marca componentes insuficientes, incluyendo las mermas.'},
   {q:'¿Cómo ensamblo o desensamblo un kit?',a:'En Kits y recetas elige la versión, indica los ciclos y pulsa Ensamblar o Desensamblar. El ensamblaje consume componentes y registra merma. Al desensamblar se recuperan componentes útiles.'},
   {q:'¿Dónde reviso el historial de producción?',a:'En Kits y recetas pulsa Actualizar disponibilidad. Cada versión muestra las operaciones recientes, usuario, ciclos y costo si tienes permiso financiero.'},
  ],sections:[{heading:'Acceso',steps:['Abre Inventory 360° y elige la empresa, el módulo y la ubicación.','Comprueba los permisos antes de registrar cambios.']}]},
 {slug:'inventario-archivos',audience:'administrador',title:'Importar y exportar archivos de inventario',summary:'Importar y exportar archivos de inventario desde Inventory 360° con los permisos de la ubicación activa.',keywords:['inventario','Inventory 360','Importar y exportar archivos de inventario'],faqs:[
   {q:"¿Cómo importo activos o mercancías desde Excel?",a:"En el registro abre Importar y exportar. Descarga la plantilla CSV o XLSX del tipo elegido. Usa el nombre exacto de categoría y carga hasta 500 filas por archivo de 5 MB como máximo."},
   {q:"¿Cómo corrijo duplicados antes de importar?",a:"Asigna las columnas y pulsa Simular. Corrige las filas marcadas o pulsa Excluir y vuelve a simular. Importar válidos procesa las filas aceptadas. Una serie requiere fabricante."},
   {q:"¿Cómo revierto una importación de inventario?",a:"En Historial, quien tenga permisos de configuración, operación y aprobación puede pulsar Revertir. Los activos requieren aprobación de baja. Los productos y almacenes con movimientos no se desactivan."},
   {q:"¿Cómo exporto movimientos de una ubicación?",a:"Selecciona la ubicación, abre Importar y exportar, elige Movimientos, escribe un filtro opcional y pulsa Exportar en CSV, XLSX o PDF. Compras y costos y Existencias al último costo requieren permiso financiero. Este último usa el costo conocido más reciente de la ubicación en su moneda original."},
   {q:"¿Dónde veo quién exportó el inventario?",a:"Historial muestra fecha, identificador del usuario, informe, filtro, formato y número de filas. Con aprobación puedes consultar también los registros de otros usuarios de la ubicación."},
  ],sections:[{heading:'Acceso',steps:['Abre Inventory 360° y elige la empresa, el módulo y la ubicación.','Comprueba los permisos antes de registrar cambios.']}]},
 {slug:'inventario-360',audience:'administrador',title:'Cómo usar Inventory 360°: activos, existencias y ubicaciones',
  summary:'Consulta y opera el inventario de oficina (Inventory Assets) y el inventario comercial (Inventory Operations) según la licencia y los permisos por ubicación de tu empresa.',
  keywords:['inventario','inventory 360','activos','existencias','ubicación activa','ajustes de inventario','transferencias','auditorías de inventario','consumibles','inventario comercial','inventario de oficina','almacén','productos por almacén','existencias de productos','lote','caducidad','fecha de caducidad','registrar lote'],
  faqs:[
   {q:'¿Cómo entro al inventario de mi empresa?',a:'Abre Inventory 360° en el menú lateral. Elige «Inventario de oficina» o «Inventario comercial» según los módulos contratados y después la «Ubicación activa». Si no aparece ninguna, la pantalla dice «No tienes acceso a ubicaciones de inventario»: depende de la licencia y de los permisos que te asigne tu empresa.'},
   {q:'¿Cómo creo la primera ubicación del inventario?',a:'Si tienes permiso de configuración verás el botón «Ajustes de inventario». Ahí se crean ubicaciones y categorías y se asignan permisos por ubicación. Al terminar pulsa «Volver al inventario».'},
   {q:'¿Dónde veo los activos o las existencias de productos por almacén o ubicación?',a:'Con el almacén o la ubicación seleccionada abre la sección «Activos» (inventario de oficina) o «Existencias» (inventario comercial). «Consumibles» muestra los materiales de oficina por cantidad. «Resumen» muestra los indicadores de la ubicación. En el inventario de oficina, el resumen incluye una gráfica circular con cuántos activos están asignados o prestados, en resguardo o requieren atención.'},
   {q:'¿Cómo registro una entrada, salida u otra operación de inventario?',a:'Abre «Operaciones» y elige el formulario. Para dar de alta un equipo elige «Registrar activo», y para dar de alta mercancía elige «Registrar producto». Para reservar existencias usa «Registrar movimiento» y selecciona «Reserva». El servidor confirma o rechaza cada operación y comprueba tus permisos; si no ves un formulario es porque tu permiso en esa ubicación no lo incluye. Usa «Actualizar datos» para recargar los catálogos. En «Existencias» o «Consumibles», «Historial de movimientos» muestra el registro por producto. Las transferencias entre ubicaciones y los conteos están en «Transferencias» y «Auditorías».'},
   {q:'¿Cómo registro una entrada o salida de un producto con lote y caducidad?',a:'En «Operaciones» elige «Registrar movimiento» y el producto. Si se controla por lotes, elige el lote de la lista o escribe el código y la fecha y pulsa «Registrar lote». En las salidas se sugiere el lote que caduca primero, y un lote marcado «Caducado» no se puede vender ni consumir. La cantidad acepta decimales según la unidad del producto.'},
   {q:'¿Qué muestra Nara Intelligence en el inventario?',a:'La sección «Nara Intelligence» resume alertas calculadas con los datos de tu inventario, como existencias bajas o próximas a caducar. Nara recomienda y alerta; no compra ni modifica el inventario.'}
  ],
  sections:[
   {heading:'Primeros pasos',steps:['Abre Inventory 360° desde el menú lateral.','Elige «Inventario de oficina» o «Inventario comercial».','Selecciona la «Ubicación activa».','Recorre «Resumen», «Activos» o «Existencias», «Operaciones», «Transferencias», «Auditorías» y «Nara Intelligence».']},
   {heading:'Permisos',paragraphs:['El acceso depende de los módulos contratados, de tu asiento de licencia y de los permisos por ubicación que defina tu empresa. El servidor comprueba los permisos en cada consulta y operación, aunque la pantalla muestre un botón.']}
  ]},
 {slug:'inventario-seguimiento-de-activos',audience:'administrador',title:'Cómo dar seguimiento a equipos: ficha, mantenimiento, préstamos y bajas',
  summary:'Consulta la ficha completa de un equipo y atiende mantenimientos, préstamos, garantías, bajas y reservas desde Inventory 360°.',
  keywords:['ficha del activo','historial de custodia','mantenimiento de equipo','baja de equipo','dar de baja','dar de baja una laptop','baja de laptop','garantía','préstamo vencido','reservas','accesorios vinculados','carta responsiva','responsiva de equipo','carta responsiva de laptop','hacer carta responsiva','acta de daños','acuse de devolución'],
  faqs:[
   {q:'¿Dónde veo la ficha completa y el historial de un equipo?',a:'En «Activos» pulsa «Ver ficha». La «Ficha del activo» muestra estado, condición, fabricante, modelo, número de serie, «Accesorios vinculados» e «Historial de custodia». El costo solo aparece si tu permiso lo incluye. El historial no se edita.'},
   {q:'¿Cómo programo el mantenimiento de un equipo?',a:'Con el equipo en resguardo, abre «Ver ficha» y pulsa «Programar mantenimiento». Elige tipo, responsable y fecha. Después lo inicias o lo terminas desde «Seguimiento» › «Mantenimiento» con «Iniciar» y «Terminar».'},
   {q:'¿Cómo doy de baja un equipo o una laptop de la empresa?',a:'En la ficha pulsa «Solicitar baja» e indica el destino y el motivo. La solicitud aparece en «Seguimiento» › «Bajas». Otra persona con permiso de aprobación usa «Aprobar baja» o «Rechazar baja»; quien la solicita no puede aprobarla.'},
   {q:'¿Dónde veo los préstamos vencidos y las garantías por vencer?',a:'En «Seguimiento» abre «Préstamos»: los vencidos muestran «Vencido». En «Garantías» ves si cada garantía está vigente, por vencer o vencida. Para registrar las fechas, abre «Activos» › «Ver ficha», pulsa «Editar garantía» y después «Guardar garantía». Para ajustar el aviso, usa «Ajustes de inventario» › «Alertas y parámetros» en el inventario de oficina.'},
   {q:'¿Cómo hago la carta responsiva de un equipo o una laptop?',a:'En la «Ficha del activo», sección «Documentos y responsivas», pulsa el botón de la carta que corresponde al estado del equipo; por ejemplo «Generar acuse de devolución» o «Generar acta de baja». Usa «Registrar acta de daños» para dejar constancia de un daño. El PDF se guarda en el archivero privado de la persona y queda pendiente de firma hasta que ella lo confirme.'},
   {q:'¿Cómo libero o surto una reserva de producto?',a:'En «Seguimiento» › «Reservas» pulsa «Surtir» o «Liberar», escribe la cantidad y el motivo y pulsa «Confirmar». La reserva cambia a parcial o cerrada según lo que quede.'}
  ],
  sections:[{heading:'Seguimiento diario',steps:['Abre Inventory 360° y elige la ubicación activa.','Entra a «Seguimiento».','Revisa «Mantenimiento», «Préstamos», «Garantías», «Bajas» y «Reservas».','Atiende cada pendiente con su botón; el servidor confirma o explica el rechazo.']}]},
 {slug:'inventario-custodia-y-accesorios',audience:'administrador',title:'Cómo asignar, prestar y devolver equipos con sus accesorios',
  summary:'Registra el equipo y el cargador, vincúlalos y confirma su custodia desde Inventory 360°.',
  keywords:['asignar equipo','devolver equipo','prestar equipo','registrar cargador','vincular cargador','custodia','incluir accesorios vinculados'],
  faqs:[
   {q:'¿Cómo registro una computadora y su cargador como activos?',a:'En «Inventario de oficina» elige la «Ubicación activa». En «Operaciones» abre «Registrar activo», selecciona «Categoría», «Ubicación inicial», «Código de activo» y «Nombre». Pulsa «Guardar». Repite el alta para el cargador si lo controlas como activo individual.'},
   {q:'¿Cómo vinculo un cargador a una computadora?',a:'En «Operaciones» pulsa «Vincular accesorio». En «Equipo principal» selecciona la computadora y en «Accesorio» selecciona el cargador. Indica el «Motivo» y pulsa «Guardar». Revisa el vínculo desde «Activos» › «Ver ficha» › «Accesorios vinculados».'},
   {q:'¿Cómo asigno o presto un equipo con su cargador?',a:'Abre «Activos» y pulsa «Gestionar custodia». Elige «Asignar» o «Prestar», selecciona el colaborador e indica el motivo. En «Prestar» agrega la fecha límite de devolución. Marca «Incluir accesorios vinculados», revisa la lista y marca «Confirmo que revisé los accesorios» cuando aparezca. Confirma con «Asignar» o «Prestar».'},
   {q:'¿Cómo registro la devolución conjunta de un equipo y sus accesorios?',a:'En «Gestionar custodia» elige «Devolver», selecciona la condición del equipo e indica el motivo. Verifica físicamente cada accesorio, deja marcada la opción «Incluir accesorios vinculados», marca «Confirmo que revisé los accesorios» cuando aparezca y pulsa «Devolver». Cada accesorio conserva su condición registrada.'},
   {q:'¿Cómo guardo una foto o evidencia en la ficha de un equipo?',a:'Desde «Activos» pulsa «Ver ficha» y abre «Fotografías y evidencias». Selecciona «Tipo de evidencia» y «Archivo (máx. 4 MB)» y pulsa «Guardar evidencia». Usa JPEG o PNG para fotos. La consulta depende de tus permisos por ubicación y las facturas requieren acceso a costos.'}
  ],
  sections:[{heading:'Preparar la entrega',steps:['Registra el equipo y el accesorio desde «Registrar activo».','Vincúlalos desde «Vincular accesorio».','Abre «Gestionar custodia» y verifica la entrega antes de confirmar.']}]},
 {slug:'transferencias-y-auditorias-de-inventario',audience:'administrador',title:'Cómo transferir mercancía y conciliar conteos físicos',
  summary:'Despacha mercancía, confirma recepciones parciales y revisa diferencias de inventario con aprobación independiente.',
  keywords:['transferencia parcial','traspaso de almacén','auditoría de existencias','conteo físico','conciliar inventario','saldo de apertura'],
  faqs:[
   {q:'¿Cómo despacho una transferencia de inventario a otro almacén?',a:'En la ubicación de origen abre «Transferencias» y pulsa «Nueva transferencia». Elige «Producto» y «Destino», selecciona «Lote» si corresponde, indica «Cantidad» y «Motivo» y pulsa «Despachar».'},
   {q:'¿Cómo recibo parcialmente una transferencia?',a:'Selecciona el almacén de destino y abre «Transferencias». Pulsa «Recibir» en la transferencia, indica la cantidad realmente recibida y el motivo y pulsa «Recibir mercancía». Lo pendiente queda para otra recepción.'},
   {q:'¿Cómo abro una auditoría de existencias y registro el conteo?',a:'En «Auditorías» pulsa «Nuevo conteo», selecciona producto y lote si aplica, escribe el motivo y pulsa «Abrir conteo». Pulsa «Registrar conteo», indica la cantidad física y pulsa «Enviar conteo».'},
   {q:'¿Cómo apruebo la conciliación de un conteo físico?',a:'Otra persona con permiso de aprobación elige «Aprobar» en «Auditorías», marca la confirmación y pulsa «Aprobar conciliación». Si las existencias cambiaron durante el conteo, revisa el registro antes de volver a intentarlo.'},
   {q:'¿Dónde consulto el historial de movimientos de un producto?',a:'Busca el producto en «Existencias» o «Consumibles» y pulsa «Historial de movimientos». Cada fila muestra fechas, tipo, cantidad, lote, responsable y motivo. Usa «Anterior» y «Siguiente» para recorrer el registro.'}
  ],
  sections:[{heading:'Consultar resultados',steps:['Selecciona la ubicación que quieres comprobar.','Para pendientes de traslado, abre «Transferencias».','Para conteos y conciliaciones, abre «Auditorías».']}]},
 {slug:'compras-de-inventario',audience:'administrador',title:'Cómo crear, autorizar y recibir órdenes de compra de inventario',
  summary:'Registra órdenes con varios productos, envíalas a revisión, obtén la autorización de otra persona y recibe la mercancía por partes.',
  keywords:['orden de compra','compras','autorizar orden','recibir mercancía','recepciones','recepción parcial','proveedor','cantidad mínima','tamaño de empaque','tiempo de entrega'],
  faqs:[
   {q:'¿Cómo hago una orden de compra con varios productos?',a:'En Inventory 360° abre «Compras» y pulsa «Nueva orden». Elige proveedor y moneda, usa «Agregar producto» para cada partida y pulsa «Guardar borrador». Garciloga no envía la orden al proveedor ni hace pagos.'},
   {q:'¿Cómo envío una orden a autorización?',a:'Abre la orden en «Compras» y pulsa «Enviar a revisión». Mientras sea borrador puedes cambiar o quitar partidas con «Guardar partida» y «Quitar».'},
   {q:'¿Quién puede autorizar una orden de compra?',a:'Otra persona con permiso de aprobación y acceso a costos, usando «Autorizar orden». Quien creó la orden no puede autorizarla. Los responsables dependen de la configuración de tu empresa.'},
   {q:'¿Cómo recibo mercancía de una orden por partes?',a:'Abre la orden autorizada en «Recepciones» o «Compras» de la ubicación activa. En «Recibir mercancía», elige la partida, escribe la cantidad, el lote si aplica y la referencia de entrega, y pulsa «Registrar recepción». Cada recepción actualiza las existencias y queda en «Historial de recepciones».'},
   {q:'¿Dónde veo el historial de órdenes recibidas o canceladas?',a:'En «Compras» pulsa «Historial de órdenes». Elige la orden para consultar sus partidas y el «Historial de recepciones». Usa «Anterior» y «Siguiente» para recorrer las páginas.'},
   {q:'¿Dónde configuro la cantidad mínima y el tamaño de empaque de un proveedor?',a:'En «Compras» abre «Condiciones del proveedor», elige producto y proveedor, escribe código del proveedor, tamaño de empaque, cantidad mínima de pedido y tiempo de entrega, y pulsa «Guardar condiciones». Requiere permiso de configuración.'}
  ],
  sections:[{heading:'Ciclo de compra',steps:['«Nueva orden» y «Guardar borrador».','«Enviar a revisión».','Otra persona pulsa «Autorizar orden».','«Registrar recepción» por cada entrega, parcial o completa.'],paragraphs:['«Compras» aparece si puedes consultar costos en la ubicación. Si puedes operar sin ese permiso, «Recepciones» muestra las órdenes autorizadas pendientes de recibir.']},
   {heading:'Altas del proveedor',steps:['En «Operaciones» abre «Registrar proveedor» y pulsa «Guardar» al completar los datos.','Usa «Registrar contacto» para agregar a la persona de contacto del proveedor.','En «Compras» abre «Condiciones del proveedor» para registrar las condiciones por producto.']}]},
 {slug:'etiquetas-qr-y-escaneo',audience:'administrador',title:'Cómo imprimir etiquetas QR y escanear equipos o productos',
  summary:'Genera etiquetas QR para activos y productos, imprímelas en lote y encuentra registros escaneando con la cámara o un lector.',
  keywords:['etiqueta qr','código qr','imprimir etiquetas','escanear','código de barras','lector de código','número de serie','escanear equipo'],
  faqs:[
   {q:'¿Cómo imprimo etiquetas QR para mis equipos?',a:'En Inventory 360° abre «Etiquetas», marca los registros o usa «Seleccionar todos» y pulsa «Imprimir etiquetas». Se abre una hoja lista para imprimir. El QR se genera en tu dispositivo, sin servicios externos.'},
   {q:'¿Qué información guarda el QR de un equipo?',a:'Solo un identificador de Garciloga. No incluye nombres, datos personales ni costos, y no da acceso a nadie que no haya iniciado sesión con permiso para esa ubicación.'},
   {q:'¿Cómo escaneo un equipo con el celular?',a:'Abre «Escanear» y pulsa «Usar cámara». Al leer la etiqueta se abre la ficha del equipo si tienes permiso. Si tu navegador no permite usar la cámara, escribe el código y pulsa «Buscar código».'},
   {q:'¿Puedo buscar un producto por su código de barras o un equipo por su número de serie?',a:'Sí. En «Escanear» lee el código de barras o escribe el número de serie y pulsa «Buscar código». Se abre la lista de la ubicación filtrada por ese código. También funciona con un lector de códigos conectado.'},
   {q:'¿Por qué al escanear una etiqueta dice que pertenece a otra organización?',a:'Cada etiqueta solo se reconoce dentro de la empresa que la creó. Escanear una etiqueta ajena no muestra información.'}
  ],
  sections:[{heading:'Etiquetar y escanear',steps:['Abre «Etiquetas», selecciona los registros y pulsa «Imprimir etiquetas».','Pega cada etiqueta en su equipo.','Para encontrarlo después, abre «Escanear» y pulsa «Usar cámara».']}]},
 {slug:'equipo-en-incorporacion-y-salida',audience:'administrador',title:'Cómo revisar el equipo de una persona al incorporarse o salir',
  summary:'Consulta qué equipo, accesorios y responsivas tiene una persona y qué falta entregar o devolver.',
  keywords:['equipo de nuevo ingreso','entrega de equipo onboarding','devolución de equipo','offboarding equipo','checklist de salida equipo','incidencias de equipo'],
  faqs:[
   {q:'¿Cómo reviso el equipo que debo entregar a una persona nueva?',a:'En Inventory 360° abre «Personas», elige «Incorporación» y busca al colaborador. Si la función está habilitada en tu empresa, también puedes abrir «Equipo de incorporación» bajo la persona en «Onboarding del equipo».'},
   {q:'¿Dónde veo el equipo pendiente de devolución cuando alguien sale de la empresa?',a:'En «Personas» elige «Salida», o abre su checklist de salida: el recuadro «Equipo pendiente de devolución» lista equipos y accesorios por verificar físicamente. Usa «Abrir Inventory 360° para registrar devoluciones».'},
   {q:'¿El checklist de equipo impide cerrar la salida o descuenta de la nómina?',a:'No. Solo informa lo pendiente. No bloquea la salida ni genera descuentos; cualquier seguimiento depende de la política de tu empresa.'},
   {q:'¿Cómo atiendo una incidencia que reportó un colaborador?',a:'En «Seguimiento» abre «Incidencias». Puedes encontrarla por código o nombre del equipo con «Buscar incidencias». Revisa la descripción y pulsa «Marcar como atendida» con una nota. Quien la reportó no puede cerrarla.'}
  ],
  sections:[{heading:'Incorporación y salida',steps:['Abre «Personas» en Inventory 360°.','Elige «Incorporación» o «Salida» y busca al colaborador.','Registra entregas o devoluciones en «Activos» y genera la responsiva o el acuse desde la ficha.']}]},
 {slug:'nara-inventory-intelligence',audience:'administrador',title:'Cómo leer las recomendaciones de Nara en el inventario',
  summary:'Entiende las alertas de abastecimiento, riesgo de desabasto, excedentes, baja rotación y diferencias que calcula Inventory 360°.',
  keywords:['recomendaciones de inventario','abastecimiento','riesgo de desabasto','punto de reorden','baja rotación','exceso de inventario','productos más consumidos','cuánto comprar','nara inventario'],
  faqs:[
   {q:'¿Cómo sé qué productos tengo que volver a comprar?',a:'En Inventory 360° abre «Nara Intelligence». La sección «Abastecimiento inteligente» muestra por producto «Transferir antes de comprar», «Considerar compra», exceso o «Baja rotación». Pulsa «Ver cálculo» para ver los datos usados.'},
   {q:'¿Cómo calcula Nara cuánto comprar?',a:'Usa el consumo real de la ubicación (venta, consumo y surtido, sin ajustes ni traslados), el tiempo de entrega y el stock de seguridad de la política, lo que viene en camino por compras o transferencias, y redondea al mínimo y al empaque del proveedor. Sin historial suficiente lo indica y no inventa demanda.'},
   {q:'¿Por qué Nara recomienda transferir antes de comprar?',a:'Si otra ubicación que puedes ver tiene existencias sobre su objetivo que cubren la necesidad, aparece «Transferir antes de comprar» con la ubicación y la cantidad. La transferencia la solicitas tú en «Transferencias».'},
   {q:'¿Nara puede comprar mercancía automáticamente?',a:'No. Nara recomienda, explica y alerta. Las compras y transferencias solo ocurren cuando una persona con permiso las registra. No usa modelos generativos externos ni usa datos de tu empresa para su conocimiento público.'},
   {q:'¿Qué significa la vista limitada a 200 productos en Abastecimiento inteligente?',a:'Cuando la pantalla llega al límite de 200 productos, aparece un aviso de vista limitada a 200 productos. Puede haber otros productos elegibles en esa ubicación. Usa «Productos consultados» para ver la lista que se usó para calcular los indicadores de productos y el ranking.'},
   {q:'¿Qué significa «Posibles inconsistencias» o «Diferencias de conteo por aprobar»?',a:'Inconsistencia: el saldo no coincide con la suma de movimientos o la reserva supera lo físico. Diferencia de conteo: un conteo enviado que no coincide con el sistema y espera aprobación. Revísalo con un conteo; nada se corrige automáticamente.'}
  ],
  sections:[{heading:'Leer las recomendaciones',steps:['Abre «Nara Intelligence» en la ubicación activa.','Usa «Solo recomendaciones» o abre la lista de productos. Si aparece el aviso de vista limitada a 200 productos, el botón se llama «Productos consultados».','Pulsa «Ver cálculo» para ver la fórmula y los datos.','Actúa desde «Transferencias» o «Compras» si procede.'],paragraphs:['Los productos más consumidos se agrupan por unidad de medida; no se comparan unidades distintas.']}]},
 {slug:'ajustes-de-inventario',audience:'administrador',title:'Cómo configurar ubicaciones, responsables y permisos del inventario',
  summary:'Crea y edita ubicaciones, asigna responsables y suplentes, revisa y cambia permisos por ubicación y consulta el historial de cambios.',
  keywords:['ajustes de inventario','permisos de inventario','responsable de almacén','suplente','desactivar ubicación','historial de cambios inventario','política de reposición','permisos por ubicación'],
  faqs:[
   {q:'¿Cómo veo quién tiene permisos en un almacén?',a:'En «Ajustes de inventario» › «Administración» abre «Permisos vigentes» y elige la ubicación. Verás a cada persona con Consultar, Operar, Aprobar y Ver costos. Propietario y administración tienen acceso completo por su rol y no se modifican ahí.'},
   {q:'¿Cómo cambio el responsable o el suplente de un almacén?',a:'En «Responsables y ubicación» elige la ubicación, selecciona responsable y suplente y pulsa «Guardar ubicación». Puedes pulsar «Cargar más ubicaciones» o «Cargar más personas» cuando haya opciones adicionales. El suplente debe ser una persona distinta del responsable.'},
   {q:'¿Puedo desactivar una ubicación?',a:'Sí, con «Desactivar ubicación», siempre que no tenga existencias, equipos, sububicaciones ni transferencias abiertas. Si las tiene, el sistema lo rechaza y explica el motivo.'},
   {q:'¿Dónde veo quién cambió un permiso o una política?',a:'En «Historial de cambios» aparece cada alta, cambio o eliminación de permisos, ubicaciones, políticas de reposición y parámetros, con la persona, la fecha y los valores anteriores y nuevos. Usa «Anterior» y «Siguiente» para consultar el historial, que no se puede editar.'},
   {q:'¿Cómo configuro con cuántos días se avisa la caducidad de un lote?',a:'En «Alertas y parámetros» escribe los días de aviso de caducidad y pulsa «Guardar parámetros». Nara Intelligence usará ese valor. En el inventario de oficina también puedes guardar «Aviso de garantía (días)» y «Anticipación de mantenimiento (días)» para los avisos de «Seguimiento».'}
  ],
  sections:[{heading:'Configurar',steps:['Abre «Ajustes de inventario».','Crea ubicaciones, categorías, permisos o reposición con el formulario superior.','En «Administración» revisa «Permisos vigentes», «Responsables y ubicación», «Políticas de reposición» e «Historial de cambios».'],paragraphs:['Solo propietario y administración con licencia del módulo configuran. Los permisos solo se otorgan a personas con asiento y nunca a otra persona administradora.']}]},

 {slug:'propuestas-comerciales-personalizadas',audience:'administrador',title:'Cómo crear y revisar una propuesta comercial personalizada',
  summary:'Harkat permite preparar una propuesta privada con precio por colaborador, licencias, Core y extras, cuando la función está habilitada.',
  keywords:['propuestas personalizadas','liga privada de contratación','precio negociado','Core y extras'],
  faqs:[
   {q:'¿Cómo contrato los módulos de inventario por separado?',a:'En Propuestas personalizadas selecciona Inventory 360 Oficina para activos o Inventory 360 Negocios para operaciones, o ambos. La disponibilidad depende de la autorización comercial vigente. Una propuesta por sí sola no otorga acceso.'},
   {q:'¿Cómo creo una propuesta comercial personalizada en Harkat?',a:'Si eres el propietario de Garciloga y está habilitada la función, abre Harkat y pulsa Propuestas personalizadas. Captura empresa, correo del administrador, precio mensual por colaborador, licencias y vigencia. Clasifica módulos en Core, Extra o No incluido y pulsa Guardar borrador.'},
   {q:'¿Cómo emito una liga privada de una propuesta personalizada?',a:'Tras guardar el borrador, revisa el resumen mensual y anual y pulsa Emitir liga privada. Usa Copiar liga y guárdala antes de salir; se muestra una sola vez. Comparte únicamente con el destinatario autorizado.'},
   {q:'¿Cómo abro una propuesta privada de Garciloga?',a:'Abre la liga original y pulsa Abrir propuesta. Si se solicita iniciar sesión, entra con el correo autorizado y vuelve a abrir la liga original. Comprueba los módulos, las licencias y la vigencia.'},
   {q:'¿Cómo elijo pago mensual o anual en mi propuesta?',a:'En la propuesta privada selecciona Mensual o Anual. Los importes de este flujo se muestran antes de IVA y sin descuento anual. El botón Continuar al pago seguro permanece deshabilitado mientras la contratación en línea no esté habilitada.'},
   {q:'¿Guardar una propuesta personalizada activa mi empresa?',a:'No. Guardar, emitir o consultar la propuesta no genera cargos ni concede permisos. La activación requiere un pago verificado y la comprobación de los derechos contratados.'}
  ],sections:[{heading:'Preparar y revisar',steps:['Abre Propuestas personalizadas en Harkat si está disponible.','Completa los datos y clasifica los módulos.','Guarda el borrador, revisa los importes y emite la liga.','El destinatario abre la propuesta con su correo autorizado.'],paragraphs:['Las propuestas no modifican los precios públicos. La disponibilidad técnica de los módulos y del pago se verifica por separado.']}]},
];
