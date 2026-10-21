/** Evaluation reports: 7/30/90-day plan per person and the post-plan team report.
 * The plan starts at the person's first assignment. Only recorded evidence counts:
 * missing scores stay unknown and are never reported as zero. */
export const CHECKPOINTS=[
 {day:7,key:'start',label:'Día 7 · Arranque',goal:'Al menos una actividad asignada completada.',minCompletion:null,minScore:null,minCompleted:1},
 {day:30,key:'pace',label:'Día 30 · Ritmo',goal:'50 % de lo asignado completado y promedio de 70 o más.',minCompletion:0.5,minScore:70,minCompleted:1},
 {day:90,key:'mastery',label:'Día 90 · Dominio',goal:'80 % completado, promedio de 75 o más y sin correcciones abiertas.',minCompletion:0.8,minScore:75,minCompleted:1},
] as const;
export type CheckpointKey=typeof CHECKPOINTS[number]['key'];
export type CheckpointStatus='pending'|'met'|'not_met'|'no_data'|'insufficient_evidence';
export type ReportAssignment={user_id:string;activity_key:string;competency:string;created_at:string};
export type ReportEvidence={user_id:string;activity_key:string;completed:boolean;score:number|null;observed_at:string};
export type ReportError={user_id:string;activity_key:string};
export type ReportMember={user_id:string;display_name:string;job_title?:string|null};
const DAY=86400000;
const validScore=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100;
const average=(xs:number[])=>xs.length?Math.round(xs.reduce((a,b)=>a+b,0)/xs.length):null;

export function personPlan(member:ReportMember,assignments:ReportAssignment[],evidence:ReportEvidence[],errors:ReportError[],now=Date.now()){
 const tasks=assignments.filter(a=>a.user_id===member.user_id);
 const starts=tasks.map(t=>Date.parse(t.created_at));
 const start=starts.length&&starts.every(Number.isFinite)?Math.min(...starts):null;
 const results=new Map(evidence.filter(e=>e.user_id===member.user_id).map(e=>[e.activity_key,e]));
 const openErrors=new Set(errors.filter(e=>e.user_id===member.user_id).map(e=>e.activity_key));
 const elapsed=start==null?null:Math.floor((now-start)/DAY);
 const checkpoints=CHECKPOINTS.map(c=>{
  if(start==null)return {key:c.key,label:c.label,goal:c.goal,status:'no_data' as CheckpointStatus,completion:null,score:null};
  const cutoff=start+c.day*DAY,due=tasks.filter(t=>Date.parse(t.created_at)<=cutoff);
  const done=due.filter(t=>{const r=results.get(t.activity_key);return r?.completed&&Date.parse(r.observed_at)<=cutoff;});
  const scores=done.map(t=>results.get(t.activity_key)?.score).filter(validScore);
  const completion=due.length?done.length/due.length:null,score=average(scores);
  if(now<cutoff)return {key:c.key,label:c.label,goal:c.goal,status:'pending' as CheckpointStatus,completion,score};
  if(c.minScore!=null&&done.length>=c.minCompleted&&(c.minCompletion==null||(completion??0)>=c.minCompletion)&&score==null)return {key:c.key,label:c.label,goal:c.goal,status:'insufficient_evidence' as CheckpointStatus,completion,score};
  const ok=done.length>=c.minCompleted&&(c.minCompletion==null||(completion??0)>=c.minCompletion)&&(c.minScore==null||(score!=null&&score>=c.minScore))&&(c.key!=='mastery'||!due.some(t=>openErrors.has(t.activity_key)&&!results.get(t.activity_key)?.completed));
  return {key:c.key,label:c.label,goal:c.goal,status:(ok?'met':'not_met') as CheckpointStatus,completion,score};
 });
 const completedAll=tasks.filter(t=>results.get(t.activity_key)?.completed);
 const byCompetency=[...new Set(tasks.map(t=>t.competency))].map(name=>({name,score:average(tasks.filter(t=>t.competency===name).map(t=>results.get(t.activity_key)?.score).filter(validScore))}));
 return {user_id:member.user_id,display_name:member.display_name,job_title:member.job_title??null,start:start==null?null:new Date(start).toISOString(),elapsedDays:elapsed,
  assigned:tasks.length,completed:completedAll.length,score:average(completedAll.map(t=>results.get(t.activity_key)?.score).filter(validScore)),openErrors:tasks.filter(t=>openErrors.has(t.activity_key)&&!results.get(t.activity_key)?.completed).length,
  checkpoints,competencies:byCompetency,finished:elapsed!=null&&elapsed>=90};
}
export type PersonPlan=ReturnType<typeof personPlan>;

