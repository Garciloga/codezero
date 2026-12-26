// A purely local, editorially bounded checklist for preparing a support request.
// No inference about the actual incident, no automatic upload or case creation.
const GENERAL=Object.freeze([
  'Qué estabas intentando hacer.',
  'Qué ocurrió y qué esperabas que pasara.',
  'Cómo se puede repetir el problema, si lo sabes.'
]);
const BY_MODULE=Object.freeze({
  account:Object.freeze([
    'En qué paso ocurre: iniciar sesión, aceptar una invitación o recuperar acceso.',
    'El mensaje de error, sin claves ni códigos.',
    'Si ocurre en navegador, Android o ambos.'
  ]),
  billing:Object.freeze([
    'Si se trata de un cobro, una factura o un cambio de plan.',
    'La fecha aproximada y el resultado esperado, sin datos de pago.',
    'Qué muestra la plataforma, sin números de tarjeta.'
  ]),
  android:Object.freeze([
    'La versión de Android y de la aplicación, si las conoces.',
    'La pantalla o acción en la que apareció el problema.',
    'Qué ocurrió al repetir los pasos, sin datos personales.'
  ]),
  web:Object.freeze([
    'La sección de Garciloga donde ocurrió.',
    'El navegador y el mensaje de error, si aparece.',
    'Los pasos para reproducirlo, sin incluir información privada.'
  ]),
  teams:Object.freeze([
    'Si intentabas invitar, agregar o administrar integrantes.',
    'El rol desde el que realizabas la operación, sin identificar empleados.',
    'Qué respuesta mostró la plataforma.'
  ]),
  certificates:Object.freeze([
    'Si estabas generando, consultando o descargando un certificado.',
    'En qué parte del proceso se interrumpió.',
    'Qué mensaje apareció, sin datos personales.'
  ]),
  exams:Object.freeze([
    'Si el problema ocurrió al abrir, responder o enviar una evaluación.',
    'En qué paso apareció el inconveniente.',
    'Qué resultado obtuviste, sin compartir respuestas privadas.'
  ]),
  learning:Object.freeze([
    'El curso o la sección donde surgió el problema, si puedes identificarlo.',
    'Qué estabas intentando completar.',
    'Si el avance se guardó o apareció algún error.'
  ]),
  tutor_ai:Object.freeze([
    'En qué función del tutor apareció el inconveniente.',
    'Qué esperabas que ocurriera.',
    'El error mostrado, sin copiar conversaciones confidenciales.'
  ]),
  other:Object.freeze([
    'La etapa o simulación de Prisma en la que ocurrió.',
    'La acción que intentabas realizar, sin divulgar decisiones de otros empleados.',
    'Qué cambió en pantalla o qué mensaje apareció.'
  ])
});
const CAUTIONS=Object.freeze({
  account:'No incluyas contraseñas, códigos de verificación ni tokens.',
  billing:'No incluyas números completos de tarjeta, CVV ni datos bancarios.',
  teams:'No compartas información privada de integrantes de tu empresa.',
  other:'No compartas decisiones ni resultados privados de otras personas.'
});
const GENERAL_CAUTION='Evita contraseñas, información confidencial y datos personales de terceros.';

export function getNaraSupportPreparation(routing) {
  const key=typeof routing?.affectedModule==='string'?routing.affectedModule:'';
  const recognized=Object.hasOwn(BY_MODULE,key);
  return Object.freeze({
    tips:recognized?BY_MODULE[key]:GENERAL,
    caution:recognized&&Object.hasOwn(CAUTIONS,key)?CAUTIONS[key]:GENERAL_CAUTION
  });
}
