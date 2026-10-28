import type {TreeWindow} from './tree-projection';

export type CausalPresentation = 'all' | 'focused' | 'hidden';
export type CausalConnection = {
  from: number;
  to: number;
  causeSequence: number;
  related: boolean;
};

/** Presentation of recorded causal links only. Never infers an edge from adjacency,
 * simulated metrics or a future scenario. The authorized window is the sole input. */
export function projectCausalPresentation(
  window: Pick<TreeWindow,'nodes'|'links'>,
  selected: number,
  mode: CausalPresentation,
): {total: number; related: number; connections: CausalConnection[]} {
  const visible = new Set(window.nodes.map(({index})=>index));
  const unique = new Set<string>();
  const recorded: CausalConnection[] = [];
  for(const link of window.links){
    if(link.kind!=='observed_cause'||!Number.isSafeInteger(link.from)||!Number.isSafeInteger(link.to)||
      !visible.has(link.from)||!visible.has(link.to)||link.from>=link.to||
      !Number.isSafeInteger(link.causeSequence)||link.causeSequence===null||link.causeSequence<1)continue;
    const key=link.from+':'+link.to;
    if(unique.has(key))continue;
    unique.add(key);
    recorded.push({from:link.from,to:link.to,causeSequence:link.causeSequence,
      related:link.from===selected||link.to===selected});
  }
  const related=recorded.filter(link=>link.related).length;
  const connections=mode==='hidden'?[]:mode==='focused'?recorded.filter(link=>link.related):recorded;
  return {total:recorded.length,related,connections};
}
