/**
 * Prisma Evolution · Frente 4 — participant causal graph projection.
 *
 * Projects a replayed season (F2 runtime over the F1 engine) into a graph of
 * decisions the participant has ALREADY made, plus causal edges that link a
 * decision to a later decision whose availability depended on it (flag or
 * future hook planted earlier). Everything is recomputed from replay; nothing
 * is read from the client.
 *
 * Spoiler policy: unvisited nodes, unsurfaced hooks, rules, deltas and metrics
 * never leave this module. Pending futures are reported only as a count per
 * month, without summaries.
 */
import {text,matches} from './narrative/compiler.ts';
import type {ReplayedChapter} from './narrative/season-runtime.ts';
import type {AuthoredChapter,Condition,Locale,ParticipantContext,Carry} from './narrative/types.ts';

export const CHAPTERS_PER_MONTH = 3;

export type CausalNode = Readonly<{
  id: string;
  chapterKey: string;
  chapterTitle: string;
  /** 1-based chapter position inside the attempt (stage). */
  stage: number;
  /** Logical month (1–12) of the editorial catalog. */
  month: number;
  sequence: number;
  title: string;
  choice: string;
  kind: 'decision'|'event'|'recovery'|'close';
}>;

export type CausalEdge = Readonly<{
  from: string;
  to: string;
  kind: 'sequence'|'carry';
  /** True when cause and effect live in different chapters. */
  crossChapter: boolean;
  basis?: 'condition'|'observed-effect';
}>;

export type CausalGraph = Readonly<{
  nodes: readonly CausalNode[];
  edges: readonly CausalEdge[];
  months: readonly Readonly<{month: number; stages: readonly number[]}>[];
  /** Futures planted but not yet surfaced; no summaries by design. */
  pendingByMonth: readonly Readonly<{month: number; count: number}>[];
}>;

const nodeId = (stage: number, sequence: number) => 's' + stage + 'e' + sequence;

/** Only satisfied conditions in the actual compiled context provide a cause. */
function refs(cond: Condition|undefined, ctx:ParticipantContext, out = new Set<string>()): Set<string> {
  if (!cond || !matches(cond,ctx)) return out;
  if (cond.flag) out.add('flag:'+cond.flag);
  if (cond.notFlag) out.add('notFlag:'+cond.notFlag);
  if (cond.hook) out.add('hook:'+cond.hook);
  if (cond.relationAtLeast) out.add('relation:'+cond.relationAtLeast.who);
  if (cond.relationBelow) out.add('relation:'+cond.relationBelow.who);
  for (const c of [...(cond.all??[]),...(cond.any??[])]) refs(c,ctx,out);
  return out;
}

function authoredConditions(p:ReplayedChapter, node:string, choice:string): Set<string> {
  const out=new Set<string>(), n=p.chapter.nodes.find(x=>x.id===node);
  if(!n)return out;
  refs(n.when,p.context,out);
  const c=n.choices.find(x=>x.id===choice);
  refs(c?.when,p.context,out);
  // Follow the compiler's first matching, active target rule, not every possible rule.
  const rule=c?.nextWhen?.find(r=>matches(r.when,p.context)&&p.chapter.nodes.some(n=>n.id===r.next&&matches(n.when,p.context)));
  refs(rule?.when,p.context,out);
  return out;
}

