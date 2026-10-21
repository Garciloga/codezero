import type {CareerPositionKey} from './career-guidance';
import {ROLE_SKILLS,prioritySkillKeys} from './role-skills';

/** Lote 6 · desarrollo empresarial de personas. Onboarding, playbooks, kit del manager, carrera y empleabilidad sobre el avance real (Lotes 4 y 5). */
export type MilestoneKind='manual'|'skills'|'plan';
export type Milestone={key:string;phase:30|60|90;title:string;detail:string;kind:MilestoneKind;minSkills?:number};
export const ONBOARDING_MILESTONES:Milestone[]=[
 {key:'d30-tools-ready',phase:30,kind:'manual',title:'Accesos y herramientas listos',detail:'La persona entra a las herramientas del puesto con su propia cuenta y permisos mínimos.'},
 {key:'d30-first-one-on-one',phase:30,kind:'manual',title:'Primera 1:1 con objetivos acordados',detail:'Hay tres objetivos escritos para los primeros 90 días, con criterio de cumplimiento.'},
 {key:'d30-two-priority-skills',phase:30,kind:'skills',minSkills:2,title:'Dos habilidades prioritarias dominadas',detail:'Se comprueba con la práctica de Formación por puesto hecha desde esta compañía.'},
 {key:'d60-priority-skills',phase:60,kind:'skills',title:'Todas las habilidades prioritarias dominadas',detail:'Cada habilidad prioritaria del puesto tiene al menos un intento con todas las respuestas correctas.'},
 {key:'d60-playbook-applied',phase:60,kind:'manual',title:'Playbook del puesto aplicado en un caso real',detail:'Quien gestiona revisó un caso en el que la persona siguió el playbook y comprobó el resultado.'},
 {key:'d60-feedback',phase:60,kind:'manual',title:'Retroalimentación de los 60 días',detail:'Conversación con situación, comportamiento, impacto y siguiente paso, registrada por escrito.'},
 {key:'d90-reviewed-deliverable',phase:90,kind:'manual',title:'Entrega revisada con 3/4 o más',detail:'Una entrega de Formación por rol aprobada en revisión humana, sin errores críticos.'},
 {key:'d90-development-plan',phase:90,kind:'plan',title:'Plan de desarrollo acordado',detail:'Existe un plan de desarrollo en la compañía con objetivos y fecha.'},
 {key:'d90-autonomy-review',phase:90,kind:'manual',title:'Revisión de los 90 días',detail:'Se acordó qué hace la persona sin apoyo, qué sigue con apoyo y cuál es el siguiente paso de carrera.'},
];
export const MANUAL_MILESTONE_KEYS=ONBOARDING_MILESTONES.filter(m=>m.kind==='manual').map(m=>m.key);
export type OnboardingState={confirmed:string[];mastered_skills:string[];has_plan:boolean};
/** Automatic milestones read evidence; manual ones need a confirmation from someone who manages the person. */
export function evaluateOnboarding(state:OnboardingState,position:string|null){
 const priority=prioritySkillKeys(position),mastered=new Set(state.mastered_skills),masteredPriority=priority.filter(k=>mastered.has(k)).length;
 const items=ONBOARDING_MILESTONES.map(m=>{
  const done=m.kind==='manual'?state.confirmed.includes(m.key):m.kind==='plan'?state.has_plan
   :priority.length>0&&masteredPriority>=(m.minSkills?Math.min(m.minSkills,priority.length):priority.length);
  return {...m,done};
 });
 const phases=([30,60,90] as const).map(phase=>{const list=items.filter(i=>i.phase===phase);return {phase,done:list.filter(i=>i.done).length,total:list.length};});
 return {items,phases,done:items.filter(i=>i.done).length,total:items.length,masteredPriority,priority:priority.length};
}

export type Family='support'|'success'|'sales'|'operations'|'leadership'|'engineering';
export const POSITION_FAMILY:Record<CareerPositionKey,Family>={tech_support_l1:'support',tech_support_l2:'support',tech_support_l3:'support',customer_support:'support',
 onboarding:'success',customer_success:'success',account_manager:'success',key_account_manager:'success',sdr_bdr:'sales',account_executive:'sales',pre_sales:'sales',
 project_manager:'operations',administrative_assistant:'operations',executive_assistant:'operations',manager_team_lead:'leadership',developer:'engineering'};