/** Post-plan report: only people who completed the 90-day window are aggregated. */
export function postPlanReport(plans:PersonPlan[]){
 const finished=plans.filter(p=>p.finished);
 const rate=(key:CheckpointKey)=>{const xs=finished.map(p=>p.checkpoints.find(c=>c.key===key)!.status).filter(s=>s==='met'||s==='not_met');return xs.length?Math.round(100*xs.filter(s=>s==='met').length/xs.length):null;};
 const comp=new Map<string,number[]>();for(const p of finished)for(const c of p.competencies)if(c.score!=null)comp.set(c.name,[...(comp.get(c.name)??[]),c.score]);
 const competencies=[...comp].map(([name,xs])=>({name,score:average(xs)!,people:xs.length})).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
 const recommendations:string[]=[];
 const startRate=rate('start'),paceRate=rate('pace'),masteryRate=rate('mastery');
 if(startRate!=null&&startRate<70)recommendations.push('Refuerza el arranque: agenda la primera actividad en la semana de alta.');
 if(paceRate!=null&&paceRate<60)recommendations.push('El ritmo del día 30 es bajo: reduce asignaciones simultáneas o reserva tiempo de estudio.');
 if(competencies.length&&competencies[competencies.length-1].score<70)recommendations.push(`Asigna refuerzo en «${competencies[competencies.length-1].name}», la competencia con menor promedio.`);
 const pendingFixes=finished.reduce((n,p)=>n+p.openErrors,0);if(pendingFixes)recommendations.push(`Hay ${pendingFixes} correcciones abiertas: cierra la revisión antes de certificar.`);
 if(!recommendations.length&&finished.length)recommendations.push(finished.every(p=>p.checkpoints.every(c=>c.status==='met'))?'El grupo cumplió el plan: considera asignar la siguiente ruta o un proyecto integrador.':'Revisa los objetivos pendientes o la evidencia insuficiente antes de cerrar el plan.');
 return {people:plans.length,finished:finished.length,inProgress:plans.length-finished.length,rates:{start:startRate,pace:paceRate,mastery:masteryRate},
  score:average(finished.map(p=>p.score).filter(validScore)),competencies,recommendations};
}

const csvCell=(v:unknown)=>{const s=v==null?'':String(v);const safe=/^[=+\-@\t\r]/.test(s)?"'"+s:s;return /[";\n\r]/.test(safe)?'"'+safe.replaceAll('"','""')+'"':safe;};
const STATUS_LABEL:Record<CheckpointStatus,string>={pending:'Pendiente',met:'Cumplido',not_met:'No cumplido',no_data:'Sin fecha de inicio válida',insufficient_evidence:'Evidencia insuficiente'};
export const checkpointLabel=(s:CheckpointStatus)=>STATUS_LABEL[s];
export function evaluationCsv(plans:PersonPlan[]){
 const head=['Persona','Puesto','Inicio del plan','Días transcurridos','Asignadas','Completadas','Promedio','Correcciones abiertas',...CHECKPOINTS.map(c=>c.label)];
 const rows=plans.map(p=>[p.display_name,p.job_title,p.start?.slice(0,10),p.elapsedDays,p.assigned,p.completed,p.score,p.openErrors,...p.checkpoints.map(c=>STATUS_LABEL[c.status])]);
 return '﻿'+[head,...rows].map(r=>r.map(csvCell).join(';')).join('\r\n')+'\r\n';
}




