import type {UsageGuide} from './types.ts';

/** Fase 1 · Empleado. Texto tomado de app/asistencia, app/time-off, app/documentos, app/profile, app/ajustes, app/notifications, app/install y app/offline. */
export const employeeGuides:UsageGuide[]=[
 {slug:'pedir-vacaciones',audience:'empleado',title:'Cómo pedir vacaciones o días libres',
  summary:'Solicita vacaciones, permisos y otras ausencias desde Time Off y da seguimiento a tu solicitud.',
  keywords:['vacaciones','pedir vacaciones','solicitar vacaciones','días libres','permiso','ausencia','time off','PTO','días personales'],
  faqs:[
   {q:'¿Cómo pido vacaciones?',a:'Entra a Time Off desde la tarjeta «Time Off · Vacaciones y ausencias» de Inicio y pulsa «Solicitar días». Elige el tipo Vacaciones, las fechas de inicio y fin, y pulsa «Enviar solicitud». Recibirás un folio y la solicitud queda Pendiente hasta que la aprueben.'},
   {q:'¿Por qué no me deja enviar mi solicitud de vacaciones?',a:'Revisa el mensaje que muestra Time Off: antigüedad mínima, anticipación requerida, periodo restringido o duración no permitida. Todo depende de la política de tu empresa; consúltala con Recursos Humanos.'},
   {q:'¿Dónde pido días libres o un permiso?',a:'En Time Off. Para tomar unos días libres o un permiso para faltar al trabajo, solicita la ausencia ahí: eliges el tipo de ausencia: Vacaciones, Días personales, Tiempo personal, Permiso sin goce u otros que tu empresa tenga activos.'},
   {q:'¿Dónde consulto mi saldo de vacaciones?',a:'Tu saldo de días disponibles aparece en Time Off. El número depende de la política de tu empresa.'},
   {q:'¿Quién aprueba mis vacaciones?',a:'Normalmente tu responsable directo y, según la política de tu empresa, también Recursos Humanos.'},
   {q:'¿Cómo cancelo unas vacaciones que ya pedí?',a:'En Time Off, abre la solicitud en «Mis solicitudes» y cancélala indicando el motivo. Si la ausencia ya comenzó, pide a Recursos Humanos una conciliación de asistencia.'}
  ],
  sections:[
   {heading:'Pasos para pedir vacaciones',steps:[
    'Entra a Garciloga con tu cuenta de empresa.',
    'En Inicio, abre la tarjeta «Time Off · Vacaciones y ausencias» y pulsa «Solicitar días». También puedes entrar directo a la sección Time Off.',
    'Elige el tipo de ausencia: Vacaciones, Días personales, Tiempo personal, Permiso sin goce u otro tipo que tu empresa tenga activo.',
    'Selecciona la fecha de inicio y la fecha final. Si tu empresa lo permite, puedes pedir día completo o medio día (mañana o tarde).',
    'Revisa el descuento de días que muestra la pantalla y pulsa «Enviar solicitud». Recibirás un folio.'
   ]},
   {heading:'¿Quién aprueba mis vacaciones?',paragraphs:[
    'Depende de la política de tu empresa: normalmente aprueba tu responsable directo y, en algunos casos, también Recursos Humanos. Mientras tanto la solicitud aparece como «Pendiente» en «Mis solicitudes».',
    'Cuando la aprueben verás el estado «Aprobada». Si la rechazan, verás el motivo y los días reservados vuelven a tu saldo.'
   ]},
   {heading:'Consultar saldo, cancelar o cambiar una solicitud',paragraphs:[
    'En Time Off ves tus días disponibles y el historial de solicitudes. Puedes cancelar una solicitud indicando el motivo; queda registrado.',
    'Si la ausencia ya comenzó, pide a Recursos Humanos una conciliación de asistencia antes de modificarla.'
   ]},
   {heading:'Si no puedo enviar la solicitud',paragraphs:[
    'Los mensajes más comunes son: «Aún no se cumple la antigüedad mínima para solicitar», «La política exige solicitar con mayor anticipación», «Las fechas incluyen un periodo restringido por la política» o «La duración no está permitida por la política». Todos dependen de las reglas que configuró tu empresa; consúltalas con Recursos Humanos.',
    'Si no ves la tarjeta de Time Off, tu empresa aún no activó el módulo o tu administrador deshabilitó las solicitudes para tu cuenta.'
   ]}
  ]},
 {slug:'registrar-asistencia',audience:'empleado',title:'Cómo registrar mi entrada, salida y descansos',
  summary:'Registra tu jornada desde Asistencia, corrige un registro olvidado y consulta tu historial.',
  keywords:['asistencia','checar','checada','fichar','fichaje','entrada','salida','descanso','comida','olvidé checar','horario','clock in','clock out'],
  faqs:[
   {q:'¿Cómo checo mi entrada?',a:'Abre Asistencia desde tu celular o computadora y pulsa «Registrar entrada». Si tu empresa pide escanear un QR para checar, se abre la cámara: escanea el QR de la pantalla de tu oficina y permite la ubicación.'},
   {q:'¿Cómo registro mi salida?',a:'En Asistencia, pulsa «Registrar salida» al terminar tu jornada y confirma. Si tomaste tus descansos, marca «Tomé mis descansos» y pulsa «Confirmar salida».'},
   {q:'¿Qué hago si olvidé checar?',a:'En Asistencia, en «¿Olvidaste registrar?», elige la marca que faltó, la fecha y hora reales y el motivo, y pulsa «Solicitar corrección». Tu supervisor la revisa.'},
   {q:'¿Cómo marco mi hora de comida?',a:'En Asistencia pulsa «Iniciar comida» y, al volver, «Regresar a trabajar». En Inicio del celular, el botón para volver se llama «Reanudar jornada». Las pausas disponibles dependen de la configuración de tu empresa.'},
   {q:'¿Por qué no puedo finalizar mi pausa?',a:'Tu empresa puede pedir un descanso mínimo. Mientras no se cumpla, el botón para reanudar aparece desactivado y Asistencia te muestra a qué hora podrás regresar y cuántos minutos faltan.'},
   {q:'¿Dónde veo mi historial de asistencia?',a:'En Asistencia, abre «Historial mensual»: ahí ves tus registros, el detalle diario y los avisos.'},
   {q:'¿Cómo exporto mi historial de asistencia a Excel o PDF?',a:'En Asistencia, abre «Historial mensual», selecciona el periodo y pulsa «Exportar Excel» o «Exportar PDF». En el PDF, «Firmas y revisión del periodo» muestra el estado registrado cuando hay un periodo aplicable. Si aparece un espacio de firma, úsalo para revisión en papel. La firma o aprobación electrónica se registra en Asistencia. Si hay caracteres incompatibles, usa «Exportar Excel».'}
  ],
  sections:[
   {heading:'Registrar entrada y salida',steps:[
    'Abre la sección Asistencia.',
    'Pulsa «Registrar entrada» al iniciar tu jornada. Durante el día puedes iniciar y finalizar tu comida o pausa.',
    'Al terminar, pulsa «Registrar salida» y confirma. Si hubo un incidente o trabajaste tiempo sin registrar, indícalo en la confirmación para que Recursos Humanos lo revise.'
   ],paragraphs:['Si tu empresa lo exige, al registrar tu entrada o salida se abre la cámara para escanear el QR vigente de tu oficina; también debes permitir la ubicación. Si no puedes escanear al salir, pulsa «Registrar salida sin QR» y RR. HH. revisará la marca.']},
   {heading:'Checar desde Inicio en el celular',paragraphs:[
    'En el celular, Inicio abre con un paisaje que acompaña tu jornada: de día mientras trabajas, cálido durante una pausa y de noche al terminar. El número grande es tu tiempo pagable aproximado de hoy; durante una pausa muestra cuánto llevas en ella.',
    'Debajo están los botones para tu momento: «Registrar entrada», «Iniciar comida», «Descansar», «Reanudar jornada» y «Registrar salida». Solo aparecen las pausas que configuró tu empresa.',
    'En «Mi día» o «Mi trabajo» ves además «Tus marcas de hoy», una barra con trabajo, pausas y lo que falta del turno, y «Tu semana», cuando tu empresa comparte esos datos.'
   ]},
   {heading:'Si pierdo la conexión',paragraphs:[
    'Si Asistencia confirma que guardó tu marca en el dispositivo, vuelve a abrir Asistencia con la misma cuenta y conexión para sincronizar. Una entrada provisional puede requerir revisión de Recursos Humanos.',
    'Si aparece un aviso de marcas anteriores sin cuenta identificada, consulta a Recursos Humanos para revisar las marcas faltantes.'
   ]},
   {heading:'Si olvidé checar',paragraphs:['Desde Asistencia, en «¿Olvidaste registrar?», envía una solicitud de corrección indicando el motivo (olvidé registrar, falla del dispositivo, sin conexión, proyecto equivocado u otro). La revisa tu supervisor y hay un límite mensual de correcciones.']},
   {heading:'Ver mi historial',paragraphs:['En el historial mensual de Asistencia ves tus registros y horarios. Tu team leader y el administrador de tu empresa también pueden consultarlos.']}
  ]},
 {slug:'corregir-asistencia',audience:'empleado',title:'Cómo corregir un registro de asistencia',
  summary:'Pide la corrección de una entrada, comida o salida que olvidaste o que quedó mal registrada.',
  keywords:['corregir asistencia','corrección','olvidé registrar','marca faltante','falla del dispositivo','registro equivocado','solicitar corrección'],
  faqs:[
   {q:'¿Cómo corrijo una checada que olvidé?',a:'En Asistencia, en «¿Olvidaste registrar?», elige la marca que faltó (entrada, inicio de comida, fin de descanso o salida), la jornada, la fecha y hora reales y el motivo, y pulsa «Solicitar corrección».'},
   {q:'¿Quién aprueba mi corrección de asistencia?',a:'La solicitud se envía a tu supervisor. Depende de la política de tu empresa si también interviene Recursos Humanos.'},
   {q:'¿Hasta cuándo puedo pedir una corrección?',a:'La fecha debe ser de los últimos 31 días y no puede ser futura. Además hay un límite mensual de correcciones que define tu empresa.'},
   {q:'¿Por qué me rechazan la corrección?',a:'Puede ser porque no encaja con las marcas existentes, porque el periodo ya está cerrado o porque llegaste al límite mensual. Consulta a tu supervisor o a Recursos Humanos.'},
   {q:'¿Qué motivos puedo elegir al corregir?',a:'Olvidé registrar, Falla del dispositivo, Sin conexión, Proyecto equivocado u Otro. Puedes añadir un comentario opcional.'}
  ],
  sections:[
   {heading:'Pasos',steps:[
    'Abre Asistencia y baja a «¿Olvidaste registrar?».',
    'En «Marca que faltó» elige Entrada, Inicio de comida, Fin de descanso o Salida.',
    'Si no es una entrada, elige la jornada que quieres corregir.',
    'Escribe la fecha y hora reales y elige el motivo.',
    'Pulsa «Solicitar corrección». Verás un aviso con cuántas correcciones te quedan este mes.'
   ]},
   {heading:'Cuando el periodo ya se cerró',paragraphs:['Si el periodo está cerrado, el historial no se puede editar directamente. Si la hoja ya fue aprobada, tu supervisor debe reabrirla con un motivo («Reabrir con motivo») y tú volver a firmar.']}
  ]},
 {slug:'solicitar-horas-extra',audience:'empleado',title:'Cómo solicitar horas extra',
  summary:'Pide autorización para trabajar tiempo adicional y revisa el estado de tus solicitudes.',
  keywords:['tiempo extra','overtime','trabajar más horas'],
  faqs:[
   {q:'¿Cómo pido horas extra?',a:'En Asistencia, abre «Solicitar horas extra» (overtime), elige la fecha, las horas solicitadas y escribe el motivo; luego pulsa «Enviar solicitud». Solicita la autorización antes de trabajar el tiempo adicional.'},
   {q:'¿Cuántas horas extra puedo solicitar?',a:'Entre 15 minutos y 12 horas por solicitud. Lo que tu empresa autorice depende de su política.'},
   {q:'¿Quién autoriza mis horas extra?',a:'La solicitud llega al inbox de tu responsable. Según el flujo que configuró tu empresa también puede autorizarse de forma automática.'},
   {q:'¿Dónde veo si me aprobaron las horas extra?',a:'En «Mis solicitudes», dentro de Asistencia. Cada una muestra su estado: En revisión, Aprobada o Rechazada.'},
   {q:'¿La aprobación de horas extra sustituye mi registro de asistencia?',a:'No. La aprobación autoriza el tiempo adicional, pero debes seguir registrando tu entrada y salida reales en Asistencia.'}
  ],
  sections:[
   {heading:'Pasos',steps:[
    'Abre Asistencia. La sección «Solicitar horas extra» aparece si tu empresa permite registrar y modificar asistencia.',
    'Elige la fecha y las horas solicitadas (en pasos de 15 minutos, hasta 12 horas).',
    'Escribe el motivo (mínimo 5 caracteres).',
    'Pulsa «Enviar solicitud». Verás «Solicitud enviada al inbox del responsable» o, si el flujo lo autoriza, «Solicitud autorizada según el flujo configurado».'
   ]},
   {heading:'Dar seguimiento',paragraphs:['En «Mis solicitudes» aparece cada petición con su fecha, horas y motivo, y un estado: En revisión, Aprobada o Rechazada. En tu historial mensual las horas extra calculadas aparecen en el resumen del periodo.']}
  ]},
 {slug:'firmar-horas-periodo',audience:'empleado',title:'Cómo revisar y firmar mis horas del periodo',
  summary:'Consulta tu historial mensual y firma tus horas o avisa si no coinciden.',
  keywords:['firma de periodo','firmar mis horas','historial mensual','hoja de horas','no coinciden','periodo de nómina','resumen del periodo'],
  faqs:[
   {q:'¿Cómo firmo mis horas del periodo?',a:'En Asistencia, en «Firma de periodo», pulsa «Firmar mis horas» cuando revises que tus horas son correctas.'},
   {q:'¿Qué hago si mis horas no coinciden?',a:'En «Firma de periodo» pulsa «No coinciden» y escribe qué no coincide con tus horas. El periodo queda como Disputado para que lo revisen.'},
   {q:'¿Dónde reviso mi hoja de horas y mis horas trabajadas del mes?',a:'En «Historial mensual» de Asistencia, tu hoja de horas: el resumen del periodo muestra horas trabajadas, horas previstas, saldo, horas extra calculadas y ausencias aprobadas.'},
   {q:'¿Dónde reviso el estado de firma de mi hoja de horas en PDF?',a:'En Asistencia, abre «Historial mensual» y pulsa «Exportar PDF». Cuando hay un periodo aplicable, «Firmas y revisión del periodo» muestra su estado y las fechas registradas. Si el PDF ofrece un espacio de firma para revisión en papel, usa «Firma de periodo» en Asistencia para registrar la firma electrónica.'},
   {q:'¿Dónde veo una gráfica de mis horas trabajadas por día?',a:'En «Historial mensual» de Asistencia, la sección «Horas trabajadas por día» muestra una barra por cada día con turno o jornada registrada (hasta los últimos 14) y el porcentaje de horas trabajadas frente a las previstas. Los días sin marcas aparecen como «—».'},
   {q:'¿Qué significa que mi periodo esté Aprobado?',a:'Que tu supervisor ya aprobó tus horas después de tu firma. Si hay que corregir algo, el supervisor reabre la hoja con un motivo y tú debes volver a firmar.'}
  ],
  sections:[
   {heading:'Pasos',steps:[
    'Abre Asistencia y entra a «Historial mensual» para revisar el resumen del periodo y el detalle diario.',
    'En «Firma de periodo» pulsa «Firmar mis horas» si todo es correcto.',
    'Si algo no coincide, pulsa «No coinciden» y describe la diferencia.'
   ]},
   {heading:'Estados que puedes ver',paragraphs:['Firmado: ya firmaste. Aprobado: tu supervisor aprobó tus horas. Disputado: avisaste que no coinciden. «Revisa tus horas y vuelve a firmar»: la hoja se reabrió para que corrijas y firmes de nuevo.']}
  ]},
 {slug:'mis-documentos',audience:'empleado',title:'Cómo consultar y subir mis documentos',
  summary:'Encuentra tus documentos laborales, sube archivos y revisa lo que comparte tu empresa.',
  keywords:['documentos','mis documentos','subir documento','carpeta','archivo','contrato','descargar documento'],
  faqs:[
   {q:'¿Dónde están mis documentos?',a:'En la sección Documentos, dentro de tu carpeta y las carpetas que tu empresa compartió contigo.'},
   {q:'¿Cómo subo un documento?',a:'En Documentos, entra a tu carpeta y usa la opción para subir un archivo. Hay un tamaño máximo por archivo según tu rol.'},
   {q:'¿Cuál es el tamaño máximo permitido por archivo?',a:'En el archivero de Documentos, el máximo por archivo es 10 MB si sube la propia persona. Los responsables autorizados de equipo y administradores pueden subir hasta 50 MB por archivo. La pantalla muestra el límite de tu rol. Estos límites son del archivero general; el módulo de contratos de RR. HH. tiene un límite independiente.'},
   {q:'¿Dónde está mi contrato?',a:'Si tu empresa lo compartió, está en Documentos, en tu carpeta o en las carpetas compartidas contigo. También puedes ver «Mis contratos laborales» desde tu Perfil.'},
   {q:'¿Cómo descargo un documento o mi contrato?',a:'En Documentos, pulsa «Descargar» junto al documento, incluido tu contrato si tu empresa lo compartió.'},
   {q:'¿Quién puede ver los documentos que subo?',a:'Tu team leader y el administrador de tu empresa pueden ver lo que subes. Solo ellos crean carpetas.'}
  ],
  sections:[
   {heading:'Consultar tus documentos',steps:['Abre la sección Documentos.','Entra a tu carpeta y a las carpetas que tu empresa compartió contigo.','Pulsa «Descargar» en el documento que necesites.']},
   {heading:'Subir un documento',paragraphs:['Dentro de tu carpeta usa la opción para subir un archivo. Hay un tamaño máximo por archivo según tu rol. Tu team leader y el administrador pueden ver lo que subes.','Solo el team leader y el administrador crean carpetas.']}
  ]},
 {slug:'firmar-documentos',audience:'empleado',title:'Cómo firmar o dar acuse de un documento',
  summary:'Firma electrónicamente o confirma de recibido los documentos que te envía tu empresa.',
  keywords:['firmar','firma','acuse','acuse de recibo','firma electrónica','documentos por firmar','rechazar firma','rechazar documento'],
  faqs:[
   {q:'¿Cómo firmo un documento que me mandó mi empresa?',a:'Abre Documentos, entra a «Firmas y acuses», abre el documento, léelo y pulsa «Firmar documento». Acepta la declaración y confirma.'},
   {q:'¿Cómo doy acuse de recibo?',a:'En Documentos › «Firmas y acuses», abre el documento y pulsa «Confirmar recibo».'},
   {q:'¿Dónde veo los documentos que me piden firmar?',a:'En Documentos, en la sección «Firmas y acuses», dentro de «Mis pendientes» están los documentos por firmar.'},
   {q:'¿Qué hago si no tengo documentos pendientes?',a:'Si ves «No tienes firmas ni acuses pendientes», no hay nada que firmar. Tu equipo te avisará cuando pida uno nuevo.'},
   {q:'¿Cómo rechazo una firma o un acuse?',a:'En Documentos › «Firmas y acuses», junto al documento pulsa «Rechazar», escribe el motivo (de 5 a 500 caracteres) y pulsa «Confirmar rechazo». Es definitivo: esa solicitud ya no se puede firmar. Quien te lo pidió recibe un aviso, ve tu motivo y puede enviarte una solicitud nueva.'},
   {q:'¿Qué significan los indicadores de Firmas y acuses?',a:'En «Firmas y acuses» verás Pendientes, Completadas y Vencidas. Si administras solicitudes, el resumen corresponde a las solicitudes de tu empresa o equipo que tienes permiso de consultar; para las demás personas corresponde a sus propios documentos.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Documentos y entra a «Firmas y acuses» o «Documentos por firmar».','Abre el documento y léelo.','Pulsa «Firmar documento» o «Confirmar recibo», acepta la declaración y confirma.']}
  ]},
 {slug:'comprobantes-de-firma',audience:'empleado',title:'Cómo consultar el comprobante de mi firma o acuse',
  summary:'Encuentra el comprobante que Garciloga genera cuando firmas o confirmas de recibido un documento.',
  keywords:['comprobante','recibo','comprobante de firma','comprobante de acuse','constancia','huella','evidencia de firma'],
  faqs:[
   {q:'¿Dónde veo el comprobante de mi firma?',a:'En Documentos › «Firmas y acuses», junto a cada documento ya completado pulsa «Comprobante».'},
   {q:'¿Qué muestra el comprobante de firma?',a:'Muestra el nombre escrito, la fecha y hora (hora de la Ciudad de México), quién lo solicitó, la versión del texto que aceptaste y una huella SHA‑256 del documento.'},
   {q:'¿Cómo obtengo una constancia o recibo de que firmé un documento?',a:'La constancia es el «Comprobante de acuse de recibo» aparece al confirmar el documento. Desde él puedes volver a «Firmas y acuses».'},
   {q:'¿Los comprobantes son recibos de nómina?',a:'No. Son comprobantes de firma electrónica simple o de acuse de recibo de documentos. Tu recibo de nómina lo emite tu empresa por sus propios canales.'}
  ],
  sections:[
   {heading:'Dónde encontrarlo',steps:['Abre Documentos y entra a «Firmas y acuses».','Pulsa «Comprobante» junto al documento que ya firmaste o confirmaste.','Revisa el comprobante: nombre escrito, fecha y hora, solicitante, versión del texto y huella SHA‑256.']}
  ]},
 {slug:'editar-perfil',audience:'empleado',title:'Cómo editar mi perfil y mi nombre',
  summary:'Cambia el nombre que aparece en tu perfil y certificado, y encuentra tus opciones de cuenta.',
  keywords:['perfil','cambiar nombre','editar perfil','mi cuenta','nombre del certificado','guardar nombre','descargar mis datos'],
  faqs:[
   {q:'¿Cómo cambio mi nombre o el nombre de mi perfil?',a:'Abre tu Perfil, escribe tu nombre en «Nombre para tu perfil y certificado» (entre 2 y 100 caracteres) y pulsa «Guardar nombre». Verás «Perfil actualizado».'},
   {q:'¿Dónde está mi perfil?',a:'En «Mi perfil» (en computadora) o en la pestaña Perfil (en el teléfono). Ahí ves tu cuenta, tu estado de aprendizaje y accesos a Ajustes, ayuda y privacidad.'},
   {q:'¿El nombre del perfil aparece en mi certificado?',a:'Sí. El nombre que guardas en tu perfil es el que se usa en tus certificados, por eso conviene escribirlo completo.'},
   {q:'¿Cómo descargo mis datos personales?',a:'En Perfil, en la sección de privacidad, pulsa «Descargar mis datos». Para pedir acceso o eliminación usa «Solicitar acceso o eliminación de datos».'},
   {q:'¿Dónde cambio apariencia y avisos?',a:'En Ajustes: desde Perfil pulsa «Abrir Ajustes» para cambiar tu apariencia, notificaciones y correos.'}
  ],
  sections:[
   {heading:'Cambiar el nombre',steps:['Abre tu Perfil.','Escribe tu nombre en «Nombre para tu perfil y certificado».','Pulsa «Guardar nombre».']},
   {heading:'Otras opciones del perfil',paragraphs:['Desde tu Perfil también puedes abrir Ajustes, ver «Mis contratos laborales» si tu empresa los cargó, abrir tu portafolio público, entrar al Centro de ayuda o a «Mis tickets», y gestionar tus datos personales.','Tu correo y tu contraseña se gestionan desde el inicio de sesión: consulta la guía para recuperar tu contraseña.']}
  ]},
 {slug:'recuperar-contrasena',audience:'empleado',title:'Cómo recuperar o cambiar mi contraseña',
  summary:'Restablece tu contraseña con un enlace que llega a tu correo.',
  keywords:['contraseña','recuperar acceso','restablecer','password','no puedo entrar'],
  faqs:[
   {q:'¿Olvidé mi contraseña, qué hago?',a:'En la pantalla de inicio de sesión escribe tu correo y pulsa «Olvidé mi contraseña». Te enviamos un enlace para restablecerla.'},
   {q:'¿Cómo cambio mi contraseña?',a:'Usa el mismo camino: en Iniciar sesión pulsa «Olvidé mi contraseña», abre el enlace del correo y escribe tu nueva contraseña.'},
   {q:'¿Qué requisitos tiene la nueva contraseña?',a:'Debe tener al menos 8 caracteres y escribirse igual en «Nueva contraseña» y «Confirmar contraseña». Luego pulsa «Guardar contraseña».'},
   {q:'¿Por qué el enlace de recuperación no funciona?',a:'Puede haber expirado. Vuelve a Iniciar sesión y solicita uno nuevo con «Olvidé mi contraseña».'},
   {q:'¿No me llega el correo de recuperación, qué hago?',a:'Revisa la carpeta de spam y confirma que escribiste bien tu correo. Si sigue sin llegar, crea un ticket en Soporte sin incluir tu contraseña.'}
  ],
  sections:[
   {heading:'Pasos',steps:[
    'Abre Iniciar sesión y escribe tu correo.',
    'Pulsa «Olvidé mi contraseña». Verás «Te enviamos un enlace para restablecer tu contraseña».',
    'Abre el enlace del correo, escribe la nueva contraseña y confírmala.',
    'Pulsa «Guardar contraseña» y vuelve a iniciar sesión.'
   ]},
   {heading:'Importante',paragraphs:['Nunca compartas tu contraseña con nadie, ni con Nara ni con Soporte: no la necesitan.']}
  ]},
 {slug:'notificaciones-y-avisos',audience:'empleado',title:'Cómo ver y configurar mis avisos y notificaciones',
  summary:'Consulta tus tareas y avisos, márcalos como leídos y elige cuáles recibir.',
  keywords:['notificaciones','avisos','centro de avisos','correos automáticos','marcar leído','silenciar avisos','preferencias de avisos'],
  faqs:[
   {q:'¿Dónde veo mis notificaciones y avisos pendientes?',a:'En el Centro de avisos («Tareas y avisos»): muestra la actividad de los últimos 90 días dentro de tu alcance.'},
   {q:'¿Cómo marco mis avisos como leídos?',a:'En «Tareas y avisos» usa «Marcar leído» en un aviso o «Marcar todo como leído» para todos.'},
   {q:'¿Cómo quito o apago las notificaciones?',a:'En Ajustes › «Preferencias de avisos» desmarca los tipos que prefieras silenciar y pulsa «Guardar preferencias».'},
   {q:'¿Cómo dejo de recibir ciertos avisos?',a:'En Ajustes › «Preferencias de avisos» desmarca los tipos que quieras silenciar y pulsa «Guardar preferencias».'},
   {q:'¿Los avisos llegan también por correo o push?',a:'Las preferencias de avisos controlan los avisos dentro de Garciloga; no activan notificaciones push ni correos electrónicos.'}
  ],
  sections:[
   {heading:'Ver mis avisos',steps:['Abre «Tareas y avisos» (Centro de avisos).','Filtra por lo que necesites y abre un aviso con «Abrir aviso y continuar».','Márcalo como leído con «Marcar leído» o usa «Marcar todo como leído».']},
   {heading:'Elegir qué recibir',paragraphs:['En Ajustes, «Preferencias de avisos» controla los avisos dentro de Garciloga; no activan notificaciones push ni correos.']}
  ]},
 {slug:'instalar-app-android',audience:'empleado',title:'Cómo instalar Garciloga como app en Android, iPhone o computadora',
  summary:'Instala Garciloga desde el navegador y conoce las opciones de descarga para Android.',
  keywords:['app','aplicación','android','instalar app','apk','iphone','descargar app','pantalla de inicio','instalar garciloga'],
  faqs:[
   {q:'¿Cómo instalo la app en Android?',a:'Abre Garciloga en Chrome, toca el menú de tres puntos y elige «Instalar aplicación» o «Agregar a la pantalla principal».'},
   {q:'¿Cómo instalo la aplicación en mi iPhone?',a:'Abre Garciloga en Safari, toca el botón Compartir y elige «Agregar a inicio»; confirma.'},
   {q:'¿Puedo instalarla en mi computadora?',a:'Sí. Abre Garciloga en Chrome o Edge, haz clic en el ícono de instalar de la barra de direcciones y confirma «Instalar».'},
   {q:'¿Dónde descargo la APK de Android?',a:'En la página Descargas hay una APK beta opcional para pruebas. Para el uso diario se recomienda la versión web instalable; el enlace de Google Play y App Store aparecerá cuando estén publicadas.'},
   {q:'¿Necesito reinstalar para recibir actualizaciones?',a:'No. Si ya usas la app, los cambios del contenido web se cargan al cerrarla y volver a abrirla.'}
  ],
  sections:[
   {heading:'Instalar desde el navegador',steps:[
    'Android: abre Garciloga en Chrome, toca el menú de tres puntos y elige «Instalar aplicación» o «Agregar a la pantalla principal».',
    'iPhone y iPad: abre Garciloga en Safari, toca Compartir y elige «Agregar a inicio».',
    'Computadora: en Chrome o Edge haz clic en el ícono de instalar de la barra de direcciones y confirma «Instalar».'
   ]},
   {heading:'Qué esperar',paragraphs:['La app abre en pantalla completa con la misma cuenta y el mismo avance. Necesitas conexión para estudiar y guardar avance. En un equipo compartido, al cerrar sesión la app no conserva tus páginas.','La APK beta de la página Descargas es opcional, puede contener errores y se instala solo si aceptas participar en la beta.']}
  ]},
 {slug:'modo-sin-conexion',audience:'empleado',title:'Qué pasa si me quedo sin conexión',
  summary:'Cómo se comporta Garciloga sin internet: tus marcas de asistencia y tu avance.',
  keywords:['sin conexión','offline','sin internet','no hay conexión','marcas sin conexión','modo offline','sincronizar','recuperar marcas','marcas pendientes','baja de la empresa','dos dispositivos','otra marca en curso'],
  faqs:[
   {q:'¿Puedo checar entrada sin internet?',a:'Sí. Si te quedas sin conexión, Asistencia guarda tu marca en este dispositivo y la envía en cuanto vuelvas a estar en línea.'},
   {q:'¿Qué pasa con mis marcas sin conexión?',a:'Al reconectar se sincronizan y verás «Marcas sin conexión sincronizadas». Si alguna se rechaza, la pantalla te lo indica; las entradas provisionales quedan pendientes de revisión de Recursos Humanos.'},
   {q:'¿Puedo estudiar sin internet?',a:'Necesitas conexión para estudiar y guardar avance. Sin conexión verás un aviso y una pantalla con ejercicios públicos de práctica que no cuentan como progreso académico.'},
   {q:'¿Se pierde mi avance si se va el internet?',a:'Los avances confirmados por el servidor permanecen en tu cuenta. Los formularios que no se hayan enviado deben revisarse al recuperar la conexión.'},
   {q:'¿Garciloga guarda mis páginas privadas en el teléfono?',a:'No. Garciloga no guarda copias de tus páginas privadas ni de tus calificaciones para protegerte.'},
   {q:'¿Qué pasa con mis marcas sin conexión si terminó mi acceso a la empresa?',a:'Las marcas pendientes siguen guardadas en ese dispositivo. Inicia sesión en el mismo navegador, abre «Recuperar marcas sin conexión» y pulsa «Enviar a Recursos Humanos». Verás un folio. No borres los datos del navegador antes de verlo. No se aceptan fichajes nuevos con una ficha de empleado inactiva.'}
  ],
  sections:[
   {heading:'Asistencia sin conexión',paragraphs:['Registra tu entrada, descansos y salida como siempre. Si no hay red, la marca se guarda en este dispositivo y se envía al reconectar. Si tu empresa exige QR y ubicación, esas validaciones se revisan al sincronizar.']},
   {heading:'¿Qué pasa si checo desde dos dispositivos o pestañas a la vez?',paragraphs:['Tus marcas se registran una por una, en orden. Si aparece «Se está registrando otra marca tuya en este momento», no repitas la marca: queda guardada en este dispositivo y se reintenta sola en unos segundos. Si tienes Asistencia abierta en varias pestañas, solo una envía las marcas pendientes, así que no se duplican. Si un envío se interrumpió, al reenviarlo se completan las marcas que faltaban y tu jornada se vuelve a calcular.']},
   {heading:'¿Cómo envío a Recursos Humanos las marcas que no se sincronizaron?',steps:['Inicia sesión en el navegador donde registraste las marcas.','Abre «Recuperar marcas sin conexión». Si Asistencia avisa que cambió tu acceso, también aparece el enlace en esa pantalla.','Revisa cuántas marcas hay y sus fechas, y pulsa «Enviar a Recursos Humanos».','Guarda el folio. Si aparece «Ya habías enviado estas marcas», el envío anterior sigue vigente.'],paragraphs:['Solo se envían las marcas registradas con tu cuenta. Enviarlas no registra entradas ni salidas. Si tu acceso sigue activo, abre Asistencia con conexión: las marcas se sincronizan de forma normal. Recursos Humanos registra una decisión con motivo; el envío no cambia tus horas por sí solo.']},
   {heading:'Aprendizaje sin conexión',paragraphs:['La pantalla «Sin conexión» ofrece ejercicios cortos de práctica pública mientras vuelve la red. Son orientativos y no cuentan como evaluaciones.']}
  ]},
 {slug:'preguntarle-a-nara',audience:'empleado',title:'Cómo preguntarle a Nara y calificar sus respuestas',
  summary:'Nara es el asistente automático de Garciloga: responde con páginas públicas verificadas y cita su fuente.',
  keywords:['nara','asistente','preguntar a nara','me sirvió','no me sirvió','calificar respuesta','fuente'],
  faqs:[
   {q:'¿Cómo le pregunto algo a Nara?',a:'En Soporte › Centro de ayuda, abre Nara AI y escribe tu pregunta (hasta 280 caracteres) en «Escribe tu pregunta a Nara…». Pulsa «Enviar». También puedes tocar una tarjeta como «Solicitar vacaciones» o una pregunta sugerida. Necesitas iniciar sesión.'},
   {q:'¿Qué es Nara y de dónde saca sus respuestas?',a:'Nara es un asistente automático de Garciloga. Responde con páginas públicas verificadas del sitio, cita la fuente de cada respuesta y no inventa datos.'},
   {q:'¿Nara puede ver mis datos o los de mi empresa?',a:'No. La Nara del Centro de ayuda solo consulta contenido público: no ve tu cuenta, tus solicitudes, tus documentos ni los datos de tu empresa. Si tu empresa tiene Business Knowledge, sus artículos publicados se consultan aparte, en «Knowledge» y con tu sesión. No escribas contraseñas ni datos de pago en la pregunta.'},
   {q:'¿Qué hago si Nara no encuentra la respuesta?',a:'Nara indica «Sin evidencia», puede mostrar páginas relacionadas y ofrece abrir un ticket en Soporte. El panel «Guías rápidas» enlaza a manuales públicos y «Nueva conversación» limpia las preguntas de la sesión.'},
   {q:'¿Cómo califico una respuesta de Nara?',a:'Debajo de cada respuesta pulsa «Me sirvió» o «No me sirvió». Solo se guarda tu voto y la fuente que se mostró, sin tu nombre, tu empresa ni tu pregunta.'},
   {q:'¿Nara aprende de mis preguntas?',a:'Solo de forma anónima: guarda las preguntas que no pudo responder sin nombres, correos ni números, sin tu usuario ni tu empresa, y las borra a más tardar a los 90 días. Esos datos solo sirven para proponer nuevas guías; el equipo de Garciloga aprueba cualquier cambio.'}
  ],
  sections:[
   {heading:'Pasos',steps:['Abre Soporte › Centro de ayuda e inicia sesión.','En Nara AI escribe tu pregunta y pulsa «Enviar», o elige una tarjeta o pregunta sugerida.','Lee la respuesta y abre la fuente citada; pulsa «Me sirvió» o «No me sirvió».','Para consultar otra duda, utiliza el mismo campo; «Nueva conversación» reinicia la sesión sin guardar el historial.']},
   {heading:'Qué no hace Nara',paragraphs:['Nara es un programa, no un ser humano; desde el Centro de ayuda no conoce las políticas internas de tu empresa (esas las define Recursos Humanos) y no garantiza resultados. Todo lo que sabe y aprende vive en Garciloga.']}
  ]},
 {slug:'contactar-soporte',audience:'empleado',title:'Cómo contactar a soporte',
  summary:'Qué hacer cuando Nara no encuentra la respuesta.',
  keywords:['soporte','ayuda','hablar con una persona','ticket','problema','centro de ayuda','mis tickets'],
  faqs:[
   {q:'¿Cómo contacto a soporte?',a:'Abre Soporte desde el menú inferior o el Centro de ayuda y crea un ticket describiendo el problema. En Pocket, toca el botón «+»: la ayuda está debajo de las acciones rápidas.'},
   {q:'¿Cómo hablo con una persona o necesito hablar con alguien?',a:'Crea un ticket en Soporte. Para políticas de tu empresa (saldos, aprobadores, horarios) contacta a Recursos Humanos de tu empresa.'},
   {q:'¿Cómo abro o levanto un ticket?',a:'Abre Soporte y crea un ticket describiendo el problema.'},
   {q:'¿Dónde veo el estado de mi ticket?',a:'En «Mis tickets», dentro del Centro de ayuda o desde tu Perfil.'}
  ],
  sections:[
   {heading:'Opciones',paragraphs:['Abre Soporte desde el menú inferior o el Centro de ayuda y crea un ticket describiendo el problema.','Para dudas sobre políticas de tu empresa (saldos de vacaciones, aprobadores, horarios), contacta a Recursos Humanos de tu empresa: Garciloga no define esas reglas.']}
  ]},
 {slug:'darse-de-baja-de-correos',audience:'empleado',title:'Cómo dejar de recibir correos comerciales de Garciloga',
  summary:'Cancela la suscripción a novedades y mensajes promocionales sin cerrar tu cuenta.',
  keywords:['baja de correos','cancelar suscripción','novedades','correos promocionales','preferencias de contacto'],
  faqs:[
   {q:'¿Cómo dejo de recibir correos de novedades de Garciloga?',a:'Abre el enlace de baja del correo y pulsa «Cancelar suscripción» en «Comunicaciones por correo».'},
   {q:'¿Cancelar la suscripción cierra mi cuenta?',a:'No. Esta acción no cancela tu cuenta ni los avisos operativos necesarios.'},
   {q:'¿Seguiré recibiendo avisos de mi servicio?',a:'Las notificaciones estrictamente relacionadas con un servicio activo se gestionan por separado.'},
   {q:'¿Cómo confirmo que me di de baja de los correos comerciales?',a:'Verás que tu solicitud de baja quedó registrada y que no recibirás más campañas de novedades ni mensajes promocionales en esa dirección.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre el enlace de baja de un correo de Garciloga.','Pulsa «Cancelar suscripción».']}]},
 {slug:'opinion-trimestral',audience:'empleado',title:'Cómo responder la evaluación trimestral de experiencia',
  summary:'Califica tu experiencia con Garciloga y retira tu respuesta si lo deseas.',
  keywords:['encuesta','opinión','CSAT','NPS','evaluación trimestral','experiencia del cliente'],
  faqs:[
   {q:'¿Cómo doy mi opinión sobre Garciloga?',a:'En «Tu opinión sobre Garciloga» elige una calificación del 1 al 5 y otra del 0 al 10, acepta el uso agregado y pulsa «Enviar mi opinión».'},
   {q:'¿Es obligatorio responder la encuesta?',a:'No. La participación es opcional y no afecta tu acceso a Garciloga.'},
   {q:'¿Cómo retiro mi respuesta?',a:'Pulsa «Retirar mi respuesta de este trimestre».'},
   {q:'¿Qué datos guarda la encuesta?',a:'Tus dos calificaciones, tu usuario, la empresa seleccionada, la fecha y tu aceptación; no solicita comentarios libres ni datos de contacto.'},
   {q:'¿Puedo responder más de una vez por trimestre?',a:'No. Si ya existe una respuesta de este trimestre puedes retirarla.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre la evaluación trimestral de experiencia.','Elige tus calificaciones y acepta el registro.','Pulsa «Enviar mi opinión».']}]},
 {slug:'panel-principal',audience:'empleado',title:'Cómo usar mi panel principal',
  summary:'Qué encuentras en Inicio según tu rol: asistencia, rutas, evidencias y vistas de equipo o empresa.',
  keywords:['inicio','panel','home','clock in','resumen del equipo','resumen de la empresa','mis rutas'],
  faqs:[
   {q:'¿Qué veo en Inicio?',a:'Tus herramientas de desarrollo según tu rol y lo que tu empresa tenga activo: por ejemplo «Mis rutas», «Mis evidencias», «Desarrollo integral» y el «Radar de futuro profesional».'},
   {q:'¿Cómo registro mi entrada desde Inicio?',a:'En «Mi jornada» (en el celular, debajo del paisaje), pulsa «Registrar entrada» si tu empresa activó el registro de jornada y tienes una ficha de empleado activa. En Pocket, Inicio y «Mi día» usan el mismo control.'},
   {q:'¿Por qué no aparece mi contador de horas en Inicio?',a:'El contador aparece al habilitar el registro de jornada para tu cuenta y empresa; no se muestran horas simuladas. Si ves «Solo consulta», tu administrador desactivó el registro y las modificaciones.'},
   {q:'¿Qué significa el avance del turno en Mi jornada?',a:'La tarjeta «Turno asignado» muestra el horario previsto y cuánto ha avanzado en el reloj del dispositivo. No equivale a las horas trabajadas; para estas consulta «Mi tiempo». Si no tienes turno asignado, se muestran las marcas disponibles.'},
   {q:'¿Qué ve un manager en Inicio?',a:'Un «Resumen del equipo»: avance promedio, actividades pendientes, «Semáforo del equipo», «Mapa de calor de brechas» y los botones «Asignar aprendizaje» y «Reporte mensual».'},
   {q:'¿Qué ve el administrador de la empresa en Inicio?',a:'Un «Resumen de la empresa»: avance promedio, competencias medidas, «Avance por puesto», «Accesos rápidos» y botones como «Invitar personas» y «Exportar reporte».'}
  ],
  sections:[{heading:'Pasos',steps:['Abre Inicio.','Usa las tarjetas de tu rol para entrar a cada herramienta. En Inicio móvil clásico, «Accesos rápidos» muestra asistencia, ausencias y documentos cuando tienes permiso; también puedes abrir tu perfil. Pulsa «Personalizar» para elegir hasta cuatro favoritos, guardados en este dispositivo; «Todos mis accesos» muestra las demás herramientas disponibles. En la barra inferior, «Módulos» abre el menú de navegación. En «Alertas y avisos», pulsa «Ver todos» para entrar al centro de notificaciones. Si Nara está habilitada, la encuentras en el botón de Soporte de la barra inferior.','Si tu empresa activó el registro de jornada, marca tu entrada desde el widget de Clock In.']}]},
 {slug:'centro-de-recursos',audience:'empleado',title:'Cómo buscar en el Centro de recursos profesionales',
  summary:'Busca recursos de Garciloga por tema y categoría y ábrelos desde un solo lugar.',
  keywords:['recursos','centro de recursos','buscar recursos','categoría','catálogo editorial'],
  faqs:[
   {q:'¿Cómo busco un recurso?',a:'En «Centro de recursos profesionales» escribe en «Buscar recursos», elige una «Categoría» y pulsa «Buscar». Usa «Limpiar» para empezar de nuevo.'},
   {q:'¿Qué categorías de recursos hay?',a:'Todas, Aprendizaje, Carrera, Comunidad y Ayuda.'},
   {q:'¿Cómo abro un recurso?',a:'Pulsa «Abrir recurso». Algunos requieren sesión, plan o habilitación; cada recurso indica su acceso.'},
   {q:'¿El buscador revisa mis documentos privados?',a:'No. Examina únicamente el catálogo editorial, nunca documentos privados, y cada recurso conserva sus permisos y límites de plan.'}
  ],
  sections:[{heading:'Pasos',steps:['Abre el Centro de recursos profesionales.','Escribe tu búsqueda y elige la categoría.','Pulsa «Abrir recurso».']}]},
 {slug:'usar-garciloga-pocket',audience:'empleado',title:'Cómo usar Garciloga Pocket',
  summary:'Si tu empresa te asignó Pocket, tienes Inicio, Mi jornada, Módulos y Perfil para registrar tu jornada y abrir tus herramientas.',
  keywords:['pocket','garciloga pocket','acciones rápidas','escanear qr en pocket','mi jornada','clock in','checar en pocket','módulos pocket','mi equipo en pocket'],
  faqs:[
   {q:'¿Cómo checo mi entrada en Garciloga Pocket?',a:'Toca «Mi jornada». En «Control de jornada» registra la entrada, el descanso y la salida sin salir de tu espacio móvil. Si tu empresa pide QR o ubicación, se solicitan al checar.'},
   {q:'¿Dónde pido una ausencia en Pocket?',a:'En «Mi jornada» pulsa «Solicitar ausencia». Las reglas y aprobaciones dependen de la política de tu empresa.'},
   {q:'¿Dónde veo mis módulos en Pocket?',a:'Toca «Módulos» en la navegación de Pocket. Ahí están las herramientas que tu empresa tiene activas.'},
   {q:'¿Dónde veo las herramientas de mi equipo en Pocket?',a:'Si supervisas o diriges personal, abre «Módulos» y elige la categoría «Mi equipo». Según tu rol verás «Asistencia del equipo», «Quiosco», «Transferencias» y «Turnos rotativos»; quien administra la empresa ve también licencias, recontratación y rotación de personal. Cada pantalla vuelve a revisar tus permisos.'},
   {q:'¿Cómo escaneo un QR, tomo una foto o grabo mi voz en Pocket?',a:'Toca el botón «+» junto a la barra inferior y elige «Escanear», «Foto», «Mi voz» o «Practicar». Se abre la herramienta en Inicio; la cámara y el micrófono solo se encienden cuando pulsas el botón de esa herramienta y das permiso.'},
   {q:'¿Puedo cambiar de Pocket a la experiencia Clásico?',a:'No. Tu empresa asigna la experiencia a sus empleados. Si necesitas Clásico, pídeselo a tu responsable o administrador.'}
  ],
  sections:[{heading:'Navegación',steps:['«Inicio»: tu día y accesos rápidos.','«Mi jornada»: Clock In, historial y ausencias.','«Módulos»: herramientas activas de tu empresa.','«Perfil»: tus datos y preferencias.','Botón «+»: acciones rápidas y, debajo, ayuda y soporte.']},{heading:'Sin conexión',paragraphs:['Si checas sin internet, la marca se guarda en este dispositivo y se envía al reconectar, igual que en Asistencia.']}]
 },
 {slug:'menu-lateral-en-computadora',audience:'empleado',title:'Cómo usar el menú lateral en la computadora',
  summary:'Encuentra tus módulos, contrae el menú lateral, cambia de espacio y abre tu cuenta desde la computadora.',
  keywords:['menú lateral','barra lateral','menú izquierdo','contraer menú','compactar menú','expandir menú','cerrar sesión','cambiar de espacio','computadora'],
  faqs:[
   {q:'¿Cómo contraigo el menú lateral?',a:'En la computadora, pulsa el botón «Compactar menú lateral», junto al nombre Garciloga, arriba del menú. Quedan solo los iconos y tu navegador recuerda la preferencia.'},
   {q:'¿Cómo vuelvo a expandir el menú lateral?',a:'Con el menú contraído, pulsa el logotipo de Garciloga que está arriba. Su nombre es «Expandir menú lateral».'},
   {q:'¿Cómo abro un módulo con el menú lateral contraído?',a:'Pasa el cursor sobre el icono del módulo o púlsalo: aparece un panel con su nombre y sus accesos. Con teclado, usa Enter para abrirlo y Escape para cerrarlo.'},
   {q:'¿Dónde cierro sesión en la computadora?',a:'Pulsa tu nombre al final del menú lateral y elige «Cerrar sesión». Después confirma con «Sí, salir».'},
   {q:'¿Dónde veo mi puesto y mi empresa en el menú lateral?',a:'Al final del menú lateral, debajo de tu nombre. Al pulsarlo también ves tu plan, el alcance de tu rol, Ajustes, Soporte y Novedades.'}
  ],
  sections:[
   {heading:'Cómo está organizado',paragraphs:[
    'Los módulos se agrupan en Aprender, Crecer, Trabajar y Servicios. Solo aparecen los que tu cuenta tiene autorizados; dependen de tu rol y de lo que tu empresa tenga activo.',
    'Pulsa un módulo para ver sus accesos. Se mantiene abierto uno a la vez para que la lista sea corta.'
   ]},
   {heading:'Cambiar de espacio o buscar',steps:[
    'Si tienes más de un espacio, elige Personal, Equipo, Empresa o Admin arriba del menú lateral.',
    'Pulsa «Buscar», o usa Ctrl + K o ⌘ + K, para encontrar una sección por su nombre.'
   ]},
   {heading:'En el celular',paragraphs:['El menú lateral es solo para computadora. En el celular usa «Menú» en la parte superior y las pestañas de abajo.']}
  ]},
 {slug:'navegar-en-el-celular',audience:'empleado',title:'Cómo moverme por Garciloga en el celular',
  summary:'En el celular la barra inferior tiene Inicio, Aprender, Mi trabajo, Módulos y Soporte; tu foto de perfil está arriba a la derecha.',
  keywords:['celular','móvil','barra inferior','menú','más','módulos','foto de perfil','mi trabajo','aprender','navegación','jornada','firmas'],
  faqs:[
   {q:'¿Dónde encuentro todos los módulos en el celular?',a:'Toca «Módulos» en la barra inferior: es el icono de cubos. Se abre el menú de Garciloga con todos los módulos, tus ajustes y tu perfil.'},
   {q:'¿Dónde veo mis documentos y firmas en el celular?',a:'Toca «Mi trabajo» en la barra inferior. Ahí están Mis documentos, Firmas y acuses e Historial de asistencia. Solo aparece si perteneces a una empresa.'},
   {q:'¿Qué hay en Mi trabajo?',a:'Mi trabajo reúne tu jornada (si tu empresa tiene asistencia activa), Mis documentos, Firmas y acuses, Historial de asistencia y Time Off. Lo que ves depende de la política de tu empresa.'},
   {q:'¿Dónde están mis cursos en el celular?',a:'Toca «Aprender» en la barra inferior. Si tu cuenta no tiene cursos activos, te lleva a Practicar.'},
   {q:'¿Cómo cambio entre Mi ruta, Cursos y Prácticas en el celular?',a:'Arriba de cada sección de Aprender hay un selector con «Mi ruta», «Cursos» y «Prácticas». Toca la que quieras abrir. En Mi ruta, los pasos completados aparecen con palomita y el paso en curso resaltado.'},
   {q:'¿Por qué la barra inferior del celular solo muestra iconos?',a:'La barra inferior muestra el nombre solo en la sección donde estás; las demás se ven como iconos: casa para Inicio, libro para Aprender, lista para Mi trabajo y cubos para Módulos. El botón redondo de audífonos es Soporte.'},
   {q:'¿Cómo abro mi perfil desde el celular?',a:'Toca tu foto de perfil arriba a la derecha, junto a las notificaciones. Si aún no subiste foto, verás tus iniciales.'}
  ],
  sections:[
   {heading:'La barra inferior',paragraphs:[
    'Inicio te regresa a tu página principal. Aprender abre tus cursos (o Practicar si no tienes cursos activos). Mi trabajo reúne tu jornada, tus documentos, tus firmas y tus ausencias cuando perteneces a una empresa; si no, verás Mi ruta. Módulos abre el menú con todos los accesos. Soporte es el botón redondo de audífonos a la derecha.',
    'Si tu empresa usa la experiencia Pocket, la barra tiene Inicio, Mi día, Módulos y Perfil.',
    'Lo que ya no está en la barra, como Comunidad, Mi ruta o Prisma, sigue disponible desde «Módulos».'
   ]},
   {heading:'Tu foto de perfil',paragraphs:[
    'Tu foto aparece arriba a la derecha en todas las pantallas. Tócala para abrir tu perfil, donde también puedes cambiarla. Si no tienes foto, se muestran tus iniciales.'
   ]}
  ]},
 {slug:'mis-activos',audience:'empleado',title:'Cómo consultar mis activos asignados',
  summary:'Consulta los equipos, accesorios y números de serie que tu empresa te asignó o prestó.',
  keywords:['mis activos','equipo asignado','laptop asignada','laptop y cargador asignados','cargador','número de serie','préstamo de equipo','accesorios','responsiva','firmar responsiva'],
  faqs:[
   {q:'¿Dónde veo los equipos, como la laptop y el cargador, que me asignaron?',a:'En Pocket abre «Módulos» y elige «Mis activos». En Clásico abre «Mis activos» desde «Mi trabajo». Cada tarjeta muestra el nombre, el código, la serie si existe, la condición y si es «Asignado» o «Préstamo». Aparece con acceso a Inventory Assets.'},
   {q:'¿Dónde veo los cargadores y accesorios de mi equipo?',a:'Dentro de la tarjeta del equipo, en «Accesorios bajo tu custodia», con su código y número de serie cuando exista.'},
   {q:'¿Dónde consulto la fecha límite de devolución en Mis activos?',a:'Si el equipo es un préstamo, la tarjeta muestra «Vence» con la fecha. Las reglas de devolución dependen de la política de tu empresa.'},
   {q:'¿Puedo asignarme o devolver un equipo yo mismo?',a:'No. En «Mis activos» solo consultas tu custodia. Las asignaciones y devoluciones las registra el responsable de inventario de tu empresa.'},
   {q:'¿Dónde firmo la responsiva de mi equipo?',a:'En «Mis activos», la sección «Mis responsivas» muestra tus cartas y si están pendientes. Pulsa «Firmar en Mis firmas y acuses» para revisarla y firmarla. Hasta que la confirmes, el documento no se considera firmado.'},
   {q:'¿Qué hago si no aparecen todos mis equipos?',a:'Pulsa «Cargar más» si aparece al final de la lista. Si falta algún equipo, avisa al responsable de inventario de tu empresa. Para avisar sobre un equipo visible usa «Reportar incidencia» y pulsa «Enviar incidencia».'}
  ],
  sections:[{heading:'Consultar tu custodia',steps:['Abre «Mis activos» desde «Módulos» en Pocket o desde «Mi trabajo» en Clásico.','Revisa cada tarjeta y sus «Accesorios bajo tu custodia».','Pulsa «Cargar más» si hay más equipos.']}]},
 {slug:'reportar-incidencia-de-equipo',audience:'empleado',title:'Cómo reportar un daño, pérdida o falla de tu equipo',
  summary:'Avisa al responsable de inventario cuando un equipo asignado se daña, se pierde o falla.',
  keywords:['reportar daño','equipo dañado','laptop dañada','perdí mi equipo','robo de equipo','falla de equipo','incidencia de equipo'],
  faqs:[
   {q:'¿Cómo reporto que mi laptop o mi equipo se dañó?',a:'Abre «Mis activos», ve a «Reportar incidencia», elige el equipo y el tipo, describe lo que pasó y pulsa «Enviar incidencia». El responsable de inventario de tu empresa la recibe.'},
   {q:'¿Qué hago si perdí o me robaron un equipo de la empresa?',a:'Repórtalo en «Mis activos» › «Reportar incidencia» con el tipo «Pérdida o robo». Sigue además lo que indique la política de tu empresa.'},
   {q:'¿Puedo reportar un equipo que no tengo asignado?',a:'No. Solo puedes reportar equipos bajo tu custodia. Reportar una incidencia no cambia tu custodia ni registra una devolución.'},
   {q:'¿Dónde veo si ya atendieron mi incidencia?',a:'En «Mis activos» abre «Mis incidencias». Cada reporte aparece como «Abierta» o «Atendida», con la nota del responsable. Escribe el código o nombre del equipo y pulsa «Buscar incidencias». Usa «Anterior» y «Siguiente» para cambiar de página.'}
  ],
  sections:[{heading:'Reportar',steps:['Abre «Mis activos» desde «Módulos» en Pocket o desde «Mi trabajo» en Clásico.','En «Reportar incidencia» elige el equipo y el tipo.','Describe lo ocurrido y pulsa «Enviar incidencia».']}]},
 {slug:'kudos-entre-personas',audience:'empleado',title:'Cómo enviar y recibir kudos',
  summary:'Agradece algo concreto a una persona de tu empresa y decide quién ve los kudos que recibes.',
  keywords:['kudos','kudo','agradecer','enviar kudo','reportar kudo'],
  faqs:[
   {q:'¿Cómo envío un kudo?',a:'Abre «Reconocimientos» de tu empresa y ve a «Enviar un kudo». Elige a la persona y la etiqueta, escribe un mensaje de 10 a 280 caracteres y pulsa «Enviar kudo». Si no ves esa sección, tu empresa todavía no la tiene activa.'},
   {q:'¿Quién puede ver un kudo?',a:'Solo quien lo envía y quien lo recibe. Quien lo recibe puede pulsar «Compartir con mi equipo» para que su equipo también lo vea, y «Dejar de compartir» cuando quiera.'},
   {q:'¿Por qué no aparece una persona para enviarle un kudo?',a:'Solo aparecen personas activas de tu empresa que aceptaron recibir reconocimientos en «Mi privacidad». Tampoco puedes enviarte kudos a ti.'},
   {q:'¿Cómo borro, oculto o reporto un kudo?',a:'El kudo que enviaste se borra con «Borrar». El que recibiste puedes ocultarlo con «Ocultar» o usar «Reportar» con un motivo; lo revisa una persona administradora que no participó.'},
   {q:'¿Cuántos kudos puedo enviar al día?',a:'Hasta 10 al día por persona. Borrar un kudo no te devuelve el envío.'},
   {q:'¿Los kudos cuentan para mi evaluación de desempeño?',a:'No. Los kudos no influyen en evaluaciones, competencias ni compensación.'}
  ],
  sections:[
   {heading:'Recibir kudos',steps:['Abre «Reconocimientos» y busca «Mi privacidad».','Marca que aceptas recibir reconocimientos y pulsa «Guardar consentimiento».','Consulta lo que te envíen en «Kudos que recibí».']}
  ]},
 {slug:'gastos-y-recibos',audience:'empleado',title:'Cómo registrar gastos y recibos de trabajo',
  summary:'Registra un gasto de trabajo, agrega el recibo, envíalo a aprobación y sigue su estado.',
  keywords:['gastos','gasto','recibo','comprobante de gasto','viáticos'],
  faqs:[
   {q:'¿Cómo registro un gasto de trabajo?',a:'Abre «Mis gastos» y pulsa «Nuevo gasto». Escribe concepto, monto, moneda, fecha y categoría, agrega tus recibos y elige «Guardar borrador» o «Enviar a aprobación».'},
   {q:'¿En qué formatos puedo subir el recibo de un gasto?',a:'JPG, PNG, HEIC, PDF o XML, hasta 10 MB cada uno y 10 por gasto. En el celular también puedes usar «Tomar foto».'},
   {q:'¿Puedo editar, borrar o cancelar un gasto?',a:'Puedes editarlo mientras esté en borrador o devuelto. Solo un borrador se puede borrar. Si ya lo enviaste, puedes pulsar «Cancelar solicitud» mientras no haya decisión.'},
   {q:'¿Quién aprueba mis gastos?',a:'Tu líder directo o una persona administradora de tu empresa. Si no tienes líder, decide administración. Nadie puede aprobar sus propios gastos.'},
   {q:'¿Un gasto aprobado ya está pagado?',a:'No. Aprobado significa autorizado. Garciloga no paga ni reembolsa; el siguiente paso depende de la política de tu empresa.'},
   {q:'¿Por qué dice que mi recibo ya se usó en otro gasto?',a:'Porque el mismo archivo ya respalda otro gasto de tu empresa. Es un aviso: revisa que no lo estés registrando dos veces. No muestra de quién es el otro gasto.'}
  ],
  sections:[
   {heading:'Seguir un gasto',steps:['Abre «Mis gastos» y elige el gasto.','Revisa su estado: borrador, enviado, devuelto, aprobado, rechazado o cancelado.','Si fue devuelto, lee el motivo, corrígelo y pulsa «Guardar y enviar a aprobación».']}
  ]},
 {slug:'viajes-itinerario',audience:'empleado',title:'Cómo pedir un viaje y registrar tu itinerario',
  summary:'Pide autorización para un viaje, registra el itinerario y liga sus gastos.',
  keywords:['viaje','viajes','itinerario','reservación','vuelo'],
  faqs:[
   {q:'¿Cómo pido autorización para un viaje de trabajo?',a:'Abre «Mis viajes» y pulsa «Nuevo viaje». Escribe destino, motivo, fechas, presupuesto estimado y moneda, y elige «Enviar a aprobación». También puedes guardarlo como borrador.'},
   {q:'¿Garciloga compra vuelos o reserva hoteles?',a:'No. Las reservaciones las haces tú por fuera. En el itinerario solo registras proveedor, clave, horarios, costo y archivo.'},
   {q:'¿Cómo registro un vuelo u hotel en el itinerario de mi viaje?',a:'Abre el viaje, pulsa «Registrar reservación» y elige vuelo, hotel, transporte u otro. Cada horario lleva su zona horaria. Después puedes usar «Agregar archivo».'},
   {q:'¿Qué pasa si cambio un viaje ya aprobado?',a:'Si cambias destino, fechas, presupuesto o moneda, el viaje vuelve a aprobación. Cambiar solo el motivo o el itinerario no lo regresa.'},
   {q:'¿Cómo ligo gastos a un viaje?',a:'Cuando el viaje esté aprobado, ábrelo y pulsa «Agregar gasto a este viaje». En «Presupuesto y gastos» verás la comparación por moneda.'},
   {q:'¿Qué pasa si mi viaje se cruza con mis vacaciones?',a:'Verás un aviso si las fechas se cruzan con una ausencia ya aprobada. Garciloga no cambia ni el viaje ni la ausencia; tú decides qué ajustar.'}
  ],
  sections:[
   {heading:'Pedir un viaje',steps:['En «Mis viajes», pulsa «Nuevo viaje» y completa los datos.','Envíalo a aprobación. Mientras no haya decisión puedes cancelarlo.','Si te lo devuelven, lee el motivo, corrígelo y envíalo de nuevo.']}
  ]}
];
