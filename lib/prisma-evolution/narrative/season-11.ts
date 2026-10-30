/**
 * Season 11 · "Liderar el cambio" — month 11 of the catalog.
 * Settles m11-control-fatigue and m11-post-crisis-change. Change resistance is
 * the one the history created; without it, the participant leads a change they
 * did not cause and must still earn adoption.
 */
import type {AuthoredChapter,FutureHook} from './types.ts';

const T = (es: string, en?: string) => (en ? {'es-MX': es, en} : {'es-MX': es});

const HOOK_CHANGE_LEGACY: FutureHook = {id:'m12-change-legacy', month:12, summary:T('El caso integrador comprueba si el cambio sobrevive sin ti.','The capstone checks whether the change survives without you.')};

export const SEASON_11_ID = 'pe-s11-cambio';

export const S11_C1: AuthoredChapter = {
  key:'pe-s11-c1', seasonId:SEASON_11_ID, order:1, contentVersion:1, status:'published',
  title:T('La resistencia','Resistance'),
  competencies:['diagnóstico de resistencia','escucha','rediseño participativo'],
  initial:{trust:55, capacity:55, budget:80, risk:20, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[
    {when:{flag:'fear_climate'}, delta:{team:-8}},
    {when:{flag:'peer_champions'}, delta:{team:5}},
    {when:{flag:'early_warning'}, delta:{risk:-4}},
  ],
  start:'signal',
  nodes:[
    {id:'signal', kind:'decision', unknowns:['si la resistencia es al cambio o a cómo se hizo'],
      title:T('Los indicadores muestran que el equipo hace lo mínimo con el proceso nuevo.'),
      choices:[
        {id:'listen-tour', label:T('Hablar uno a uno con quienes más lo evitan'), next:'new-change', nextWhen:[{when:{hook:'m11-control-fatigue'}, next:'control-bypass'},{when:{hook:'m11-post-crisis-change'}, next:'reform-pushback'}], delta:{evidence:10, capacity:-4}, domains:['leadership']},
        {id:'mandate', label:T('Recordar por escrito que es obligatorio'), next:'new-change', nextWhen:[{when:{hook:'m11-control-fatigue'}, next:'control-bypass'},{when:{hook:'m11-post-crisis-change'}, next:'reform-pushback'}], delta:{team:-6}, domains:['leadership'],
          carry:{lesson:T('Imponer un cambio que no se entiende produce cumplimiento aparente.')}},
      ]},
    {id:'control-bypass', kind:'event', when:{hook:'m11-control-fatigue'},
      title:T('El control de aprobación por Dirección del mes 4 se esquiva: el equipo divide las excepciones para quedar bajo el umbral.'),
      choices:[
        {id:'right-size', label:T('Rediseñar el control con el equipo: umbral por riesgo y aprobación rápida'), next:'close', delta:{risk:-6, team:6}, domains:['operations','leadership'], carry:{resolveHooks:['m11-control-fatigue','m11-post-crisis-change'], flags:['control_redesigned']}},
        {id:'punish-split', label:T('Sancionar a quien divida excepciones'), next:'close', delta:{risk:-2, team:-8}, domains:['ethics'], carry:{resolveHooks:['m11-control-fatigue','m11-post-crisis-change'], flags:['fear_climate']}},
      ]},
    {id:'reform-pushback', kind:'event', when:{hook:'m11-post-crisis-change'},
      title:T('La reforma tras la crisis triplicó los pasos de cada entrega. El equipo dice que la crisis la causó otra cosa.'),
      choices:[
        {id:'evidence-review', label:T('Revisar con el equipo qué pasos habrían evitado la crisis y retirar el resto'), next:'close', delta:{evidence:6, team:6, capacity:6}, domains:['leadership','operations'], carry:{resolveHooks:['m11-control-fatigue','m11-post-crisis-change'], flags:['reform_trimmed']}},
        {id:'hold-line', label:T('Mantener la reforma completa un trimestre más'), next:'close', delta:{team:-6, capacity:-6}, domains:['leadership'], carry:{resolveHooks:['m11-control-fatigue','m11-post-crisis-change']}},
      ]},
    {id:'new-change', kind:'decision', title:T('No hay un control fallido: el cambio es una herramienta nueva que eligió otra área y tú debes implantar.'),
      choices:[
        {id:'pilot-users', label:T('Elegir un grupo piloto que la adapte antes de extenderla'), next:'close', delta:{team:4, evidence:4}, domains:['leadership','operations']},
        {id:'big-bang', label:T('Implantarla a todos el mismo día'), next:'close', delta:{risk:8}, domains:['operations']},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿la resistencia te dio información que no tenías?')},
  ],
};

export const S11_C2: AuthoredChapter = {
  key:'pe-s11-c2', seasonId:SEASON_11_ID, order:2, contentVersion:1, status:'published',
  title:T('Influir sin autoridad','Influence without authority'),
  competencies:['influencia','alianzas','patrocinio'],
  initial:{trust:55, capacity:55, budget:80, risk:20, evidence:10, team:55, margin:50, quality:60},
  initialWhen:[{when:{flag:'bridge_insight'}, delta:{trust:5}}],
  start:'ally',
  startByRole:{admin:'sponsor'},
  nodes:[
    {id:'ally', kind:'decision', when:{roles:['employee','team_leader']},
      title:T('Necesitas que Comercial adopte el paso de estimación. Raúl no depende de ti.'),
      choices:[
        {id:'their-win', label:T('Mostrar a Raúl qué gana él: menos promesas rotas con sus clientes'), next:'close', delta:{trust:5}, domains:['commercial','leadership'], carry:{relations:{raul:2}}},
        {id:'escalate-up', label:T('Pedir a Dirección que lo ordene'), next:'close', delta:{trust:-2}, domains:['leadership'], carry:{relations:{raul:-1}}},
      ]},
    {id:'sponsor', kind:'decision', when:{roles:['admin']},
      title:T('Como patrocinador, el cambio necesita tu presencia visible, pero tu agenda está llena.'),
      choices:[
        {id:'visible-sponsor', label:T('Bloquear una hora semanal para acompañar el cambio en persona'), next:'close', delta:{capacity:-4, team:6}, domains:['leadership']},
        {id:'delegate-sponsor', label:T('Delegarlo en un líder y pedir reportes'), next:'close', delta:{team:-2}, domains:['leadership']},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre: ¿por qué la otra persona te apoyó o no?')},
  ],
};

export const S11_C3: AuthoredChapter = {
  key:'pe-s11-c3', seasonId:SEASON_11_ID, order:3, contentVersion:1, status:'published',
  title:T('Que sobreviva sin ti','Making it last'),
  competencies:['sostenibilidad del cambio','transferencia'],
  initial:{trust:55, capacity:55, budget:80, risk:20, evidence:15, team:55, margin:50, quality:60},
  start:'handoff',
  nodes:[
    {id:'handoff', kind:'decision', title:T('En un mes cambias de responsabilidades. ¿Qué dejas para que el cambio no dependa de ti?'),
      choices:[
        {id:'owner-and-metric', label:T('Un responsable, una métrica y una revisión trimestral'), next:'close', delta:{evidence:5}, domains:['leadership','operations'], carry:{flags:['change_institutionalized'], hooks:[HOOK_CHANGE_LEGACY]}},
        {id:'good-docs', label:T('Documentación completa'), next:'close', delta:{evidence:3}, domains:['operations'], carry:{hooks:[HOOK_CHANGE_LEGACY]}},
      ]},
    {id:'close', kind:'close', terminal:true, choices:[], title:T('Cierre del mes 11: ¿qué cambio del año sigue vivo sin que nadie lo empuje?')},
  ],
};

export const SEASON_11: readonly AuthoredChapter[] = Object.freeze([S11_C1, S11_C2, S11_C3]);
