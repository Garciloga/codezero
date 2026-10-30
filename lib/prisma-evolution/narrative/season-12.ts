/**
 * Season 12 · "Trayectoria integrada" — month 12 of the catalog, closing the year.
 * A new case that gathers the cast as each history left them, settling every
 * m12 hook. Pairs with yearReview() in season-runtime (month 1 vs month 12).
 */
import type {AuthoredChapter} from './types.ts';

const T = (es: string, en?: string) => (en ? {'es-MX': es, en} : {'es-MX': es});

export const SEASON_12_ID = 'pe-s12-trayectoria';
const YEAR_HOOKS = ['m12-stretch-goal','m12-role-insight','m12-unfunded-commitment','m12-change-legacy'];

export const S12_C1: AuthoredChapter = {
  key:'pe-s12-c1', seasonId:SEASON_12_ID, order:1, contentVersion:1, status:'published',
  title:T('Proyecto integrador','Capstone project'),
  competencies:['integración de criterio','gestión de relaciones de largo plazo','decisión con historial'],
  initial:{trust:55, capacity:55, budget:80, risk:25, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[
    {when:{flag:'change_institutionalized'}, delta:{quality:6}},
    {when:{flag:'budget_reserve'}, delta:{risk:-5}},
    {when:{flag:'reputation_damaged'}, delta:{trust:-8}},
  ],
  start:'brief',
  nodes:[
    {id:'brief', kind:'decision', unknowns:['qué espera cada actor después de un año'],
      title:T('Lumen y Orión proponen un servicio conjunto de distribución con Nexo en medio. Es el proyecto más grande del año siguiente.'),
      choices:[
        {id:'map-history', label:T('Repasar qué pasó con cada actor este año antes de proponer nada'), next:'proposal',
          nextWhen:[{when:{relationAtLeast:{who:'marina', value:4}}, next:'marina-ally'},{when:{relationBelow:{who:'marina', value:1}}, next:'marina-doubt'}], delta:{evidence:10}, domains:['customer','commercial']},
        {id:'jump-in', label:T('Proponer una estructura de inmediato'), next:'proposal',
          nextWhen:[{when:{relationAtLeast:{who:'marina', value:4}}, next:'marina-ally'},{when:{relationBelow:{who:'marina', value:1}}, next:'marina-doubt'}], delta:{risk:6}, domains:['commercial']},
      ]},
    {id:'marina-ally', kind:'event', when:{relationAtLeast:{who:'marina', value:4}},
      title:T('Marina te llama primero: “Después de este año, quiero que lo lideres tú”. Paula tiene dudas sobre ceder control.'),
      choices:[
        {id:'earn-paula', label:T('Aceptar y ofrecer a Paula una gobernanza compartida'), next:'proposal', delta:{trust:4}, domains:['customer','leadership'], carry:{relations:{paula:1}}},
        {id:'lean-on-marina', label:T('Apoyarte en Marina para convencer a Paula'), next:'proposal', delta:{trust:-2}, domains:['commercial'], carry:{relations:{paula:-1}}},
      ]},
    {id:'marina-doubt', kind:'event', when:{relationBelow:{who:'marina', value:1}},
      title:T('Marina pide que el proyecto lo lidere otra persona de Nexo. Recuerda los meses difíciles.'),
      choices:[
        {id:'accept-and-support', label:T('Aceptar, apoyar a quien lidere y pedir una revisión en seis meses'), next:'proposal', delta:{trust:6}, domains:['leadership','customer'], carry:{relations:{marina:1}}},
        {id:'argue-record', label:T('Defender tu historial'), next:'proposal', delta:{trust:-4}, domains:['commercial']},
      ]},
    {id:'proposal', kind:'decision', title:T('Debes proponer cómo se reparten riesgos, costos y responsabilidades.'),
      choices:[
        {id:'shared-metrics', label:T('Métricas compartidas, responsable por tramo y revisión trimestral'), next:'close', nextWhen:[{when:{hook:'m12-unfunded-commitment'}, next:'unfunded'}], delta:{risk:-6, evidence:4}, domains:['operations','commercial']},
        {id:'nexo-carries-risk', label:T('Que Nexo asuma el riesgo para ganar el contrato'), next:'close', nextWhen:[{when:{hook:'m12-unfunded-commitment'}, next:'unfunded'}], delta:{margin:-8, trust:4}, domains:['commercial','finance']},
      ]},
    {id:'unfunded', kind:'event', when:{hook:'m12-unfunded-commitment'},
      title:T('Al cerrar la propuesta aparece el compromiso que no presupuestaste en el mes 10: hay que pagarlo ahora.'),
      choices:[
        {id:'disclose-gap', label:T('Informarlo y ajustar la propuesta'), next:'close', delta:{trust:-2, risk:-4}, domains:['finance','ethics'], carry:{resolveHooks:['m12-unfunded-commitment'], lesson:T('El costo escondido apareció en el peor momento.')}},
        {id:'squeeze-margin', label:T('Absorberlo en silencio con el margen del proyecto'), next:'close', delta:{margin:-10}, domains:['finance'], carry:{resolveHooks:['m12-unfunded-commitment']}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿qué decisión de este año hizo posible (o difícil) este proyecto?')},
  ],
};

export const S12_C2: AuthoredChapter = {
  key:'pe-s12-c2', seasonId:SEASON_12_ID, order:2, contentVersion:1, status:'published',
  title:T('Caso nuevo','New case'),
  competencies:['transferencia a contexto nuevo','criterio sin pistas'],
  initial:{trust:50, capacity:55, budget:80, risk:25, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[{when:{hook:'m12-role-insight'}, delta:{evidence:5}}],
  start:'unknown-client',
  nodes:[
    {id:'unknown-client', kind:'decision', unknowns:['historial del cliente','quién decide'],
      title:T('Un cliente desconocido pide una fecha en 24 horas para una operación crítica. Nadie en Nexo lo conoce.'),
      choices:[
        {id:'ask-then-commit', label:T('Hacer tres preguntas clave y dar una fecha condicionada'), next:'change-check', delta:{evidence:8, trust:3}, domains:['customer','operations']},
        {id:'promise-date', label:T('Dar la fecha que pide'), next:'change-check', delta:{trust:6, risk:10}, domains:['commercial'], carry:{lesson:T('Repetiste la decisión del mes 1 en un contexto nuevo.')}},
        {id:'use-other-lens', when:{hook:'m12-role-insight'}, label:T('Pensar cómo lo vería el puesto que exploraste y ajustar la respuesta'), next:'change-check', delta:{evidence:6, risk:-4}, domains:['leadership'], carry:{resolveHooks:['m12-role-insight']}},
      ]},
    {id:'change-check', kind:'event', title:T('Para cumplir, necesitas el proceso que cambiaste en el mes 11.'),
      choices:[
        {id:'it-works', when:{flag:'change_institutionalized'}, label:T('El proceso funciona sin ti: alguien lo opera con su métrica'), next:'close', delta:{quality:8}, domains:['operations'], carry:{resolveHooks:['m12-change-legacy']}},
        {id:'rebuild-by-hand', label:T('Reconstruirlo a mano porque nadie lo mantuvo'), next:'close', delta:{capacity:-8}, domains:['operations'], carry:{resolveHooks:['m12-change-legacy']}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿decidiste distinto que en el mes 1 ante un pedido parecido?')},
  ],
};

export const S12_C3: AuthoredChapter = {
  key:'pe-s12-c3', seasonId:SEASON_12_ID, order:3, contentVersion:1, status:'published',
  title:T('Plan de desarrollo','Development plan'),
  competencies:['autoevaluación anual','plan de desarrollo con evidencia'],
  initial:{trust:55, capacity:55, budget:80, risk:20, evidence:20, team:55, margin:50, quality:60},
  start:'goal-check',
  nodes:[
    {id:'goal-check', kind:'decision', title:T('Revisas el objetivo de desarrollo que fijaste en el mes 7.'),
      choices:[
        {id:'evidence-met', label:T('Mostrar con decisiones concretas si lo cumpliste o no'), next:'close', delta:{evidence:8}, domains:['leadership'], carry:{resolveHooks:YEAR_HOOKS, flags:['year_reviewed']}},
        {id:'narrative-met', label:T('Explicar que avanzaste en general'), next:'close', delta:{}, domains:['leadership'], carry:{resolveHooks:YEAR_HOOKS, flags:['year_reviewed']}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre del año: compara tu primera y tu última decisión. ¿Qué cambió en cómo decides?')},
  ],
};

export const SEASON_12: readonly AuthoredChapter[] = Object.freeze([S12_C1, S12_C2, S12_C3]);
