import type {CommandPerson} from './organization-command';

export type LiveNodeKind='organization'|'team'|'person'|'skill';
export type LiveNode={id:string;kind:LiveNodeKind;label:string;detail:string;x:number;y:number;personId?:string;skillKey?:string;href?:string|null};
export type LiveEdge={id:string;source:string;target:string;kind:'structure'|'membership'|'evidence'};
export type LiveGraph={
 nodes:LiveNode[];edges:LiveEdge[];width:number;height:number;
 peopleShown:number;peopleOmitted:number;skillsShown:number;teamsShown:number;
};
const LIMIT_PEOPLE=36;
const LIMIT_TEAMS=12;
const LIMIT_SKILLS=14;
const MIN_REVIEWED_EVIDENCE=3;
const asText=(v:string)=>v.trim().slice(0,140);
/**
 * Builds a visual projection exclusively from existing, server-authorized
 * organization command records. Never generate causal claims or synthetic people.
 *
 * Security: a person without a server-provided href is not included, even if
 * the caller accidentally supplies that row. The data source already applies
 * membership, hierarchy and team-grant checks before constructing href.
 */
export function buildEnterpriseLiveGraph(
 organizationName:string,
 people:readonly CommandPerson[],
 teams:readonly {id:string;name:string}[],
):LiveGraph {
 const authorized=people.filter(p=>typeof p.href==='string'&&p.href.startsWith('/teams/')&&p.href.includes('/person/')&&!p.cycle)
  .sort((a,b)=>a.name.localeCompare(b.name,'es')||a.id.localeCompare(b.id));
 const shown=authorized.slice(0,LIMIT_PEOPLE);
 const byId=new Map(shown.map(p=>[p.id,p]));
 const teamUse=new Set(shown.flatMap(p=>p.teamIds));
 const selectedTeams=teams.filter(t=>teamUse.has(t.id))
  .sort((a,b)=>a.name.localeCompare(b.name,'es')||a.id.localeCompare(b.id)).slice(0,LIMIT_TEAMS);
 const teamSet=new Set(selectedTeams.map(t=>t.id));
 const skillCounts=new Map<string,{name:string;count:number}>();
 for(const p of shown){
  for(const skill of p.skills??[]){
   if(skill.count<MIN_REVIEWED_EVIDENCE||skill.level<1||skill.level>4||!skill.key)continue;
   const old=skillCounts.get(skill.key);
   skillCounts.set(skill.key,{name:skill.name,count:(old?.count??0)+1});
  }
 }
 const skillRows=[...skillCounts.entries()].sort((a,b)=>b[1].count-a[1].count||a[1].name.localeCompare(b[1].name,'es')).slice(0,LIMIT_SKILLS);
 const skillSet=new Set(skillRows.map(([key])=>key));
 const height=Math.max(570,shown.length*94+130,skillRows.length*94+130,selectedTeams.length*110+130);
 const center=(i:number,count:number,spacing:number)=>height/2-(count-1)*spacing/2+i*spacing;
 const nodes:LiveNode[]=[
  {id:'org',kind:'organization',label:asText(organizationName),detail:'Organización en sesión',x:85,y:height/2},
  ...selectedTeams.map((t,i)=>({id:'team:'+t.id,kind:'team' as const,label:asText(t.name),detail:'Equipo visible',x:365,y:center(i,selectedTeams.length,110)})),
  ...shown.map((p,i)=>({id:'person:'+p.id,kind:'person' as const,label:asText(p.name),detail:asText(p.position??'Puesto no definido'),x:680,y:center(i,shown.length,94),personId:p.id,href:p.href})),
  ...skillRows.map(([key,v],i)=>({id:'skill:'+key,kind:'skill' as const,label:asText(v.name),detail:v.count+' persona(s) con evidencia suficiente',x:1090,y:center(i,skillRows.length,94),skillKey:key})),
 ];
 const edges:LiveEdge[]=[];
 const edgeIds=new Set<string>();
 function add(source:string,target:string,kind:LiveEdge['kind']){
  const id=source+'>'+target+'|'+kind;
  if(!edgeIds.has(id)){edgeIds.add(id);edges.push({id,source,target,kind});}
 }
 for(const team of selectedTeams)add('org','team:'+team.id,'structure');
 for(const person of shown){
  const me='person:'+person.id;
  const links=person.teamIds.filter(id=>teamSet.has(id));
  for(const id of links)add('team:'+id,me,'membership');
  if(person.parentId&&byId.has(person.parentId))add('person:'+person.parentId,me,'structure');
  if(!links.length&&(!person.parentId||!byId.has(person.parentId)))add('org',me,'structure');
  for(const skill of person.skills??[]){
   if(skillSet.has(skill.key)&&skill.count>=MIN_REVIEWED_EVIDENCE&&skill.level>=1&&skill.level<=4)add(me,'skill:'+skill.key,'evidence');
  }
 }
 return {nodes,edges,width:1310,height,peopleShown:shown.length,
  peopleOmitted:Math.max(0,authorized.length-shown.length),skillsShown:skillRows.length,teamsShown:selectedTeams.length};
}
