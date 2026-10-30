/**
 * Season 05 · "Calidad bajo escala" — month 5 of the catalog.
 * Settles m5-quality-debt. Histories that expanded Lumen face scale; those that
 * did not face a quieter but real erosion of standards.
 */
import type {AuthoredChapter,FutureHook} from './types.ts';

const T = (es: string, en?: string) => (en ? {'es-MX': es, en} : {'es-MX': es});

const HOOK_AUTOMATION: FutureHook = {id:'m6-automation-vendor', month:6, summary:T('La herramienta de automatización depende de Vela Systems como proveedor.','The automation tool depends on Vela Systems as vendor.')};
const HOOK_SILENT_ERRORS: FutureHook = {id:'m9-silent-errors', month:9, summary:T('Errores que nadie revisa se acumulan hasta que un cliente los hace públicos.','Unreviewed errors pile up until a client makes them public.')};

export const SEASON_05_ID = 'pe-s05-calidad';
const scaled = {flag:'lumen_expanded'};

export const S05_C1: AuthoredChapter = {
  key:'pe-s05-c1', seasonId:SEASON_05_ID, order:1, contentVersion:1, status:'published',
  title:T('Los errores pequeños','Small errors'),
  competencies:['medición de calidad','análisis de tendencia','priorización de deuda'],
  initial:{trust:55, capacity:55, budget:90, risk:20, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[
    {when:{flag:'quality_debt'}, delta:{quality:-10}},
    {when:{flag:'knowledge_shared'}, delta:{quality:5}},
    {when:{flag:'trust_rebuilt'}, delta:{trust:5}},
    {when:scaled, delta:{capacity:-8}},
  ],
  start:'dashboard',
  nodes:[
    {id:'dashboard', kind:'decision', unknowns:['si el aumento de errores es ruido o tendencia'],
      title:T('Los errores de etiquetado subieron de 0,4 % a 1,1 % en seis semanas. Nadie ha reclamado todavía.'),
      choices:[
        {id:'trace-trend', label:T('Rastrear el aumento hasta su origen antes de actuar'), next:'stable-ops', nextWhen:[{when:{hook:'m5-quality-debt'}, next:'debt-surfaces'},{when:scaled, next:'scale-break'}], delta:{evidence:8, capacity:-4}, domains:['operations']},
        {id:'wait-complaint', label:T('Esperar: mientras no haya reclamos no es prioritario'), next:'stable-ops', nextWhen:[{when:{hook:'m5-quality-debt'}, next:'debt-surfaces'},{when:scaled, next:'scale-break'}], delta:{quality:-5}, domains:['operations'],
          carry:{lesson:T('Esperar el reclamo convierte una tendencia visible en una crisis.')}},
      ]},
    {id:'debt-surfaces', kind:'event', when:{hook:'m5-quality-debt'},
      title:T('El origen es el parche y la entrega apresurada de meses anteriores: el código hace lo que se pidió, no lo que se necesitaba.'),
      choices:[
        {id:'pay-debt', label:T('Detener nuevas funciones dos semanas y corregir la base'), next:'close', delta:{quality:12, capacity:-10, trust:-2}, domains:['operations','leadership'], carry:{resolveHooks:['m5-quality-debt'], clearFlags:['quality_debt']}},
        {id:'patch-again', label:T('Parchar de nuevo los casos más visibles'), next:'close', delta:{quality:2}, domains:['operations'],
          carry:{resolveHooks:['m5-quality-debt'], hooks:[HOOK_SILENT_ERRORS], lesson:T('Parchar el parche repite la causa con otro síntoma.')}},
        {id:'debt-budget', when:{roles:['team_leader','admin']}, label:T('Reservar 20 % de la capacidad de cada ciclo para deuda'), next:'close', delta:{quality:8, capacity:-6}, domains:['leadership','operations'], carry:{resolveHooks:['m5-quality-debt'], clearFlags:['quality_debt'], flags:['debt_budget']}},
      ]},
    {id:'scale-break', kind:'event', when:scaled,
      title:T('Los dos almacenes nuevos de Lumen usan un formato de etiqueta distinto. El proceso no estaba diseñado para eso.'),
      choices:[
        {id:'standardize', label:T('Acordar con Marina un formato único con fecha de migración'), next:'close', delta:{quality:8, trust:3, capacity:-4}, domains:['customer','operations'], carry:{relations:{marina:1}}},
        {id:'support-both', label:T('Mantener los dos formatos con revisión manual'), next:'close', delta:{quality:2, capacity:-10, team:-4}, domains:['operations']},
      ]},
    {id:'stable-ops', kind:'decision', title:T('El origen es una regla de redondeo cambiada por otra área sin avisar.'),
      choices:[
        {id:'cross-team-fix', label:T('Corregir con el área que hizo el cambio y acordar avisos'), next:'close', delta:{quality:8, evidence:4}, domains:['operations','leadership']},
        {id:'local-fix', label:T('Corregirlo localmente sin hablar con la otra área'), next:'close', delta:{quality:4}, domains:['operations']},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿qué decisión pasada explica el error de hoy?')},
  ],
  outcomes:[{metric:'quality', below:55, carry:{flags:['quality_fragile']}}],
};

export const S05_C2: AuthoredChapter = {
  key:'pe-s05-c2', seasonId:SEASON_05_ID, order:2, contentVersion:1, status:'published',
  title:T('Automatizar o revisar','Automate or review'),
  competencies:['evaluación de herramientas','riesgo de dependencia','criterio de inversión'],
  initial:{trust:55, capacity:55, budget:90, risk:20, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[
    {when:{flag:'quality_fragile'}, delta:{quality:-8}},
    {when:{flag:'debt_budget'}, delta:{quality:6}},
    {when:{flag:'margin_floor'}, delta:{margin:5}},
  ],
  start:'proposal',
  startByRole:{admin:'investment-case'},
  nodes:[
    {id:'proposal', kind:'decision', when:{roles:['employee','team_leader']},
      title:T('Raúl trae una herramienta que automatiza la revisión de etiquetas. El proveedor es Vela Systems, el competidor de la licitación.'),
      choices:[
        {id:'pilot', label:T('Pedir un piloto de un mes con métricas de error antes y después'), next:'pilot-result', delta:{evidence:8, capacity:-4}, domains:['operations','commercial']},
        {id:'reject-vendor', label:T('Descartarla por ser de un competidor'), next:'manual-path', delta:{}, domains:['commercial']},
      ]},
    {id:'investment-case', kind:'decision', when:{roles:['admin']},
      title:T('Te piden aprobar una herramienta de Vela Systems o contratar dos revisores. El presupuesto alcanza para una de las dos.'),
      choices:[
        {id:'approve-tool', label:T('Aprobar la herramienta con cláusula de salida y datos exportables'), next:'pilot-result', delta:{budget:-15, quality:6}, domains:['finance','operations'], carry:{hooks:[HOOK_AUTOMATION]}},
        {id:'hire-reviewers', label:T('Contratar revisores y medir'), next:'manual-path', delta:{budget:-15, capacity:8}, domains:['finance','leadership']},
      ]},
    {id:'pilot-result', kind:'event', unknowns:['comportamiento con formatos nuevos'],
      title:T('La herramienta reduce errores a la mitad, pero falla en silencio con etiquetas que no reconoce.'),
      choices:[
        {id:'human-in-loop', label:T('Adoptarla con revisión humana de lo que no reconoce'), next:'close', delta:{quality:10, capacity:-4}, domains:['operations'], carry:{flags:['automation_supervised'], hooks:[HOOK_AUTOMATION]}},
        {id:'full-trust', label:T('Adoptarla sin revisión adicional'), next:'close', delta:{quality:4, capacity:6}, domains:['operations'], carry:{hooks:[HOOK_AUTOMATION, HOOK_SILENT_ERRORS], lesson:T('Una herramienta que falla en silencio necesita a alguien que mire.')}},
      ]},
    {id:'manual-path', kind:'decision', title:T('Seguirá la revisión manual. El volumen sube 15 % el próximo mes.'),
      choices:[
        {id:'sampling', label:T('Revisar por muestreo según riesgo, no todo'), next:'close', delta:{quality:6, capacity:2}, domains:['operations']},
        {id:'review-everything', label:T('Revisar el 100 %'), next:'close', delta:{quality:8, team:-8, capacity:-8}, domains:['operations']},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿decidiste por evidencia o por quién vendía la herramienta?')},
  ],
};

export const S05_C3: AuthoredChapter = {
  key:'pe-s05-c3', seasonId:SEASON_05_ID, order:3, contentVersion:1, status:'published',
  title:T('El estándar del equipo','The team standard'),
  competencies:['definición de estándares','enseñanza entre pares','sostenibilidad'],
  initial:{trust:55, capacity:55, budget:90, risk:20, evidence:15, team:55, margin:50, quality:60},
  initialWhen:[
    {when:{flag:'retro_habit'}, delta:{team:5}},
    {when:{flag:'overtime_normalized'}, delta:{team:-8}},
  ],
  start:'standard',
  nodes:[
    {id:'standard', kind:'decision', title:T('Hay que dejar escrito qué significa “bien hecho” para que no dependa de quién esté de turno.'),
      choices:[
        {id:'co-write', label:T('Escribirlo con quienes hacen el trabajo, con ejemplos reales'), next:'adoption', delta:{team:6, capacity:-4, quality:4}, domains:['leadership','operations']},
        {id:'top-down', label:T('Redactarlo y enviarlo'), next:'adoption', delta:{quality:2, team:-2}, domains:['operations']},
      ]},
    {id:'adoption', kind:'decision', title:T('Un mes después, la mitad del equipo lo usa y la otra mitad no.'),
      choices:[
        {id:'ask-why', label:T('Preguntar a quienes no lo usan qué les estorba'), next:'close', delta:{evidence:6, quality:4}, domains:['leadership']},
        {id:'enforce', label:T('Hacerlo obligatorio con revisión de cumplimiento'), next:'close', delta:{quality:4, team:-6}, domains:['operations'], carry:{flags:['compliance_heavy']}},
        {id:'peer-champions', when:{roles:['team_leader','admin']}, label:T('Nombrar a dos personas del equipo como referentes y medir en 30 días'), next:'close', delta:{quality:6, team:4}, domains:['leadership'], carry:{flags:['peer_champions']}},
        {id:'teach-by-example', when:{roles:['employee']}, label:T('Mostrar en tus propias entregas cómo ahorra retrabajo'), next:'close', delta:{quality:4, team:2}, domains:['leadership']},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre del mes 5: ¿el estándar sobrevive si tú no estás?')},
  ],
};

export const SEASON_05: readonly AuthoredChapter[] = Object.freeze([S05_C1, S05_C2, S05_C3]);
