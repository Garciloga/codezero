import type {UsageGuide} from './types.ts';
/** Background Screening: equipo que verifica, persona candidata y empresa cliente. Textos tomados de app/screening, app/consentimiento y app/portal-verificaciones. */
export const screeningGuides:UsageGuide[]=[
 {slug:'verificacion-de-antecedentes',audience:'administrador',title:'Cómo hacer una verificación de antecedentes (Background Screening)',
  summary:'Crea expedientes con consentimiento de la persona candidata, documenta cada verificación, consulta fuentes oficiales y emite el informe.',
  keywords:['background screening','verificación de antecedentes','investigación laboral','expediente de screening','CURP','cédula profesional','semanas cotizadas','informe de verificación'],
  faqs:[
   {q:'¿Cómo creo un expediente de verificación de antecedentes?',a:'Entra a Background Screening y, en «Nueva investigación», captura nombre, correo, puesto, país y las verificaciones o el paquete. Pulsa «Crear expediente». Aparece el enlace de consentimiento, válido 14 días: pulsa «Copiar enlace» y envíalo tú, porque no se vuelve a mostrar.'},
   {q:'¿Puedo empezar una verificación de antecedentes sin el consentimiento de la persona candidata?',a:'No. Mientras el consentimiento esté pendiente no se registra ninguna verificación. Si la persona no autoriza o retira su consentimiento, el expediente se cancela y ya no admite más verificaciones.'},
   {q:'¿Dónde consulto CURP, cédula profesional e IMSS en un expediente de screening?',a:'En expedientes de México con consentimiento otorgado, la sección «Fuentes oficiales de consulta» abre los portales de CURP, cédula de la SEP e IMSS en otra pestaña. Garciloga no consulta ni verifica esos datos: tú registras el resultado, la fuente y la fecha.'},
   {q:'¿Cómo registro el resultado de una verificación de screening?',a:'En el expediente, dentro de «Verificaciones», pulsa «Registrar resultado». Elige el estado, la fuente de la evidencia y la fecha de consulta, escribe un resumen sin copiar datos sensibles completos y pulsa «Guardar».'},
   {q:'¿Cómo termino la investigación y emito el informe de screening?',a:'Para terminar la investigación: si tu empresa exige control de calidad, pulsa «Enviar a revisión de calidad»; si no, «Cerrar revisión». Con la investigación finalizada o no concluyente, abre «Emitir nueva versión» en «Informes», pulsa «Emitir informe» y descarga el informe con «Descargar PDF».'},
   {q:'¿Se pueden pedir antecedentes penales en Background Screening?',a:'Solo si tu empresa registró antes, en «Políticas por jurisdicción», la revisión jurídica y el fundamento legal de ese país. Además, cada caso pide una justificación por el puesto. Sin esa política, el sistema no permite agregar la verificación.'},
   {q:'¿Background Screening recomienda contratar o califica a la persona?',a:'No. Cada resultado lo revisa y documenta una persona. No hay calificaciones automáticas ni recomendaciones de contratación, y el informe distingue lo confirmado, lo declarado, lo pendiente y lo discrepante.'}
  ],
  sections:[
   {heading:'De la solicitud al informe',steps:['Crea el expediente y envía el enlace de consentimiento.','Con el consentimiento otorgado, registra el resultado de cada verificación con su fuente.','Pide una aclaración o una referencia laboral si hace falta.','Cierra la revisión, emite el informe y descárgalo.'],paragraphs:['Necesitas un rol autorizado y licencia del módulo. Cada empresa es responsable de la base legal de las verificaciones que solicita.']},
   {heading:'Varias personas a la vez',steps:['Prepara un archivo CSV o Excel con nombre, correo y puesto.','Súbelo en «Carga masiva (CSV o Excel)». Deja marcada la opción de solo validar para ver una vista previa sin crear expedientes.','Quita esa opción y pulsa «Importar». Se descarga un archivo con los enlaces de consentimiento.']}
  ]},
 {slug:'consentimiento-verificacion-antecedentes',audience:'carreras',title:'Qué hacer si una empresa te pide autorizar una verificación de antecedentes',
  summary:'Autoriza o rechaza la verificación desde tu enlace privado, sube tus documentos, corrige datos y retira tu consentimiento.',
  keywords:['consentimiento de verificación','autorizar verificación','persona candidata','retirar consentimiento','derechos ARCO','enlace de consentimiento'],
  faqs:[
   {q:'¿Cómo autorizo o rechazo una verificación de antecedentes?',a:'Abre el enlace privado que te envió la empresa, lee el aviso de privacidad y pulsa «Autorizo» o «No autorizo». Si no autorizas, el proceso se cancela. El enlace para responder vence a los 14 días.'},
   {q:'¿Puedo retirar mi consentimiento de la verificación de antecedentes?',a:'Sí, en cualquier momento. Abre el mismo enlace y pulsa «Retirar mi consentimiento». Funciona aunque el enlace haya vencido. La empresa ya no podrá continuar la verificación.'},
   {q:'¿Cómo entrego documentos para la verificación de antecedentes?',a:'Para subir o entregar un documento de tu verificación de antecedentes, autoriza primero, abre tu enlace y ve a «Documentos». Elige para qué verificación es el documento y pulsa «Subir documento (PDF o foto)». No lo envíes por correo. Ahí mismo ves si fue aceptado o si te piden una corrección.'},
   {q:'¿Cómo pido la rectificación de un dato en mi verificación de antecedentes?',a:'Para rectificar un dato, en «Corrección de información» pulsa «Solicitar una corrección», explica qué dato es incorrecto y cuál es el correcto, y pulsa «Enviar solicitud». Puedes hacerlo incluso cuando la etapa de captura ya terminó.'},
   {q:'¿Cómo ejerzo mis derechos de privacidad en una verificación de antecedentes?',a:'En «Tus derechos de privacidad» pulsa «Ejercer un derecho», elige acceso, rectificación, cancelación, oposición o portabilidad y pulsa «Enviar solicitud». La respuesta aparece en esa misma sección.'}
  ],
  sections:[{heading:'Desde tu enlace privado',steps:['Abre el enlace que te envió la empresa.','Lee qué autorizas y responde.','Si autorizas, completa «Tu información» y sube tus documentos.','Revisa ahí mismo el avance y las aclaraciones pendientes.'],paragraphs:['No compartas el enlace: da acceso a tu proceso. Nadie debe pedirte contraseñas ni tu e.firma.']}]},
 {slug:'portal-de-verificaciones-clientes',audience:'administrador',title:'Cómo usar el portal de verificaciones si eres empresa cliente',
  summary:'Acepta la invitación de la empresa investigadora, solicita investigaciones, responde aclaraciones y descarga tus informes.',
  keywords:['portal de verificaciones','empresa cliente','solicitar investigación','descargar informe','invitación al portal'],
  faqs:[
   {q:'¿Cómo acepto la invitación al portal de verificaciones?',a:'Para entrar al portal de verificaciones como empresa cliente, abre el enlace de invitación que te envió la empresa investigadora, inicia sesión con ese mismo correo y pulsa «Aceptar invitación». La invitación vence en 7 días y no necesitas comprar licencias.'},
   {q:'¿Cómo solicito una investigación desde el portal de verificaciones?',a:'En «Solicitar investigación» captura nombre, correo, puesto y paquete, y pulsa «Solicitar». Si no ves paquetes, la empresa investigadora aún no te los asignó. La opción aparece solo si tu acceso permite solicitar.'},
   {q:'¿Dónde veo el avance y descargo el informe en el portal de verificaciones?',a:'En «Tus solicitudes» ves el estado, el porcentaje de avance y la fecha estimada de cada una. Cuando hay un informe emitido y tu acceso permite descargarlo, aparece el enlace del informe con su versión y código.'},
   {q:'¿Cómo respondo una aclaración en el portal de verificaciones?',a:'En «Tus solicitudes», la solicitud muestra «Aclaración solicitada» con la pregunta. Escribe tu respuesta y pulsa «Responder». Mientras esté abierta, la investigación puede quedar en espera.'}
  ],
  sections:[{heading:'Primeros pasos',steps:['Acepta la invitación con el correo al que llegó.','Solicita la investigación con el paquete asignado.','Consulta el avance y descarga el informe.'],paragraphs:['Solo ves las solicitudes de tu empresa. Las facturas fiscales las emite la empresa investigadora.']}]},
];
