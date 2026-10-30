/**
 * Season 02 · "Precedentes" — month 2 of the catalog.
 * Consumes the hooks planted in season 01 (discount precedent, support attrition,
 * account rescue). Participants without those hooks live a different month built
 * from the same cast, so no route is empty filler.
 */
import type {AuthoredChapter,FutureHook} from './types.ts';

const T = (es: string, en?: string) => (en ? {'es-MX': es, en} : {'es-MX': es});

const HOOK_ORION_MARGIN: FutureHook = {id:'m3-orion-margin', month:3, summary:T('El margen de Orión no cubre su costo de servicio.','Orion margin does not cover its cost to serve.')};
const HOOK_KNOWLEDGE_GAP: FutureHook = {id:'m3-knowledge-gap', month:3, summary:T('Nadie documentó cómo se configura Lumen; un cambio puede romperlo.','Nobody documented the Lumen setup; a change may break it.')};
const HOOK_AUDIT_PRESSURE: FutureHook = {id:'m4-audit-pressure', month:4, summary:T('Tomás pidió mantener la versión del “ajuste comercial”.','Tomás asked to keep the “commercial adjustment” story.')};

export const SEASON_02_ID = 'pe-s02-precedentes';
const strained = {any:[{hook:'m2-support-attrition'},{flag:'burnout_risk'},{flag:'team_strained'}]};

