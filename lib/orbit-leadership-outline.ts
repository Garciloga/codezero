import type {LeadershipPerson} from './leadership-progress';
export type LeadershipOutlineNode={id:string;name:string;percent:number|null;children:LeadershipOutlineNode[];limited:boolean;detached:boolean};
/** Layout only. Every input person must already be authorized by leadershipProgress/RLS. */
export function leadershipOutline(people:readonly LeadershipPerson[],viewerId:string,maxDepth=8){
 const byId=new Map(people.filter(p=>p.user_id!==viewerId).map(p=>[p.user_id,p]));
 const children=new Map<string,LeadershipPerson[]>();
 for(const person of byId.values())if(person.reports_to&&byId.has(person.reports_to)){
  const list=children.get(person.reports_to)??[];list.push(person);children.set(person.reports_to,list);
 }
 const depth=Number.isFinite(maxDepth)?Math.max(1,Math.min(12,Math.trunc(maxDepth))):8;
 const seen=new Set<string>();
 function visit(person:LeadershipPerson,level:number):LeadershipOutlineNode|null{
  if(seen.has(person.user_id))return null;seen.add(person.user_id);
  const next=children.get(person.user_id)??[];
  const percent=typeof person.percent==='number'&&Number.isFinite(person.percent)&&person.percent>=0&&person.percent<=100?person.percent:null;
  return {id:person.user_id,name:person.display_name,percent,
   children:level<depth?next.flatMap(p=>{const node=visit(p,level+1);return node?[node]:[];}):[],limited:level>=depth&&next.length>0,detached:false};
 }
 const roots:LeadershipOutlineNode[]=[];
 for(const person of byId.values())if(!person.reports_to||person.reports_to===viewerId||!byId.has(person.reports_to)){
  const root=visit(person,1);if(root)roots.push(root);
 }
 // Disconnected/cyclic records remain discoverable; no unauthorized ancestor is invented.
 for(const person of byId.values())if(!seen.has(person.user_id)){const root=visit(person,1);if(root)roots.push({...root,detached:true});}
 return roots;
}
