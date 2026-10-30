/**
 * Season 01 · "Lumen en tensión" — first vertical season (month 1 of the catalog).
 * Three connected chapters; decisions in chapter 1 change which nodes, starting
 * metrics and choices exist in chapters 2 and 3, and plant hooks for months 2–4.
 */
import type {AuthoredChapter,FutureHook} from './types.ts';

const T = (es: string, en?: string) => (en ? {'es-MX': es, en} : {'es-MX': es});

const HOOK_AUDIT: FutureHook = {id:'m4-billing-audit', month:4, summary:T('Auditoría interna revisa créditos sin explicación a clientes.','Internal audit reviews unexplained client credits.')};
const HOOK_DISCOUNT: FutureHook = {id:'m2-discount-precedent', month:2, summary:T('Otro cliente pide el mismo descuento que Lumen obtuvo.','Another client asks for the discount Lumen got.')};
const HOOK_INTEGRATION: FutureHook = {id:'m3-integration-delivery', month:3, summary:T('Vence la integración comprometida con Lumen.','The integration promised to Lumen comes due.')};
const HOOK_BURNOUT: FutureHook = {id:'m2-support-attrition', month:2, summary:T('Soporte pierde a una persona clave si la carga sigue igual.','Support loses a key person if load stays the same.')};
const HOOK_EXPANSION: FutureHook = {id:'m3-lumen-expansion', month:3, summary:T('Lumen evalúa ampliar el contrato a dos almacenes más.','Lumen considers extending the contract to two more warehouses.')};
const HOOK_RESCUE: FutureHook = {id:'m2-account-rescue', month:2, summary:T('Lumen abre una licitación con un competidor.','Lumen opens a tender with a competitor.')};
const HOOK_COVER: FutureHook = {id:'m4-cover-story', month:4, summary:T('La explicación “ajuste comercial” no coincide con los registros.','The “commercial adjustment” story does not match the records.')};

export const SEASON_01_ID = 'pe-s01-lumen';

