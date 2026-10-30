import {choiceEligible, replay, type Command, type Scenario} from './engine.ts';

/** Independent, manager-facing allowlist. Never serialize Scenario, Command or Event. */
export type TeamDecisionMapSnapshot = {
  source: 'synthetic_preview_v1' | 'authorized_corporate_map_v1';
  memberLabel: string;
  decisions: number;
  months: string[];
  realNodes: Array<{
    id: string;
    sequence: number;
    month: string;
    title: string;
    choice: string;
    observedCauseSequences: number[];
  }>;
  realEdges: Array<{from: string; to: string; kind: 'chosen' | 'chronological' | 'observed_cause'}>;
  silhouettes: Array<{id: string; from: string; month: string}>;
};

/**
 * Run server-side ONLY, after authorization and lookup of the immutable scenario revision.
 * recordedAt must come from the trusted corporate event journal, NOT browser input.
 * Every anonymous rectangle corresponds to an eligible *immediate* choice at an
 * already visited decision. Never infer successors or claim hypothetical future
 * eligibility. IDs are presentation-only, never source scenario IDs.
 */
export function projectTeamDecisionMap(input: {
  scenario: Scenario;
  commands: Command[];
  recordedAt: readonly string[];
  memberLabel: string;
  source: TeamDecisionMapSnapshot['source'];
}): TeamDecisionMapSnapshot {
  const {scenario,commands,recordedAt,memberLabel,source} = input;
  if (!['synthetic_preview_v1','authorized_corporate_map_v1'].includes(source) ||
      !memberLabel.trim() || memberLabel.length > 100 ||
      commands.length !== recordedAt.length ||
      recordedAt.some((date,index) => !/^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])T/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        (index > 0 && date < recordedAt[index-1]))) {
    throw Error('INVALID_TEAM_MAP_INPUT');
  }
  const state = replay(scenario,commands);
  const scenes = new Map(scenario.nodes.map(node => [node.id,node]));
  const realNodes: TeamDecisionMapSnapshot['realNodes'] = [];
  const silhouettes: TeamDecisionMapSnapshot['silhouettes'] = [];
  const realEdges: TeamDecisionMapSnapshot['realEdges'] = [];
  const months = new Set<string>();
  for (const event of state.events) {
    const scene = scenes.get(event.node);
    const chosen = scene?.choices.find(c => c.id === event.choice);
    if (!scene || !chosen) throw Error('INVALID_TEAM_MAP_EVENT');
    const month = recordedAt[event.sequence-1].slice(0,7);
    const id = 'r' + event.sequence;
    months.add(month);
    const causes = [...new Set(event.triggered
      .map(key => Number(key.split('-')[0]))
      .filter(n => Number.isSafeInteger(n) && n >= 1 && n < event.sequence))];
    realNodes.push({
      id, sequence: event.sequence, month, title: scene.title,
      choice: chosen.label, observedCauseSequences: causes,
    });
    if (event.sequence > 1) realEdges.push({from:'r'+(event.sequence-1),to:id,kind:'chosen'});
    for (const cause of causes) {
      realEdges.push({from:'r'+cause,to:id,kind:'observed_cause'});
    }
    // Evaluate eligibility from the historical recorded "before" metrics, not
    // from today's/current metrics or an editorially listed possibility.
    scene.choices
      .filter(option => option.id !== event.choice && choiceEligible(option,event.before))
      .forEach((_option,index) => silhouettes.push({id:'s'+event.sequence+'_'+index,from:id,month}));
  }
  return {source,memberLabel,decisions:realNodes.length,months:[...months],realNodes,realEdges,silhouettes};
}

