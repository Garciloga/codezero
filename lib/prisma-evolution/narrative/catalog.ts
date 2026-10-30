/**
 * Editorial catalog: 12 monthly milestones with optional weekly experiences.
 * All 12 months have a playable season (seasons 01–12). Each month declares
 * competencies, decisions, consequences and which hooks it consumes; `planned`
 * remains available for future months beyond the first year.
 *
 * Existing Detroid chapters 1–24 (lib/detroid/scenarios) are preserved as-is and
 * referenced by stage id so each month can reuse a legacy chapter as a weekly practice.
 */
import type {NarrativeRole} from './types.ts';

export type MonthStatus = 'implemented'|'planned';

export type MonthlyMilestone = Readonly<{
  month: number;
  title: string;
  status: MonthStatus;
  seasonId: string|null;
  chapterKeys: readonly string[];
  legacyStage: string;
  competencies: readonly string[];
  keyDecisions: readonly string[];
  consequences: readonly string[];
  consumesHooks: readonly string[];
  roleFocus: Readonly<Record<NarrativeRole, string>>;
  weekly: readonly string[];
}>;

const m = (x: MonthlyMilestone) => Object.freeze(x);

export const MONTHLY_CATALOG: readonly MonthlyMilestone[] = Object.freeze([
  m({month:1, title:'Lumen en tensión', status:'implemented', seasonId:'pe-s01-lumen', chapterKeys:['pe-s01-c1','pe-s01-c2','pe-s01-c3'], legacyStage:'understand',
    competencies:['diagnóstico con información incompleta','integridad comercial','priorización','retención'],
    keyDecisions:['respaldar o validar una promesa comercial','revelar o acreditar en silencio un error de facturación','cómo absorber un pico de carga'],
    consequences:['colisión de fecha en capítulo 2','pregunta de auditoría del cliente','escalamiento al director general','riesgo de renuncia en soporte'],
    consumesHooks:[], roleFocus:{employee:'cola y turnos', team_leader:'plantilla y prioridades', admin:'gasto y controles'},
    weekly:['Detroid cap. 2 · Preguntar antes de actuar','Detroid cap. 3 · Contrastar información']}),
  m({month:2, title:'Precedentes', status:'implemented', seasonId:'pe-s02-precedentes', chapterKeys:['pe-s02-c1','pe-s02-c2','pe-s02-c3'], legacyStage:'diagnose',
    competencies:['coherencia de precios','análisis de causa raíz','rotación de talento'],
    keyDecisions:['extender o negar un descuento a otro cliente','reemplazar o redistribuir a una persona clave','responder a una licitación competitiva'],
    consequences:['erosión de margen','pérdida de conocimiento','recuperación o pérdida de Lumen'],
    consumesHooks:['m2-discount-precedent','m2-support-attrition','m2-account-rescue'], roleFocus:{employee:'traspaso de conocimiento', team_leader:'cobertura del equipo', admin:'política de precios'},
    weekly:['Detroid cap. 4 · Síntomas y causas','Detroid cap. 5 · Hipótesis alternativas']}),
  m({month:3, title:'Entregar lo prometido', status:'implemented', seasonId:'pe-s03-entregar', chapterKeys:['pe-s03-c1','pe-s03-c2','pe-s03-c3'], legacyStage:'prioritize',
    competencies:['gestión de alcance','planeación de capacidad','negociación'],
    keyDecisions:['recortar alcance o mover fecha de la integración','aceptar o posponer la expansión de Lumen'],
    consequences:['credibilidad ante Lumen','carga sobre operaciones','ingreso incremental'],
    consumesHooks:['m3-integration-delivery','m3-lumen-expansion','m3-orion-margin','m3-knowledge-gap'], roleFocus:{employee:'estimación honesta', team_leader:'secuenciación', admin:'inversión'},
    weekly:['Detroid cap. 7 · Impacto y urgencia','Detroid cap. 9 · Plan defendible']}),
  m({month:4, title:'Auditoría', status:'implemented', seasonId:'pe-s04-auditoria', chapterKeys:['pe-s04-c1','pe-s04-c2','pe-s04-c3'], legacyStage:'consequences',
    competencies:['ética y cumplimiento','comunicación de errores','diseño de controles'],
    keyDecisions:['colaborar plenamente con auditoría','reconocer explicaciones previas inexactas'],
    consequences:['sanciones o mejora de controles','confianza de Finanzas y del cliente'],
    consumesHooks:['m4-billing-audit','m4-cover-story','m4-audit-pressure'], roleFocus:{employee:'evidencia', team_leader:'responsabilidad del equipo', admin:'controles y reporte'},
    weekly:['Detroid cap. 16 · Identificar impactos','Detroid cap. 17 · Recuperar la situación']}),
  m({month:5, title:'Calidad bajo escala', status:'implemented', seasonId:'pe-s05-calidad', chapterKeys:['pe-s05-c1','pe-s05-c2','pe-s05-c3'], legacyStage:'execute',
    competencies:['calidad operativa','métricas de servicio'], keyDecisions:['automatizar o reforzar revisión manual'], consequences:['tasa de error','satisfacción del cliente'],
    consumesHooks:['m5-quality-debt'], roleFocus:{employee:'checklists', team_leader:'estándares', admin:'herramientas'}, weekly:['Detroid cap. 11 · Entregar con calidad']}),
  m({month:6, title:'Dependencias cruzadas', status:'implemented', seasonId:'pe-s06-dependencias', chapterKeys:['pe-s06-c1','pe-s06-c2','pe-s06-c3'], legacyStage:'coordinate',
    competencies:['coordinación interáreas','negociación de alcance'], keyDecisions:['quién absorbe un retraso de un proveedor'], consequences:['relación con socio','fechas comprometidas'],
    consumesHooks:['m6-vendor-dependency','m6-automation-vendor'], roleFocus:{employee:'seguimiento', team_leader:'acuerdos', admin:'contratos'}, weekly:['Detroid cap. 13 · Dependencias','Detroid cap. 14 · Negociar alcance']}),
  m({month:7, title:'Revisión semestral y reflexión', status:'implemented', seasonId:'pe-s07-semestre', chapterKeys:['pe-s07-c1','pe-s07-c2','pe-s07-c3'], legacyStage:'demonstrate',
    competencies:['autoevaluación','plan de desarrollo'], keyDecisions:['qué competencia priorizar el segundo semestre'], consequences:['ruta del semestre'],
    consumesHooks:[], roleFocus:{employee:'portafolio', team_leader:'conversaciones de desarrollo', admin:'calibración'}, weekly:['Detroid cap. 24 · Plan de desarrollo']}),
  m({month:8, title:'Explorar otro puesto', status:'implemented', seasonId:'pe-s08-explorar', chapterKeys:['pe-s08-c1','pe-s08-c2','pe-s08-c3'], legacyStage:'explore',
    competencies:['transferencia de criterio','empatía de rol'], keyDecisions:['jugar la temporada 1 desde otro puesto en modo exploración'], consequences:['comparación autorizada entre perspectivas'],
    consumesHooks:['m8-rotation-offer'], roleFocus:{employee:'como Team Leader', team_leader:'como administración', admin:'como primera línea'}, weekly:['Detroid cap. 19 · Intereses y evidencia','Detroid cap. 20 · Caso puente']}),
  m({month:9, title:'Crisis reputacional', status:'implemented', seasonId:'pe-s09-crisis', chapterKeys:['pe-s09-c1','pe-s09-c2','pe-s09-c3'], legacyStage:'consequences',
    competencies:['comunicación de crisis','priorización ética'], keyDecisions:['qué decir públicamente y cuándo'], consequences:['reputación de Nexo','clientes en riesgo'],
    consumesHooks:['m9-reputation-leak','m9-silent-errors','m9-partner-blame'], roleFocus:{employee:'atención en primera línea', team_leader:'contención', admin:'vocería'}, weekly:['Detroid cap. 18 · Cambiar el proceso']}),
  m({month:10, title:'Presupuesto del año siguiente', status:'implemented', seasonId:'pe-s10-presupuesto', chapterKeys:['pe-s10-c1','pe-s10-c2','pe-s10-c3'], legacyStage:'prioritize',
    competencies:['finanzas para no financieros','argumentación'], keyDecisions:['qué iniciativas financiar con recursos limitados'], consequences:['capacidad del año 2'],
    consumesHooks:['m10-expansion-budget','m10-vendor-contract','m10-crisis-cost'], roleFocus:{employee:'caso de negocio', team_leader:'plantilla', admin:'asignación'}, weekly:['Detroid cap. 8 · Capacidad y compromisos']}),
  m({month:11, title:'Liderar el cambio', status:'implemented', seasonId:'pe-s11-cambio', chapterKeys:['pe-s11-c1','pe-s11-c2','pe-s11-c3'], legacyStage:'execute',
    competencies:['gestión del cambio','influencia'], keyDecisions:['cómo introducir un nuevo proceso con resistencia'], consequences:['adopción','clima del equipo'],
    consumesHooks:['m11-control-fatigue','m11-post-crisis-change'], roleFocus:{employee:'agente de cambio', team_leader:'patrocinio', admin:'gobierno'}, weekly:['Detroid cap. 12 · Verificar resultados']}),
  m({month:12, title:'Trayectoria integrada', status:'implemented', seasonId:'pe-s12-trayectoria', chapterKeys:['pe-s12-c1','pe-s12-c2','pe-s12-c3'], legacyStage:'demonstrate',
    competencies:['integración','demostración de evolución'], keyDecisions:['caso nuevo que reúne a los personajes según el historial'], consequences:['cierre del año y comparación con el mes 1'],
    consumesHooks:['m12-stretch-goal','m12-role-insight','m12-unfunded-commitment','m12-change-legacy'], roleFocus:{employee:'caso integrador', team_leader:'caso integrador', admin:'caso integrador'}, weekly:['Detroid cap. 22 · Proyecto integrador','Detroid cap. 23 · Caso nuevo']}),
]);