export type Playbook={family:Family;title:string;purpose:string;steps:string[];done:string;skills:string[]};
export const PLAYBOOKS:Playbook[]=[
 {family:'support',title:'Playbook · Resolver un caso de soporte',purpose:'Llevar un caso desde el primer contacto hasta un cierre verificado por el cliente.',
  steps:['Confirma el problema, el impacto y los pasos para reproducirlo.','Clasifica la prioridad por impacto y SLA, no por orden de llegada.','Da una solución o una alternativa temporal y una hora para la siguiente actualización.','Escala con un ejemplo mínimo, resultado esperado y resultado observado.'],
  done:'El cliente confirma la solución y el caso queda documentado para el siguiente agente.',skills:['skill-customer-communication','skill-incident-management','skill-professional-writing']},
 {family:'success',title:'Playbook · Ciclo de valor de una cuenta',purpose:'Pasar del objetivo del cliente a un resultado medido y a una renovación con evidencia.',
  steps:['Haz discovery: situación, impacto, criterio de éxito y decisor.','Acuerda una métrica de valor con línea base y fecha.','Revisa señales de riesgo cada mes y actúa sobre la causa.','Presenta resultados en la QBR y acuerda prioridades del siguiente trimestre.'],
  done:'La cuenta tiene una métrica de valor medida y un plan de renovación con responsable.',skills:['skill-discovery','skill-qbr','skill-retention','skill-expansion']},
 {family:'sales',title:'Playbook · Oportunidad de venta con evidencia',purpose:'Avanzar una oportunidad solo con pasos confirmados por el cliente.',
  steps:['Califica: problema, impacto, decisor, presupuesto y plazo.','Registra el siguiente paso acordado con fecha en el CRM.','Clasifica el pronóstico según la evidencia, no según la etapa.','Cierra con una propuesta que el cliente pueda comparar y aprobar.'],
  done:'Cada oportunidad en «comprometido» tiene un paso formal del cliente registrado.',skills:['skill-discovery','skill-forecast-categories','skill-professional-writing']},
 {family:'operations',title:'Playbook · Coordinar una entrega',purpose:'Convertir una solicitud en una entrega a tiempo con riesgos visibles.',
  steps:['Define alcance, responsable, fecha y criterio de aceptación.','Registra riesgos con probabilidad, impacto y control.','Envía una actualización semanal: estado, cambios, riesgos y decisiones pendientes.','Cierra con una revisión breve de qué repetir y qué cambiar.'],
  done:'La entrega se aceptó con su criterio y los riesgos abiertos tienen dueño.',skills:['skill-professional-writing','skill-grc-basics','skill-working-languages']},
 {family:'leadership',title:'Playbook · Semana de un manager',purpose:'Sostener prioridades, desarrollo y calidad del equipo con rituales cortos.',
  steps:['Revisa capacidad frente a compromisos antes de aceptar trabajo nuevo.','Ten una 1:1 por persona con la agenda del kit del manager.','Da retroalimentación con situación, comportamiento, impacto y siguiente paso.','Revisa el avance de onboarding y confirma solo hitos con evidencia.'],
  done:'Cada persona tiene objetivos vigentes y su siguiente paso de desarrollo acordado.',skills:['skill-customer-communication','skill-incident-management','skill-qbr']},
 {family:'engineering',title:'Playbook · Cambio seguro en producción',purpose:'Entregar un cambio pequeño, probado y reversible.',
  steps:['Escribe criterios de aceptación y casos límite antes de programar.','Prepara un cambio mínimo con pruebas y una forma de revertirlo.','Comunica el despliegue y vigila errores durante la primera hora.','Si algo falla, revierte primero y documenta después.'],
  done:'El cambio está en producción, con pruebas, sin errores nuevos y con reversión documentada.',skills:['skill-incident-management','skill-applied-ai','skill-professional-writing']},
];
export const playbookFor=(position:string|null)=>position&&Object.hasOwn(POSITION_FAMILY,position)?PLAYBOOKS.find(p=>p.family===POSITION_FAMILY[position as CareerPositionKey])??null:null;

export const MANAGER_KIT={
 oneOnOne:{title:'Agenda de 1:1 (30 minutos)',items:['Cómo va la persona y qué la bloquea.','Avance de los objetivos acordados, con evidencia.','Una habilidad prioritaria para practicar esta semana.','Retroalimentación en ambos sentidos.','Acuerdos con responsable y fecha.']},
 feedback:{title:'Retroalimentación útil',items:['Situación: cuándo y dónde pasó.','Comportamiento: qué hizo la persona, sin juicios.','Impacto: qué efecto tuvo en el cliente o el equipo.','Siguiente paso: qué hará distinto y cómo lo revisarán.']},
 plan:{title:'Plan de desarrollo',items:['Máximo tres objetivos, cada uno ligado a una competencia.','Cada objetivo tiene evidencia esperada y fecha.','El plan es un acuerdo de aprendizaje: no evalúa desempeño ni define compensación.']},
 reviews:{title:'Revisiones 30-60-90',items:['30 días: ¿tiene accesos, objetivos y entiende su puesto?','60 días: ¿aplica el playbook y domina sus habilidades prioritarias?','90 días: ¿qué hace sin apoyo y cuál es su siguiente paso?']},
} as const;

