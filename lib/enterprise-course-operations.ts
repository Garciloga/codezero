import type {OrganizationCommand} from './organization-command.ts';

/** A server-side view of the course-assignment module, intersected with the
 * already-authorized, openable Suite 360 roster. The existing SQL RPC remains
 * authoritative for all writes and performs its own organization_access checks. */
export type EnterpriseCoursePanel={
 courses:{id:string;title:string}[];
 people:{id:string;name:string}[];
 teams:{id:string;name:string}[];
 assignments:{id:string;memberId:string;memberName:string;courseTitle:string;dueAt:string;read:number;total:number;status:'done'|'in_progress'|'not_started'|'overdue'}[];
 today:string;
};
type Source={
 courses:readonly {id:string;title:string}[];
 people:readonly {user_id:string;name:string}[];
 teams:readonly {id:string;name:string}[];
 assignments:readonly {id:string;user_id:string;name:string;course_title:string;due_at:string;read:number;total:number;status:EnterpriseCoursePanel['assignments'][number]['status']}[];
};
export function projectEnterpriseCoursePanel(command:Pick<OrganizationCommand,'organizationId'|'people'|'teams'>,source:Source,today:string):EnterpriseCoursePanel{
 const visible=new Set(command.people.filter(p=>typeof p.href==='string'&&p.href.startsWith('/teams/'+encodeURIComponent(command.organizationId)+'/person/')&&!p.cycle).map(p=>p.id));
 const people=source.people.filter(p=>visible.has(p.user_id)).map(p=>({id:p.user_id,name:p.name})).slice(0,500);
 const manageable=new Set(people.map(p=>p.id));
 const teams=new Set(command.teams.map(t=>t.id));
 const courses=source.courses.filter(p=>p&&p.id&&p.title).map(p=>({id:p.id,title:p.title})).slice(0,150);
 return {courses,people,teams:source.teams.filter(t=>teams.has(t.id)).map(t=>({id:t.id,name:t.name})).slice(0,100),today,
  assignments:source.assignments.filter(a=>manageable.has(a.user_id)).slice(0,12).map(a=>({
   id:a.id,memberId:a.user_id,memberName:a.name,courseTitle:a.course_title,dueAt:a.due_at,
   read:a.read,total:a.total,status:a.status,
  }))};
}