/** This fixture never contains an employee or an actual organization record. */
export function syntheticSevenMonthMap(): TeamDecisionMapSnapshot {
  const months = ['2026-04','2026-05','2026-06','2026-07','2026-08','2026-09','2026-10'];
  const counts = [3,3,3,3,3,3,4];
  const titles = [
    'Diagnóstico inicial','Evaluar prioridades','Organizar el trabajo',
    'Detectar riesgos','Consultar perspectivas','Responder al cliente',
    'Analizar datos','Resolver una tensión','Documentar un acuerdo',
    'Coordinar entregables','Adaptar la estrategia','Revisar resultados',
    'Priorizar recursos','Gestionar expectativas','Colaborar entre áreas',
    'Evaluar consecuencias','Sostener una decisión','Revisar indicadores',
    'Liderar una reunión','Atender un imprevisto','Resolver un conflicto','Plan de continuidad',
  ];
  const chosenLabels = [
    'Analizó el contexto','Definió los objetivos','Planificó las tareas',
    'Reconoció un riesgo','Escuchó al equipo','Respondió con evidencia',
    'Contrastó los datos','Concilió alternativas','Confirmó el acuerdo',
    'Coordinó la ejecución','Ajustó el enfoque','Revisó el impacto',
    'Asignó prioridades','Alineó expectativas','Buscó apoyo',
    'Verificó consecuencias','Mantuvo el compromiso','Observó tendencias',
    'Facilitó una solución','Reordenó recursos','Escaló el riesgo','Definió próximos pasos',
  ];
  const nodes: Scenario['nodes'] = [];
  for (let i=0;i<22;i++) {
    const next = i===21?'end':'phase_'+(i+1);
    nodes.push({id:'phase_'+i,title:titles[i],choices:[
      {id:'chosen_'+i,label:chosenLabels[i],next,delta:{score:1},
        ...(i===0?{later:[{at:'phase_9',delta:{score:2}}]}:{})},
      {id:'other_a_'+i,label:'HIDDEN_ALT_A_'+i,next:'alt_a_'+i,delta:{score:0}},
      {id:'other_b_'+i,label:'HIDDEN_ALT_B_'+i,next:'alt_b_'+i,delta:{score:0}},
      {id:'ineligible_'+i,label:'HIDDEN_INELIGIBLE_'+i,next:'alt_c_'+i,
       delta:{score:0},minimumMetrics:{score:1000}},
    ]});
    for (const letter of ['a','b','c']) {
      nodes.push({id:'alt_'+letter+'_'+i,title:'HIDDEN_FUTURE_'+letter+'_'+i,terminal:true,choices:[]});
    }
  }
  nodes.push({id:'end',title:'Fin',terminal:true,choices:[]});
  const scenario:Scenario={id:'synthetic_preview',version:1,start:'phase_0',initial:{score:0},nodes};
  const recordedAt = months.flatMap((month,monthIndex)=>
    Array.from({length:counts[monthIndex]},(_,index)=>
      month+'-'+String(5+index*7).padStart(2,'0')+'T12:00:00.000Z'));
  const commands:Command[]=titles.map((_,i)=>({
    requestId:'demo_'+i,node:'phase_'+i,choice:'chosen_'+i,
    reason:'Decisión simulada para vista de ejemplo.',confidence:60,assistance:'independent',
  }));
  return projectTeamDecisionMap({
    scenario,commands,recordedAt,memberLabel:'Colaborador de ejemplo',source:'synthetic_preview_v1',
  });
}


/**
 * Corporate laboratory adapter: a team assignment has ONE shared state, not
 * independent personal simulations. Only the target participant's submitted
 * decisions are presented; green links are chronological, never fabricated
 * as direct scenario transitions across other members' turns.
 *
 * Source arguments must be obtained from an authorized JWT/RLS team journal.
 * Never expose original audit, team command list or scenario to the browser.
 */
export function projectCorporateParticipantDecisionMap(input:{
  scenario:Scenario;
  decisions:readonly {userId:string;command:Command}[];
  audit:readonly {action:string;actorId:string;requestId:string;at:string}[];
  memberId:string;
  memberLabel:string;
}):TeamDecisionMapSnapshot {
  const {scenario,decisions,audit,memberId,memberLabel}=input;
  if(!memberId||!memberLabel.trim()||memberLabel.length>100||decisions.length>5000)
    throw Error('INVALID_TEAM_MAP_INPUT');
  const events=replay(scenario,decisions.map(d=>d.command)).events;
  const recorded=audit.filter(entry=>entry.action==='decide');
  if(recorded.length!==decisions.length)throw Error('INVALID_TEAM_MAP_AUDIT');
  const idByGlobalSequence=new Map<number,string>();
  const localSequence=new Map<number,number>();
  const scenes=new Map(scenario.nodes.map(node=>[node.id,node]));
  const realNodes:TeamDecisionMapSnapshot['realNodes']=[];
  const realEdges:TeamDecisionMapSnapshot['realEdges']=[];
  const silhouettes:TeamDecisionMapSnapshot['silhouettes']=[];
  const months=new Set<string>();
  for(let i=0;i<events.length;i++){
    const event=events[i],decision=decisions[i],entry=recorded[i];
    if(!entry||entry.requestId!==event.requestId||
       entry.actorId!==decision.userId||
       typeof entry.at!=='string'||
       !/^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])T/.test(entry.at)||
       !Number.isFinite(Date.parse(entry.at))||
       (i>0&&entry.at<recorded[i-1].at)){
       throw Error('INVALID_TEAM_MAP_AUDIT');
    }
    if(decision.userId!==memberId)continue;
    const scene=scenes.get(event.node),choice=scene?.choices.find(x=>x.id===event.choice);
    if(!scene||!choice)throw Error('INVALID_TEAM_MAP_EVENT');
    const number=realNodes.length+1,id='r'+number,month=entry.at.slice(0,7);
    idByGlobalSequence.set(event.sequence,id);
    localSequence.set(event.sequence,number);
    months.add(month);
    const causes=[...new Set(event.triggered.map(key=>Number(key.split('-')[0])))
      .values()].filter(n=>localSequence.has(n)&&n<event.sequence)
      .map(n=>localSequence.get(n)!);
    realNodes.push({id,sequence:number,month,title:scene.title,
      choice:choice.label,observedCauseSequences:causes});
    if(number>1)realEdges.push({from:'r'+(number-1),to:id,kind:'chronological'});
    for(const cause of causes){
      realEdges.push({from:'r'+cause,to:id,kind:'observed_cause'});
    }
    scene.choices.filter(option=>option.id!==choice.id&&choiceEligible(option,event.before))
      .forEach((_option,slot)=>silhouettes.push({id:'s'+number+'_'+slot,from:id,month}));
  }
  return {source:'authorized_corporate_map_v1',memberLabel,decisions:realNodes.length,
    months:[...months],realNodes,realEdges,silhouettes};
}
