import type {TreeWindow} from './tree-projection';
import {projectCausalPresentation} from './causal-visual.ts';

export type RecordedCausalNavigation = {
  from:number;
  to:number;
  fromTitle:string;
  toTitle:string;
  causeSequence:number;
};
/** Text/keyboard alternative for only the recorded causal links already within
 * an authorized, bounded TreeWindow. Never fabricates a missing endpoint. */
export function recordedCausalNavigation(
 window:Pick<TreeWindow,'nodes'|'links'>,
):RecordedCausalNavigation[] {
 const titleByIndex=new Map(window.nodes.map(({index,node})=>[index,node.title]));
 return projectCausalPresentation(window,-1,'all').connections.flatMap(link=>{
  const fromTitle=titleByIndex.get(link.from),toTitle=titleByIndex.get(link.to);
  if(typeof fromTitle!=='string'||typeof toTitle!=='string')return [];
  return [{from:link.from,to:link.to,fromTitle,toTitle,causeSequence:link.causeSequence}];
 });
}
