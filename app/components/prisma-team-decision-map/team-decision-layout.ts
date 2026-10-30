import type {TeamDecisionMapSnapshot} from '../../../lib/detroid/team-decision-map';

export type Point = {x:number;y:number};
export type PositionedSilhouette = TeamDecisionMapSnapshot['silhouettes'][number] & Point;
export type MonthColumn = {month:string;x:number;decisions:number;firstIndex:number};

const LEFT=140, TOP=145, COLUMN=290, ROW=148;
export const MAP_NODE_WIDTH=156;
export const MAP_NODE_HEIGHT=56;

/**
 * Deterministic layout from the already-sanitized DTO.
 * Columns = observed months; within each month, actual decisions stack vertically.
 * Unchosen choices are anonymous visual leaves only, never traversed or expanded.
 */
export function teamDecisionLayout(snapshot: TeamDecisionMapSnapshot) {
  const months = snapshot.months;
  const monthColumn = new Map(months.map((month,index)=>[month,index]));
  const seen = new Map<string,number>();
  const positions = new Map<string,Point>();
  const columns:MonthColumn[] = months.map((month,index)=>({
    month,x:LEFT+index*COLUMN,decisions:0,firstIndex:-1,
  }));
  snapshot.realNodes.forEach((node,index)=>{
    const monthIndex=monthColumn.get(node.month);
    if(monthIndex===undefined)throw Error('INVALID_MONTH_LAYOUT');
    const current=seen.get(node.month)??0;
    seen.set(node.month,current+1);
    if(columns[monthIndex].firstIndex===-1)columns[monthIndex].firstIndex=index;
    columns[monthIndex].decisions++;
    positions.set(node.id,{x:LEFT+monthIndex*COLUMN,y:TOP+current*ROW});
  });
  const silhouettes:PositionedSilhouette[]=[];
  const offsets=new Map<string,number>();
  for(const silhouette of snapshot.silhouettes){
    const origin=positions.get(silhouette.from);
    if(!origin||!months.includes(silhouette.month))throw Error('INVALID_SILHOUETTE_LAYOUT');
    const slot=offsets.get(silhouette.from)??0;
    offsets.set(silhouette.from,slot+1);
    silhouettes.push({...silhouette,
      x:origin.x+108+Math.floor(slot/2)*37,
      y:origin.y+(slot%2===0?-42:42),
    });
  }
  const maxRows=Math.max(1,...columns.map(column=>column.decisions));
  return {positions,columns,silhouettes,
    width:Math.max(800,LEFT*2+(months.length-1)*COLUMN+145),
    height:TOP+maxRows*ROW+72,
  };
}

/** Render a bounded window of observed months; never reconstruct alternative routes. */
export function windowTeamDecisionMap(snapshot:TeamDecisionMapSnapshot,start:number,count=6):TeamDecisionMapSnapshot{
  const total=snapshot.months.length;
  const size=Number.isSafeInteger(count)?Math.min(12,Math.max(1,count)):6;
  const first=Number.isSafeInteger(start)?Math.max(0,Math.min(start,Math.max(0,total-1))):0;
  const months=snapshot.months.slice(first,first+size);
  const visible=new Set(months);
  const realNodes=snapshot.realNodes.filter(node=>visible.has(node.month));
  const ids=new Set(realNodes.map(node=>node.id));
  return {...snapshot,months,realNodes,decisions:realNodes.length,
    realEdges:snapshot.realEdges.filter(edge=>ids.has(edge.from)&&ids.has(edge.to)),
    silhouettes:snapshot.silhouettes.filter(item=>visible.has(item.month)&&ids.has(item.from))};
}
