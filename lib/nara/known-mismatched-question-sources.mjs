/**
 * Curated, ASSISTANT-REVIEWED NON-INDEPENDENT QA cases from the 1,000-question bank.
 * Each entry says only that one observed source did not answer this exact question.
 * Blocks that question/source pair; DOES NOT certify other excerpts or generate answers.
 * Reviewers must independently verify all entries before production promotion.
 */
import {normalizeText} from './site-brain.mjs';

export const knownMismatchedQuestionSources=[
  {
    "id": 10,
    "question": "¿Garciloga también sirve para una persona que no tiene empresa?",
    "sourceUrl": "https://garciloga.com/guias/editar-perfil",
    "reason": "El perfil individual no prueba que Garciloga esté disponible sin empresa"
  },
  {
    "id": 33,
    "question": "¿Puedo cambiar el correo con el que me registré?",
    "sourceUrl": "https://garciloga.com/guias/recuperar-contrasena",
    "reason": "Recuperar contraseña no explica cómo cambiar el correo"
  },
  {
    "id": 41,
    "question": "¿Dónde inicio sesión en Garciloga?",
    "sourceUrl": "https://garciloga.com/guias/editar-perfil",
    "reason": "Mencionar el inicio de sesión no indica dónde abrirlo"
  },
  {
    "id": 65,
    "question": "¿Dónde consulto mi puesto actual dentro de la organización?",
    "sourceUrl": "https://garciloga.com/guias/invitar-personas",
    "reason": "La invitación y el rol no muestran dónde consultar el puesto propio"
  },
  {
    "id": 69,
    "question": "¿Dónde veo mi fecha de ingreso a la empresa?",
    "sourceUrl": "https://garciloga.com/guias/configurar-asistencia-y-horas-extra",
    "reason": "La configuración del alta de empleados no muestra dónde veo mi fecha de ingreso"
  },
  {
    "id": 87,
    "question": "¿Puedo personalizar los accesos directos de la pantalla principal?",
    "sourceUrl": "https://garciloga.com/guias/panel-principal",
    "reason": "Tener accesos rápidos no demuestra poder personalizarlos"
  },
  {
    "id": 121,
    "question": "¿Dónde se encuentran las configuraciones generales de la empresa?",
    "sourceUrl": "https://garciloga.com/guias/configurar-asistencia-y-horas-extra",
    "reason": "La configuración de asistencia no es la configuración general de toda la empresa"
  },
  {
    "id": 136,
    "question": "¿Puedo guardar configuraciones como plantilla para nuevas sucursales?",
    "sourceUrl": "https://garciloga.com/guias/politicas-time-off",
    "reason": "Una plantilla de vacaciones no es una plantilla para sucursales"
  },
  {
    "id": 149,
    "question": "¿Cómo sé cuándo un empleado terminó de activar su acceso?",
    "sourceUrl": "https://garciloga.com/guias/configurar-asistencia-y-horas-extra",
    "reason": "Dar de alta una ficha no confirma activación del acceso"
  },
  {
    "id": 185,
    "question": "¿Una persona puede depender de dos responsables?",
    "sourceUrl": "https://garciloga.com/guias/opinion-trimestral",
    "reason": "Una encuesta trimestral no responde sobre dos responsables jerárquicos"
  },
  {
    "id": 188,
    "question": "¿Dónde consulto el organigrama de mi empresa?",
    "sourceUrl": "https://garciloga.com/guias/modulos-de-la-empresa",
    "reason": "La página de módulos no muestra el organigrama"
  },
  {
    "id": 202,
    "question": "¿Qué datos laborales puedo registrar en una ficha de empleado?",
    "sourceUrl": "https://garciloga.com/guias/panel-principal",
    "reason": "El widget Clock In no describe campos de la ficha del empleado"
  },
  {
    "id": 203,
    "question": "¿Cómo actualizo la fecha de ingreso de una persona?",
    "sourceUrl": "https://garciloga.com/guias/configurar-asistencia-y-horas-extra",
    "reason": "Dar de alta una fecha no explica cómo actualizarla después"
  },
  {
    "id": 221,
    "question": "¿Cómo cargo el contrato de un empleado?",
    "sourceUrl": "https://garciloga.com/guias/editar-perfil",
    "reason": "Ver contratos en Perfil no permite cargarlos como administrador"
  },
  {
    "id": 269,
    "question": "¿Cómo solicito vacaciones desde Pocket?",
    "sourceUrl": "https://garciloga.com/guias/pedir-vacaciones",
    "reason": "La solicitud general de Time Off no verifica los controles de Pocket"
  },
  {
    "id": 284,
    "question": "¿Cómo sé si mi entrada quedó registrada correctamente?",
    "sourceUrl": "https://garciloga.com/guias/corregir-asistencia",
    "reason": "La corrección de marcas no confirma que un Clock In haya quedado registrado"
  },
  {
    "id": 298,
    "question": "¿Puedo fichar en días festivos o de descanso?",
    "sourceUrl": "https://garciloga.com/guias/politicas-time-off",
    "reason": "Excluir festivos del cómputo de vacaciones no prueba que se pueda fichar en festivos"
  },
  {
    "id": 325,
    "question": "¿Cómo configura mi empresa la duración de comida?",
    "sourceUrl": "https://garciloga.com/guias/pedir-vacaciones",
    "reason": "Las restricciones de duración de vacaciones no configuran tiempos de comida"
  },
  {
    "id": 329,
    "question": "¿Cómo sé cuánto tiempo de descanso me queda?",
    "sourceUrl": "https://garciloga.com/guias/registrar-asistencia",
    "reason": "Registrar una pausa no muestra el tiempo de descanso restante"
  },
  {
    "id": 340,
    "question": "¿Dónde puedo consultar las políticas de descansos de mi empresa?",
    "sourceUrl": "https://garciloga.com/guias/registrar-asistencia",
    "reason": "El historial de asistencia no muestra dónde consultar políticas de descansos"
  },
  {
    "id": 386,
    "question": "¿Cómo sé si mi solicitud fue aprobada?",
    "sourceUrl": "https://garciloga.com/guias/aprobar-ausencias-del-equipo",
    "reason": "La aprobación de ausencias no confirma el estado de una solicitud de horas extra"
  },
  {
    "id": 391,
    "question": "¿Cómo se calculan las horas extra al cruzar la medianoche?",
    "sourceUrl": "https://garciloga.com/guias/solicitar-horas-extra",
    "reason": "La solicitud de horas extra no explica el cálculo cruzando medianoche"
  },
  {
    "id": 399,
    "question": "¿Cómo se tratan las horas extra en días festivos?",
    "sourceUrl": "https://garciloga.com/guias/politicas-time-off",
    "reason": "La política de vacaciones en festivos no determina tratamiento de horas extra"
  },
  {
    "id": 404,
    "question": "¿Cómo configuro avisos por entradas tardías?",
    "sourceUrl": "https://garciloga.com/guias/reglas-de-asistencia-qr-ubicacion-wifi",
    "reason": "Alertas de presencia no equivalen a alertas por entradas tardías"
  },
  {
    "id": 421,
    "question": "¿Cómo configuro un flujo de aprobación para vacaciones?",
    "sourceUrl": "https://garciloga.com/guias/configurar-asistencia-y-horas-extra",
    "reason": "El flujo de aprobación de horas extra no configura vacaciones"
  },
  {
    "id": 429,
    "question": "¿Cómo rechazo una solicitud indicando el motivo?",
    "sourceUrl": "https://garciloga.com/guias/pedir-vacaciones",
    "reason": "Cancelar una solicitud de vacaciones no explica cómo rechazarla con motivo"
  },
  {
    "id": 449,
    "question": "¿Puedo añadir un comentario a la solicitud?",
    "sourceUrl": "https://garciloga.com/guias/corregir-asistencia",
    "reason": "Un comentario de corrección de asistencia no prueba comentarios en vacaciones"
  },
  {
    "id": 459,
    "question": "¿Por qué una solicitud aparece como rechazada?",
    "sourceUrl": "https://garciloga.com/guias/solicitar-horas-extra",
    "reason": "El estado de horas extra no explica el rechazo de vacaciones"
  },
  {
    "id": 478,
    "question": "¿Quién está autorizado para modificar las políticas de vacaciones?",
    "sourceUrl": "https://garciloga.com/guias/pedir-vacaciones",
    "reason": "La guía del solicitante no acredita quién puede editar políticas"
  },
  {
    "id": 481,
    "question": "¿Cómo calcula Garciloga mi saldo de vacaciones?",
    "sourceUrl": "https://garciloga.com/guias/firmar-horas-periodo",
    "reason": "Firmar horas no explica el saldo de vacaciones"
  },
  {
    "id": 599,
    "question": "¿Cómo se consulta el historial de aprendizaje de una persona?",
    "sourceUrl": "https://garciloga.com/guias/asistencia-del-equipo",
    "reason": "La asistencia del equipo no contiene historial de aprendizaje"
  },
  {
    "id": 659,
    "question": "¿Quién puede modificar una calificación ya registrada?",
    "sourceUrl": "https://garciloga.com/guias/solicitar-horas-extra",
    "reason": "Pedir horas extra no permite modificar una calificación"
  },
  {
    "id": 674,
    "question": "¿Cómo puedo usar Prisma para priorizar capacitación?",
    "sourceUrl": "https://garciloga.com/guias/analitica-orbit",
    "reason": "Analítica Orbit no documenta cómo usar Prisma para priorizar capacitación"
  },
  {
    "id": 677,
    "question": "¿Se pueden configurar objetivos propios de la empresa?",
    "sourceUrl": "https://garciloga.com/guias/reglas-de-asistencia-qr-ubicacion-wifi",
    "reason": "Configurar presencia no equivale a fijar objetivos generales de empresa"
  },
  {
    "id": 769,
    "question": "¿Cuál es el tamaño máximo de los archivos adjuntos?",
    "sourceUrl": "https://garciloga.com/guias/mis-documentos",
    "reason": "El tamaño de documentos personales no prueba límite de adjuntos de correo"
  },
  {
    "id": 781,
    "question": "¿Quién es Nara dentro de Garciloga?",
    "sourceUrl": "https://garciloga.com/guias/suite-de-desarrollo",
    "reason": "Una descripción de la suite no identifica a Nara"
  },
  {
    "id": 782,
    "question": "¿Qué tipo de preguntas puede responder Nara?",
    "sourceUrl": "https://garciloga.com/guias/pedir-vacaciones",
    "reason": "La guía de vacaciones no enumera capacidades de Nara"
  },
  {
    "id": 792,
    "question": "¿Nara tiene permiso para aprobar vacaciones por mí?",
    "sourceUrl": "https://garciloga.com/guias/pedir-vacaciones",
    "reason": "Una guía de vacaciones no concede a Nara permisos de aprobación"
  },
  {
    "id": 794,
    "question": "¿Nara puede consultar datos de empleados sin autorización?",
    "sourceUrl": "https://garciloga.com/guias/horas-extra-y-correcciones-del-equipo",
    "reason": "El acceso de responsables a horas extra no prueba acceso de Nara a datos"
  },
  {
    "id": 832,
    "question": "¿Cómo sé si mi supervisor comentó una solicitud?",
    "sourceUrl": "https://garciloga.com/guias/opinion-trimestral",
    "reason": "La encuesta trimestral no muestra comentarios del supervisor en solicitudes"
  },
  {
    "id": 876,
    "question": "¿La plataforma traduce documentos que sube mi empresa?",
    "sourceUrl": "https://garciloga.com/guias/mis-documentos",
    "reason": "Subir documentos no implica traducción automática de archivos"
  },
  {
    "id": 913,
    "question": "¿Quién puede autorizar el acceso de un tercero a los datos?",
    "sourceUrl": "https://garciloga.com/guias/horas-extra-y-correcciones-del-equipo",
    "reason": "Los permisos de aprobar horas extra no autorizan terceros sobre datos"
  },
  {
    "id": 956,
    "question": "¿Puedo descargar el historial de pagos de mi organización?",
    "sourceUrl": "https://garciloga.com/guias/organizacion-gratuita",
    "reason": "El cupo de la organización gratuita no ofrece historial de pagos"
  },
  {
    "id": 978,
    "question": "¿Puedo solicitar ayuda para configurar una política compleja?",
    "sourceUrl": "https://garciloga.com/guias/pedir-vacaciones",
    "reason": "Consultar a RH por vacaciones no prueba soporte para configurar políticas complejas"
  },
  {
    "id": 988,
    "question": "¿Puedo capacitar a los responsables antes que a los empleados?",
    "sourceUrl": "https://garciloga.com/guias/kit-de-empleabilidad",
    "reason": "El kit de empleabilidad no define el orden de capacitación de responsables y empleados"
  }
];

const key=(q,url)=>normalizeText(q)+'\u0000'+String(url??'');
const blocked=new Map(knownMismatchedQuestionSources.map(item=>[
 key(item.question,item.sourceUrl),item.id
]));
export function knownMismatchedSource(question,sourceUrl){
 if(typeof question!=='string'||typeof sourceUrl!=='string')return null;
 return blocked.get(key(question,sourceUrl))??null;
}
