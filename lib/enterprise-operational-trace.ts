import type {ProvenanceAtlas,ProvenanceLink,ProvenanceNode} from './enterprise-provenance-atlas.ts';

/**
 * Operational provenance is NOT a cause-and-effect prediction.
 * Input must originate from independently authorized, person-scoped RLS reads.
 * Only explicit foreign keys result in links: checkin.plan_id, event.project_id.
 * Session notes, reflections, project evidence and free-text discussions are excluded.
 */
export type OperationalCheckin={
  id:string;owner_id:string;plan_id:string;week_number:number;
  shared_with_manager:boolean;created_at:string;
};
export type OperationalMeeting={
  id:string;employee_id:string;manager_id:string;
  created_at:string;starts_at:string;status:string;
};
export type OperationalProject={
  id:string;assigned_to:string;assigned_by:string;
  title:string;state:string;created_at:string;
};
export type OperationalProjectEvent={
  id:number;project_id:string;action:string;
  from_state:string|null;to_state:string|null;occurred_at:string;
};
export type OperationalSources={
  checkins:'ready'|'unavailable';
  meetings:'ready'|'unavailable';
  projects:'ready'|'unavailable';
  projectEvents:'ready'|'unavailable';
};
export type OperationalData={
  checkins:readonly OperationalCheckin[]|null;
  meetings:readonly OperationalMeeting[]|null;
  projects:readonly OperationalProject[]|null;
  projectEvents:readonly OperationalProjectEvent[]|null;
};
const MAX_CHECKINS=12,MAX_MEETINGS=10,MAX_PROJECTS=8,MAX_EVENTS=18;
const MAX_TITLE=100;
function safeText(value:unknown,fallback:string){
  if(typeof value!=='string')return fallback;
  const cleaned=value.trim().replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,MAX_TITLE);
  return cleaned||fallback;
}
function recorded(date:unknown,asOf:number):date is string{
  return typeof date==='string'&&Number.isFinite(Date.parse(date))&&Date.parse(date)<=asOf;
}
function uniqueRecent<T extends {id:string|number}>(rows:readonly T[],date:(x:T)=>string,cap:number){
  const seen=new Set<string>();
  const unique:T[]=[];
  for(const row of [...rows].sort((a,b)=>date(b).localeCompare(date(a))||String(a.id).localeCompare(String(b.id)))){
    const id=String(row.id);
    if(seen.has(id))continue;
    seen.add(id);
    unique.push(row);
  }
  return {rows:unique.slice(0,cap),truncated:unique.length>cap};
}
export function addOperationalTrace(base:ProvenanceAtlas,info:{
  data:OperationalData;memberId:string;viewerId:string;asOf:string;
}):ProvenanceAtlas{
  const at=Date.parse(info.asOf);
  if(!Number.isFinite(at)||!info.memberId||!info.viewerId)throw Error('OPERATIONAL_TRACE_INPUT');
  const nodes:ProvenanceNode[]=[...base.nodes],links:ProvenanceLink[]=[...base.links];
  const existingPlanIds=new Set(nodes.filter(n=>n.kind==='plan').map(n=>n.id));
  let truncated=false;
  const sourceStatus:OperationalSources={
    checkins:info.data.checkins===null?'unavailable':'ready',
    meetings:info.data.meetings===null?'unavailable':'ready',
    projects:info.data.projects===null?'unavailable':'ready',
    projectEvents:info.data.projectEvents===null?'unavailable':'ready',
  };
  const eligibleCheckins=(info.data.checkins??[]).filter(c=>
    c&&typeof c.id==='string'&&c.owner_id===info.memberId&&c.shared_with_manager===true&&
    typeof c.plan_id==='string'&&Number.isInteger(c.week_number)&&c.week_number>=1&&c.week_number<=104&&
    recorded(c.created_at,at));
  const checkins=uniqueRecent(eligibleCheckins,c=>c.created_at,MAX_CHECKINS);
  truncated ||=checkins.truncated;
  for(const c of checkins.rows){
    const id='checkin:'+c.id;
    nodes.push({id,kind:'operation',source:'suite_growth_checkins',title:'Seguimiento semanal '+c.week_number,
      detail:'Registro compartido voluntariamente, asociado a un plan de desarrollo.',date:c.created_at});
    if(existingPlanIds.has('plan:'+c.plan_id)){
      links.push({from:'plan:'+c.plan_id,to:id,kind:'plan_checkin'});
    }
  }
  const eligibleMeetings=(info.data.meetings??[]).filter(m=>m&&
    typeof m.id==='string'&&m.employee_id===info.memberId&&
    (m.manager_id===info.viewerId||m.employee_id===info.viewerId)&&
    recorded(m.created_at,at));
  const meetings=uniqueRecent(eligibleMeetings,m=>m.created_at,MAX_MEETINGS);
  truncated ||=meetings.truncated;
  for(const m of meetings.rows){
    const status=safeText(m.status,'Sin estado');
    nodes.push({id:'meeting:'+m.id,kind:'operation',source:'suite_one_on_ones',
      title:'Reunión 1:1',detail:'Agenda visible únicamente para participantes · Estado: '+status,
      date:m.created_at});
  }
  const eligibleProjects=(info.data.projects??[]).filter(p=>p&&
    typeof p.id==='string'&&p.assigned_to===info.memberId&&
    (p.assigned_by===info.viewerId||p.assigned_to===info.viewerId)&&recorded(p.created_at,at));
  const projects=uniqueRecent(eligibleProjects,p=>p.created_at,MAX_PROJECTS);
  truncated ||=projects.truncated;
  const projectIds=new Set(projects.rows.map(p=>p.id));
  for(const p of projects.rows){
    nodes.push({id:'project:'+p.id,kind:'operation',source:'suite_enterprise_projects',
      title:'Proyecto: '+safeText(p.title,'Sin título'),
      detail:'Asignación de proyecto · Estado: '+safeText(p.state,'Sin estado'),
      date:p.created_at});
  }
  const eligibleEvents=(info.data.projectEvents??[]).filter(e=>e&&
    Number.isSafeInteger(e.id)&&e.id>=0&&projectIds.has(e.project_id)&&recorded(e.occurred_at,at));
  const events=uniqueRecent(eligibleEvents,e=>e.occurred_at,MAX_EVENTS);
  truncated ||=events.truncated;
  for(const e of events.rows){
    const id='project-event:'+e.id;
    nodes.push({id,kind:'operation',source:'suite_enterprise_project_events',
      title:'Evento de proyecto: '+safeText(e.action,'Cambio registrado'),
      detail:'Cambio de estado: '+safeText(e.from_state,'—')+' → '+safeText(e.to_state,'—'),
      date:e.occurred_at});
    links.push({from:'project:'+e.project_id,to:id,kind:'project_event'});
  }
  // Never connect attendance, plans or projects to PRISMA decisions without an
  // actual foreign key / explicitly recorded dependency.
  const ids=new Set(nodes.map(n=>n.id));
  return {...base,nodes,links:links.filter(l=>ids.has(l.from)&&ids.has(l.to)),
    operational:sourceStatus,truncated:{...base.truncated,operations:truncated}};
}
