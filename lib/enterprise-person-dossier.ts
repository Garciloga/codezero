import {timelineMonths} from './enterprise-evidence-timeline.ts';
import {PROVENANCE_COMPETENCIES} from './enterprise-provenance-atlas.ts';

/** No opinions on performance. A reviewed practice record is never a job rating. */
export type PersonEvidenceRow={
 id:string;organization_id:string;user_id:string;observed_at:string;
 review_source:string;kind:string;critical_errors:unknown;competency_scores:unknown;
};
export type PersonReviewMonth={month:string;reviews:number;skills:number;types:{exercise:number;deliverable:number;project:number;capstone:number}};
export type PersonDossier={
 organizationId:string;memberId:string;viewerId:string;asOf:string;
 evidence:{status:'ready'|'unavailable';incomplete:boolean;months:PersonReviewMonth[]};
 plans:{status:'ready'|'unavailable';incomplete:boolean;rows:{id:string;state:string;created_at:string;due_at:string|null}[]};
 oneOnOnes:{status:'ready'|'unavailable'|'disabled';rows:{id:string;starts_at:string;status:string;meeting_url:string}[]};
 mentoring:{status:'ready'|'unavailable'|'disabled';rows:{id:string;scheduled_at:string;state:string}[]};
};
const TYPES=['exercise','deliverable','project','capstone'] as const;
export function personEvidenceTimeline(rows:readonly PersonEvidenceRow[],org:string,memberId:string,asOf:string){
 const timestamp=Date.parse(asOf);
 if(!Number.isFinite(timestamp))throw Error('INVALID_DOSSIER_TIMESTAMP');
 const months=timelineMonths(asOf.slice(0,7));
 const set=new Set(months),seen=new Set<string>();
 const grouped=new Map(months.map(month=>[month,{reviews:0,skills:new Set<string>(),types:{exercise:0,deliverable:0,project:0,capstone:0}}]));
 for(const row of rows){
  if(!row||row.organization_id!==org||row.user_id!==memberId||typeof row.id!=='string'||seen.has(row.id))continue;
  seen.add(row.id);
  if(!['manager','admin'].includes(row.review_source)||
   !Array.isArray(row.critical_errors)||row.critical_errors.length>0||
   !TYPES.includes(row.kind as typeof TYPES[number]))continue;
  const observed=Date.parse(row.observed_at);
  if(!Number.isFinite(observed)||observed>timestamp||!set.has(row.observed_at.slice(0,7)))continue;
  const scores=row.competency_scores;
  if(!scores||typeof scores!=='object'||Array.isArray(scores))continue;
  const skills=Object.entries(scores).filter(([key,value])=>Object.hasOwn(PROVENANCE_COMPETENCIES,key)&&
    Number.isInteger(value)&&Number(value)>=0&&Number(value)<=4).map(([key])=>key);
  if(!skills.length)continue;
  const bucket=grouped.get(row.observed_at.slice(0,7))!;
  bucket.reviews++;
  for(const skill of skills)bucket.skills.add(skill);
  bucket.types[row.kind as keyof PersonReviewMonth['types']]++;
 }
 return months.map(month=>{
  const bucket=grouped.get(month)!;
  return {month,reviews:bucket.reviews,skills:bucket.skills.size,types:{...bucket.types}};
 });
}
export function scopedMeeting(rows:readonly {id:string;employee_id:string;manager_id:string;starts_at:string;status:string;meeting_url:string}[],
 org:string,member:string,viewer:string){
 void org; // tenancy is enforced by the query's exact organization_id and RLS
 return rows.filter(m=>m&&(
  member===viewer?(m.employee_id===viewer||m.manager_id===viewer):
  (m.employee_id===member&&m.manager_id===viewer)||(m.manager_id===member&&m.employee_id===viewer)
 )).slice(0,12);
}
export function scopedMentoringPairs<T extends {id:string;mentor_id:string;mentee_id:string;organization_id:string;mentor_accepted_at:string|null;mentee_accepted_at:string|null;ended_at:string|null}>(
 pairs:readonly T[],org:string,member:string,viewer:string){
 return pairs.filter(p=>p.organization_id===org&&!p.ended_at&&p.mentor_accepted_at&&p.mentee_accepted_at&&p.mentor_id!==p.mentee_id&&
  (member===viewer?(p.mentor_id===viewer||p.mentee_id===viewer):
    (p.mentor_id===viewer&&p.mentee_id===member)||(p.mentor_id===member&&p.mentee_id===viewer))
 ).slice(0,30);
}
