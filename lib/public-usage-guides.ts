/**
 * Public, product-usage guides. They exist so Nara Conocimiento (which only
 * indexes public garciloga.com pages listed in the sitemap) can answer basic
 * "¿cómo hago…?" questions. Keep wording generic: each company configures its
 * own policies, so never promise balances, approvers or deadlines here.
 */
export type UsageGuide={slug:string;title:string;summary:string;keywords:string[];faqs:{q:string;a:string}[];
 sections:{heading:string;steps?:string[];paragraphs?:string[]}[]};

export const usageGuides:UsageGuide[]=[
 {slug:'pedir-vacaciones',faqs:[{q:'¿Cómo pido vacaciones?',a:'Entra a Time Off desde la tarjeta «Time Off · Vacaciones y ausencias» de Inicio y pulsa «Solicitar días». Elige el tipo Vacaciones, las fechas de inicio y fin, y pulsa «Enviar solicitud». Recibirás un folio y la solicitud queda Pendiente hasta que la aprueben.'},{q:'¿Cómo solicito mis vacaciones?',a:'Desde Time Off: «Solicitar días», tipo Vacaciones, fechas y «Enviar solicitud».'},{q:'¿Dónde pido días libres o un permiso?',a:'En Time Off. Ahí eliges el tipo de ausencia: Vacaciones, Días personales, Tiempo personal, Permiso sin goce u otros que tu empresa tenga activos.'},{q:'¿Cuántos días de vacaciones me quedan?',a:'Tu saldo de días disponibles aparece en Time Off. El número depende de la política de tu empresa.'},{q:'¿Quién aprueba mis vacaciones?',a:'Normalmente tu responsable directo y, según la política de tu empresa, también Recursos Humanos.'},{q:'¿Cómo cancelo mis vacaciones?',a:'En Time Off, abre la solicitud en «Mis solicitudes» y cancélala indicando el motivo. Si la ausencia ya comenzó, pide a Recursos Humanos una conciliación de asistencia.'}],title:'Cómo pedir vacaciones o días libres',
  summary:'Solicita vacaciones, permisos y otras ausencias desde Time Off y da seguimiento a tu solicitud.',
  keywords:['vacaciones','pedir vacaciones','solicitar vacaciones','días libres','permiso','ausencia','time off','PTO','días personales'],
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
 {slug:'registrar-asistencia',faqs:[{q:'¿Cómo checo mi entrada?',a:'Abre Asistencia y pulsa el botón de entrada. Si tu empresa lo exige, escanea el QR de tu oficina, activa la ubicación o conéctate a la Wi‑Fi autorizada.'},{q:'¿Cómo registro mi salida?',a:'En Asistencia, pulsa el botón de salida al terminar tu jornada.'},{q:'¿Qué hago si olvidé checar?',a:'En Asistencia envía una solicitud de corrección con el motivo (por ejemplo, olvido). Tu responsable o Recursos Humanos la revisa.'},{q:'¿Cómo marco mi hora de comida?',a:'En Asistencia marca inicio y fin de descanso o comida.'},{q:'¿Dónde veo mi historial de asistencia?',a:'En el historial de Asistencia ves tus registros y horarios.'}],title:'Cómo registrar mi entrada, salida y descansos',
  summary:'Registra tu jornada desde Asistencia, corrige un registro olvidado y consulta tu historial.',
  keywords:['asistencia','checar','checada','fichar','fichaje','entrada','salida','descanso','comida','olvidé checar','horario'],
  sections:[
   {heading:'Registrar entrada y salida',steps:[
    'Abre la sección Asistencia.',
    'Pulsa el botón de entrada al iniciar tu jornada. Durante el día puedes marcar inicio y fin de descanso o comida.',
    'Al terminar, registra tu salida.'
   ],paragraphs:['Si tu empresa lo exige, tendrás que escanear el código QR vigente de tu oficina, activar la ubicación del teléfono o conectarte a la red Wi‑Fi autorizada.']},
   {heading:'Si olvidé checar',paragraphs:['Desde Asistencia puedes enviar una solicitud de corrección indicando el motivo (por ejemplo, olvido o falla del dispositivo). Tu responsable o Recursos Humanos la revisa.']},
   {heading:'Ver mi historial',paragraphs:['En el historial de Asistencia ves tus registros y horarios. Tu team leader y el administrador de tu empresa también pueden consultarlos.']}
  ]},
 {slug:'mis-documentos',faqs:[{q:'¿Dónde veo mis documentos?',a:'En la sección Documentos, dentro de tu carpeta y las carpetas que tu empresa compartió contigo.'},{q:'¿Cómo subo un documento?',a:'En Documentos, entra a tu carpeta y usa la opción para subir un archivo. Hay un tamaño máximo por archivo según tu rol.'},{q:'¿Dónde está mi contrato?',a:'Si tu empresa lo compartió, está en Documentos, en tu carpeta o en las carpetas compartidas contigo.'},{q:'¿Cómo descargo un documento?',a:'En Documentos, pulsa «Descargar» junto al documento.'}],title:'Cómo consultar y subir mis documentos',
  summary:'Encuentra tus documentos laborales, sube archivos y revisa lo que comparte tu empresa.',
  keywords:['documentos','mis documentos','subir documento','carpeta','archivo','contrato','recibo'],
  sections:[
   {heading:'Consultar tus documentos',steps:['Abre la sección Documentos.','Entra a tu carpeta y a las carpetas que tu empresa compartió contigo.','Pulsa «Descargar» en el documento que necesites.']},
   {heading:'Subir un documento',paragraphs:['Dentro de tu carpeta usa la opción para subir un archivo. Hay un tamaño máximo por archivo según tu rol. Tu team leader y el administrador pueden ver lo que subes.','Solo el team leader y el administrador crean carpetas.']}
  ]},
 {slug:'firmar-documentos',faqs:[{q:'¿Cómo firmo un documento?',a:'Abre Documentos, entra a «Firmas y acuses», abre el documento, léelo y pulsa «Firmar documento». Acepta la declaración y confirma.'},{q:'¿Cómo doy acuse de recibo?',a:'En Documentos › «Firmas y acuses», abre el documento y pulsa «Confirmar recibo».'},{q:'¿Dónde están mis documentos por firmar?',a:'En Documentos, en la sección «Firmas y acuses».'}],title:'Cómo firmar o dar acuse de un documento',
  summary:'Firma electrónicamente o confirma de recibido los documentos que te envía tu empresa.',
  keywords:['firmar','firma','acuse','acuse de recibo','firma electrónica','documentos por firmar'],
  sections:[
   {heading:'Pasos',steps:['Abre Documentos y entra a «Firmas y acuses» o «Documentos por firmar».','Abre el documento y léelo.','Pulsa «Firmar documento» o «Confirmar recibo», acepta la declaración y confirma.']}
  ]},
 {slug:'contactar-soporte',faqs:[{q:'¿Cómo contacto a soporte?',a:'Abre Soporte desde el menú inferior o el Centro de ayuda y crea un ticket describiendo el problema.'},{q:'¿Cómo hablo con una persona?',a:'Crea un ticket en Soporte. Para políticas de tu empresa (saldos, aprobadores, horarios) contacta a Recursos Humanos de tu empresa.'},{q:'¿Cómo levanto un ticket?',a:'Abre Soporte y crea un ticket describiendo el problema.'}],title:'Cómo contactar a soporte',
  summary:'Qué hacer cuando Nara no encuentra la respuesta.',
  keywords:['soporte','ayuda','hablar con una persona','ticket','problema'],
  sections:[
   {heading:'Opciones',paragraphs:['Abre Soporte desde el menú inferior o el Centro de ayuda y crea un ticket describiendo el problema.','Para dudas sobre políticas de tu empresa (saldos de vacaciones, aprobadores, horarios), contacta a Recursos Humanos de tu empresa: Garciloga no define esas reglas.']}
  ]}
];
export const usageGuide=(slug:string)=>usageGuides.find(g=>g.slug===slug)??null;