/** Fingerprints of approved/published content; bump contentVersion to change text or logic. */
export const EDITORIAL_LOCK: Readonly<Record<string, Readonly<{version: number; fingerprint: string}>>> = Object.freeze({
  'pe-s01-c1': {version:1, fingerprint:'82c4e279'},
  'pe-s01-c2': {version:1, fingerprint:'24176ceb'},
  'pe-s01-c3': {version:1, fingerprint:'1f3efa92'},
  'pe-s02-c1': {version:1, fingerprint:'342d7936'},
  'pe-s02-c2': {version:1, fingerprint:'0ec45ebb'},
  'pe-s02-c3': {version:1, fingerprint:'896a32a2'},
  'pe-s03-c1': {version:1, fingerprint:'4e18e6f1'},
  'pe-s03-c2': {version:1, fingerprint:'9616147a'},
  'pe-s03-c3': {version:1, fingerprint:'79cf5721'},
  'pe-s04-c1': {version:1, fingerprint:'6279e4ef'},
  'pe-s04-c2': {version:2, fingerprint:'df3d53c0'},
  'pe-s04-c3': {version:1, fingerprint:'609f72d0'},
  'pe-s05-c1': {version:1, fingerprint:'c6e5b106'},
  'pe-s05-c2': {version:1, fingerprint:'b7370317'},
  'pe-s05-c3': {version:1, fingerprint:'49c6ca2f'},
  'pe-s06-c1': {version:1, fingerprint:'2facba79'},
  'pe-s06-c2': {version:1, fingerprint:'6d94bb21'},
  'pe-s06-c3': {version:1, fingerprint:'6134f6b7'},
  'pe-s07-c1': {version:1, fingerprint:'c5da115c'},
  'pe-s07-c2': {version:1, fingerprint:'860e0cac'},
  'pe-s07-c3': {version:1, fingerprint:'01658a41'},
  'pe-s08-c1': {version:1, fingerprint:'3432bf9c'},
  'pe-s08-c2': {version:1, fingerprint:'96993da4'},
  'pe-s08-c3': {version:1, fingerprint:'babe80a0'},
  'pe-s09-c1': {version:1, fingerprint:'55c8ce82'},
  'pe-s09-c2': {version:1, fingerprint:'b1943e3d'},
  'pe-s09-c3': {version:1, fingerprint:'2249571f'},
  'pe-s10-c1': {version:1, fingerprint:'e36b715d'},
  'pe-s10-c2': {version:1, fingerprint:'ed496242'},
  'pe-s10-c3': {version:1, fingerprint:'3de04810'},
  'pe-s11-c1': {version:1, fingerprint:'9119d7df'},
  'pe-s11-c2': {version:1, fingerprint:'513b0620'},
  'pe-s11-c3': {version:1, fingerprint:'92d62866'},
  'pe-s12-c1': {version:1, fingerprint:'095e8540'},
  'pe-s12-c2': {version:1, fingerprint:'aae23421'},
  'pe-s12-c3': {version:1, fingerprint:'1488b120'},
});
