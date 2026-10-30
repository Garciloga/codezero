import type {Member} from './organization-metrics.ts';
import type {HomeInsights} from './home-insights.ts';
import {dashboardAvailability} from './dashboard-availability.ts';
import {assignedProgressSummary} from './home-dashboard.ts';
export type CommandSkill={key:string;name:string;level:number;expected:number|null;count:number};
export type CommandPerson={id:string;name:string;role:Member['role'];position:string|null;parentId:string|null;outsideParent:boolean;depth:number|null;cycle:boolean;teamIds:string[];targetTitle?:string|null;learningRoute?:string|null;href:string|null;completed:number|null;total:number|null;percent:number|null;skills:CommandSkill[]|null};
export type OrganizationCommand={organizationId:string;name:string;readAt:string;period:'all'|'30'|'90';viewerId?:string;viewerRole?:Member['role'];people:CommandPerson[];teams:{id:string;name:string}[];errors:string[]};
/** Traverse only the authorized set. Cycles remain marked; no hierarchy is repaired or reparented. */
export function commandHierarchy(members:readonly Pick<Member,'user_id'|'reports_to'>[]){
 const byId=new Map(members.map(m=>[m.user_id,m])),depths=new Map<string,number|null>();
 for(const member of members){
  if(depths.has(member.user_id))continue;
  const path:string[]=[],seen=new Set<string>();let id:string|null=member.user_id,base=-1,invalid=false;
  while(id&&byId.has(id)){
   if(depths.has(id)){const depth=depths.get(id)!;invalid=depth===null;base=depth??-1;break;}
   if(seen.has(id)){invalid=true;break;}
   seen.add(id);path.push(id);id=byId.get(id)!.reports_to;
  }
  for(let i=path.length-1;i>=0;i--)depths.set(path[i],invalid?null:++base);
 }
 return members.map(m=>({id:m.user_id,parentId:m.reports_to&&byId.has(m.reports_to)?m.reports_to:null,outsideParent:Boolean(m.reports_to&&!byId.has(m.reports_to)),depth:depths.get(m.user_id)??null,cycle:depths.get(m.user_id)===null}));
}
/** Explicit safe projection. Scope is the intersection of RPC directory and RLS membership rows. */
export function organizationCommandData({org,name,viewer,role,directory,people,insights,grants,teamMembers,grantError=false,careerRows=[],careerError=false,period='all'}:{org:string;name:string;viewer:string;role:Member['role'];directory:readonly Member[];people:readonly Member[];insights:HomeInsights;grants:readonly {team_id:string}[];teamMembers:readonly {team_id:string;user_id:string}[];grantError?:boolean;careerRows?:readonly {user_id:string;career_target_title:string|null;learning_route_title:string|null}[];careerError?:boolean;period?:OrganizationCommand['period']}):OrganizationCommand{
 if(insights.organizationId!==org)throw Error('COMMAND_SCOPE_MISMATCH');
 const allowed=new Set(people.filter(p=>p.active).map(p=>p.user_id));
 const roster=directory.filter(p=>p.active&&allowed.has(p.user_id));
 const hierarchy=new Map(commandHierarchy(roster).map(p=>[p.id,p]));
 const careers=new Map(careerRows.filter(p=>allowed.has(p.user_id)).map(p=>[p.user_id,p]));
 const available=dashboardAvailability(insights.errors),rows=new Map(insights.rows.map(r=>[r.user_id,r]));
 const teamIds=new Set(insights.teams.map(t=>t.id));
 const personTeams=new Map<string,Set<string>>();for(const m of teamMembers)if(allowed.has(m.user_id)&&teamIds.has(m.team_id)){if(!personTeams.has(m.user_id))personTeams.set(m.user_id,new Set());personTeams.get(m.user_id)!.add(m.team_id);}
 const granted=new Set(grantError?[]:grants.map(g=>g.team_id));
 const out:OrganizationCommand={organizationId:org,name,readAt:insights.readAt,period,viewerId:viewer,viewerRole:role,people:roster.map(p=>{
  const row=rows.get(p.user_id),h=hierarchy.get(p.user_id)!;
  return {id:p.user_id,name:p.display_name,role:p.role,position:p.job_title??null,parentId:h.parentId,outsideParent:h.outsideParent,depth:h.depth,cycle:h.cycle,teamIds:[...(personTeams.get(p.user_id)??[])],targetTitle:careers.get(p.user_id)?.career_target_title??null,learningRoute:careers.get(p.user_id)?.learning_route_title??null,href:['owner','admin'].includes(role)||p.user_id===viewer||p.reports_to===viewer||[...(personTeams.get(p.user_id)??[])].some(id=>granted.has(id))?'/teams/'+encodeURIComponent(org)+'/person/'+encodeURIComponent(p.user_id):null,completed:available.progress&&row?row.completed:null,total:available.progress&&row?row.total:null,percent:available.progress&&row?row.percent:null,skills:available.evidence&&row?row.competencies.map(c=>({key:c.key,name:c.name,level:c.level,expected:c.expected,count:c.count})):null};
 }),teams:[],errors:[...insights.errors,...(grantError?['grants']:[]),...(careerError?['career-target']:[])]};
 const visibleTeams=new Set(out.people.flatMap(p=>p.teamIds));
 out.teams=insights.teams.filter(team=>visibleTeams.has(team.id)).map(t=>({id:t.id,name:t.name}));
 return out;
}
export function commandSummary(people:readonly CommandPerson[]){
 const progress=assignedProgressSummary(people.map(p=>({total:p.total??0,percent:p.percent})));
 const known=people.every(p=>p.total!==null&&p.completed!==null);
 const measured=people.flatMap(p=>(p.skills??[]).filter(c=>c.count>=3));
 return {people:people.length,assigned:known?progress.assigned:null,measured:known?progress.measured:null,percent:known?progress.average:null,completed:known?people.reduce((n,p)=>n+p.completed!,0):null,total:known?people.reduce((n,p)=>n+p.total!,0):null,gaps:people.every(p=>p.skills!==null)?measured.filter(c=>c.expected!==null&&Number.isInteger(c.expected)&&c.expected>=0&&c.expected<=4&&c.level<c.expected).length:null,measuredSkills:people.every(p=>p.skills!==null)?measured.length:null};
}
export function commandScene(people:readonly CommandPerson[],spatial=false){
 const min=people.length?Math.min(...people.map(p=>p.depth??0)):0,levels=new Map<number,number>();
 const positions=people.map(person=>{const depth=person.depth??0,index=levels.get(depth)??0;levels.set(depth,index+1);return {id:person.id,x:24+index*256,y:24+(depth-min)*224,z:spatial?(depth-min)*24:0};});
 const byId=new Map(positions.map(p=>[p.id,p]));
 const edges=people.flatMap(person=>{const a=person.parentId?byId.get(person.parentId):null,b=byId.get(person.id);if(!a||!b||person.cycle)return [];const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;return [{id:a.id+':'+b.id,x:a.x+112,y:a.y+150,z:a.z,length:Math.hypot(dx,dy,dz),rotateZ:Math.atan2(dy,dx),rotateY:-Math.atan2(dz,Math.hypot(dx,dy))}];});
 return {positions,edges,width:Math.max(350,...positions.map(p=>p.x+250)),height:Math.max(300,...positions.map(p=>p.y+215))};
}
