/**
 * Season 06 · "Dependencias cruzadas" — month 6 of the catalog.
 * Settles m6-vendor-dependency and m6-automation-vendor: what was delegated to
 * external parties in months 3 and 5 now fails outside your control.
 */
import type {AuthoredChapter,FutureHook} from './types.ts';

const T = (es: string, en?: string) => (en ? {'es-MX': es, en} : {'es-MX': es});

const HOOK_CONTRACT: FutureHook = {id:'m10-vendor-contract', month:10, summary:T('Renovar o sustituir el contrato con Vela Systems entra al presupuesto.','Renewing or replacing the Vela Systems contract enters the budget.')};
const HOOK_PARTNER_TRUST: FutureHook = {id:'m9-partner-blame', month:9, summary:T('Culpar en público a un proveedor vuelve como crisis de reputación.','Publicly blaming a vendor comes back as a reputation crisis.')};

export const SEASON_06_ID = 'pe-s06-dependencias';
const vendorHooks = {any:[{hook:'m6-vendor-dependency'},{hook:'m6-automation-vendor'}]};

export const S06_C1: AuthoredChapter = {
  key:'pe-s06-c1', seasonId:SEASON_06_ID, order:1, contentVersion:1, status:'published',
  title:T('Fuera de tu control','Out of your control'),
  competencies:['gestión de terceros','comunicación de dependencias','planes de contingencia'],
  initial:{trust:55, capacity:55, budget:90, risk:25, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[
    {when:{flag:'automation_supervised'}, delta:{quality:6}},
    {when:{flag:'lumen_expanded'}, delta:{risk:6}},
  ],
  start:'outage',
  nodes:[
    {id:'outage', kind:'event', unknowns:['tiempo de recuperación del proveedor'],
      title:T('Un servicio externo deja de responder. Hay envíos de Lumen y Orión detenidos.'),
      choices:[
        {id:'map-impact', label:T('Medir qué clientes y pedidos dependen del servicio'), next:'internal-cause', nextWhen:[{when:vendorHooks, next:'vendor-down'}], delta:{evidence:8, capacity:-3}, domains:['operations']},
        {id:'notify-all', label:T('Avisar a todos los clientes de inmediato aunque no sepas el alcance'), next:'internal-cause', nextWhen:[{when:vendorHooks, next:'vendor-down'}], delta:{trust:2, risk:4}, domains:['customer']},
      ]},
    {id:'vendor-down', kind:'event', when:vendorHooks,
      title:T('El servicio caído es de Vela Systems: la integración o la herramienta que adoptaste en meses anteriores. Su soporte no da fecha.'),
      choices:[
        {id:'contingency', label:T('Activar un procedimiento manual temporal y escalar con el contrato en mano'), next:'client-call', delta:{capacity:-8, quality:-2, risk:-6}, domains:['operations','commercial'], carry:{resolveHooks:['m6-vendor-dependency','m6-automation-vendor'], flags:['contingency_plan'], hooks:[HOOK_CONTRACT]}},
        {id:'wait-vendor', label:T('Esperar a Vela; cualquier alternativa costaría más'), next:'client-call', delta:{risk:10, trust:-4}, domains:['operations'], carry:{resolveHooks:['m6-vendor-dependency','m6-automation-vendor'], hooks:[HOOK_CONTRACT], lesson:T('Depender de un tercero sin plan B traslada su crisis a tus clientes.')}},
        {id:'exit-clause', when:{roles:['admin']}, label:T('Activar la cláusula de salida y migrar a otro proveedor'), next:'client-call', delta:{budget:-15, capacity:-6, risk:-4}, domains:['finance','leadership'], carry:{resolveHooks:['m6-vendor-dependency','m6-automation-vendor'], flags:['vendor_exited']}},
      ]},
    {id:'internal-cause', kind:'decision', title:T('No es un proveedor: es un servidor interno que otra área actualizó sin coordinar.'),
      choices:[
        {id:'joint-postmortem', label:T('Proponer un análisis conjunto sin culpables'), next:'client-call', delta:{evidence:6, team:3}, domains:['leadership','operations']},
        {id:'escalate-area', label:T('Escalar la falta de coordinación a Dirección'), next:'client-call', delta:{risk:-2, team:-3}, domains:['leadership']},
      ]},
    {id:'client-call', kind:'decision', title:T('Marina y Paula quieren saber de quién es la culpa y cuándo se resuelve.'),
      choices:[
        {id:'own-the-relationship', label:T('Responder como responsable ante el cliente, sin culpar a terceros'), next:'close', delta:{trust:6}, domains:['customer','ethics'], carry:{relations:{marina:1, paula:1}}},
        {id:'blame-vendor', label:T('Explicar que es culpa del proveedor'), next:'close', delta:{trust:-2}, domains:['customer'], carry:{hooks:[HOOK_PARTNER_TRUST]}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿qué dependencia aceptaste antes sin evaluar este escenario?')},
  ],
};

export const S06_C2: AuthoredChapter = {
  key:'pe-s06-c2', seasonId:SEASON_06_ID, order:2, contentVersion:1, status:'published',
  title:T('Negociar entre áreas','Negotiating across teams'),
  competencies:['negociación interna','acuerdos de servicio','gestión de conflicto'],
  initial:{trust:55, capacity:55, budget:90, risk:20, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[
    {when:{flag:'estimation_gate'}, delta:{evidence:5}},
    {when:{flag:'blame_culture'}, delta:{team:-6}},
  ],
  start:'conflict',
  startByRole:{team_leader:'sla-table', admin:'sla-table'},
  nodes:[
    {id:'conflict', kind:'decision', when:{roles:['employee']},
      title:T('Raúl te pide saltarte la cola de soporte para un cliente nuevo. Tu líder dijo que nadie se salta la cola.'),
      choices:[
        {id:'make-tradeoff-visible', label:T('Mostrar a ambos qué ticket se retrasaría y pedir que decidan'), next:'agreement', delta:{evidence:5}, domains:['leadership','commercial'], carry:{relations:{raul:1}}},
        {id:'quiet-favor', label:T('Hacerle el favor sin decir nada'), next:'agreement', delta:{trust:2, risk:4}, domains:['commercial'], carry:{lesson:T('Un favor invisible rompe el acuerdo que protege a todos.')}},
      ]},
    {id:'sla-table', kind:'decision', when:{roles:['team_leader','admin']},
      title:T('Comercial, Soporte y Operaciones discuten tiempos de respuesta. Cada área cree que la otra promete de más.'),
      choices:[
        {id:'data-first', label:T('Llevar datos de tiempos reales y proponer niveles por tipo de cliente'), next:'agreement', delta:{evidence:8, capacity:-3}, domains:['operations','commercial']},
        {id:'split-difference', label:T('Partir la diferencia para cerrar rápido'), next:'agreement', delta:{risk:5}, domains:['leadership']},
      ]},
    {id:'agreement', kind:'decision', title:T('Hay un acuerdo preliminar. Falta decidir quién lo hace cumplir.'),
      choices:[
        {id:'review-cadence', label:T('Revisión mensual con datos y responsable por área'), next:'close', delta:{risk:-5, capacity:-2}, domains:['operations','leadership'], carry:{flags:['interteam_sla'], orgs:{nexo:{process:1}}}},
        {id:'trust-goodwill', label:T('Confiar en la buena voluntad'), next:'close', delta:{}, domains:['leadership']},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿el acuerdo resiste a la próxima urgencia de Comercial?')},
  ],
};

export const S06_C3: AuthoredChapter = {
  key:'pe-s06-c3', seasonId:SEASON_06_ID, order:3, contentVersion:1, status:'published',
  title:T('Comunicar acuerdos','Communicating agreements'),
  competencies:['comunicación escrita','seguimiento de compromisos','cierre de semestre'],
  initial:{trust:55, capacity:55, budget:90, risk:20, evidence:15, team:55, margin:50, quality:60},
  initialWhen:[{when:{flag:'interteam_sla'}, delta:{risk:-5}}],
  start:'write-up',
  nodes:[
    {id:'write-up', kind:'decision', title:T('Debes comunicar a clientes y equipo los acuerdos del semestre.'),
      choices:[
        {id:'one-page', label:T('Una página: qué cambia, para quién, desde cuándo y cómo se mide'), next:'follow-up', delta:{evidence:5, trust:3}, domains:['customer','operations']},
        {id:'long-deck', label:T('Una presentación completa con todo el contexto'), next:'follow-up', delta:{capacity:-4}, domains:['operations']},
      ]},
    {id:'follow-up', kind:'decision', title:T('Dos semanas después, ¿cómo sabes que se entendió?'),
      choices:[
        {id:'ask-back', label:T('Pedir a tres personas que expliquen el acuerdo con sus palabras'), next:'close', delta:{evidence:6}, domains:['leadership']},
        {id:'assume-read', label:T('Asumir que se leyó'), next:'close', delta:{risk:4}, domains:['operations']},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre del semestre: elige tres decisiones que repetirías y tres que no.')},
  ],
};

export const SEASON_06: readonly AuthoredChapter[] = Object.freeze([S06_C1, S06_C2, S06_C3]);