export function projectCausalGraph(played: readonly ReplayedChapter[], locale: Locale = 'es-MX'): CausalGraph {
  const nodes:CausalNode[]=[],edges:CausalEdge[]=[];
  const origin=new Map<string,Set<string>>(),stages=new Map<string,number>(),edgeKeys=new Set<string>();
  let previous:string|null=null;
  const edge=(from:string,to:string,kind:'sequence'|'carry',basis?:'condition'|'observed-effect')=>{
    if(from===to)return;
    const key=kind+':'+from+':'+to;
    if(edgeKeys.has(key))return;
    edgeKeys.add(key);edges.push({from,to,kind,crossChapter:stages.get(from)!==stages.get(to),...(basis?{basis}:{})});
  };
  function carry(c:Carry|undefined,ids:Set<string>){
    if(!c)return;
    for(const f of c.clearFlags??[]){origin.delete('flag:'+f);if(ids.size)origin.set('notFlag:'+f,new Set(ids));}
    for(const f of c.flags??[]){origin.delete('notFlag:'+f);if(ids.size&&!origin.has('flag:'+f))origin.set('flag:'+f,new Set(ids));}
    for(const h of c.resolveHooks??[])origin.delete('hook:'+h);
    for(const h of c.hooks??[])if(ids.size&&!origin.has('hook:'+h.id))origin.set('hook:'+h.id,new Set(ids));
    for(const [who,value] of Object.entries(c.relations??{}))if(value!==0&&ids.size){const key='relation:'+who;origin.set(key,new Set([...(origin.get(key)??[]),...ids]));}
  }
  played.forEach((p,i)=>{
    const stage=i+1,month=Math.floor(i/CHAPTERS_PER_MONTH)+1;
    for(const e of p.state.events){
      const id=nodeId(stage,e.sequence),authored=p.chapter.nodes.find(n=>n.id===e.node);
      const scene=p.compiled.scenario.nodes.find(n=>n.id===e.node);
      stages.set(id,stage);
      nodes.push({id,chapterKey:p.chapter.key,chapterTitle:text(p.chapter.title,locale),stage,month,sequence:e.sequence,
        title:scene?.title??e.node,choice:scene?.choices.find(c=>c.id===e.choice)?.label??e.choice,kind:authored?.kind??'decision'});
      if(previous)edge(previous,id,'sequence');previous=id;
      for(const ref of authoredConditions(p,e.node,e.choice))for(const from of origin.get(ref)??[])edge(from,id,'carry','condition');
      // The engine records the exact source sequence/index of each triggered deferred effect.
      for(const key of e.triggered){
        const match=/^(\d+)-(\d+)$/.exec(key);if(!match)continue;
        const sequence=Number(match[1]),index=Number(match[2]);
        const source=p.state.events.find(x=>x.sequence===sequence);
        const effect=source&&p.compiled.scenario.nodes.find(n=>n.id===source.node)?.choices.find(c=>c.id===source.choice)?.later?.[index];
        const target=scene?.choices.find(c=>c.id===e.choice)?.next;
        if(source&&sequence<e.sequence&&effect?.at===target)edge(nodeId(stage,sequence),id,'carry','observed-effect');
      }
    }
    // The compiler folds carry only at chapter completion; do not invent causes within an active chapter.
    if(p.state.finished){
      for(const e of p.state.events)carry(p.compiled.choices.get(e.node+':'+e.choice)?.carry,new Set([nodeId(stage,e.sequence)]));
      for(const rule of p.chapter.outcomes??[]){
        const value=p.state.metrics[rule.metric];
        if((rule.atLeast===undefined||value>=rule.atLeast)&&(rule.below===undefined||value<rule.below)){
          const ids=new Set(p.state.events.filter(e=>e.before[rule.metric]!==e.after[rule.metric]).map(e=>nodeId(stage,e.sequence)));
          carry(rule.carry,ids);
        }
      }
    }
  });
  const pending=new Map<number,number>();for(const h of played.at(-1)?.worldAfter.hooks??[])pending.set(h.month,(pending.get(h.month)??0)+1);
  const months=new Map<number,Set<number>>();for(const n of nodes)(months.get(n.month)??months.set(n.month,new Set()).get(n.month)!).add(n.stage);
  return {nodes,edges,months:[...months].sort((a,b)=>a[0]-b[0]).map(([month,s])=>({month,stages:[...s].sort((a,b)=>a-b)})),
    pendingByMonth:[...pending].sort((a,b)=>a[0]-b[0]).map(([month,count])=>({month,count}))};
}

export type GraphWindow = Readonly<{fromStage: number; toStage: number; limit: number}>;

/**
 * Progressive loading: returns only the nodes in a stage window (bounded by
 * `limit`), the edges fully inside it, and boundary edges whose other end is
 * outside so the UI can draw an "off-screen cause" marker.
 */
export function graphWindow(graph: CausalGraph, w: GraphWindow) {
  const limit = Math.max(1, Math.min(500, Math.floor(w.limit)));
  const nodes = graph.nodes.filter(n => n.stage >= w.fromStage && n.stage <= w.toStage).slice(0, limit);
  const ids = new Set(nodes.map(n => n.id));
  return {
    nodes,
    edges: graph.edges.filter(e => ids.has(e.from) && ids.has(e.to)),
    boundary: graph.edges.filter(e => ids.has(e.from) !== ids.has(e.to)),
    truncated: graph.nodes.filter(n => n.stage >= w.fromStage && n.stage <= w.toStage).length > nodes.length,
  };
}

