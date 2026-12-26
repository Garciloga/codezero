export type CampaignAssignment={id:string;course_id:string;course_title:string;due_at:string;status:'done'|'in_progress'|'not_started'|'overdue';read:number;total:number};
export type CampaignSummary={id:string;courseId:string;title:string;month:string;assigned:number;completed:number;overdue:number;inProgress:number;notStarted:number;lessonsRead:number;lessonsTotal:number};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Aggregates authorized course assignments already returned by courseAssignmentContext.
 * No people or cross-organization identifiers are forwarded to the UI.
 */
export function trainingCampaigns(rows:readonly CampaignAssignment[]):CampaignSummary[]{
 if(!Array.isArray(rows)||rows.length>2000)throw new Error('INVALID_CAMPAIGNS');
 const out=new Map<string,CampaignSummary>(),seen=new Set<string>();
 for(const r of rows){
  if(!r||!UUID.test(r.id)||seen.has(r.id)||!UUID.test(r.course_id)||
   typeof r.course_title!=='string'||r.course_title.length>250||
   !/^\d{4}-\d{2}-\d{2}/.test(r.due_at)||!Number.isFinite(Date.parse(r.due_at))||
   !['done','in_progress','not_started','overdue'].includes(r.status)||
   !Number.isSafeInteger(r.read)||r.read<0||!Number.isSafeInteger(r.total)||r.total<0||r.read>r.total)
   throw new Error('INVALID_CAMPAIGNS');
  seen.add(r.id);
  const month=r.due_at.slice(0,7),id=r.course_id+':'+month;
  let x=out.get(id);
  if(!x){x={id,courseId:r.course_id,title:r.course_title,month,assigned:0,completed:0,overdue:0,inProgress:0,notStarted:0,lessonsRead:0,lessonsTotal:0};out.set(id,x);}
  x.assigned++;
  if(r.status==='done')x.completed++;
  if(r.status==='overdue')x.overdue++;
  if(r.status==='in_progress')x.inProgress++;
  if(r.status==='not_started')x.notStarted++;
  x.lessonsRead+=r.read;x.lessonsTotal+=r.total;
 }
 return [...out.values()].sort((a,b)=>a.month.localeCompare(b.month)||a.title.localeCompare(b.title));
}
