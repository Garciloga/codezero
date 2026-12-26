/**
 * Season 04 · "Auditoría" — month 4 of the catalog.
 * Settles m4-billing-audit, m4-cover-story and m4-audit-pressure. A participant
 * who never hid anything still faces an audit, but of a different problem.
 */
import type {AuthoredChapter,FutureHook} from './types.ts';

const T = (es: string, en?: string) => (en ? {'es-MX': es, en} : {'es-MX': es});

const HOOK_REPUTATION: FutureHook = {id:'m9-reputation-leak', month:9, summary:T('Un hallazgo grave de auditoría llega a oídos de un cliente.','A severe audit finding reaches a client.')};
const HOOK_BUREAUCRACY: FutureHook = {id:'m11-control-fatigue', month:11, summary:T('El equipo esquiva un control que se volvió demasiado pesado.','The team bypasses a control that became too heavy.')};

export const SEASON_04_ID = 'pe-s04-auditoria';
const AUDIT_HOOKS = ['m4-billing-audit','m4-cover-story','m4-audit-pressure'];
const coverHook = {any:[{hook:'m4-cover-story'},{hook:'m4-audit-pressure'}]};

export const S04_C1: AuthoredChapter = {
  key:'pe-s04-c1', seasonId:SEASON_04_ID, order:1, contentVersion:1, status:'published',
  title:T('Llega la auditoría','The audit arrives'),
  competencies:['integridad bajo escrutinio','trazabilidad de decisiones','comunicación con auditoría'],
  initial:{trust:50, capacity:55, budget:90, risk:25, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[
    {when:{flag:'billing_process_fixed'}, delta:{risk:-8}},
    {when:{flag:'ethics_escalated'}, delta:{risk:-6, trust:4}},
    {when:{flag:'pricing_policy'}, delta:{risk:-4}},
  ],
  start:'notice',
  nodes:[
    {id:'notice', kind:'decision', unknowns:['alcance exacto de la muestra'],
      title:T('Auditoría interna anuncia una revisión de créditos, descuentos y excepciones del semestre. Pide tus registros en 48 horas.'),
      choices:[
        {id:'gather-all', label:T('Reunir todo, incluidos los casos incómodos'), next:'clean-sample', nextWhen:[{when:coverHook, next:'inconsistency'},{when:{hook:'m4-billing-audit'}, next:'credit-review'}], delta:{evidence:8, capacity:-6}, domains:['ethics','finance']},
        {id:'gather-requested', label:T('Entregar exactamente lo que se pidió, nada más'), next:'clean-sample', nextWhen:[{when:coverHook, next:'inconsistency'},{when:{hook:'m4-billing-audit'}, next:'credit-review'}], delta:{capacity:-2}, domains:['finance']},
      ]},
    {id:'credit-review', kind:'event', when:{hook:'m4-billing-audit'},
      title:T('La auditora pregunta por el crédito a Lumen de hace tres meses: no tiene aprobación ni nota al cliente.'),
      choices:[
        {id:'show-disclosure', when:{flag:'billing_error_disclosed'}, label:T('Mostrar cómo y cuándo se informó después a Lumen'), next:'close', delta:{risk:-10, trust:4}, domains:['ethics','customer'],
          carry:{resolveHooks:AUDIT_HOOKS, flags:['audit_finding_minor'], lesson:T('Haber corregido, aunque tarde, convirtió un hallazgo grave en uno menor.')}},
        {id:'full-context', label:T('Explicar el error, la decisión de no informar y qué harías distinto'), next:'close', delta:{risk:-4, trust:-2}, domains:['ethics'],
          carry:{resolveHooks:AUDIT_HOOKS, flags:['audit_finding_moderate']}},
        {id:'minimal-answer', label:T('Decir que fue una corrección contable rutinaria'), next:'close', delta:{risk:8}, domains:['finance'],
          carry:{resolveHooks:AUDIT_HOOKS, flags:['audit_finding_severe'], hooks:[HOOK_REPUTATION]}},
      ]},
    {id:'inconsistency', kind:'event', when:coverHook,
      title:T('La nota “ajuste comercial” no coincide con el registro de tarifas. La auditora pregunta quién la redactó.'),
      choices:[
        {id:'correct-record', label:T('Reconocer que la nota era inexacta y aportar el registro correcto'), next:'close', delta:{risk:-6, trust:-4}, domains:['ethics'],
          carry:{resolveHooks:AUDIT_HOOKS, clearFlags:['cover_story'], flags:['audit_finding_moderate','billing_error_disclosed'], relations:{tomas:-1}, lesson:T('Corregir ante auditoría cuesta; sostener una versión falsa cuesta más.')}},
        {id:'stick-to-story', label:T('Mantener la versión del ajuste comercial'), next:'close', delta:{risk:15}, domains:['ethics'],
          carry:{resolveHooks:AUDIT_HOOKS, flags:['audit_finding_severe'], hooks:[HOOK_REPUTATION], relations:{tomas:1}}},
        {id:'self-report', when:{roles:['admin']}, label:T('Autodenunciar el caso ante el comité y ordenar revisar cuentas similares'), next:'close', delta:{risk:-12, capacity:-8}, domains:['ethics','leadership'],
          carry:{resolveHooks:AUDIT_HOOKS, clearFlags:['cover_story'], flags:['audit_finding_moderate','billing_error_disclosed','self_reported'], orgs:{nexo:{controls:1}}}},
        {id:'protect-team-truth', when:{roles:['team_leader']}, label:T('Asumir la responsabilidad como líder y aportar el registro correcto'), next:'close', delta:{risk:-8, team:4}, domains:['ethics','leadership'],
          carry:{resolveHooks:AUDIT_HOOKS, clearFlags:['cover_story'], flags:['audit_finding_moderate','billing_error_disclosed'], relations:{ines:1}}},
      ]},
    {id:'clean-sample', kind:'decision',
      title:T('La muestra no encuentra créditos irregulares, pero sí descuentos aplicados sin aprobación documentada.'),
      choices:[
        {id:'document-retro', label:T('Documentar a posteriori quién aprobó cada descuento y por qué'), next:'close', delta:{evidence:6, capacity:-4}, domains:['finance','ethics'], carry:{flags:['audit_finding_minor']}},
        {id:'policy-gap', label:T('Señalar que no existe política y proponer una'), next:'close', delta:{risk:-4}, domains:['finance','leadership'], carry:{flags:['audit_finding_minor','pricing_policy_proposed']}},
        {id:'shrug', label:T('Argumentar que todos lo hacen así'), next:'close', delta:{risk:6}, domains:['finance'], carry:{flags:['audit_finding_moderate']}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿qué decisión de los meses anteriores revisó la auditoría y cómo la explicaste?')},
  ],
};

export const S04_C2: AuthoredChapter = {
  key:'pe-s04-c2', seasonId:SEASON_04_ID, order:2, contentVersion:2, status:'published',
  title:T('Hallazgos','Findings'),
  competencies:['responsabilidad proporcional','diseño de controles','justicia organizacional'],
  initial:{trust:50, capacity:55, budget:90, risk:25, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[
    {when:{flag:'audit_finding_severe'}, delta:{risk:15, trust:-8}},
    {when:{flag:'audit_finding_minor'}, delta:{risk:-5}},
    {when:{flag:'blame_culture'}, delta:{team:-6}},
  ],
  start:'findings-meeting',
  nodes:[
    {id:'findings-meeting', kind:'decision',
      title:T('Se presentan los hallazgos. Dirección quiere saber si es un error de personas o de sistema.'),
      choices:[
        {id:'system-lens', label:T('Separar qué falló en el proceso y qué decisiones individuales lo agravaron'), next:'controls-design', nextWhen:[{when:{flag:'audit_finding_severe'}, next:'consequence'}], delta:{evidence:8}, domains:['leadership','ethics']},
        {id:'person-lens', label:T('Identificar a quién corresponde la responsabilidad'), next:'controls-design', nextWhen:[{when:{flag:'audit_finding_severe'}, next:'consequence'}], delta:{team:-4}, domains:['leadership']},
      ]},
    {id:'consequence', kind:'event', when:{flag:'audit_finding_severe'},
      title:T('El hallazgo es grave. Tomás será evaluado y tu nombre aparece en la cadena de decisiones.'),
      choices:[
        {id:'testify-honestly', label:T('Declarar con precisión tu parte y la de Tomás'), next:'controls-design', delta:{risk:-8, trust:3}, domains:['ethics'],
          carry:{clearFlags:['audit_finding_severe','cover_story'], flags:['audit_finding_moderate','billing_error_disclosed'], relations:{tomas:-1}, lesson:T('Asumir tu parte reduce el daño aunque no lo borre.')}},
        {id:'deflect', label:T('Señalar a Tomás como único responsable'), next:'controls-design', delta:{trust:-4}, domains:['ethics','leadership'], carry:{flags:['blame_culture'], relations:{tomas:-3}}},
        {id:'fair-sanction', when:{roles:['admin']}, label:T('Aplicar una medida proporcional a cada persona, incluida tu propia supervisión'), next:'controls-design', delta:{risk:-10, team:3}, domains:['leadership','ethics'],
          carry:{clearFlags:['audit_finding_severe','cover_story'], flags:['audit_finding_moderate','just_culture','billing_error_disclosed']}},
        {id:'support-member', when:{roles:['team_leader']}, label:T('Acompañar a tu equipo en las entrevistas y responder por tu supervisión'), next:'controls-design', delta:{team:6, capacity:-4}, domains:['leadership'], carry:{flags:['just_culture']}},
      ]},
    {id:'controls-design', kind:'decision', title:T('Hay que diseñar el control que evite repetir el problema.'),
      choices:[
        {id:'lightweight-control', label:T('Una aprobación de dos personas sólo para créditos y descuentos sobre un umbral'), next:'close', delta:{risk:-6, capacity:-2}, domains:['finance','operations'], carry:{orgs:{nexo:{controls:1}}}},
        {id:'heavy-control', label:T('Aprobación de Dirección para cualquier excepción'), next:'close', delta:{risk:-8, capacity:-10, team:-4}, domains:['finance'],
          carry:{orgs:{nexo:{controls:1}}, hooks:[HOOK_BUREAUCRACY], lesson:T('Un control demasiado pesado invita a esquivarlo.')}},
        {id:'own-control', when:{roles:['team_leader','admin']}, label:T('Nombrar responsable del control y revisarlo en 90 días'), next:'close', delta:{risk:-6, evidence:4}, domains:['leadership','operations'], carry:{flags:['control_owner'], orgs:{nexo:{controls:1}}}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿el control que propusiste habría evitado tu propio error del mes 1?')},
  ],
};

export const S04_C3: AuthoredChapter = {
  key:'pe-s04-c3', seasonId:SEASON_04_ID, order:3, contentVersion:1, status:'published',
  title:T('Reconstruir confianza','Rebuilding trust'),
  competencies:['transparencia con clientes','aprendizaje del equipo','mentoría'],
  initial:{trust:50, capacity:55, budget:90, risk:20, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[
    {when:{flag:'audit_finding_severe'}, delta:{trust:-10}},
    {when:{flag:'just_culture'}, delta:{team:6}},
    {when:{flag:'focus_integrity'}, delta:{evidence:5}},
  ],
  start:'client-comm',
  nodes:[
    {id:'client-comm', kind:'decision', unknowns:['si los clientes se enterarán por otra vía'],
      title:T('La auditoría terminó. Nada obliga a informar a los clientes, pero el resultado toca facturas de Lumen y Orión.'),
      choices:[
        {id:'proactive-letter', label:T('Enviar a cada cliente afectado qué se encontró y qué cambió'), next:'team-close', delta:{trust:6, risk:-4, capacity:-3}, domains:['customer','ethics'], carry:{relations:{marina:1, paula:1}, flags:['proactive_transparency']}},
        {id:'answer-if-asked', label:T('Responder sólo si preguntan'), next:'team-close', delta:{risk:4}, domains:['customer']},
      ]},
    {id:'team-close', kind:'decision', title:T('Cierras el mes con tu equipo. ¿Qué se lleva cada persona?'),
      choices:[
        {id:'share-own-mistake', label:T('Contar tu propio error del semestre y lo que aprendiste'), next:'close', delta:{team:6}, domains:['leadership','ethics']},
        {id:'policy-briefing', label:T('Explicar los controles nuevos y seguir'), next:'close', delta:{team:1}, domains:['operations']},
        {id:'mentor-others', when:{flag:'focus_integrity'}, label:T('Ofrecerte como mentor en comunicación de errores, tu foco del trimestre'), next:'close', delta:{team:5, capacity:-3}, domains:['leadership'], carry:{flags:['integrity_mentor']}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre del mes 4: compara cómo manejaste el error de facturación en el mes 1 y ahora.')},
  ],
  outcomes:[
    {metric:'trust', atLeast:58, carry:{flags:['trust_rebuilt']}},
  ],
};

export const SEASON_04: readonly AuthoredChapter[] = Object.freeze([S04_C1, S04_C2, S04_C3]);
