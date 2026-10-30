/**
 * Season 09 · "Crisis reputacional" — month 9 of the catalog.
 * Settles m9-reputation-leak, m9-silent-errors and m9-partner-blame. The crisis
 * a participant faces is the one their history made likely; a clean history
 * faces a crisis that is not their fault and must still be handled well.
 */
import type {AuthoredChapter,FutureHook} from './types.ts';

const T = (es: string, en?: string) => (en ? {'es-MX': es, en} : {'es-MX': es});

const HOOK_RECOVERY_COST: FutureHook = {id:'m10-crisis-cost', month:10, summary:T('Las compensaciones de la crisis entran al presupuesto del año siguiente.','Crisis compensation enters next year budget.')};
const HOOK_CHANGE_RESISTANCE: FutureHook = {id:'m11-post-crisis-change', month:11, summary:T('Tras la crisis, Dirección exige un cambio de proceso que el equipo resiste.','After the crisis, leadership demands a process change the team resists.')};

export const SEASON_09_ID = 'pe-s09-crisis';
const CRISIS_HOOKS = ['m9-reputation-leak','m9-silent-errors','m9-partner-blame'];

export const S09_C1: AuthoredChapter = {
  key:'pe-s09-c1', seasonId:SEASON_09_ID, order:1, contentVersion:1, status:'published',
  title:T('Se hace público','It goes public'),
  competencies:['comunicación de crisis','priorización ética','velocidad con precisión'],
  initial:{trust:55, capacity:55, budget:90, risk:30, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[
    {when:{flag:'proactive_transparency'}, delta:{trust:8}},
    {when:{flag:'contingency_plan'}, delta:{risk:-6}},
    {when:{flag:'automation_supervised'}, delta:{quality:5}},
  ],
  start:'post',
  nodes:[
    {id:'post', kind:'event', unknowns:['cuánto sabe quien publicó','si hay más casos'],
      title:T('Una publicación en redes de un empleado de Lumen se vuelve viral: “Nexo nos falla y nadie responde”.'),
      choices:[
        {id:'facts-first', label:T('Reunir en dos horas qué pasó realmente antes de responder'), next:'external-cause',
          nextWhen:[{when:{hook:'m9-reputation-leak'}, next:'audit-leak'},{when:{hook:'m9-silent-errors'}, next:'error-pile'},{when:{hook:'m9-partner-blame'}, next:'vendor-strikes-back'}], delta:{evidence:8, risk:4}, domains:['customer','operations']},
        {id:'deny-fast', label:T('Responder de inmediato que es un caso aislado'), next:'external-cause',
          nextWhen:[{when:{hook:'m9-reputation-leak'}, next:'audit-leak'},{when:{hook:'m9-silent-errors'}, next:'error-pile'},{when:{hook:'m9-partner-blame'}, next:'vendor-strikes-back'}], delta:{trust:-4, risk:8}, domains:['customer'],
          carry:{lesson:T('Negar antes de saber convierte una queja en una mentira pública.')}},
      ]},
    {id:'audit-leak', kind:'event', when:{hook:'m9-reputation-leak'},
      title:T('La publicación cita el hallazgo grave de la auditoría del mes 4. Alguien filtró el informe.'),
      choices:[
        {id:'own-finding', label:T('Reconocer públicamente el hallazgo y los controles que se cambiaron'), next:'statement', delta:{trust:4, risk:-8}, domains:['ethics','customer'], carry:{resolveHooks:CRISIS_HOOKS, relations:{marina:1}}},
        {id:'hunt-leaker', label:T('Concentrarte en encontrar quién filtró'), next:'statement', delta:{team:-8, risk:6}, domains:['leadership'], carry:{resolveHooks:CRISIS_HOOKS, flags:['fear_climate'], hooks:[HOOK_CHANGE_RESISTANCE]}},
      ]},
    {id:'error-pile', kind:'event', when:{hook:'m9-silent-errors'},
      title:T('Son los errores que la herramienta o el parche dejaban pasar sin revisión: 1 200 etiquetas mal emitidas en tres meses.'),
      choices:[
        {id:'full-recount', label:T('Revisar todos los envíos afectados y contactar a cada cliente'), next:'statement', delta:{capacity:-12, trust:6, quality:8}, domains:['operations','customer'], carry:{resolveHooks:CRISIS_HOOKS}},
        {id:'fix-forward', label:T('Corregir hacia adelante y no revisar lo pasado'), next:'statement', delta:{risk:10}, domains:['operations'], carry:{resolveHooks:CRISIS_HOOKS, lesson:T('No mirar atrás deja clientes con el problema sin saberlo.')}},
      ]},
    {id:'vendor-strikes-back', kind:'event', when:{hook:'m9-partner-blame'},
      title:T('Vela Systems responde en público con registros que muestran que Nexo no activó su contingencia a tiempo.'),
      choices:[
        {id:'correct-record', label:T('Corregir tu explicación anterior y asumir la parte de Nexo'), next:'statement', delta:{trust:2, risk:-6}, domains:['ethics','commercial'], carry:{resolveHooks:CRISIS_HOOKS}},
        {id:'escalate-feud', label:T('Responder con más acusaciones'), next:'statement', delta:{trust:-8, risk:10}, domains:['commercial'], carry:{resolveHooks:CRISIS_HOOKS, flags:['vendor_feud']}},
      ]},
    {id:'external-cause', kind:'decision',
      title:T('No es un problema de Nexo: el transportista de Lumen perdió un lote. Pero la publicación nombra a Nexo.'),
      choices:[
        {id:'help-anyway', label:T('Ayudar a Lumen a resolverlo aunque no sea tu responsabilidad'), next:'statement', delta:{capacity:-6, trust:6}, domains:['customer'], carry:{relations:{marina:1}}},
        {id:'clarify-only', label:T('Aclarar públicamente que no fue Nexo'), next:'statement', delta:{trust:-2}, domains:['commercial']},
      ]},
    {id:'statement', kind:'decision', title:T('Hay que publicar una declaración. Comercial quiere algo breve; Soporte, algo detallado.'),
      choices:[
        {id:'what-we-know', label:T('Qué sabemos, qué no, qué hacemos y cuándo actualizamos'), next:'close', delta:{trust:5, risk:-4}, domains:['customer','ethics']},
        {id:'pr-statement', label:T('Un comunicado institucional sin detalles'), next:'close', delta:{risk:2}, domains:['commercial']},
        {id:'speak-yourself', when:{roles:['admin']}, label:T('Dar la cara tú como responsable, con fecha de seguimiento'), next:'close', delta:{trust:8, capacity:-4}, domains:['leadership','customer']},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿qué decisión de meses anteriores hizo esta crisis más grande o más pequeña?')},
  ],
  outcomes:[{metric:'trust', below:45, carry:{flags:['reputation_damaged']}}],
};

export const S09_C2: AuthoredChapter = {
  key:'pe-s09-c2', seasonId:SEASON_09_ID, order:2, contentVersion:1, status:'published',
  title:T('Contención','Containment'),
  competencies:['coordinación bajo presión','compensación justa','cuidado del equipo en crisis'],
  initial:{trust:55, capacity:55, budget:90, risk:25, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[
    {when:{flag:'reputation_damaged'}, delta:{trust:-8}},
    {when:{flag:'fear_climate'}, delta:{team:-8}},
    {when:{flag:'interteam_sla'}, delta:{capacity:5}},
  ],
  start:'compensation',
  startByRole:{employee:'frontline'},
  nodes:[
    {id:'frontline', kind:'decision', when:{roles:['employee']},
      title:T('Recibes 80 llamadas de clientes molestos. Tu guion dice “no podemos comentar”.'),
      choices:[
        {id:'humane-script', label:T('Seguir el guion pero ofrecer un seguimiento con fecha a cada persona'), next:'team-care', delta:{trust:4, capacity:-4}, domains:['customer']},
        {id:'go-off-script', label:T('Explicar lo que sabes aunque no esté aprobado'), next:'team-care', delta:{trust:3, risk:6}, domains:['customer','ethics']},
      ]},
    {id:'compensation', kind:'decision', when:{roles:['team_leader','admin']},
      title:T('Lumen pide compensación. Otros clientes afectados no han pedido nada.'),
      choices:[
        {id:'same-for-all', label:T('Compensar a todos los afectados con el mismo criterio'), next:'team-care', delta:{budget:-15, trust:6}, domains:['finance','ethics'], carry:{hooks:[HOOK_RECOVERY_COST]}},
        {id:'only-who-asks', label:T('Compensar sólo a quien lo pida'), next:'team-care', delta:{budget:-6}, domains:['finance'], carry:{lesson:T('Compensar sólo al que reclama premia el ruido, no el daño.')}},
      ]},
    {id:'team-care', kind:'decision', title:T('Tras dos semanas de crisis, el equipo está agotado.'),
      choices:[
        {id:'recovery-days', label:T('Rotar días de recuperación aunque baje la capacidad'), next:'close', delta:{team:8, capacity:-6}, domains:['leadership']},
        {id:'push-through', label:T('Seguir hasta cerrar la crisis'), next:'close', delta:{team:-8}, domains:['operations']},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿la contención fue justa con clientes y con el equipo?')},
  ],
};

export const S09_C3: AuthoredChapter = {
  key:'pe-s09-c3', seasonId:SEASON_09_ID, order:3, contentVersion:1, status:'published',
  title:T('Cambiar el proceso','Changing the process'),
  competencies:['aprendizaje post-crisis','cambio sostenible'],
  initial:{trust:55, capacity:55, budget:90, risk:20, evidence:15, team:55, margin:50, quality:60},
  start:'postmortem',
  nodes:[
    {id:'postmortem', kind:'decision', title:T('Análisis posterior a la crisis: hay que decidir qué cambia de forma permanente.'),
      choices:[
        {id:'early-warning', label:T('Un aviso temprano: cualquier persona puede escalar un riesgo reputacional en una hora'), next:'close', delta:{risk:-6}, domains:['operations','leadership'], carry:{flags:['early_warning'], orgs:{nexo:{process:1}}}},
        {id:'comms-protocol', label:T('Un protocolo de comunicación con portavoces y tiempos'), next:'close', delta:{risk:-4}, domains:['customer'], carry:{flags:['comms_protocol']}},
        {id:'big-reform', when:{roles:['admin']}, label:T('Reforma amplia de procesos con plazo de un trimestre'), next:'close', delta:{risk:-8, team:-4}, domains:['leadership'], carry:{hooks:[HOOK_CHANGE_RESISTANCE]}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre del mes 9: ¿qué aviso temprano habría evitado esta crisis en el mes 4?')},
  ],
};

export const SEASON_09: readonly AuthoredChapter[] = Object.freeze([S09_C1, S09_C2, S09_C3]);