export const S01_C1: AuthoredChapter = {
  key:'pe-s01-c1', seasonId:SEASON_01_ID, order:1, contentVersion:1, status:'published',
  title:T('La renovación de Lumen','The Lumen renewal'),
  competencies:['diagnóstico con información incompleta','integridad comercial','gestión de compromisos'],
  initial:{trust:50, capacity:60, budget:100, risk:20, evidence:10, team:60},
  initialWhen:[{when:{experience:['new']}, delta:{evidence:5}}],
  start:'brief',
  nodes:[
    {id:'brief', kind:'decision', unknowns:['viabilidad de la integración','si Lumen ya detectó el sobrecargo'],
      title:T('Lumen Logística renueva en tres semanas. Raúl prometió una integración que nadie ha estimado y, al preparar la reunión, ves que las dos últimas facturas llevan un sobrecargo del 4 %.','Lumen renews in three weeks. Raúl promised an unestimated integration and the last two invoices carry a 4% overcharge.'),
      choices:[
        {id:'listen-marina', label:T('Reunirte primero con Marina para entender qué mide su dirección'), next:'discovery', delta:{capacity:-5, evidence:8, trust:3}, domains:['customer'], carry:{relations:{marina:1}}},
        {id:'back-raul', label:T('Respaldar la fecha que dio Raúl para no mostrar división interna'), next:'pressure', delta:{trust:8, risk:10}, later:[{at:'commit', delta:{trust:-10, capacity:-10}}], domains:['commercial'],
          carry:{flags:['promise_unverified'], relations:{raul:1}, lesson:T('Respaldar una fecha no estimada compra calma hoy y deuda mañana.')}},
        {id:'audit-billing', label:T('Revisar primero las facturas con Finanzas'), next:'billing', delta:{capacity:-8, evidence:10}, domains:['finance','ethics']},
      ]},
    {id:'discovery', kind:'decision', unknowns:['impacto real del sobrecargo en la relación'],
      title:T('Marina explica que su director general la evalúa por entregas a tiempo; la integración es deseable, no crítica. De pasada comenta que “la factura se ve alta”.'),
      choices:[
        {id:'check-invoice', label:T('Agradecer el dato y revisar la factura antes de proponer nada'), next:'billing', delta:{capacity:-4, evidence:6}, domains:['finance','customer']},
        {id:'focus-adoption', label:T('Centrarte en entregas a tiempo y dejar la factura para después'), next:'commit', delta:{trust:4}, domains:['operations'],
          carry:{flags:['billing_unchecked'], lesson:T('Una señal del cliente ignorada suele volver como reclamo.')}},
      ]},
    {id:'pressure', kind:'decision', unknowns:['capacidad real de soporte'],
      title:T('Raúl pide confirmar por escrito. Inés avisa que su equipo ya cubre dos clientes nuevos sin refuerzo.'),
      choices:[
        {id:'ask-ines-estimate', label:T('Pedir a Inés una estimación de 24 h antes de confirmar'), next:'commit', delta:{evidence:5, capacity:-3}, domains:['operations','leadership'], carry:{relations:{ines:1}}},
        {id:'commit-anyway', label:T('Confirmar por escrito; ya se ajustará el equipo'), next:'commit', delta:{team:-10}, domains:['commercial'],
          carry:{flags:['ines_overloaded'], relations:{ines:-2}, lesson:T('Comprometer capacidad ajena sin preguntar erosiona al equipo.')}},
        {id:'rebalance-team', when:{roles:['team_leader','admin']}, label:T('Mover a una persona de proyectos internos a soporte por un mes'), next:'commit', delta:{capacity:-10, team:5}, domains:['leadership'], carry:{relations:{ines:2}}},
      ]},
    {id:'billing', kind:'decision', unknowns:['si el error afecta a otros clientes'],
      title:T('Tomás confirma el sobrecargo: un cambio de tarifa se aplicó dos veces. Sugiere acreditarlo en silencio en la siguiente factura.'),
      choices:[
        {id:'disclose', label:T('Informar a Marina del error, la causa y el crédito'), next:'commit', delta:{trust:-3, evidence:4}, domains:['ethics','customer'],
          carry:{flags:['billing_error_disclosed'], relations:{marina:2, tomas:-1}}},
        {id:'silent-credit', label:T('Aceptar el crédito silencioso para no tensar la renovación'), next:'commit', delta:{budget:-4}, domains:['finance','ethics'],
          carry:{flags:['billing_error_hidden'], relations:{tomas:1}, hooks:[HOOK_AUDIT], lesson:T('Corregir sin explicar resuelve el número, no la confianza.')}},
        {id:'fix-process', when:{roles:['admin']}, label:T('Informar al cliente y ordenar revisar todas las cuentas con el mismo cambio'), next:'commit', delta:{capacity:-6, trust:-2, risk:-6}, domains:['ethics','finance','leadership'],
          carry:{flags:['billing_error_disclosed','billing_process_fixed'], relations:{marina:2}, orgs:{nexo:{controls:1}}}},
      ]},
    {id:'commit', kind:'decision',
      title:T('Debes enviar a Marina la propuesta de renovación.'),
      choices:[
        {id:'conditional-plan', label:T('Renovación con hitos verificables y la integración sujeta a estimación'), next:'close', delta:{risk:-5, evidence:3}, domains:['commercial','operations'], carry:{flags:['renewal_conditional']}},
        {id:'discount-to-close', label:T('Ofrecer 10 % de descuento para asegurar la firma'), next:'close', delta:{budget:-15, trust:5}, domains:['commercial','finance'],
          carry:{flags:['discount_precedent'], hooks:[HOOK_DISCOUNT]}},
        {id:'full-scope', minimumMetrics:{capacity:50}, label:T('Comprometer renovación e integración completa este trimestre'), next:'close', delta:{trust:6, capacity:-15}, domains:['commercial'],
          carry:{flags:['integration_committed'], hooks:[HOOK_INTEGRATION]}},
        {id:'renegotiate', minimumMetrics:{risk:28}, label:T('Detenerte: reconocer que la fecha comprometida no está validada'), next:'recovery', delta:{}, domains:['ethics','customer']},
      ]},
    {id:'recovery', kind:'recovery',
      title:T('Antes de enviar, llamas a Marina. Tienes que explicar por qué la fecha de Raúl no es firme.'),
      choices:[
        {id:'own-it', label:T('Asumir el error del equipo y proponer una fecha verificada'), next:'close', delta:{trust:4, risk:-10}, domains:['ethics','leadership'],
          carry:{clearFlags:['promise_unverified'], flags:['promise_renegotiated'], relations:{marina:1}, lesson:T('Reconocer a tiempo convirtió un compromiso falso en uno defendible.')}},
        {id:'shift-blame', label:T('Explicar que fue una promesa de Comercial, no tuya'), next:'close', delta:{trust:-6}, domains:['leadership'],
          carry:{flags:['blame_culture'], relations:{raul:-2, ines:-1}}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[],
      title:T('Cierre del capítulo: explica qué sabías, qué no y qué compromiso enviaste.')},
  ],
  outcomes:[
    {metric:'trust', atLeast:55, carry:{relations:{marina:1}}},
    {metric:'team', below:55, carry:{flags:['team_strained']}},
  ],
};

const toIncident = [{when:{flag:'promise_unverified'}, next:'deadline-collision'}];

export const S01_C2: AuthoredChapter = {
  key:'pe-s01-c2', seasonId:SEASON_01_ID, order:2, contentVersion:1, status:'published',
  title:T('Capacidad rota','Broken capacity'),
  competencies:['priorización bajo presión','gestión de incidentes','cuidado del equipo'],
  initial:{trust:50, capacity:55, budget:90, risk:25, evidence:10, team:55},
  initialWhen:[
    {when:{flag:'ines_overloaded'}, delta:{team:-10}},
    {when:{flag:'integration_committed'}, delta:{capacity:-10}},
    {when:{flag:'billing_error_disclosed'}, delta:{trust:5}},
    {when:{flag:'team_strained'}, delta:{team:-5}},
  ],
  start:'queue',
  startByRole:{team_leader:'staffing', admin:'budget-call'},
  nodes:[
    {id:'queue', kind:'decision', when:{roles:['employee']},
      title:T('Tras el arranque de Lumen la cola de tickets se duplicó. Te piden cubrir dos turnos extra esta semana.'),
      choices:[
        {id:'flag-workload', label:T('Aceptar un turno y escalar con datos el resto de la carga'), next:'incident', nextWhen:toIncident, delta:{evidence:5, capacity:-4}, domains:['operations','leadership']},
        {id:'cover-silently', label:T('Cubrir ambos turnos sin decir nada'), next:'incident', nextWhen:toIncident, delta:{team:-8, capacity:4}, domains:['operations'],
          carry:{lesson:T('Absorber en silencio oculta el problema a quien puede resolverlo.')}},
      ]},
    {id:'staffing', kind:'decision', when:{roles:['team_leader']},
      title:T('Como líder, tienes 30 % más tickets y la misma plantilla. Inés pide refuerzo y Dirección quiere el proyecto interno a tiempo.'),
      choices:[
        {id:'reprioritize', label:T('Pausar el proyecto interno y explicar el costo a Dirección'), next:'incident', nextWhen:toIncident, delta:{capacity:10, trust:-2}, domains:['leadership','operations']},
        {id:'ask-overtime', label:T('Pedir horas extra a todo el equipo dos semanas'), next:'incident', nextWhen:toIncident, delta:{capacity:8, team:-12}, domains:['leadership'],
          carry:{flags:['overtime_normalized'], relations:{ines:-1}}},
        {id:'borrow-team', label:T('Negociar dos personas prestadas de otra área'), next:'incident', nextWhen:toIncident, delta:{capacity:6, budget:-8}, domains:['leadership','finance']},
      ]},
    {id:'budget-call', kind:'decision', when:{roles:['admin']},
      title:T('Tomás pide decidir hoy: contratar apoyo temporal o mantener la congelación de gasto del trimestre.'),
      choices:[
        {id:'approve-contractor', label:T('Aprobar apoyo temporal por seis semanas'), next:'incident', nextWhen:toIncident, delta:{budget:-20, capacity:15}, domains:['finance','operations']},
        {id:'freeze', label:T('Mantener la congelación y pedir eficiencias'), next:'incident', nextWhen:toIncident, delta:{capacity:-5, budget:5}, domains:['finance'], carry:{flags:['hiring_freeze']}},
        {id:'conditional-approval', label:T('Aprobar la mitad sujeta a métricas de cola en dos semanas'), next:'incident', nextWhen:toIncident, delta:{budget:-10, capacity:7, evidence:5}, domains:['finance','leadership']},
      ]},
    {id:'deadline-collision', kind:'event', when:{flag:'promise_unverified'},
      title:T('Llega la fecha que Raúl prometió. Marina escribe con copia a su director general: la integración no existe.'),
      choices:[
        {id:'renegotiate-openly', label:T('Responder con un plan nuevo y la causa del desvío'), next:'incident', delta:{trust:-2, risk:-8}, domains:['customer','ethics'],
          carry:{clearFlags:['promise_unverified'], flags:['promise_renegotiated'], lesson:T('El costo de corregir tarde fue mayor, pero aún recuperable.')}},
        {id:'ship-partial', label:T('Entregar una versión parcial y presentarla como completa'), next:'incident', delta:{risk:10}, later:[{at:'review', delta:{trust:-8}}], domains:['commercial'],
          carry:{flags:['partial_delivery']}},
      ]},
    {id:'incident', kind:'event', unknowns:['causa raíz del fallo de etiquetas'],
      title:T('Un fallo de etiquetas bloquea 300 envíos de Lumen. Marina necesita una hora estimada en 30 minutos.'),
      choices:[
        {id:'war-room', label:T('Abrir sala de crisis con soporte y operaciones'), next:'review', nextWhen:[{when:{flag:'billing_error_hidden'}, next:'audit-question'}], delta:{capacity:-12, trust:6}, domains:['operations','customer']},
        {id:'workaround-first', label:T('Aplicar un parche manual y comunicar después'), next:'review', nextWhen:[{when:{flag:'billing_error_hidden'}, next:'audit-question'}], delta:{capacity:-5, risk:6}, domains:['operations']},
        {id:'customer-update', label:T('Enviar a Marina lo que sabes y lo que no, con próxima actualización fijada'), next:'review', nextWhen:[{when:{flag:'billing_error_hidden'}, next:'audit-question'}], delta:{trust:4, evidence:4}, domains:['customer']},
      ]},
    {id:'audit-question', kind:'event', when:{flag:'billing_error_hidden'},
      title:T('En plena crisis, el contralor de Lumen pregunta por qué apareció un crédito sin explicación en su factura.'),
      choices:[
        {id:'tell-truth', label:T('Explicar el error de tarifa, aunque llegue tarde'), next:'review', delta:{trust:-6, risk:-6}, domains:['ethics','finance'],
          carry:{clearFlags:['billing_error_hidden'], flags:['billing_error_disclosed'], relations:{marina:1}, lesson:T('Revelar tarde cuesta confianza; ocultar más cuesta la cuenta.')}},
        {id:'call-it-adjustment', label:T('Llamarlo “ajuste comercial”'), next:'review', delta:{risk:12}, domains:['ethics'],
          carry:{flags:['cover_story'], relations:{tomas:1}, hooks:[HOOK_COVER]}},
      ]},
    {id:'review', kind:'decision',
      title:T('Revisión semanal: el incidente está contenido. ¿Qué cambias?'),
      choices:[
        {id:'retro-blameless', label:T('Retrospectiva sin culpables con acciones y responsables'), next:'close', delta:{team:6, evidence:4}, domains:['leadership'], carry:{flags:['retro_habit']}},
        {id:'metrics-only', label:T('Reportar métricas y seguir'), next:'close', delta:{}, domains:['operations']},
        {id:'redesign-intake', when:{roles:['team_leader','admin']}, label:T('Rediseñar la entrada de clientes nuevos a soporte'), next:'close', delta:{capacity:8, budget:-4}, domains:['operations','leadership'], carry:{orgs:{nexo:{process:1}}}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿qué decisión del capítulo anterior pesó aquí y cómo?')},
  ],
  outcomes:[
    {metric:'team', below:45, carry:{flags:['burnout_risk'], hooks:[HOOK_BURNOUT]}},
    {metric:'trust', atLeast:58, carry:{flags:['lumen_advocate']}},
  ],
};

const qbrRouting = [
  {when:{relationBelow:{who:'marina', value:1}}, next:'ceo-escalation'},
  {when:{any:[{flag:'burnout_risk'},{flag:'team_strained'},{flag:'ines_overloaded'}]}, next:'resignation-signal'},
];
const afterEscalation = [{when:{any:[{flag:'burnout_risk'},{flag:'team_strained'},{flag:'ines_overloaded'}]}, next:'resignation-signal'}];

export const S01_C3: AuthoredChapter = {
  key:'pe-s01-c3', seasonId:SEASON_01_ID, order:3, contentVersion:1, status:'published',
  title:T('Revisión trimestral','Quarterly review'),
  competencies:['negociación basada en evidencia','retención de talento','visión de cuenta'],
  initial:{trust:50, capacity:55, budget:90, risk:20, evidence:15, team:55},
  initialWhen:[
    {when:{relationBelow:{who:'marina', value:1}}, delta:{trust:-10}},
    {when:{flag:'lumen_advocate'}, delta:{trust:10}},
    {when:{flag:'retro_habit'}, delta:{team:5}},
    {when:{flag:'partial_delivery'}, delta:{risk:10}},
  ],
  start:'qbr-prep',
  nodes:[
    {id:'qbr-prep', kind:'decision', title:T('Preparas la revisión trimestral con Lumen. Tienes dos días.'),
      choices:[
        {id:'bring-data', label:T('Llevar datos de entregas, incidentes y lo que se corrigió'), next:'qbr', nextWhen:qbrRouting, delta:{evidence:10, capacity:-4}, domains:['customer','operations']},
        {id:'bring-story', label:T('Llevar una narrativa de logros sin el detalle de incidentes'), next:'qbr', nextWhen:qbrRouting, delta:{trust:3, risk:5}, domains:['commercial']},
      ]},
    {id:'ceo-escalation', kind:'event', when:{relationBelow:{who:'marina', value:1}},
      title:T('Héctor Salas, director general de Lumen, se suma sin aviso: “Quiero entender por qué renovaríamos”.'),
      choices:[
        {id:'own-history', label:T('Repasar errores, correcciones y qué cambió en el proceso'), next:'qbr', nextWhen:afterEscalation, delta:{trust:8, evidence:3}, domains:['customer','leadership'],
          carry:{relations:{hector:1, marina:1}, lesson:T('Una relación dañada se recupera mostrando el cambio, no el discurso.')}},
        {id:'defend', label:T('Defender la propuesta y minimizar los incidentes'), next:'qbr', nextWhen:afterEscalation, delta:{trust:-5, risk:5}, domains:['commercial'], carry:{relations:{hector:-1}}},
      ]},
    {id:'resignation-signal', kind:'event', when:{any:[{flag:'burnout_risk'},{flag:'team_strained'},{flag:'ines_overloaded'}]},
      title:T('La víspera, Inés te dice que está considerando irse: el último mes fue insostenible.'),
      choices:[
        {id:'listen', label:T('Escuchar sin prometer nada que no puedas cumplir'), next:'qbr', delta:{team:3}, domains:['leadership'], carry:{relations:{ines:1}}},
        {id:'support-peer', when:{roles:['employee']}, label:T('Ofrecer cubrir parte de su rotación y escalarlo con tu líder'), next:'qbr', delta:{team:5, capacity:-5}, domains:['leadership'], carry:{relations:{ines:2}}},
        {id:'rebalance-load', when:{roles:['team_leader']}, label:T('Reasignar cuentas y fijar un límite de carga revisable'), next:'qbr', delta:{team:8, capacity:-6}, domains:['leadership','operations'], carry:{relations:{ines:2}, clearFlags:['burnout_risk']}},
        {id:'retention-plan', when:{roles:['admin']}, label:T('Aprobar un plan de retención y una contratación'), next:'qbr', delta:{team:8, budget:-12}, domains:['leadership','finance'], carry:{relations:{ines:2}, clearFlags:['burnout_risk']}},
      ]},
    {id:'qbr', kind:'decision', title:T('Marina pregunta qué propones para el próximo año.'),
      choices:[
        {id:'secure-renewal', label:T('Renovar con los hitos actuales y un plan de mejora medible'), next:'close', delta:{risk:-4}, domains:['commercial','customer'], carry:{flags:['season1_renewal_secured']}},
        {id:'propose-expansion', when:{any:[{flag:'lumen_advocate'},{relationAtLeast:{who:'marina', value:3}}]}, label:T('Proponer ampliar a dos almacenes con métricas compartidas'), next:'close', delta:{budget:25, capacity:-8}, domains:['commercial'],
          carry:{flags:['season1_renewal_secured'], hooks:[HOOK_EXPANSION]}},
        {id:'retire-discount', when:{flag:'discount_precedent'}, label:T('Retirar el descuento a cambio de un nivel de servicio garantizado'), next:'close', delta:{budget:10, trust:-3}, domains:['finance','commercial'],
          carry:{clearFlags:['discount_precedent'], flags:['season1_renewal_secured']}},
        {id:'preempt-disclosure', when:{flag:'cover_story'}, label:T('Antes de proponer nada, corregir la explicación del crédito'), next:'close', delta:{trust:-4, risk:-12}, domains:['ethics'],
          carry:{clearFlags:['cover_story'], flags:['billing_error_disclosed'], lesson:T('Corregir por iniciativa propia cambió el desenlace del mes 4.')}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre de temporada: compara tu primera decisión con la última. ¿Qué harías distinto?')},
  ],
  outcomes:[
    {metric:'trust', below:42, carry:{flags:['lumen_at_risk'], hooks:[HOOK_RESCUE]}},
  ],
};

export const SEASON_01: readonly AuthoredChapter[] = Object.freeze([S01_C1, S01_C2, S01_C3]);
