/**
 * Borrador académico exclusivamente. Banco de rutas por área y tema; no es una clave de examen.
 * No emite puntuaciones, inferencias de personalidad ni decisiones laborales automáticas.
 * Referencias de progreso: sandbox y revisión humana, nunca producción.
 */
const strategy={
  "grc-advanced": [
    "dueño del riesgo y auditor",
    "Verificar SoA, activos y evidencias de {topic}|Modelar riesgo inherente y residual de {topic}|Muestrear excepciones y controles de {topic}",
    "Implantar control compensatorio a {topic} con caducidad|Suspender la operación de {topic} sin autorización|Corregir la causa de {topic} con segregación de funciones",
    "Actualizar SoA de {topic} con prueba independiente|Elevar riesgo residual de {topic} a comité|Repetir el muestreo de {topic} con revisor externo"
  ],
  "red-flags": [
    "CS, privacidad y sponsor",
    "Contrastar estacionalidad y cohorte en {topic}|Entrevistar al sponsor sobre {topic} sin inferir intención|Revisar falsos positivos del indicador {topic}",
    "Probar rescate acotado de {topic} con criterio de parada|Recalibrar el umbral de {topic} con casos revisados|Desactivar la alerta automática de {topic} por falta de evidencia",
    "Medir precisión y recall de {topic} por cohorte|Reparar contactos innecesarios causados por {topic}|Revisar {topic} con grupo control comparable"
  ],
  "cross-sell": [
    "líder de cuentas y compras",
    "Descubrir la necesidad adyacente de {topic} con usuarios|Comprobar el encaje técnico de {topic} con IT|Cuantificar el problema de {topic} y su línea base",
    "Pilotar {topic} con criterios de salida y responsables|Ofrecer dos alcances de {topic} con costo total|Posponer {topic} hasta recuperar la adopción actual",
    "Recalcular ROI de {topic} con evidencia de uso|Documentar objeciones y handoff de {topic}|Cerrar piloto de {topic} por valor insuficiente"
  ],
  "upsell": [
    "finanzas, sponsor y área contractual",
    "Comprobar si el uso de {topic} justifica más licencias|Simular costo de {topic} ante caída de consumo|Revisar derechos y límites de {topic} antes de ofrecer",
    "Probar {topic} con tope de gasto y reversión|Escalonar {topic} por sedes con opción de no comprar|Detener upsell de {topic} hasta reparar fallos básicos",
    "Comparar beneficio realizado de {topic} con tarifa|Verificar aceptación y reversión de {topic}|Negociar {topic} solo con autorización escrita"
  ],
  "retention": [
    "dirección CS y patrocinador",
    "Calcular GRR y NRR de {topic} por cohorte correcta|Hablar con clientes de {topic} y separar causas|Relacionar uso de {topic} con eventos externos",
    "Priorizar reparación verificable del incidente {topic}|Crear plan de valor de {topic} con sponsor|Preparar renovación de {topic} sin concesión no autorizada",
    "Validar retención sana de {topic} sin descuento artificial|Corregir forecast de {topic} con tres escenarios|Cerrar aprendizajes de {topic} con acciones preventivas"
  ],
  "onboarding-30-60-90": [
    "manager y mentor de onboarding",
    "Observar una tarea real de {topic} con rúbrica|Mapear permisos y dependencias de {topic}|Medir tiempo a valor de {topic} con adaptación accesible",
    "Asignar práctica supervisada para {topic} y reintento|Reordenar hitos de {topic} para proteger control|Escalar barrera de {topic} a soporte y mentoría",
    "Contrastar tareas de {topic} en días 30/60/90|Replanificar refuerzos de {topic} con la persona|Solicitar prueba práctica independiente de {topic}"
  ],
  "ai-at-work": [
    "dueño del proceso y seguridad",
    "Verificar respuesta IA de {topic} contra fuente autorizada|Minimizar datos personales usados en {topic}|Probar inyección adversarial en {topic}",
    "Exigir revisión humana antes de usar IA para {topic}|Automatizar {topic} con permisos y reversión|Rechazar uso IA en {topic} por riesgo no mitigado",
    "Medir errores y rectificaciones de IA en {topic}|Reprobar {topic} tras cambio de modelo|Registrar incidente de {topic} sin filtrar datos"
  ],
  "professional-languages": [
    "revisor nativo y responsable del mensaje",
    "Distinguir actualización de promesa en correo sobre {topic}|Parafrasear intención del cliente sobre {topic}|Contrastar cifras y falsos cognados en {topic}",
    "Enviar dos borradores de {topic} con registro y límites|Simular llamada bilingüe de {topic} con objeciones|Retener mensaje de {topic} que altera obligación legal",
    "Revisar significado de {topic} con hablante nativo|Corregir interpretación de {topic} y confirmar recepción|Justificar adaptación cultural de {topic} sin modificar hechos"
  ],
  "candidate-assessment": [
    "revisor independiente y privacidad",
    "Relacionar {topic} con una tarea profesional observable|Contrastar equidad y accesibilidad de dos casos {topic}|Separar evidencia laboral de fluidez verbal en {topic}",
    "Ejecutar piloto voluntario de {topic} con doble revisión|Adaptar {topic} sin cambiar competencia evaluada|Suspender evaluación {topic} sin consentimiento válido",
    "Calibrar discrepancias de rúbricas de {topic}|Permitir impugnación de revisión de {topic}|Eliminar muestras de {topic} al expirar la finalidad"
  ],
  "metrics-lab": [
    "analista y responsable de datos",
    "Recalcular {topic} con denominador y periodo|Conciliar dos fuentes incompatibles de {topic}|Separar cohortes y atípicos al estudiar {topic}",
    "Construir escenarios de sensibilidad de {topic}|Rechazar gráfico engañoso sobre {topic}|Ejecutar consulta auditable de {topic} con prueba negativa",
    "Defender {topic} con intervalo de incertidumbre|Rectificar {topic} conservando versión anterior|Diseñar prueba causal tras observar {topic}"
  ],
  "employability": [
    "titular del portafolio y mentor",
    "Vincular un logro de {topic} con evidencia permitida|Comparar {topic} con requisitos de vacante real|Retirar datos de terceros antes de mostrar {topic}",
    "Publicar muestra ficticia y anonimizada de {topic}|Practicar defensa STAR de {topic} con objeciones|Omitir logro no verificable de {topic} y sustituirlo",
    "Revisar consistencia de {topic} con mentor|Revocar publicación de {topic} y validar eliminación|Explicar los límites de simulación de {topic}"
  ],
  "manager-toolkit": [
    "responsable del equipo y colaborador",
    "Contrastar matriz de {topic} con trabajos revisados|Examinar carga y dependencias de {topic}|Dialogar sobre {topic} usando hechos, no rasgos",
    "Asignar práctica de {topic} con apoyo y evidencia|Repartir carga de {topic} acordada con otros equipos|Escalar riesgo crítico de {topic} sin sanción automática",
    "Revisar mejora en tareas comparables de {topic}|Ajustar plan de {topic} con feedback de la persona|Informar incertidumbre de {topic} sin etiqueta laboral"
  ],
  "qbr-executive": [
    "patrocinador ejecutivo y finanzas del cliente",
    "Reconstruir la línea base de {topic} con finanzas|Separar resultados validados de objetivos en {topic}|Entrevistar usuarios clave sobre {topic}",
    "Presentar {topic} con riesgos visibles y dueños|Acordar plan conjunto de {topic} con fechas|Posponer la cifra de ROI de {topic} hasta validarla",
    "Medir cumplimiento del plan de {topic}|Corregir ante el comité una cifra de {topic}|Escalar fuera de calendario un riesgo de {topic}"
  ],
  "forecast-pipeline": [
    "dirección comercial y finanzas",
    "Auditar criterios de salida de etapa en {topic}|Calibrar probabilidades de {topic} con historia|Depurar oportunidades estancadas de {topic}",
    "Comunicar {topic} en tres escenarios|Separar compromiso y mejor caso en {topic}|Retirar del forecast {topic} sin confirmación del comprador",
    "Medir error del forecast de {topic}|Documentar cambios de fecha en {topic} con evidencia|Presentar {topic} sin la cuenta de mayor peso"
  ],
  "discovery-objections": [
    "comprador, champion y área con veto",
    "Validar hipótesis de {topic} con preguntas abiertas|Cuantificar el impacto de {topic} con cifras del cliente|Mapear decisores y vetos de {topic}",
    "Explorar la causa real de la objeción en {topic}|Ofrecer alcances alternativos de {topic} con costo|Descalificar {topic} con motivo documentado",
    "Confirmar por escrito lo entendido sobre {topic}|Acordar seguimiento de {topic} respetando el no|Revisar calificación de {topic} con nuevo dato"
  ],
  "difficult-conversations": [
    "persona afectada, manager y legal",
    "Separar hechos e interpretaciones de {topic}|Escuchar la versión de la otra parte sobre {topic}|Preparar objetivo mínimo aceptable para {topic}",
    "Comunicar al inicio la mala noticia de {topic}|Pausar con aviso una conversación abusiva de {topic}|Ofrecer solo remedios autorizados para {topic}",
    "Registrar acuerdos y fechas de {topic}|Rectificar públicamente la versión de {topic}|Revisar con legal lo comunicado sobre {topic}"
  ],
  "incident-crisis": [
    "comandante del incidente y comunicaciones",
    "Clasificar severidad de {topic} por impacto y alcance|Declarar {topic} sin esperar certeza|Asignar roles separados para {topic}",
    "Revertir el cambio causante de {topic}|Publicar actualización de {topic} sin especular|Notificar {topic} a todos los afectados por igual",
    "Validar cierre de {topic} con clientes afectados|Redactar postmortem sin culpables de {topic}|Verificar eficacia de acciones tras {topic}"
  ],
  "professional-writing": [
    "lector destinatario y revisor editorial",
    "Identificar el propósito y la petición de {topic}|Verificar fuentes de las cifras de {topic}|Probar {topic} con un lector que no lo escribió",
    "Reescribir {topic} con la petición al inicio|Retirar de {topic} compromisos no autorizados|Adaptar {topic} a lenguaje llano y accesible",
    "Medir comprensión de {topic} con lectores|Aplicar la guía de estilo a {topic}|Publicar fe de erratas de {topic} conservando versión"
  ],
  "industry-cases": [
    "dueño de la cuenta y responsable sectorial",
    "Contrastar {topic} con indicadores del sector|Separar requisitos regulatorios de preferencias en {topic}|Comparar {topic} por turno, sede o temporada",
    "Adaptar el playbook a {topic} sin omitir controles|Congelar cambios no críticos durante {topic}|Pilotar {topic} con criterio de salida",
    "Medir resultados de {topic} por segmento comparable|Documentar riesgo residual de {topic} para dirección|Reasignar atención en {topic} con criterios explícitos"
  ]
} as const;
export const DRAFT_BRANCH_VERSION='2026-10-11-v1';
export const DRAFT_BRANCH_COURSES=Object.keys(strategy);
export type DraftCourseId=keyof typeof strategy;
export type DraftBranchChoice='a'|'b'|'c';
export type DraftBranchEffect={risk:number;capacity:number;trust:number};
const matrix:DraftBranchEffect[][]=[
 [{risk:-8,capacity:-12,trust:-2},{risk:-3,capacity:-7,trust:3},{risk:-12,capacity:-17,trust:0}],
 [{risk:7,capacity:-6,trust:4},{risk:3,capacity:-11,trust:1},{risk:-9,capacity:-18,trust:-3}],
 [{risk:-6,capacity:-5,trust:5},{risk:-2,capacity:-8,trust:1},{risk:-10,capacity:-13,trust:2}]
];
const benefits=[
 ['fuentes comparadas y evidencia mejor definida','participación temprana de interesados','detección temprana de supuestos incorrectos'],
 ['entrega parcial medible','control de gastos y secuencia','reducción del daño material'],
 ['medición independiente','revisión de responsabilidades','corrección durable del proceso']
];
const costs=[
 ['retraso para contrastar datos','tiempo adicional de entrevistas y acuerdos','esfuerzo de auditoría y comparabilidad'],
 ['capacidad para sostener piloto y monitoreo','dependencias y negociación de prioridades','coste de parar y replanificar'],
 ['esfuerzo de control estadístico','tiempo de revisión y comunicación','retrabajo con ventana de verificación']
];
const risks=[
 ['sesgo por evidencia incompleta','expectativas contradictorias entre áreas','muestra poco representativa'],
 ['piloto que exceda el alcance aprobado','presupuesto insuficiente al aparecer excepciones','demora operativa que afecta a terceros'],
 ['atribución causal errónea','normalización de una excepción','corrección insuficiente sin pruebas']
];
const names=['diagnóstico','ejecución','revisión'] as const;
const outcomes=[
 ['Abres una hipótesis de comprobación: la siguiente fase exigirá prueba y datos nuevos.','Acuerdas validar expectativas: la siguiente fase deberá respetar a las partes afectadas.','Detectas una contradicción: la siguiente fase incluirá un control adicional.'],
 ['El piloto consume capacidad: la revisión debe demostrar si el beneficio compensa el riesgo.','El cambio de alcance tensiona el calendario: la revisión deberá recalcular prioridades.','La suspensión reduce exposición: la revisión debe comprobar la recuperación antes de reanudar.'],
 ['La decisión puede mantenerse solo con métricas independientes.','Necesitas dejar un responsable, vencimiento y evidencia de cierre.','La siguiente unidad heredará la corrección junto con los riesgos residuales.']
];
export function draftScenarioPhases(courseId:DraftCourseId,topic:string,unit:string,goal:string,conflict:string,twist:string){
 const profile=strategy[courseId];
 if(!profile||!topic.trim()||!unit.trim())throw Error('UNKNOWN_DRAFT_SCENARIO');
 const [authority,diag,execution,review]=profile;
 const actionGroups=[diag,execution,review].map(group=>group.split('|'));
 if(actionGroups.some(group=>group.length!==3))throw Error('INVALID_DRAFT_SCENARIO_BANK');
 return names.map((phase,k)=>({
  phase,
  pressure:k===0?conflict:k===1?twist:
   'Una segunda medición contradice la hipótesis inicial y debe corregirse sin ocultar el historial.',
  alternatives:actionGroups[k].map((action,i)=>{
   const id=(['a','b','c'] as const)[i];
   const effect=matrix[k][i];
   return {
    id,
    action:action.replaceAll('{topic}',topic)+'. En esta unidad debes '+goal.toLowerCase()+'.',
    benefit:benefits[k][i]+' al tratar '+topic,
    cost:costs[k][i]+'; incluye una prueba referida a '+unit,
    risk:risks[k][i]+'; no atribuyas carácter, personalidad o empleabilidad',
    authorization:authority+'; respetar permisos de organización y alcance',
    effect,
    consequence:outcomes[k][i]+' Caso: '+topic+'.',
    evidenceRequired:'Fuente y fecha, alternativa descartada, indicador medible, autorización y control negativo',
    competencyContext:unit,
    scenarioVersion:DRAFT_BRANCH_VERSION
   };
  })
 }));
}
/** Reproduce, sin puntuar, las consecuencias de elecciones ya almacenadas en sandbox. */
export function draftBranchTrace(phases:ReturnType<typeof draftScenarioPhases>,choices:(DraftBranchChoice|null)[]){
 let totals={risk:100,capacity:100,trust:100};
 const events:{phase:string;choice:DraftBranchChoice;consequence:string;effect:DraftBranchEffect}[]=[];
 for(let p=0;p<Math.min(choices.length,phases.length);p++){
  const choice=choices[p];if(!choice)break;
  const selected=phases[p].alternatives.find(a=>a.id===choice);
  if(!selected)break;
  totals={risk:totals.risk+selected.effect.risk,capacity:totals.capacity+selected.effect.capacity,trust:totals.trust+selected.effect.trust};
  events.push({phase:phases[p].phase,choice,consequence:selected.consequence,effect:selected.effect});
 }
 return {events,indices:totals,disclaimer:'Índices ficticios para comparar rutas, no indicadores de empleados ni evaluación automática'};
}
/** The next phase inherits the reviewed decision's *specific* result, not a generic prompt. */
export function draftBranchPressure(phases:ReturnType<typeof draftScenarioPhases>,phaseIndex:number,prior?:DraftBranchChoice|null){
 if(phaseIndex<=0)return phases[0]?.pressure??'';
 const option=phases[phaseIndex-1]?.alternatives.find(x=>x.id===prior);
 return (option?option.consequence+' ':'Sin decisión previa revisada. ')+phases[phaseIndex]?.pressure;
}
