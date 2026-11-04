import type {TeamDecisionMapSnapshot} from './detroid/team-decision-map.ts';

type Decision = TeamDecisionMapSnapshot['realNodes'][number];
type Link = {from:string;to:string};

/**
 * Finds ONLY explicit observed_cause edges already present in a server-authorized
 * PRISMA replay projection. Chronological adjacency is NOT causality.
 * Never invent events, alternative labels or workplace outcomes.
 */
export type RecordedInfluence = {
  focusId:string|null;
  directBefore:Decision[];
  directAfter:Decision[];
  earlier:Decision[];
  later:Decision[];
  relatedIds:string[];
  relatedLinks:string[];
  crossMonthLinks:number;
};
export const recordedInfluenceKey=(from:string,to:string)=>from+'|'+to;
const bySequence=(a:Decision,b:Decision)=>a.sequence-b.sequence||a.id.localeCompare(b.id);

export function traceRecordedInfluence(snapshot:TeamDecisionMapSnapshot,focusId:string|null):RecordedInfluence{
  const empty:RecordedInfluence={
    focusId:null,directBefore:[],directAfter:[],earlier:[],later:[],
    relatedIds:[],relatedLinks:[],crossMonthLinks:0,
  };
  if(!focusId)return empty;
  const nodes=new Map<string,Decision>();
  for(const item of snapshot.realNodes){
    if(item&&typeof item.id==='string'&&Number.isSafeInteger(item.sequence)&&item.sequence>0)
      nodes.set(item.id,item);
  }
  if(!nodes.has(focusId))return empty;
  const links:Link[]=[];
  const seenLinks=new Set<string>();
  for(const edge of snapshot.realEdges){
    if(edge.kind!=='observed_cause'||edge.from===edge.to)continue;
    const from=nodes.get(edge.from),to=nodes.get(edge.to);
    if(!from||!to||from.sequence>=to.sequence)continue;
    const key=recordedInfluenceKey(edge.from,edge.to);
    if(seenLinks.has(key))continue;
    seenLinks.add(key);
    links.push({from:edge.from,to:edge.to});
  }
  const search=(back:boolean)=>{
    const found=new Set<string>();
    const queue=[focusId];
    for(let index=0;index<queue.length;index++){
      const at=queue[index];
      for(const edge of links){
        const next=back?(edge.to===at?edge.from:null):(edge.from===at?edge.to:null);
        if(next&&next!==focusId&&!found.has(next)){
          found.add(next);queue.push(next);
        }
      }
    }
    return found;
  };
  const earlierIds=search(true),laterIds=search(false);
  const related=new Set([focusId,...earlierIds,...laterIds]);
  const connected=links.filter(e=>related.has(e.from)&&related.has(e.to));
  const asDecisions=(ids:Iterable<string>)=>[...ids].map(id=>nodes.get(id)!).sort(bySequence);
  return {
    focusId,
    directBefore:asDecisions(new Set(links.filter(e=>e.to===focusId).map(e=>e.from))),
    directAfter:asDecisions(new Set(links.filter(e=>e.from===focusId).map(e=>e.to))),
    earlier:asDecisions(earlierIds),
    later:asDecisions(laterIds),
    relatedIds:[...related],
    relatedLinks:connected.map(e=>recordedInfluenceKey(e.from,e.to)),
    crossMonthLinks:connected.filter(e=>nodes.get(e.from)!.month!==nodes.get(e.to)!.month).length,
  };
}
