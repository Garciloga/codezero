/**
 * Season 07 · "Revisión semestral" — month 7 of the catalog.
 * A reflective month whose situations are built from the accumulated record:
 * the semester's own patterns (blame, transparency, rushing, care for the team)
 * decide which conversations happen. Pairs with semesterReview() in season-runtime.
 */
import type {AuthoredChapter,FutureHook} from './types.ts';

const T = (es: string, en?: string) => (en ? {'es-MX': es, en} : {'es-MX': es});

const HOOK_ROTATION: FutureHook = {id:'m8-rotation-offer', month:8, summary:T('Te ofrecen una rotación temporal a otro puesto.','You are offered a temporary rotation to another role.')};
const HOOK_STRETCH: FutureHook = {id:'m12-stretch-goal', month:12, summary:T('El objetivo de desarrollo del semestre se evalúa en el caso integrador.','The semester development goal is assessed in the capstone.')};

export const SEASON_07_ID = 'pe-s07-semestre';
const blamePattern = {flag:'blame_culture'};
const transparent = {any:[{flag:'proactive_transparency'},{flag:'self_reported'},{flag:'trust_rebuilt'}]};

export const S07_C1: AuthoredChapter = {
  key:'pe-s07-c1', seasonId:SEASON_07_ID, order:1, contentVersion:1, status:'published',
  title:T('La conversación de desempeño','The performance conversation'),
  competencies:['recibir retroalimentación','autoevaluación con evidencia','responsabilidad'],
  initial:{trust:55, capacity:55, budget:90, risk:20, evidence:15, team:55, margin:50, quality:60},
  initialWhen:[
    {when:{flag:'retro_habit'}, delta:{evidence:5}},
    {when:{flag:'quality_fragile'}, delta:{quality:-6}},
  ],
  start:'evidence',
  nodes:[
    {id:'evidence', kind:'decision', title:T('Tu revisión semestral es en dos días. Tienes acceso a tu historial de decisiones.'),
      choices:[
        {id:'pattern-search', label:T('Buscar patrones: qué tipo de decisión repetiste y con qué efecto'), next:'feedback', nextWhen:[{when:blamePattern, next:'blame-mirror'},{when:transparent, next:'recognition'}], delta:{evidence:10}, domains:['leadership']},
        {id:'best-moments', label:T('Elegir tus tres mejores momentos'), next:'feedback', nextWhen:[{when:blamePattern, next:'blame-mirror'},{when:transparent, next:'recognition'}], delta:{trust:2}, domains:['leadership']},
      ]},
    {id:'blame-mirror', kind:'event', when:blamePattern,
      title:T('Tu líder muestra dos momentos en que atribuiste un problema a otra área. Pregunta qué ves en común.'),
      choices:[
        {id:'name-pattern', label:T('Reconocer el patrón y proponer cómo detectarlo antes'), next:'feedback', delta:{trust:6, evidence:4}, domains:['leadership','ethics'], carry:{clearFlags:['blame_culture'], flags:['blame_pattern_owned'], lesson:T('Nombrar un patrón propio es el primer paso para dejar de repetirlo.')}},
        {id:'justify', label:T('Explicar que en ambos casos la otra área tenía razón de culpa'), next:'feedback', delta:{trust:-4}, domains:['leadership']},
      ]},
    {id:'recognition', kind:'event', when:transparent,
      title:T('Tu líder destaca que informaste problemas antes de que te obligaran. Pregunta si quieres ampliar responsabilidad.'),
      choices:[
        {id:'accept-scope', label:T('Aceptar con un objetivo concreto y medible'), next:'feedback', delta:{capacity:-4, trust:4}, domains:['leadership'], carry:{flags:['scope_grown']}},
        {id:'consolidate', label:T('Pedir consolidar primero lo que ya llevas'), next:'feedback', delta:{team:3}, domains:['leadership']},
      ]},
    {id:'feedback', kind:'decision', title:T('La conversación termina con una crítica que no esperabas: “decides rápido, pero explicas poco tus razones”.'),
      choices:[
        {id:'ask-example', label:T('Pedir un ejemplo concreto y qué esperaría ver'), next:'close', delta:{evidence:6}, domains:['leadership']},
        {id:'defend-speed', label:T('Defender que la velocidad fue necesaria'), next:'close', delta:{trust:-3}, domains:['leadership']},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: escribe la crítica con tus palabras y qué harás distinto.')},
  ],
};

export const S07_C2: AuthoredChapter = {
  key:'pe-s07-c2', seasonId:SEASON_07_ID, order:2, contentVersion:1, status:'published',
  title:T('Dar retroalimentación','Giving feedback'),
  competencies:['retroalimentación específica','conversaciones difíciles','desarrollo de otros'],
  initial:{trust:55, capacity:55, budget:90, risk:20, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[{when:{flag:'just_culture'}, delta:{team:5}}],
  start:'peer',
  startByRole:{team_leader:'direct-report', admin:'leader-review'},
  nodes:[
    {id:'peer', kind:'decision', when:{roles:['employee']},
      title:T('Raúl te pide retroalimentación honesta sobre cómo trabaja con Soporte.'),
      choices:[
        {id:'sbi', label:T('Describir una situación, el comportamiento y su impacto, sin juicios'), next:'close', delta:{trust:4}, domains:['leadership'], carry:{relations:{raul:1}}},
        {id:'soften', label:T('Decir que todo está bien'), next:'close', delta:{}, domains:['leadership'], carry:{lesson:T('Evitar la retroalimentación protege la relación hoy y la daña mañana.')}},
      ]},
    {id:'direct-report', kind:'decision', when:{roles:['team_leader']},
      title:T('Una persona de tu equipo cumple métricas pero trata con dureza a clientes como Paula.'),
      choices:[
        {id:'behavior-and-impact', label:T('Hablar del comportamiento y su impacto con ejemplos, y acordar seguimiento'), next:'close', delta:{team:4, trust:3}, domains:['leadership','customer'], carry:{relations:{paula:1}}},
        {id:'metrics-shield', label:T('Dejarlo pasar porque cumple metas'), next:'close', delta:{trust:-4}, domains:['leadership']},
      ]},
    {id:'leader-review', kind:'decision', when:{roles:['admin']},
      title:T('Debes evaluar a los líderes. Uno tiene los mejores números y la mayor rotación.'),
      choices:[
        {id:'balanced-scorecard', label:T('Evaluar resultados y cómo se lograron, con datos de rotación'), next:'close', delta:{team:5, evidence:4}, domains:['leadership','finance']},
        {id:'numbers-win', label:T('Premiar los números'), next:'close', delta:{margin:3, team:-6}, domains:['finance']},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿la persona sabe exactamente qué cambiar?')},
  ],
};

export const S07_C3: AuthoredChapter = {
  key:'pe-s07-c3', seasonId:SEASON_07_ID, order:3, contentVersion:1, status:'published',
  title:T('Plan del segundo semestre','Second-half plan'),
  competencies:['plan de desarrollo','elección de rutas profesionales','compromiso medible'],
  initial:{trust:55, capacity:55, budget:90, risk:20, evidence:15, team:55, margin:50, quality:60},
  start:'choose-goal',
  nodes:[
    {id:'choose-goal', kind:'decision', title:T('Define un objetivo de desarrollo para los próximos seis meses.'),
      choices:[
        {id:'deepen-role', label:T('Profundizar en tu puesto actual con un objetivo medible'), next:'close', delta:{}, domains:['leadership'], carry:{flags:['path_deepen'], hooks:[HOOK_STRETCH]}},
        {id:'explore-role', label:T('Explorar otro puesto en el mes 8'), next:'close', delta:{}, domains:['leadership'], carry:{flags:['path_explore'], hooks:[HOOK_ROTATION, HOOK_STRETCH]}},
        {id:'close-gap', when:{any:[{flag:'blame_pattern_owned'},{flag:'quality_fragile'},{flag:'audit_finding_moderate'}]}, label:T('Cerrar la brecha que más te costó este semestre'), next:'close', delta:{}, domains:['leadership'], carry:{flags:['path_gap'], hooks:[HOOK_STRETCH]}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre del mes 7: tu objetivo, cómo lo medirás y quién te ayudará.')},
  ],
};

export const SEASON_07: readonly AuthoredChapter[] = Object.freeze([S07_C1, S07_C2, S07_C3]);
