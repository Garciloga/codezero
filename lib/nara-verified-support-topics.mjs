// Code-verified support workflow guidance for Nara 0.2.
// This is independent from older published product-policy FAQs and never
// promises a timeframe, entitlement, charge, automatic ticket or resolution.
import {NARA_PREPARE_BUTTON_LABEL} from './nara-support-copy.mjs';
const CATEGORY='Guía de Nara';
const TOPICS=Object.freeze([
  Object.freeze({
    question:'¿Cómo puedo abrir un ticket de soporte?',
    answer:`Inicia sesión, describe tu problema con Nara y selecciona «${NARA_PREPARE_BUTTON_LABEL}». Revisa y edita el borrador en el formulario, después pulsa «Crear ticket». Nara no crea tickets automáticamente.`,
    category:CATEGORY,
    keywords:Object.freeze(['abrir ticket','crear ticket','ticket soporte','soporte humano','solicitud de soporte'])
  }),
  Object.freeze({
    question:'¿Dónde consulto el estado de mis tickets?',
    answer:'En «Seguimiento de mis casos de soporte» puedes revisar los casos recientes y pulsar «Actualizar estados». También puedes abrir «Ver todos mis tickets». Debes iniciar sesión para acceder a tus casos.',
    category:CATEGORY,
    keywords:Object.freeze(['consultar tickets','ver tickets','estado ticket','seguimiento','mis casos'])
  }),
  Object.freeze({
    question:'¿Cómo respondo al equipo de soporte en un ticket?',
    answer:'Abre tu caso desde «Mis tickets». Si aparece «Esperando tu respuesta», puedes seleccionar «Continuar con soporte» para ir al campo de respuesta. El historial está disponible solo para la cuenta propietaria del caso.',
    category:CATEGORY,
    keywords:Object.freeze(['responder ticket','respuesta soporte','continuar soporte','mensaje ticket'])
  }),
  Object.freeze({
    question:'¿Cómo recupero un ticket antiguo por su número?',
    answer:'En «Seguimiento de mis casos de soporte», escribe el número del caso en «¿Buscas un caso antiguo?» y pulsa «Consultar mi caso». Solo se abrirá si pertenece a tu cuenta.',
    category:CATEGORY,
    keywords:Object.freeze(['ticket antiguo','caso antiguo','numero de caso','buscar ticket','recuperar ticket'])
  }),
  Object.freeze({
    question:'¿Cómo corrijo mi consulta antes de enviar un ticket?',
    answer:'En «Resumen de tu consulta» pulsa «Corregir» junto al mensaje que deseas cambiar. Los detalles posteriores se descartan para evitar conservar información que ya no corresponda. Revisa el ticket antes de enviarlo.',
    category:CATEGORY,
    keywords:Object.freeze(['corregir consulta','editar consulta','cambiar mensaje','resumen de consulta','modificar ticket'])
  }),
  Object.freeze({
    question:'¿Qué información debo evitar compartir con soporte?',
    answer:'No compartas contraseñas, códigos de verificación, claves de acceso, números completos de tarjeta, información privada de colaboradores ni datos confidenciales. Si Nara detecta posibles datos sensibles, ofrece corregirlos o abrir un ticket vacío.',
    category:CATEGORY,
    keywords:Object.freeze(['seguridad ticket','datos sensibles','privacidad soporte','contrasena','informacion confidencial'])
  }),
  Object.freeze({
    question:'¿Nara puede crear o resolver mis tickets automáticamente?',
    answer:'Nara 0.2 ofrece orientación guiada y respuestas verificadas. Tú decides si deseas preparar un ticket y debes confirmar su envío en el formulario. Nara no modifica cuentas, estados ni tickets automáticamente.',
    category:CATEGORY,
    keywords:Object.freeze(['nara automatico','crear automaticamente','resolver ticket','asistente nara','nara inteligencia artificial'])
  })
]);
export function getNaraVerifiedSupportTopics() {
  // Return fresh plain values to avoid cross-request mutation of the source.
  return TOPICS.map(topic=>({
    question:topic.question,
    answer:topic.answer,
    category:topic.category,
    keywords:[...topic.keywords]
  }));
}
