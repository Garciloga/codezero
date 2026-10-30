/**
 * Season 08 · "Explorar otro puesto" — month 8 of the catalog.
 * The playable month is a bridge case lived from a perspective adjacent to the
 * participant's role; exploreChapter() lets them replay earlier chapters as another
 * role without touching the main attempt. Nothing here changes a real role.
 */
import type {AuthoredChapter,FutureHook} from './types.ts';

const T = (es: string, en?: string) => (en ? {'es-MX': es, en} : {'es-MX': es});

const HOOK_ROLE_INSIGHT: FutureHook = {id:'m12-role-insight', month:12, summary:T('Lo que viste desde otro puesto se pone a prueba en el caso integrador.','What you saw from another role is tested in the capstone.')};

export const SEASON_08_ID = 'pe-s08-explorar';

export const S08_C1: AuthoredChapter = {
  key:'pe-s08-c1', seasonId:SEASON_08_ID, order:1, contentVersion:1, status:'published',
  title:T('Intereses y evidencia','Interests and evidence'),
  competencies:['autoconocimiento','lectura de otros puestos','decisión de carrera informada'],
  initial:{trust:55, capacity:55, budget:90, risk:20, evidence:10, team:55, margin:50, quality:60},
  start:'interest',
  nodes:[
    {id:'interest', kind:'decision', title:T('Antes de explorar, revisas qué decisiones del año disfrutaste y cuáles evitaste.'),
      choices:[
        {id:'look-at-record', label:T('Mirar tu historial: en qué dimensiones decidiste mejor y con más gusto'), next:'shadow', nextWhen:[{when:{hook:'m8-rotation-offer'}, next:'rotation-offer'}], delta:{evidence:10}, domains:['leadership']},
        {id:'follow-title', label:T('Elegir el puesto que suena mejor'), next:'shadow', nextWhen:[{when:{hook:'m8-rotation-offer'}, next:'rotation-offer'}], delta:{}, domains:['leadership'],
          carry:{lesson:T('Un título no dice qué decisiones tendrás que tomar cada día.')}},
      ]},
    {id:'rotation-offer', kind:'event', when:{hook:'m8-rotation-offer'},
      title:T('Como pediste en el mes 7, te ofrecen rotar cuatro semanas. Tu equipo actual queda una persona corto.'),
      choices:[
        {id:'plan-handover', label:T('Aceptar y dejar un plan de cobertura acordado con tu equipo'), next:'close', delta:{evidence:5, team:2}, domains:['leadership'], carry:{resolveHooks:['m8-rotation-offer'], flags:['rotation_done'], hooks:[HOOK_ROLE_INSIGHT]}},
        {id:'decline-now', label:T('Posponerla hasta que el equipo esté estable'), next:'close', delta:{team:4}, domains:['leadership'], carry:{resolveHooks:['m8-rotation-offer']}},
      ]},
    {id:'shadow', kind:'decision', title:T('Sin rotación formal, puedes acompañar a alguien de otro puesto una semana.'),
      choices:[
        {id:'shadow-week', label:T('Acompañar y anotar qué decisiones toma y con qué información'), next:'close', delta:{evidence:6, capacity:-3}, domains:['leadership'], carry:{flags:['shadowed_role'], hooks:[HOOK_ROLE_INSIGHT]}},
        {id:'skip-shadow', label:T('No hay tiempo este mes'), next:'close', delta:{}, domains:['operations']},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿qué evidencia tienes de que ese puesto te interesa?')},
  ],
};

export const S08_C2: AuthoredChapter = {
  key:'pe-s08-c2', seasonId:SEASON_08_ID, order:2, contentVersion:1, status:'published',
  title:T('Caso puente','Bridge case'),
  competencies:['empatía de rol','criterio transferible','decidir con otra responsabilidad'],
  initial:{trust:55, capacity:55, budget:90, risk:20, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[{when:{any:[{flag:'rotation_done'},{flag:'shadowed_role'}]}, delta:{evidence:6}}],
  // Bridge: each role lives the dilemma of the adjacent role.
  start:'as-leader',
  startByRole:{team_leader:'as-admin', admin:'as-frontline'},
  nodes:[
    {id:'as-leader', kind:'decision', when:{roles:['employee']},
      title:T('Esta semana cubres a tu líder. Dos personas piden el mismo día libre y Lumen tiene entrega.'),
      choices:[
        {id:'transparent-criteria', label:T('Decidir con un criterio explícito y explicárselo a ambas'), next:'debrief', delta:{team:4, trust:2}, domains:['leadership']},
        {id:'first-come', label:T('Darle el día a quien lo pidió primero, sin más'), next:'debrief', delta:{team:-2}, domains:['leadership']},
      ]},
    {id:'as-admin', kind:'decision', when:{roles:['team_leader']},
      title:T('Cubres a Dirección. Tu propio equipo pide refuerzo y otra área también: sólo hay presupuesto para una.'),
      choices:[
        {id:'portfolio-criteria', label:T('Decidir con datos de ambas áreas, aunque pierda la tuya'), next:'debrief', delta:{evidence:6, trust:3}, domains:['leadership','finance']},
        {id:'favor-own', label:T('Favorecer a tu equipo porque lo conoces mejor'), next:'debrief', delta:{team:3, trust:-4}, domains:['leadership']},
      ]},
    {id:'as-frontline', kind:'decision', when:{roles:['admin']},
      title:T('Pasas un día en soporte. El control de doble aprobación que aprobaste retrasa una respuesta urgente a Paula.'),
      choices:[
        {id:'feel-the-cost', label:T('Seguir el control y anotar cuánto cuesta en tiempo real'), next:'debrief', delta:{evidence:8}, domains:['operations','leadership']},
        {id:'bypass-own-rule', label:T('Saltártelo: tú lo aprobaste'), next:'debrief', delta:{risk:6}, domains:['ethics'], carry:{lesson:T('Si quien diseña un control lo salta, nadie lo respetará.')}},
      ]},
    {id:'debrief', kind:'decision', title:T('De vuelta en tu puesto: ¿qué cambia en cómo trabajas con ese rol?'),
      choices:[
        {id:'concrete-change', label:T('Un cambio concreto en cómo le pides o le das información'), next:'close', delta:{trust:4}, domains:['leadership'], carry:{flags:['bridge_insight']}},
        {id:'nothing-changes', label:T('Nada; fue interesante'), next:'close', delta:{}, domains:['leadership']},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: describe una decisión que ahora entiendes mejor del otro puesto.')},
  ],
};

export const S08_C3: AuthoredChapter = {
  key:'pe-s08-c3', seasonId:SEASON_08_ID, order:3, contentVersion:1, status:'published',
  title:T('Revisar la exploración','Reviewing the exploration'),
  competencies:['síntesis','decisión de ruta profesional'],
  initial:{trust:55, capacity:55, budget:90, risk:20, evidence:15, team:55, margin:50, quality:60},
  start:'decide-route',
  nodes:[
    {id:'decide-route', kind:'decision', title:T('Con lo que viste, ¿qué haces con tu ruta? (Esto no cambia tu puesto real.)'),
      choices:[
        {id:'stay-and-grow', label:T('Quedarte y llevar lo aprendido a tu puesto'), next:'close', delta:{}, domains:['leadership'], carry:{flags:['route_stay']}},
        {id:'prepare-move', label:T('Preparar una transición con un plan de práctica'), next:'close', delta:{}, domains:['leadership'], carry:{flags:['route_move']}},
        {id:'keep-exploring', label:T('Explorar otro puesto más antes de decidir'), next:'close', delta:{}, domains:['leadership'], carry:{flags:['route_explore_more']}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre del mes 8: ¿qué evidencia sostiene tu decisión de ruta?')},
  ],
};

export const SEASON_08: readonly AuthoredChapter[] = Object.freeze([S08_C1, S08_C2, S08_C3]);
