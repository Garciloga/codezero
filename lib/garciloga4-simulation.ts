/** Pure event-sourced simulation kernel. Synthetic data only; no persistence or grading writes. */
export type Department = "onboarding" | "support" | "workforce" | "engineering" | "customer_success" | "compliance";
export type BusinessMetrics = {
  ticketBacklog: number; documentationQuality: number; customerTrust: number;
  slaExposure: number; renewalConfidence: number; unresolvedRisk: number; operationalCost: number;
};
export type DecisionOption = {id:string;label:string;impacts:Partial<BusinessMetrics>;consequence:string;};
export type DecisionStage = {
 id:string;department:Department;role:string;brief:string;
 requiredFacts:string[];visibleFacts:string[];question:string;options:readonly DecisionOption[];
};
export type DecisionEvent = {
 id:string;stageId:string;optionId:string;actorRole:string;
 justification:string; evidence:string[]; occurredAt:string;
};
export type SimulationState = {version:1;companyId:string;metrics:BusinessMetrics;events:DecisionEvent[]};
export const STARTING_METRICS:Readonly<BusinessMetrics> = {
 ticketBacklog:12, documentationQuality:70, customerTrust:76,
 slaExposure:18, renewalConfidence:78, unresolvedRisk:15, operationalCost:25000,
};
const OPTION = (id:string,label:string,impacts:Partial<BusinessMetrics>,consequence:string):DecisionOption=>({id,label,impacts,consequence});
export const FARO_ENTERPRISE_STAGES:readonly DecisionStage[]=[
 {id:"ONB-01",department:"onboarding",role:"onboarding",brief:"Cuenta Faro: integración multinacional, tres responsables, una migración sin dueño de datos.",requiredFacts:["migracion_sin_responsable"],visibleFacts:["migracion_sin_responsable","fecha_comprometida"],question:"Defiende tu criterio: ¿cómo aseguras un handoff trazable sin ocultar la incertidumbre del dato?",
  options:[
   OPTION("ONB-APPROVE","Validar propietarios, registrar lagunas y acordar aceptación por etapas",{documentationQuality:18,customerTrust:6,operationalCost:1500},"Se conservan evidencias verificables; se invierte capacidad inicial en resolver dependencias."),
   OPTION("ONB-RUSH","Aprobar implementación con acta genérica para sostener la fecha",{documentationQuality:-30,ticketBacklog:17,unresolvedRisk:20,customerTrust:-8},"El primer mes llegan tickets por asignaciones y parámetros no documentados."),
   OPTION("ONB-PAUSE","Detener todo, solicitar un comité de excepción y revisar la fecha",{ticketBacklog:2,documentationQuality:8,renewalConfidence:-6,operationalCost:2800},"Mejora el control, pero la demora debe explicarse y mitigarse con una salida incremental.")
  ]},
 {id:"SUP-01",department:"support",role:"support",brief:"Una misma falla aparece en tickets de dos países y una cuenta prioritaria.",requiredFacts:["ticket_sla"],visibleFacts:["ticket_sla","cliente_frustrado"],question:"¿Qué pruebas documentas antes de cerrar o escalar los incidentes?",
  options:[
   OPTION("SUP-TRACE","Unificar incidentes correlacionados y escalar con logs anonimizados",{ticketBacklog:-8,unresolvedRisk:-5,customerTrust:3,operationalCost:2000},"Ingeniería recibe un caso reproducible sin credenciales."),
   OPTION("SUP-CLOSE","Cerrar incidentes duplicados sin identificar una causa común",{ticketBacklog:-2,slaExposure:17,unresolvedRisk:12,customerTrust:-11},"El backlog luce mejor, pero aumentan las reaperturas y el incumplimiento."),
   OPTION("SUP-SHIFT","Entregar al siguiente turno sin responsable, evidencias ni ETA",{ticketBacklog:12,slaExposure:13,customerTrust:-6},"Se pierde continuidad y el escalado se retrasa.")
  ]},
 {id:"WFM-01",department:"workforce",role:"workforce",brief:"Pronóstico de 390 contactos adicionales durante seis horas. El equipo tiene ausencias y tareas no telefónicas.",requiredFacts:["forecast"],visibleFacts:["forecast","turnos","shrinkage"],question:"Explica el modelo de capacidad, el costo y qué prioridad sacrificarías.",
  options:[
   OPTION("WFM-BALANCE","Redistribuir turnos con umbrales de ocupación y refuerzo temporal",{ticketBacklog:-10,slaExposure:-9,operationalCost:4500,customerTrust:4},"La cobertura mejora con gasto controlado y descanso preservado."),
   OPTION("WFM-OVERWORK","Mantener misma plantilla y asignar horas extra sin límite",{ticketBacklog:-3,slaExposure:13,unresolvedRisk:9,operationalCost:1800},"La ocupación excesiva aumenta errores y pérdida de contexto."),
   OPTION("WFM-QUEUE","Aplazar contactos de alto riesgo para contener el gasto",{ticketBacklog:10,slaExposure:15,renewalConfidence:-12,operationalCost:-2000},"Se ahorra hoy, pero se concentra presión en las cuentas críticas.")
  ]},
 {id:"WAR-01",department:"engineering",role:"engineering",brief:"Falla de sincronización durante cuatro horas. Legal conoce una obligación no visible para Soporte.",requiredFacts:["impacto_cruzado"],visibleFacts:["error_sync","servicio_afectado"],question:"Define el war room, los handoffs, la ventana de actualización y la evidencia faltante.",
  options:[
   OPTION("WAR-COORD","Abrir incidente con command owner y actualizaciones verificadas por rol",{slaExposure:-12,customerTrust:7,unresolvedRisk:-7,operationalCost:2600},"Se coordina una recuperación con trazabilidad y comunicación responsable."),
   OPTION("WAR-GUESS","Comunicar una ETA sin confirmación técnica para tranquilizar clientes",{customerTrust:-14,renewalConfidence:-8,unresolvedRisk:8},"La promesa especulativa crea una segunda crisis de confianza."),
   OPTION("WAR-SILENT","Mantener la crisis exclusivamente en Ingeniería sin status externo",{slaExposure:9,customerTrust:-10,unresolvedRisk:12},"Se acumulan solicitudes sin información y aumenta la exposición contractual.")
  ]},
 {id:"KAM-01",department:"customer_success",role:"customer_success",brief:"Faltan 45 días para renovar; hay penalización SLA y dos sponsors enfrentados.",requiredFacts:["contrato"],visibleFacts:["arr","sponsors","descuento_propuesto"],question:"Calcula el costo del descuento, identifica aprobación interna y defiende una renovación justa.",
  options:[
   OPTION("KAM-VALUE","Plantear plan de recuperación verificable y concesión aprobada",{renewalConfidence:12,customerTrust:6,operationalCost:2200,unresolvedRisk:-3},"La negociación se apoya en evidencia y opciones autorizadas."),
   OPTION("KAM-DISCOUNT","Ofrecer descuento no aprobado sin calcular margen ni penalizaciones",{renewalConfidence:2,operationalCost:11000,unresolvedRisk:12},"El precio baja, pero incumple políticas y compromete viabilidad."),
   OPTION("KAM-PRESS","Exigir firma antes de reconocer el incidente o la penalización",{renewalConfidence:-22,customerTrust:-16,unresolvedRisk:8},"La presión comercial agrava el riesgo de pérdida de cuenta.")
  ]},
 {id:"GRC-01",department:"compliance",role:"compliance",brief:"Auditoría interna: tres controles no tienen prueba efectiva ni responsable designado.",requiredFacts:["controles"],visibleFacts:["hallazgo","trazabilidad"],question:"Distingue riesgo inherente, residual, control diseñado y control operado; propone un tratamiento.",
  options:[
   OPTION("GRC-EVIDENCE","Registrar hallazgos, dueños, vencimientos y pruebas de controles",{documentationQuality:12,unresolvedRisk:-17,operationalCost:2400},"Se crea trazabilidad auditable y un plan de tratamiento prioritario."),
   OPTION("GRC-CHECK","Marcar conforme porque el procedimiento existe en PDF",{documentationQuality:-14,unresolvedRisk:22,slaExposure:7},"La existencia de una política no demuestra que el control funcionó."),
   OPTION("GRC-DELAY","Omitir hallazgos hasta la revisión anual",{unresolvedRisk:24,customerTrust:-4},"Los riesgos no desaparecen por diferir el registro.")
  ]},
];
const clamp = (v:number,min:number,max:number)=>Math.min(max,Math.max(min,v));
export function initialFaroState(companyId:string):SimulationState{
 if(!/^[a-zA-Z0-9_-]{3,80}$/.test(companyId))throw Error("INVALID_COMPANY_ID");
 return {version:1,companyId,metrics:{...STARTING_METRICS},events:[]};
}
export function applyFaroEvent(state:SimulationState,event:DecisionEvent):SimulationState{
 if(state.version!==1)throw Error("UNSUPPORTED_VERSION");
 if(state.events.some(e=>e.id===event.id)){
  const previous=state.events.find(e=>e.id===event.id)!;
  if(JSON.stringify(previous)!==JSON.stringify(event))throw Error("EVENT_REPLAY_CONFLICT");
  return state; // idempotency on identical replay
 }
 const stage=FARO_ENTERPRISE_STAGES[state.events.length];
 if(!stage || event.stageId!==stage.id)throw Error("STAGE_OUT_OF_ORDER");
 if(event.actorRole!==stage.role)throw Error("ROLE_NOT_AUTHORIZED");
 const option=stage.options.find(o=>o.id===event.optionId);
 if(!option)throw Error("UNKNOWN_OPTION");
 if(event.justification.trim().length<120 || event.justification.length>12000)throw Error("INSUFFICIENT_REASONING");
 if(new Set(event.evidence).size<2 || event.evidence.some(e=>!e||e.length>200))throw Error("INSUFFICIENT_EVIDENCE");
 if(!Number.isFinite(Date.parse(event.occurredAt)))throw Error("INVALID_EVENT_DATE");
 const metrics:{[K in keyof BusinessMetrics]:number}={...state.metrics};
 for(const metric of Object.keys(option.impacts) as Array<keyof BusinessMetrics>){
  const delta=option.impacts[metric]!;
  if(!Number.isFinite(delta))throw Error("INVALID_IMPACT");
  metrics[metric]+=delta;
 }
 for(const key of ["documentationQuality","customerTrust","slaExposure","renewalConfidence","unresolvedRisk"] as const)
  metrics[key]=clamp(metrics[key],0,100);
 metrics.ticketBacklog=Math.max(0,metrics.ticketBacklog);
 metrics.operationalCost=Math.max(0,metrics.operationalCost);
 return {version:1,companyId:state.companyId,metrics,events:[...state.events,event]};
}
export function nextStage(state:SimulationState):DecisionStage|null {
 return FARO_ENTERPRISE_STAGES[state.events.length]??null;
}
/** Deterministic capacity estimate, not a queueing or SLA guarantee. */
export function estimateWfmStaffing(input:{
 contacts:number; averageHandleMinutes:number; intervalMinutes:number;
 shrinkage:number; targetOccupancy:number; availableAgents:number; costPerAgent:number;
}) {
 const {contacts,averageHandleMinutes,intervalMinutes,shrinkage,targetOccupancy,availableAgents,costPerAgent}=input;
 if(![contacts,averageHandleMinutes,intervalMinutes,availableAgents,costPerAgent].every(n=>Number.isFinite(n)&&n>=0)
    || !Number.isInteger(contacts)||!Number.isInteger(availableAgents)||intervalMinutes<=0||averageHandleMinutes<=0
    || shrinkage<0||shrinkage>=1||targetOccupancy<=0||targetOccupancy>0.9)
  throw Error("INVALID_CAPACITY_INPUT");
 const demand=contacts*averageHandleMinutes;
 const capacityPerAgent=intervalMinutes*(1-shrinkage)*targetOccupancy;
 const requiredAgents=Math.ceil(demand/capacityPerAgent);
 const gap=Math.max(0,requiredAgents-availableAgents);
 return {demandMinutes:demand,requiredAgents,gap,
   estimatedIncrementalCost:gap*costPerAgent,
   potentialCapacityMinutes:availableAgents*capacityPerAgent,
   model:"deterministic_synthetic_not_sla_forecast" as const};
}
