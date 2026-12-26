/**
 * Season 03 · "Entregar lo prometido" — month 3 of the catalog.
 * Consumes m3-integration-delivery, m3-lumen-expansion, m3-orion-margin and
 * m3-knowledge-gap. Histories without them face the cost of having said "no".
 */
import type {AuthoredChapter,FutureHook} from './types.ts';

const T = (es: string, en?: string) => (en ? {'es-MX': es, en} : {'es-MX': es});

const HOOK_QUALITY: FutureHook = {id:'m5-quality-debt', month:5, summary:T('Lo entregado con prisa genera errores al escalar.','What was rushed breaks at scale.')};
const HOOK_VENDOR: FutureHook = {id:'m6-vendor-dependency', month:6, summary:T('La integración depende de un proveedor externo que no controlas.','The integration depends on an external vendor you do not control.')};
const HOOK_BUDGET: FutureHook = {id:'m10-expansion-budget', month:10, summary:T('La expansión de Lumen exige capacidad en el presupuesto del año 2.','Lumen expansion requires capacity in the year-2 budget.')};

export const SEASON_03_ID = 'pe-s03-entregar';

export const S03_C1: AuthoredChapter = {
  key:'pe-s03-c1', seasonId:SEASON_03_ID, order:1, contentVersion:1, status:'published',
  title:T('La fecha llega','The date arrives'),
  competencies:['gestión de alcance','estimación honesta','comunicación de riesgos'],
  initial:{trust:50, capacity:55, budget:90, risk:20, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[
    {when:{flag:'estimation_gate'}, delta:{risk:-6}},
    {when:{flag:'knowledge_shared'}, delta:{quality:6}},
    {when:{flag:'scope_creep'}, delta:{capacity:-6}},
  ],
  start:'standup',
  nodes:[
    {id:'standup', kind:'decision',
      title:T('Lunes. El tablero muestra tres entregas para el mismo viernes.'),
      choices:[
        {id:'map-dependencies', label:T('Mapear dependencias antes de repartir trabajo'), next:'roadmap-ask', nextWhen:[{when:{hook:'m3-integration-delivery'}, next:'due'}], delta:{evidence:6, capacity:-3}, domains:['operations']},
        {id:'start-coding', label:T('Arrancar con lo más urgente y ajustar sobre la marcha'), next:'roadmap-ask', nextWhen:[{when:{hook:'m3-integration-delivery'}, next:'due'}], delta:{capacity:4, risk:6}, domains:['operations']},
      ]},
    {id:'due', kind:'event', when:{hook:'m3-integration-delivery'}, unknowns:['estado real de la API de Lumen'],
      title:T('Vence la integración que comprometiste con Lumen en el mes 1. Va al 60 % y la API de Lumen cambió sin aviso.'),
      choices:[
        {id:'cut-scope', label:T('Entregar el 60 % estable y fechar el resto con Marina'), next:'build', delta:{trust:-2, quality:6, risk:-4}, domains:['customer','operations'], carry:{resolveHooks:['m3-integration-delivery'], relations:{marina:1}}},
        {id:'crunch', label:T('Fin de semana de trabajo intensivo para llegar completo'), next:'build', delta:{team:-12, quality:-10, trust:4}, domains:['operations','leadership'],
          carry:{resolveHooks:['m3-integration-delivery'], hooks:[HOOK_QUALITY], lesson:T('Llegar a la fecha a costa de calidad mueve el problema al mes 5.')}},
        {id:'use-estimation', when:{flag:'estimation_gate'}, label:T('Aplicar el paso de estimación que propusiste en el mes 2 y renegociar con datos'), next:'build', delta:{evidence:8, risk:-8}, domains:['operations','commercial'], carry:{resolveHooks:['m3-integration-delivery'], relations:{marina:1, raul:1}}},
      ]},
    {id:'roadmap-ask', kind:'decision',
      title:T('Marina pregunta por qué nunca se ofreció una integración: Vela Systems sí la ofrece.'),
      choices:[
        {id:'scope-integration', label:T('Estimar una integración ligera con soporte antes de responder'), next:'build', delta:{evidence:6, capacity:-4}, domains:['commercial','operations'], carry:{hooks:[HOOK_VENDOR]}},
        {id:'decline-integration', label:T('Explicar por qué no conviene ahora y qué sí resuelve su problema'), next:'build', delta:{trust:-2, risk:-3}, domains:['customer']},
      ]},
    {id:'build', kind:'decision',
      title:T('Durante la entrega, alguien tiene que cambiar la configuración de envíos de Lumen.'),
      choices:[
        {id:'peer-review', label:T('Hacer el cambio con revisión de una segunda persona'), next:'close', nextWhen:[{when:{hook:'m3-knowledge-gap'}, next:'config-break'}], delta:{capacity:-4, quality:6}, domains:['operations']},
        {id:'just-ship', label:T('Aplicarlo directo: es un cambio pequeño'), next:'close', nextWhen:[{when:{hook:'m3-knowledge-gap'}, next:'config-break'}], delta:{capacity:3, quality:-6}, domains:['operations']},
      ]},
    {id:'config-break', kind:'event', when:{hook:'m3-knowledge-gap'},
      title:T('El cambio rompe una regla que sólo Inés conocía. Ella ya no está y nadie documentó por qué existía.'),
      choices:[
        {id:'call-ines', label:T('Pedir ayuda a Inés como favor y documentar lo que explique'), next:'close', delta:{quality:6, evidence:6}, domains:['operations','leadership'], carry:{resolveHooks:['m3-knowledge-gap'], flags:['knowledge_shared'], relations:{ines:1}}},
        {id:'reverse-engineer', label:T('Revertir y reconstruir la lógica con el equipo'), next:'close', delta:{capacity:-10, quality:4}, domains:['operations'], carry:{resolveHooks:['m3-knowledge-gap'], flags:['knowledge_shared']}},
        {id:'patch-and-go', label:T('Parchar el síntoma y seguir'), next:'close', delta:{quality:-8}, domains:['operations'],
          carry:{resolveHooks:['m3-knowledge-gap'], hooks:[HOOK_QUALITY], lesson:T('Parchar sin entender convierte un incidente en una deuda recurrente.')}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿qué compromiso del pasado cobraste o pagaste esta semana?')},
  ],
  outcomes:[{metric:'quality', below:50, carry:{flags:['quality_debt']}}],
};

export const S03_C2: AuthoredChapter = {
  key:'pe-s03-c2', seasonId:SEASON_03_ID, order:2, contentVersion:1, status:'published',
  title:T('Crecer o consolidar','Grow or consolidate'),
  competencies:['costo de servicio','decisión de inversión','priorización de cartera'],
  initial:{trust:50, capacity:55, budget:90, risk:20, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[
    {when:{flag:'quality_debt'}, delta:{quality:-8}},
    {when:{flag:'discount_spread'}, delta:{margin:-8}},
    {when:{flag:'lumen_lost'}, delta:{budget:-10}},
  ],
  start:'portfolio',
  nodes:[
    {id:'portfolio', kind:'decision', title:T('Revisión de cartera: Lumen, Orión y dos cuentas pequeñas compiten por la misma capacidad.'),
      choices:[
        {id:'rank-by-margin', label:T('Ordenar por margen real, no por tamaño'), next:'steady', nextWhen:[{when:{hook:'m3-lumen-expansion'}, next:'expansion-offer'},{when:{flag:'lumen_lost'}, next:'win-back'}], delta:{evidence:8}, domains:['finance']},
        {id:'rank-by-noise', label:T('Atender primero a quien más presiona'), next:'steady', nextWhen:[{when:{hook:'m3-lumen-expansion'}, next:'expansion-offer'},{when:{flag:'lumen_lost'}, next:'win-back'}], delta:{trust:3, risk:5}, domains:['customer']},
      ]},
    {id:'expansion-offer', kind:'event', when:{hook:'m3-lumen-expansion'},
      title:T('Lumen confirma: quiere dos almacenes más en 60 días. Es el contrato más grande del año.'),
      choices:[
        {id:'phase-it', label:T('Aceptar por fases: un almacén ahora, otro tras validar'), next:'margin-check', delta:{budget:15, capacity:-6, risk:-3}, domains:['commercial','operations'], carry:{resolveHooks:['m3-lumen-expansion'], hooks:[HOOK_BUDGET], flags:['lumen_expanded']}},
        {id:'take-all', minimumMetrics:{quality:55}, label:T('Aceptar ambos almacenes a la vez'), next:'margin-check', delta:{budget:30, capacity:-18, quality:-6}, domains:['commercial'], carry:{resolveHooks:['m3-lumen-expansion'], hooks:[HOOK_BUDGET, HOOK_QUALITY], flags:['lumen_expanded']}},
        {id:'defer', label:T('Pedir un trimestre para estabilizar primero'), next:'margin-check', delta:{trust:-5, quality:4}, domains:['customer','operations'], carry:{resolveHooks:['m3-lumen-expansion']}},
      ]},
    {id:'win-back', kind:'event', when:{flag:'lumen_lost'},
      title:T('Marina escribe: la migración a Vela va mal. Pregunta, sin compromiso, si podrían volver.'),
      choices:[
        {id:'humble-return', label:T('Ofrecer un regreso con condiciones claras y sin reproches'), next:'margin-check', delta:{trust:8, capacity:-6}, domains:['customer','commercial'], carry:{clearFlags:['lumen_lost'], flags:['lumen_returned'], relations:{marina:2}}},
        {id:'premium-return', label:T('Aceptar sólo con tarifa completa'), next:'margin-check', delta:{margin:6, trust:-3}, domains:['finance','commercial'], carry:{clearFlags:['lumen_lost'], flags:['lumen_returned']}},
        {id:'decline-return', label:T('Declinar: la capacidad ya está comprometida con Orión'), next:'margin-check', delta:{capacity:4}, domains:['operations']},
      ]},
    {id:'steady', kind:'decision', title:T('Sin cambios grandes en Lumen. Raúl propone buscar un tercer cliente grande.'),
      choices:[
        {id:'qualify-first', label:T('Definir criterios de cliente ideal antes de prospectar'), next:'margin-check', delta:{evidence:6}, domains:['commercial']},
        {id:'chase-volume', label:T('Prospectar todo lo que se pueda'), next:'margin-check', delta:{risk:6, capacity:-4}, domains:['commercial']},
      ]},
    {id:'margin-check', kind:'decision',
      title:T('Finanzas comparte el costo de servicio por cliente.'),
      choices:[
        {id:'reprice-orion', when:{hook:'m3-orion-margin'}, label:T('Renegociar con Paula: Orión cuesta más de lo que paga'), next:'close', delta:{margin:8, trust:-3}, domains:['finance','commercial'], carry:{resolveHooks:['m3-orion-margin'], relations:{paula:-1}}},
        {id:'reduce-cost', when:{hook:'m3-orion-margin'}, label:T('Mantener precio y rediseñar cómo se atiende a Orión'), next:'close', delta:{margin:4, capacity:-6}, domains:['operations','finance'], carry:{resolveHooks:['m3-orion-margin'], orgs:{nexo:{process:1}}}},
        {id:'accept-numbers', label:T('Tomar nota y revisar el próximo trimestre'), next:'close', delta:{}, domains:['finance'], carry:{resolveHooks:['m3-orion-margin']}},
        {id:'portfolio-policy', when:{roles:['admin']}, label:T('Fijar un margen mínimo por cliente para nuevas propuestas'), next:'close', delta:{margin:6, risk:-4}, domains:['finance','leadership'], carry:{flags:['margin_floor'], resolveHooks:['m3-orion-margin'], orgs:{nexo:{controls:1}}}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿creciste, consolidaste o recuperaste? ¿Con qué evidencia?')},
  ],
};

export const S03_C3: AuthoredChapter = {
  key:'pe-s03-c3', seasonId:SEASON_03_ID, order:3, contentVersion:1, status:'published',
  title:T('El trimestre en el espejo','The quarter in the mirror'),
  competencies:['autoevaluación basada en evidencia','retroalimentación','plan de desarrollo'],
  initial:{trust:50, capacity:55, budget:90, risk:20, evidence:20, team:55, margin:50, quality:60},
  initialWhen:[
    {when:{flag:'retro_habit'}, delta:{evidence:5}},
    {when:{flag:'blame_culture'}, delta:{team:-8}},
  ],
  start:'feedback',
  startByRole:{team_leader:'team-review', admin:'leadership-review'},
  nodes:[
    {id:'feedback', kind:'decision', when:{roles:['employee']},
      title:T('Tu líder te pide autoevaluar el trimestre antes de su conversación contigo.'),
      choices:[
        {id:'evidence-based', label:T('Listar decisiones, efectos y qué cambiarías, incluidos errores'), next:'next-quarter', delta:{evidence:8, trust:3}, domains:['leadership']},
        {id:'highlights-only', label:T('Presentar sólo logros'), next:'next-quarter', delta:{trust:-2}, domains:['leadership'], carry:{lesson:T('Omitir errores impide que otros te ayuden a corregirlos.')}},
      ]},
    {id:'team-review', kind:'decision', when:{roles:['team_leader']},
      title:T('Debes dar retroalimentación a tu equipo tras el trimestre más exigente del año.'),
      choices:[
        {id:'specific-feedback', label:T('Retroalimentación específica por persona con ejemplos y apoyo'), next:'next-quarter', delta:{team:8, capacity:-4}, domains:['leadership']},
        {id:'generic-thanks', label:T('Un agradecimiento general al equipo'), next:'next-quarter', delta:{team:2}, domains:['leadership']},
      ]},
    {id:'leadership-review', kind:'decision', when:{roles:['admin']},
      title:T('Dirección revisa controles, márgenes y rotación del trimestre.'),
      choices:[
        {id:'system-view', label:T('Presentar causas sistémicas y los controles que cambiaron'), next:'next-quarter', delta:{evidence:8, risk:-4}, domains:['leadership','finance']},
        {id:'numbers-view', label:T('Presentar sólo indicadores financieros'), next:'next-quarter', delta:{}, domains:['finance']},
      ]},
    {id:'next-quarter', kind:'decision', title:T('Elige el foco de desarrollo para el siguiente trimestre.'),
      choices:[
        {id:'focus-integrity', label:T('Integridad y comunicación de errores'), next:'close', delta:{}, domains:['ethics'], carry:{flags:['focus_integrity']}},
        {id:'focus-capacity', label:T('Estimación y gestión de capacidad'), next:'close', delta:{}, domains:['operations'], carry:{flags:['focus_capacity']}},
        {id:'focus-people', label:T('Desarrollo de personas'), next:'close', delta:{}, domains:['leadership'], carry:{flags:['focus_people']}},
        {id:'focus-finance', label:T('Finanzas de cliente y margen'), next:'close', delta:{}, domains:['finance'], carry:{flags:['focus_finance']}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre del mes 3: compara esta autoevaluación con tu primera decisión del mes 1.')},
  ],
};

export const SEASON_03: readonly AuthoredChapter[] = Object.freeze([S03_C1, S03_C2, S03_C3]);
