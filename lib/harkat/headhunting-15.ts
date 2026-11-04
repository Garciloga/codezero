/**
 * Harkat 15 · owner operational signals, never candidate hiring scores.
 * Computations use recorded events only; no speculative rates or automatic rejection.
 */
export type ActiveRequest={id:string;status:string;created_at:string;position_key?:string|null;position_title:string;competencies?:string[]|null;openings?:number|null};
export type Activity={request_id:string;status:string;due_at?:string|null;minutes_spent?:number|null;created_at?:string|null};
export type ScheduledSession={id:string;request_id:string;link_id:string;scheduled_at:string|null;duration_minutes:number;status:string;title?:string;kind?:string};
export type MilestoneReview={hire_id:string;checkpoint:number;revision:number;created_at:string};
export type DemandRow={position_key:string;position_title:string;competencies:string[]|null;created_at:string;status:string};
export const CLOSED=new Set(['completed','canceled','rejected']);
const DAY=86400000;
const dateMs=(v:string|null|undefined)=>v?Date.parse(v):NaN;
export const uniqueSkill=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('es');
export function ownerSla(request:ActiveRequest,activities:readonly Activity[],now=new Date()){
 if(CLOSED.has(request.status))return {level:'closed' as const,reason:'Expediente cerrado',days:0};
 const elapsed=(now.getTime()-dateMs(request.created_at))/DAY;
 const caseActions=activities.filter(a=>a.request_id===request.id);
 const overdue=caseActions.filter(a=>a.status!=='completed'&&Number.isFinite(dateMs(a.due_at))&&dateMs(a.due_at)<now.getTime());
 if(overdue.length)return {level:'red' as const,reason:overdue.length+' actividad(es) vencida(s)',days:Math.max(0,Math.floor(elapsed))};
 if(request.status==='requested'&&elapsed>=1)return {level:'red' as const,reason:'Solicitud sin cotizar por más de 24 h',days:Math.floor(elapsed)};
 if(request.status==='approved'&&elapsed>=2&&!caseActions.length)return {level:'amber' as const,reason:'Servicio aprobado sin primera actividad registrada',days:Math.floor(elapsed)};
 if(['in_progress','shortlist_ready'].includes(request.status)){
  const last=Math.max(dateMs(request.created_at),...caseActions.map(x=>dateMs(x.created_at)).filter(Number.isFinite));
  if(now.getTime()-last>=7*DAY)return {level:'amber' as const,reason:'Encargo sin actividad registrada en siete días',days:Math.floor(elapsed)};
 }
 return {level:'green' as const,reason:'Sin vencimientos detectados',days:Math.max(0,Math.floor(elapsed))};
}
export function timeRecorded(activities:readonly Activity[]){
 return activities.reduce((sum,a)=>sum+(Number.isSafeInteger(a.minutes_spent)&&Number(a.minutes_spent)>=0&&Number(a.minutes_spent)<=1440?Number(a.minutes_spent):0),0);
}
export function shortlistCheck(activePublished:number){
 return {count:Math.max(0,activePublished),minimumReached:activePublished>=2,canPublish:activePublished<5,max:5};
}
export function posthireMilestones(startDate:string,reviews:readonly MilestoneReview[],hireId:string,now=new Date()){
 const start=Date.parse(startDate+'T00:00:00Z');
 if(!Number.isFinite(start))return [];
 const asOf=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate());
 return [30,60,90].map(day=>{
  const due=new Date(start+day*DAY).toISOString().slice(0,10);
  const versions=reviews.filter(r=>r.hire_id===hireId&&r.checkpoint===day);
  return {checkpoint:day,due,eligible:asOf>=start+day*DAY,reviewed:versions.length>0,
   version:versions.length?Math.max(...versions.map(x=>x.revision)):0};
 });
}
export function agendaConflicts(sessions:readonly ScheduledSession[]){
 const current=sessions.filter(s=>s.scheduled_at&&['planned','in_progress'].includes(s.status))
  .filter(s=>Number.isFinite(dateMs(s.scheduled_at)))
  .sort((a,b)=>dateMs(a.scheduled_at)-dateMs(b.scheduled_at));
 return current.map((s,i)=>{
  const start=dateMs(s.scheduled_at);
  const clash=current.slice(0,i).some(other=>{
   const from=dateMs(other.scheduled_at);
   // One owner cannot conduct two sessions simultaneously, even with different candidates.
   return start<from+other.duration_minutes*60000&&from<start+s.duration_minutes*60000;
  });
  return {...s,conflict:clash};
 });
}
export function demandRadar(rows:readonly DemandRow[],now=new Date()){
 const cutoff=now.getTime()-90*DAY;
 const eligible=rows.filter(x=>!['canceled','rejected'].includes(x.status)&&dateMs(x.created_at)>=cutoff);
 const positions=new Map<string,{title:string;requests:number;competencies:Map<string,{name:string;count:number}>}>();
 for(const r of eligible){
  const key=r.position_key||uniqueSkill(r.position_title);
  const entry=positions.get(key)??{title:r.position_title,requests:0,competencies:new Map()};
  entry.requests++;
  const distinct=new Map<string,string>();
  for(const skill of (r.competencies??[]).map(x=>x.trim()).filter(Boolean)){
   const norm=uniqueSkill(skill);if(!distinct.has(norm))distinct.set(norm,skill);
  }
  for(const [norm,skill] of distinct){
   const v=entry.competencies.get(norm)??{name:skill,count:0};
   v.count++;entry.competencies.set(norm,v);
  }
  positions.set(key,entry);
 }
 return [...positions].map(([key,value])=>({
  key,title:value.title,requests:value.requests,
  skills:[...value.competencies.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'es')).slice(0,8)
 })).sort((a,b)=>b.requests-a.requests||a.title.localeCompare(b.title,'es'));
}
