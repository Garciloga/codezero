/**
 * Retrospectiva complementaria: lee DOS intentos propios ya validados.
 * Nunca fusiona ni reescribe sus comandos, versiones, métricas o causalidad.
 * Las conexiones se proyectan por carril; no hay relaciones causales inventadas
 * entre el núcleo transversal y la especialidad.
 */
import type {CareerPositionKey} from '../../career-guidance.ts';
import type {Locale} from '../narrative/types.ts';
import type {ReplayedChapter} from '../narrative/season-runtime.ts';
import {PRISMA_ARC} from '../narrative/arc.ts';
import {text} from '../narrative/compiler.ts';
import {projectCausalGraph} from '../causal-graph.ts';
import {positionChronology} from './chronology.ts';
import {
  TRANSVERSAL_CHAPTERS, SPECIALIST_CHAPTERS, COMPLEMENTARY_MONTHS,
  CHAPTERS_PER_TRACK_MONTH, COMBINED_POSITION_CHAPTERS, type ComplementaryTrack,
} from './complementary-curriculum.ts';

function finishedPrefix(played: readonly ReplayedChapter[]) {
  const completed = played.filter(row => row.state.finished);
  if (completed.length < played.length-1) throw new Error('INVALID_COMPLEMENTARY_HISTORY');
  return completed;
}
function assertTransversal(played:readonly ReplayedChapter[]) {
  if (played.length > TRANSVERSAL_CHAPTERS) throw new Error('INVALID_TRANSVERSAL_HISTORY');
  played.forEach((row,i)=>{
    if(row.chapter.key!==PRISMA_ARC[i]?.key ||
       row.chapter.seasonId!==PRISMA_ARC[i]?.seasonId ||
       !Number.isSafeInteger(row.chapter.contentVersion) ||
       (i<played.length-1 && !row.state.finished))
      throw new Error('INVALID_TRANSVERSAL_HISTORY');
  });
}
function visitedChapter(row:ReplayedChapter, ordinal:number, track:ComplementaryTrack, locale:Locale) {
  return {
    key:row.chapter.key,
    order:ordinal,
    track,
    title:text(row.chapter.title,locale),
    decisions:row.state.events.map(event=>{
      const scene=row.compiled.scenario.nodes.find(n=>n.id===event.node);
      return {
        node:event.node,
        title:scene?.title??event.node,
        choice:scene?.choices.find(c=>c.id===event.choice)?.label??event.choice,
        consequences:event.triggered.length,
      };
    }),
  };
}

export function complementaryPersonalChronology(
  position: CareerPositionKey,
  transversal:readonly ReplayedChapter[],
  specialist:readonly ReplayedChapter[],
  locale:Locale='es-MX',
) {
  assertTransversal(transversal);
  // Enforces exact specialist position, order, immutability and no future skips.
  positionChronology(position,specialist,locale);
  const old=finishedPrefix(transversal), role=finishedPrefix(specialist);
  const coreGraph=projectCausalGraph(old,locale), roleGraph=projectCausalGraph(role,locale);
  const finishedCount=old.length+role.length;
  const months=Array.from({length:COMPLEMENTARY_MONTHS},(_,idx)=>{
    const month=idx+1,start=idx*CHAPTERS_PER_TRACK_MONTH;
    const core=old.slice(start,start+CHAPTERS_PER_TRACK_MONTH);
    const specific=role.slice(start,start+CHAPTERS_PER_TRACK_MONTH);
    const coreChapters=core.map((row,i)=>visitedChapter(row,start+i+1,'transversal',locale));
    const specialistChapters=specific.map((row,i)=>visitedChapter(row,start+i+1,'specialist',locale));
    const decisions=[...core,...specific].reduce((n,p)=>n+p.state.events.length,0);
    return {
      month,
      chaptersCompleted:core.length+specific.length,
      chaptersTotal:6,
      monthCompleted:core.length===3&&specific.length===3,
      transversalCompleted:core.length,
      specialistCompleted:specific.length,
      decisions,
      // No future chapter titles, actions or hooks are included.
      transversalChapters:coreChapters,
      specialistChapters,
    };
  });

  const remapStage=(stage:number,track:ComplementaryTrack)=>{
    const month=Math.floor((stage-1)/CHAPTERS_PER_TRACK_MONTH);
    const slot=(stage-1)%CHAPTERS_PER_TRACK_MONTH;
    return month*6 + (track==='transversal'?0:3) + slot +1;
  };
  const nodes=[
    ...coreGraph.nodes.map(n=>({...n,id:'transversal:'+n.id,track:'transversal' as const,stage:remapStage(n.stage,'transversal')})),
    ...roleGraph.nodes.map(n=>({...n,id:'specialist:'+n.id,track:'specialist' as const,stage:remapStage(n.stage,'specialist')})),
  ];
  const edges=[
    ...coreGraph.edges.map(e=>({...e,from:'transversal:'+e.from,to:'transversal:'+e.to,track:'transversal' as const})),
    ...roleGraph.edges.map(e=>({...e,from:'specialist:'+e.from,to:'specialist:'+e.to,track:'specialist' as const})),
  ];
  const causalConnections=edges.filter(e=>e.kind==='carry'&&e.crossChapter).length;
  const graphMonths=Array.from(new Set(nodes.map(n=>n.month))).sort((a,b)=>a-b)
    .map(month=>({month,stages:Array.from(new Set(nodes.filter(n=>n.month===month).map(n=>n.stage))).sort((a,b)=>a-b)}));
  const pending=new Map<number,number>();
  for (const row of [...coreGraph.pendingByMonth,...roleGraph.pendingByMonth])
    pending.set(row.month,(pending.get(row.month)??0)+row.count);
  const pendingByMonth=[...pending.entries()].sort(([a],[b])=>a-b).map(([month,count])=>({month,count}));

  return {
    position,
    curriculum:'transversal_plus_specialist' as const,
    chaptersTotal:COMBINED_POSITION_CHAPTERS,
    chaptersCompleted:finishedCount,
    completionPercent:Math.round(100*finishedCount/COMBINED_POSITION_CHAPTERS),
    transversal:{chaptersTotal:TRANSVERSAL_CHAPTERS,chaptersCompleted:old.length,
      completionPercent:Math.round(100*old.length/TRANSVERSAL_CHAPTERS)},
    specialist:{chaptersTotal:SPECIALIST_CHAPTERS,chaptersCompleted:role.length,
      completionPercent:Math.round(100*role.length/SPECIALIST_CHAPTERS)},
    months,
    causalConnections,
    decisions:nodes.length,
    // Causal graph represents only visited decisions and separate causal lanes.
    graph:{nodes,edges,months:graphMonths,pendingByMonth,causalConnections,trackCount:2,
      crossTrackCausalEdges:0,
      pendingFutureContentsExposed:false},
    finishedProgram:finishedCount===COMBINED_POSITION_CHAPTERS,
    notCompetencyEvidence:true,
    notJobPerformance:true,
    // Prevent treating quantitative simulation telemetry as employee evaluation.
    basis:'fictional_simulation' as const,
  };
}
export type ComplementaryPersonalChronology=ReturnType<typeof complementaryPersonalChronology>;