/** 6.4 · adjacent next positions; gaps are the next position's priority skills not yet mastered. */
export const CAREER_NEXT:Record<CareerPositionKey,CareerPositionKey[]>={tech_support_l1:['tech_support_l2','customer_support'],tech_support_l2:['tech_support_l3','onboarding'],tech_support_l3:['developer','manager_team_lead'],
 customer_support:['customer_success','tech_support_l2'],onboarding:['customer_success','project_manager'],customer_success:['account_manager','manager_team_lead'],account_manager:['key_account_manager','account_executive'],
 key_account_manager:['manager_team_lead'],sdr_bdr:['account_executive','pre_sales'],account_executive:['key_account_manager','manager_team_lead'],pre_sales:['account_executive','project_manager'],
 project_manager:['manager_team_lead'],administrative_assistant:['executive_assistant','project_manager'],executive_assistant:['project_manager','manager_team_lead'],manager_team_lead:[],developer:['tech_support_l3','manager_team_lead']};
export function careerOptions(position:string|null,mastered:readonly string[]){
 if(!position||!Object.hasOwn(CAREER_NEXT,position))return [];
 const have=new Set(mastered);
 return CAREER_NEXT[position as CareerPositionKey].map(next=>{const keys=prioritySkillKeys(next);return {position:next,priority:keys.length,ready:keys.filter(k=>have.has(k)).length,gaps:keys.filter(k=>!have.has(k))};});
}
/** 6.5 · employability evidence: only what the platform can verify, worded as practice. */
export function employabilityEvidence(mastered:readonly string[],labsMastered:number,milestonesDone:number){
 const skills=ROLE_SKILLS.filter(s=>mastered.includes(s.lab.key)).map(s=>s.lab.tool);
 return {skills,labsMastered,milestonesDone,hasEvidence:skills.length+labsMastered+milestonesDone>0};
}
export const PEOPLE_COPY={
 title:'Desarrollo profesional',
 onboarding:'Onboarding 30-60-90',
 onboardingSummary:'{0} de {1} hitos cumplidos',
 phase:'Primeros {0} días',
 automatic:'Se comprueba con tu práctica',
 manual:'Lo confirma quien te gestiona',
 planAuto:'Se comprueba con tu plan de desarrollo',
 done:'Cumplido',
 pending:'Pendiente',
 noCompany:'El onboarding se mide dentro de una compañía. Elige una para ver tus hitos.',
 playbook:'Playbook de tu puesto',
 doneWhen:'Terminado cuando',
 skillsUsed:'Habilidades que aplica',
 career:'Siguientes pasos de carrera',
 careerNone:'Tu puesto no tiene un siguiente paso definido en la plataforma. Acuérdalo en tu revisión de los 90 días.',
 ready:'{0} de {1} habilidades prioritarias de ese puesto dominadas',
 gaps:'Para avanzar, practica',
 noGaps:'Ya dominas las habilidades prioritarias de ese puesto; acuerda una entrega revisada para demostrarlo.',
 employability:'Evidencia para tu empleabilidad',
 employabilityNote:'Solo incluye lo que la plataforma puede comprobar. Preséntalo como práctica calificada, no como certificación ni experiencia laboral.',
 skillsMastered:'Habilidades dominadas',
 labsMastered:'Laboratorios de herramientas dominados: {0}',
 milestonesDone:'Hitos de onboarding cumplidos: {0}',
 noEvidence:'Todavía no hay evidencia. Empieza por tus habilidades prioritarias.',
 choosePosition:'Elige tu puesto en Formación por rol para ver tu playbook y tu carrera.',
 openSkills:'Abrir formación por puesto',
 openKit:'Abrir kit de empleabilidad',
 managerKit:'Kit del manager',
 confirm:'Confirmar hito',
 revoke:'Retirar confirmación',
 note:'Nota (opcional)',
 noManage:'Solo lectura: no gestionas a esta persona.',
 saved:'Cambio guardado.',
 failed:'No se pudo guardar. Revisa tus permisos.',
} as const;