export const S02_C1: AuthoredChapter = {
  key:'pe-s02-c1', seasonId:SEASON_02_ID, order:1, contentVersion:1, status:'published',
  title:T('El precio de un precedente','The price of a precedent'),
  competencies:['coherencia de precios','negociación de valor','política comercial'],
  initial:{trust:50, capacity:55, budget:90, risk:20, evidence:10, team:55, margin:50},
  initialWhen:[
    {when:{flag:'discount_precedent'}, delta:{margin:-8}},
    {when:{flag:'billing_process_fixed'}, delta:{risk:-5}},
  ],
  start:'intake',
  nodes:[
    {id:'intake', kind:'decision', unknowns:['de dónde obtuvo Orión la información'],
      title:T('Paula Ríos, de Orión Retail, quiere cerrar contrato esta semana. Raúl te reenvía su correo sin comentarios.'),
      choices:[
        {id:'read-carefully', label:T('Leer el historial y preguntar a Raúl qué se le dijo a Orión'), next:'scope-ask', nextWhen:[{when:{hook:'m2-discount-precedent'}, next:'discount-ask'}], delta:{evidence:6, capacity:-3}, domains:['commercial']},
        {id:'reply-fast', label:T('Responder hoy con la tarifa estándar para no perder impulso'), next:'scope-ask', nextWhen:[{when:{hook:'m2-discount-precedent'}, next:'discount-ask'}], delta:{trust:3, risk:5}, domains:['commercial','customer']},
      ]},
    {id:'discount-ask', kind:'event', when:{hook:'m2-discount-precedent'}, unknowns:['si Lumen autorizó compartir sus condiciones'],
      title:T('Paula sabe que Lumen obtuvo 10 % de descuento y pide lo mismo “por equidad”. Tu decisión del mes pasado ya es un precedente.'),
      choices:[
        {id:'match-discount', label:T('Igualar el descuento para cerrar'), next:'handover', delta:{margin:-10, trust:5}, domains:['commercial','finance'],
          carry:{flags:['discount_spread'], hooks:[HOOK_ORION_MARGIN], resolveHooks:['m2-discount-precedent'], lesson:T('Un descuento sin criterio se vuelve tarifa para todos.')}},
        {id:'value-trade', label:T('Ofrecer el mismo precio sólo a cambio de plazo y volumen, como en Lumen'), next:'handover', delta:{margin:-3, evidence:4}, domains:['commercial','finance'],
          carry:{flags:['pricing_by_value'], resolveHooks:['m2-discount-precedent'], relations:{paula:1}}},
        {id:'explain-exception', label:T('Explicar que fue una excepción y que no se repetirá'), next:'handover', delta:{trust:-6, margin:2}, domains:['commercial','ethics'],
          carry:{resolveHooks:['m2-discount-precedent'], relations:{paula:-1}}},
        {id:'set-policy', when:{roles:['admin']}, label:T('Publicar una política de descuentos con criterios y aplicarla a ambos clientes'), next:'handover', delta:{capacity:-6, margin:4, risk:-5}, domains:['finance','leadership','ethics'],
          carry:{flags:['pricing_policy'], resolveHooks:['m2-discount-precedent'], orgs:{nexo:{controls:1}}}},
      ]},
    {id:'scope-ask', kind:'decision', unknowns:['volumen real de Orión'],
      title:T('Paula no discute precio: quiere arrancar en 10 días con tres sucursales y la misma integración que Lumen esperaba.'),
      choices:[
        {id:'scope-clarify', label:T('Proponer una sucursal piloto con criterios de éxito'), next:'handover', delta:{risk:-5, evidence:5}, domains:['operations','customer'], carry:{relations:{paula:1}}},
        {id:'overpromise', label:T('Aceptar las tres sucursales en 10 días'), next:'handover', delta:{trust:6, capacity:-12, risk:10}, domains:['commercial'],
          carry:{flags:['orion_overcommitted'], hooks:[HOOK_ORION_MARGIN], lesson:T('Repetiste el patrón del mes 1: comprometer antes de estimar.')}},
      ]},
    {id:'handover', kind:'decision', title:T('Orión arrancará. Hay que decidir quién lo atiende en soporte.'),
      choices:[
        {id:'assign-ines', label:T('Asignarlo a Inés: es quien mejor conoce a Lumen'), next:'close', nextWhen:[{when:strained, next:'attrition'}], delta:{capacity:4, team:-5}, domains:['operations']},
        {id:'pair-new', label:T('Formar pareja: una persona nueva aprende con Inés'), next:'close', nextWhen:[{when:strained, next:'attrition'}], delta:{capacity:-4, team:3, evidence:3}, domains:['leadership','operations'], carry:{flags:['knowledge_shared']}},
      ]},
    {id:'attrition', kind:'event', when:strained,
      title:T('Inés presenta su renuncia con dos semanas de aviso. Lumen y Orión dependen de lo que ella sabe.'),
      choices:[
        {id:'document-now', label:T('Dedicar sus dos semanas a documentar y entrenar'), next:'close', delta:{capacity:-10, evidence:8}, domains:['operations','leadership'],
          carry:{flags:['knowledge_shared'], resolveHooks:['m2-support-attrition'], relations:{ines:1}}},
        {id:'counteroffer', when:{roles:['team_leader','admin']}, label:T('Hacer una contraoferta con cambio real de carga, no sólo dinero'), next:'close', delta:{budget:-10, team:8}, domains:['leadership','finance'],
          carry:{flags:['ines_retained'], resolveHooks:['m2-support-attrition'], relations:{ines:2}}},
        {id:'business-as-usual', label:T('Mantener su carga hasta el último día'), next:'close', delta:{capacity:5, team:-6}, domains:['operations'],
          carry:{resolveHooks:['m2-support-attrition'], hooks:[HOOK_KNOWLEDGE_GAP], relations:{ines:-1}, lesson:T('La salida de una persona clave es un riesgo operativo, no sólo de personal.')}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿qué decisión de hace un mes condicionó esta negociación?')},
  ],
  outcomes:[{metric:'margin', below:40, carry:{flags:['margin_eroded']}}],
};

export const S02_C2: AuthoredChapter = {
  key:'pe-s02-c2', seasonId:SEASON_02_ID, order:2, contentVersion:1, status:'published',
  title:T('Licitación','Tender'),
  competencies:['propuesta de valor basada en evidencia','análisis competitivo','gestión de riesgo de cuenta'],
  initial:{trust:50, capacity:55, budget:90, risk:20, evidence:10, team:55, margin:50},
  initialWhen:[
    {when:{flag:'season1_renewal_secured'}, delta:{trust:6}},
    {when:{flag:'margin_eroded'}, delta:{margin:-10}},
    {when:{flag:'orion_overcommitted'}, delta:{capacity:-10}},
  ],
  start:'pulse',
  nodes:[
    {id:'pulse', kind:'decision', title:T('Revisión de cuentas del mes. Marina no ha respondido tus dos últimos correos.'),
      choices:[
        {id:'call-marina', label:T('Llamar a Marina directamente'), next:'health-check', nextWhen:[{when:{hook:'m2-account-rescue'}, next:'tender'}], delta:{capacity:-2, evidence:4}, domains:['customer']},
        {id:'wait-signal', label:T('Esperar la reunión mensual'), next:'health-check', nextWhen:[{when:{hook:'m2-account-rescue'}, next:'tender'}], delta:{risk:4}, domains:['customer']},
      ]},
    {id:'tender', kind:'event', when:{hook:'m2-account-rescue'}, unknowns:['qué ofreció Vela Systems','quién decide en Lumen'],
      title:T('Lumen abrió una licitación. Vela Systems ofrece 15 % menos. Héctor decidirá en dos semanas.'),
      choices:[
        {id:'compete-on-price', minimumMetrics:{margin:45}, label:T('Igualar el precio de Vela'), next:'decision-day', delta:{margin:-15, trust:3}, domains:['commercial','finance']},
        {id:'compete-on-evidence', label:T('Presentar datos de servicio, incidentes resueltos y costo de cambio'), next:'decision-day', delta:{evidence:10, capacity:-6}, domains:['commercial','customer']},
        {id:'transparency-record', when:{flag:'billing_error_disclosed'}, label:T('Recordar cómo se gestionó el error de facturación como prueba de confianza'), next:'decision-day', delta:{trust:8}, domains:['ethics','customer']},
        {id:'let-go', label:T('No competir y liberar capacidad para Orión'), next:'close', delta:{capacity:12, budget:-15}, domains:['commercial','operations'],
          carry:{flags:['lumen_lost'], resolveHooks:['m2-account-rescue'], lesson:T('Retirarse puede ser válido si se decide con datos, no por cansancio.')}},
      ]},
    {id:'decision-day', kind:'event', title:T('Héctor pide una última conversación antes de decidir.'),
      choices:[
        {id:'commit-improvement', label:T('Comprometer un plan de mejora con penalización si no se cumple'), next:'close', delta:{risk:6, trust:6}, domains:['commercial','customer'],
          carry:{flags:['lumen_retained'], resolveHooks:['m2-account-rescue'], relations:{hector:1}}},
        {id:'ask-feedback', label:T('Preguntar qué haría falta para quedarse y no proponer nada aún'), next:'close', delta:{evidence:6}, domains:['customer'],
          carry:{flags:['lumen_retained'], resolveHooks:['m2-account-rescue'], relations:{hector:1, marina:1}}},
      ]},
    {id:'health-check', kind:'decision', title:T('Lumen está estable. Marina menciona que Vela Systems los contactó “por curiosidad”.'),
      choices:[
        {id:'joint-roadmap', label:T('Proponer una hoja de ruta conjunta para el semestre'), next:'orion-load', delta:{capacity:-4, trust:5}, domains:['customer','commercial'], carry:{relations:{marina:1}}},
        {id:'ignore-competitor', label:T('Tomarlo como comentario sin importancia'), next:'orion-load', delta:{risk:6}, domains:['commercial']},
      ]},
    {id:'orion-load', kind:'decision', title:T('Orión pide soporte en sábado para su temporada alta.'),
      choices:[
        {id:'charge-extra', label:T('Ofrecerlo como servicio adicional con tarifa'), next:'close', delta:{margin:5, trust:-2}, domains:['finance','commercial']},
        {id:'include-free', label:T('Incluirlo sin costo esta vez'), next:'close', delta:{team:-6, trust:4}, domains:['customer'], carry:{flags:['scope_creep']}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿qué evidencia tenías realmente para defender la cuenta?')},
  ],
};

export const S02_C3: AuthoredChapter = {
  key:'pe-s02-c3', seasonId:SEASON_02_ID, order:3, contentVersion:1, status:'published',
  title:T('Causa raíz','Root cause'),
  competencies:['análisis de causa raíz','integridad bajo presión jerárquica','aprendizaje organizacional'],
  initial:{trust:50, capacity:55, budget:90, risk:20, evidence:15, team:55, margin:50},
  initialWhen:[
    {when:{flag:'lumen_lost'}, delta:{budget:-15}},
    {when:{flag:'knowledge_shared'}, delta:{capacity:5}},
    {when:{flag:'pricing_policy'}, delta:{margin:5}},
  ],
  start:'rca',
  nodes:[
    {id:'rca', kind:'decision', unknowns:['si el patrón es de personas o de proceso'],
      title:T('Dirección pide explicar por qué dos meses seguidos se comprometió más de lo que se podía entregar.'),
      choices:[
        {id:'five-whys', label:T('Analizar causas con el equipo comercial y de soporte juntos'), next:'findings', nextWhen:[{when:{flag:'cover_story'}, next:'tomas-pressure'}], delta:{evidence:10, capacity:-5}, domains:['operations','leadership']},
        {id:'blame-sales', label:T('Atribuirlo a Comercial'), next:'findings', nextWhen:[{when:{flag:'cover_story'}, next:'tomas-pressure'}], delta:{trust:-4}, domains:['leadership'],
          carry:{relations:{raul:-2}, lesson:T('Culpar a un área cierra la conversación antes de encontrar la causa.')}},
      ]},
    {id:'tomas-pressure', kind:'event', when:{flag:'cover_story'},
      title:T('Tomás te pide en privado que el análisis no mencione el crédito de Lumen: “la auditoría viene en dos meses”.'),
      choices:[
        {id:'include-it', label:T('Incluirlo: es parte del patrón'), next:'findings', delta:{risk:-10, trust:-3}, domains:['ethics','finance'],
          carry:{clearFlags:['cover_story'], flags:['billing_error_disclosed'], relations:{tomas:-2}, lesson:T('Decir que no a un superior con argumentos es parte del criterio profesional.')}},
        {id:'omit-it', label:T('Omitirlo por ahora'), next:'findings', delta:{risk:10}, domains:['ethics'],
          carry:{relations:{tomas:1}, hooks:[HOOK_AUDIT_PRESSURE]}},
        {id:'escalate-ethics', when:{roles:['team_leader','admin']}, label:T('Escalarlo al comité de ética con la documentación'), next:'findings', delta:{risk:-12, capacity:-5}, domains:['ethics','leadership'],
          carry:{clearFlags:['cover_story'], flags:['billing_error_disclosed','ethics_escalated'], orgs:{nexo:{controls:1}}}},
      ]},
    {id:'findings', kind:'decision', title:T('El análisis muestra que no existe un paso de estimación entre Comercial y Soporte.'),
      choices:[
        {id:'estimation-gate', label:T('Proponer que ninguna fecha se comprometa sin estimación de soporte'), next:'close', delta:{risk:-6, capacity:-3}, domains:['operations','commercial'], carry:{flags:['estimation_gate'], orgs:{nexo:{process:1}}}},
        {id:'training-only', label:T('Proponer una capacitación de ventas'), next:'close', delta:{budget:-5}, domains:['commercial']},
        {id:'own-pilot', when:{roles:['employee']}, label:T('Ofrecerte a pilotear la estimación en tus próximas dos cuentas'), next:'close', delta:{evidence:6, capacity:-4}, domains:['leadership','operations'], carry:{flags:['estimation_pilot']}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre del mes 2: ¿qué patrón tuyo se repitió del mes 1 y cuál cambiaste?')},
  ],
};

export const SEASON_02: readonly AuthoredChapter[] = Object.freeze([S02_C1, S02_C2, S02_C3]);
