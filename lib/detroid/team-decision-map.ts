import {choiceEligible, replay, type Command, type Scenario} from './engine.ts';
import {MONTHLY_CATALOG} from '../prisma-evolution/narrative/catalog.ts';
import {replaySeason} from '../prisma-evolution/narrative/season-runtime.ts';
import {projectCausalGraph} from '../prisma-evolution/causal-graph.ts';
import type {StoredAttempt} from '../prisma-evolution/narrative/season-service.ts';
import type {AuthoredChapter} from '../prisma-evolution/narrative/types.ts';
import type {ChapterResolver} from '../prisma-evolution/narrative/history.ts';

/** Independent, manager-facing allowlist. Never serialize Scenario, Command or Event. */
export type TeamDecisionMapSnapshot = {
  source: 'synthetic_preview_v1' | 'authorized_corporate_map_v1' | 'authorized_individual_season_map_v1';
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

/**
 * Synthetic preview exercises every IMPLEMENTED month/chapter in the published
 * narrative manifest; 7 months was just the original design example.
 * No unpublished chapter text, future choices or real employee records are used.
 * A new implemented month is picked up automatically without modifying this UI.
 */
export function syntheticPlannedMonthsMap(): TeamDecisionMapSnapshot {
  const monthly = MONTHLY_CATALOG.filter(month=>
    month.status==='implemented' && month.chapterKeys.length>0);
  if(!monthly.length)throw Error('MONTHLY_CATALOG_EMPTY');
  const chapters=monthly.flatMap(month=>month.chapterKeys.map((chapterKey,index)=>({
    chapterKey,index,month:month.month,
  })));
  const scenarioNodes:Scenario['nodes']=[];
  for(let i=0;i<chapters.length;i++){
    const next=i===chapters.length-1?'completed':'practice_'+(i+1);
    scenarioNodes.push({id:'practice_'+i,title:'Práctica '+(i+1),choices:[
      {id:'chosen_'+i,label:'Tomó una decisión en la práctica '+(i+1),
        next,delta:{progress:1},
        ...(i===0&&chapters.length>9?
          {later:[{at:'practice_9',delta:{progress:2}}]}:{})},
      {id:'other_a_'+i,label:'HIDDEN_UNCHOSEN_A_'+i,next:'alt_a_'+i,delta:{progress:0}},
      {id:'other_b_'+i,label:'HIDDEN_UNCHOSEN_B_'+i,next:'alt_b_'+i,delta:{progress:0}},
      {id:'ineligible_'+i,label:'HIDDEN_BLOCKED_'+i,next:'alt_c_'+i,
        delta:{progress:0},minimumMetrics:{progress:10000}},
    ]});
    for(const letter of ['a','b','c']){
      scenarioNodes.push({id:'alt_'+letter+'_'+i,title:'HIDDEN_FUTURE_'+i,
        choices:[],terminal:true});
    }
  }
  scenarioNodes.push({id:'completed',title:'Fin',choices:[],terminal:true});
  const scenario:Scenario={id:'synthetic_timeline',version:1,
    start:'practice_0',initial:{progress:0},nodes:scenarioNodes};
  // All preview dates are illustrative: the last implemented month is Oct 2026.
  const dates=monthly.map((_,i)=>new Date(Date.UTC(2026,9-(monthly.length-1-i),15,12)).toISOString().slice(0,7));
  const recordedAt=chapters.map(chapter=>{
    const monthIndex=monthly.findIndex(m=>m.month===chapter.month);
    const day=String(3+Math.min(chapter.index,5)*4).padStart(2,'0');
    return dates[monthIndex]+'-'+day+'T12:00:00.000Z';
  });
  const commands:Command[]=chapters.map((_,i)=>({
    requestId:'synthetic_'+i,node:'practice_'+i,choice:'chosen_'+i,
    reason:'Decisión de ejemplo para validar el diseño.',
    confidence:60,assistance:'independent',
  }));
  return projectTeamDecisionMap({scenario,commands,recordedAt,
    memberLabel:'Colaborador ficticio',
    source:'synthetic_preview_v1',
  });
}

/** Compatibility alias for old preview tests; no longer limits the preview to 7 months. */
export function syntheticSevenMonthMap(): TeamDecisionMapSnapshot {
  return syntheticPlannedMonthsMap();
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

/**
 * A real individual's played Prisma Evolution chapters, not their future routes.
 * Story month M01..M12 comes from the authored narrative, NOT a fabricated date.
 * The caller must obtain this StoredAttempt through an authorized private RPC.
 */
export function projectSharedIndividualSeasonMap(
  attempt: StoredAttempt, memberLabel:string,
  arc: readonly AuthoredChapter[], resolve:ChapterResolver,
): TeamDecisionMapSnapshot {
  if(!memberLabel.trim()||memberLabel.length>100||!attempt.runs.length)
    throw Error('INVALID_TEAM_MAP_INPUT');
  const played=replaySeason(arc,attempt,resolve);
  const graph=projectCausalGraph(played,'es-MX');
  if(graph.nodes.length>5000)throw Error('TEAM_MAP_TOO_LARGE');
  const realNodes:TeamDecisionMapSnapshot['realNodes']=[];
  const realEdges:TeamDecisionMapSnapshot['realEdges']=[];
  const silhouettes:TeamDecisionMapSnapshot['silhouettes']=[];
  const months=new Set<string>();
  const nodeIds=new Map<string,string>();
  for(const item of graph.nodes){
    const month='M'+String(item.month).padStart(2,'0');
    const id='r'+(realNodes.length+1);
    nodeIds.set(item.id,id);
    months.add(month);
    const p=played[item.stage-1];
    const event=p?.state.events[item.sequence-1];
    const scene=p?.compiled.scenario.nodes.find(n=>n.id===event?.node);
    if(!event||!scene||!scene.choices.some(c=>c.id===event.choice))
      throw Error('INVALID_TEAM_MAP_EVENT');
    realNodes.push({id,sequence:realNodes.length+1,month,title:item.title,
      choice:item.choice,observedCauseSequences:[]});
    scene.choices.filter(c=>c.id!==event.choice&&choiceEligible(c,event.before))
      .forEach((_,slot)=>silhouettes.push({id:'s'+realNodes.length+'_'+slot,from:id,month}));
    if(realNodes.length>1){
      const previous=graph.nodes[realNodes.length-2];
      realEdges.push({from:'r'+(realNodes.length-1),to:id,
        kind:previous.stage===item.stage?'chosen':'chronological'});
    }
  }
  for(const edge of graph.edges.filter(e=>e.kind==='carry')){
    const from=nodeIds.get(edge.from),to=nodeIds.get(edge.to);
    if(!from||!to)continue;
    if(!realEdges.some(e=>e.from===from&&e.to===to&&e.kind==='observed_cause'))
      realEdges.push({from,to,kind:'observed_cause'});
    const target=realNodes.find(node=>node.id===to)!;
    const cause=Number(from.slice(1));
    if(!target.observedCauseSequences.includes(cause))target.observedCauseSequences.push(cause);
  }
  return {source:'authorized_individual_season_map_v1',memberLabel,
    decisions:realNodes.length,months:[...months],realNodes,realEdges,silhouettes};
}
