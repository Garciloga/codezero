import type {SupabaseClient} from '@supabase/supabase-js';
import {readWorkspacePages} from './workspace-pages.ts';
import type {CompetencyEvidence} from './competency-matrix.ts';
type Snapshot={observed_at?:string;profile_version?:number|null;competencies?:{key:string;level:number;count:number}[]};
export type TrainingAssignment={organization_id:string;user_id:string;activity_key:string;activity_id:number|string;title:string;created_at:string;due_at:string|null;reinforcement_before:Snapshot|null;reinforcement_after:Snapshot|null};
export type AssignmentCatalog={id:number|string;content_key:string};
export async function readAssignedTraining(client:SupabaseClient,userId:string,org:string){
 const assignments=await readWorkspacePages<TrainingAssignment>((start,end)=>client.from('learning_assignments').select('organization_id,user_id,activity_key,activity_id,title,created_at,due_at,reinforcement_before,reinforcement_after').eq('organization_id',org).eq('user_id',userId).eq('activity_type','route_unit').order('activity_key').range(start,end));
 if(assignments.error)return {assignments:[] as TrainingAssignment[],catalog:[] as AssignmentCatalog[],error:assignments.error};
 const rows=assignments.data??[];
 if(rows.some(r=>r.user_id!==userId||r.organization_id!==org))return {assignments:[] as TrainingAssignment[],catalog:[] as AssignmentCatalog[],error:new Error('ASSIGNMENTS_UNAVAILABLE')};
 const ids=[...new Set(rows.map(r=>String(r.activity_id)).filter(id=>/^[1-9][0-9]*$/.test(id)))];
 if(!ids.length)return {assignments:rows,catalog:[] as AssignmentCatalog[],error:null};
 const catalog=await readWorkspacePages<AssignmentCatalog>((start,end)=>client.from('learning_activity_catalog').select('id,content_key').in('id',ids).eq('active',true).order('id').range(start,end));
 return {assignments:rows,catalog:catalog.data??[],error:catalog.error};
}
export function assignedTrainingItems(input:{assignments:TrainingAssignment[];catalog:AssignmentCatalog[];evidence:CompetencyEvidence[];activities:{key:string;route:string}[];userId:string;org:string;route:string;now:number}){
 const catalog=new Map(input.catalog.map(c=>[String(c.id),c.content_key]));
 const activities=new Map(input.activities.map(a=>[a.key,a]));
 return input.assignments.filter(a=>a.user_id===input.userId&&a.organization_id===input.org).map(assignment=>{
  const key=catalog.get(String(assignment.activity_id)),activity=key?activities.get(key):null;
  const baseline=Date.parse(assignment.reinforcement_before?.observed_at??assignment.created_at);
  const submitted=Boolean(key)&&Number.isFinite(baseline)&&input.evidence.some(e=>e.user_id===input.userId&&e.organization_id===input.org&&e.activity_key===key&&Date.parse(e.observed_at)>=baseline);
  const state:'reviewed'|'submitted'|'pending'|'unavailable'=assignment.reinforcement_after?'reviewed':submitted?'submitted':activity?'pending':'unavailable';
  const due=assignment.due_at?Date.parse(assignment.due_at):NaN;
  let href:string|null=null;
  if(activity){const query=new URLSearchParams({organization_id:input.org,route:activity.route==='common'?input.route:activity.route,activity:activity.key});href='/role-training?'+query.toString()+'#'+encodeURIComponent(activity.key);}
  return {...assignment,state,href,overdue:state==='pending'&&Number.isFinite(due)&&due<input.now,dueOrder:Number.isFinite(due)?due:Infinity};
 }).sort((a,b)=>({pending:0,unavailable:1,submitted:2,reviewed:3}[a.state]-{pending:0,unavailable:1,submitted:2,reviewed:3}[b.state])||a.dueOrder-b.dueOrder||a.activity_key.localeCompare(b.activity_key));
}
export function assignmentDueDate(value:string|null,locale:string){
 if(!value||!Number.isFinite(Date.parse(value)))return null;
 return new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'America/Mexico_City'}).format(new Date(value));
}

export function assignmentDateKey(value:string|null){
 if(!value||!Number.isFinite(Date.parse(value)))return null;
 const parts=new Intl.DateTimeFormat('en',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'America/Mexico_City'}).formatToParts(new Date(value));
 const part=(name:string)=>parts.find(p=>p.type===name)?.value;
 return `${part('year')}-${part('month')}-${part('day')}`;
}
