// Lógica pura de Business Operations. Las reglas autoritativas viven en la BD (triggers);
// aquí se replican sólo para presentar acciones disponibles y calcular indicadores.
const DAY=86400000;
const HANDOFF_FLOW={draft:['sent','cancelled'],sent:['accepted','rejected','incomplete','cancelled'],rejected:['sent','cancelled'],incomplete:['sent','cancelled'],accepted:['closed'],closed:[],cancelled:[]};
const TASK_FLOW={todo:['in_progress','blocked','done','awaiting_approval','cancelled'],in_progress:['blocked','awaiting_approval','done','cancelled'],blocked:['in_progress','cancelled'],awaiting_approval:['done','in_progress','cancelled'],done:['in_progress'],cancelled:[]};
const ARTICLE_FLOW={draft:['in_review'],in_review:['draft','published'],published:['archived','in_review'],archived:['draft']};
export const PRIORITY_WEIGHT=Object.freeze({low:1,normal:2,high:3,critical:5});

export function handoffActions(h,actorId,lead){
 const next=HANDOFF_FLOW[h.status]??[],out=[];
 const sender=actorId===h.from_user||actorId===h.created_by;
 for(const s of next){
  if(s==='sent'&&(lead||sender))out.push(s);
  else if(['accepted','rejected','incomplete'].includes(s)&&actorId===h.to_user)out.push(s);
  else if(s==='closed'&&(lead||actorId===h.to_user))out.push(s);
  else if(s==='cancelled'&&(lead||sender))out.push(s);
 }
 return out;
}
export function taskActions(t,actorId,lead,{dependenciesDone=true,subtasksDone=true}={}){
 const next=TASK_FLOW[t.status]??[],mine=actorId===t.assignee_id||actorId===t.created_by;
 if(!lead&&!mine)return [];
 return next.filter(s=>{
  if(['in_progress','awaiting_approval','done'].includes(s)&&t.status!=='done'&&!dependenciesDone)return false;
  if(s==='done'&&!subtasksDone)return false;
  if(s==='awaiting_approval')return t.requires_approval;
  if(s==='done'&&t.requires_approval)return t.status==='awaiting_approval'&&lead&&actorId!==t.assignee_id;
  if(s==='cancelled'||t.status==='done')return lead||actorId===t.created_by;
  return true;
 });
}
export function articleActions(a,actorId,lead,admin){
 return (ARTICLE_FLOW[a.status]??[]).filter(s=>{
  if(s==='in_review'&&a.status==='draft')return lead||actorId===a.owner_id;
  if(s==='draft'&&a.status==='in_review')return lead||actorId===a.owner_id;
  if(s==='published')return lead&&(actorId!==a.owner_id||admin);
  return lead;
 });
}

/** Estado de plazo; 'none' si no hay fecha (no se inventa). */
export function deadlineState(dueAt,{now=Date.now(),soonDays=3,done=false}={}){
 if(done)return 'done';if(!dueAt)return 'none';
 const t=Date.parse(dueAt);if(Number.isNaN(t))return 'none';
 if(t<now)return 'overdue';if(t-now<=soonDays*DAY)return 'due_soon';return 'on_track';
}
const OPEN_TASK=new Set(['todo','in_progress','blocked','awaiting_approval']);

/** Cumplimiento: % de tareas cerradas a tiempo sobre cerradas con fecha. null si no hay base. */
export function complianceRate(tasks){
 const closed=tasks.filter(t=>t.status==='done'&&t.due_at&&t.completed_at);
 if(!closed.length)return null;
 return Math.round(closed.filter(t=>Date.parse(t.completed_at)<=Date.parse(t.due_at)).length/closed.length*100);
}

/** Team Pulse: sólo cifras observadas en tablas del módulo. Sin inferencias personales. */
export function computePulse({members,tasks,handoffs=[],onboardingTasks=[],absences=[],threshold=12,now=Date.now()}){
 const today=new Date(now).toISOString().slice(0,10);
 const absent=new Set(absences.filter(a=>a.starts_on<=today&&a.ends_on>=today).map(a=>a.user_id));
 const rows=members.map(m=>{
  const mine=tasks.filter(t=>t.assignee_id===m.user_id&&OPEN_TASK.has(t.status));
  const load=mine.reduce((s,t)=>s+(PRIORITY_WEIGHT[t.priority]??2),0);
  const overdue=mine.filter(t=>t.due_at&&Date.parse(t.due_at)<now).length;
  const blocked=mine.filter(t=>t.status==='blocked').length;
  const pendingHandoffs=handoffs.filter(h=>h.to_user===m.user_id&&['sent','accepted','incomplete'].includes(h.status)).length;
  const onboarding=onboardingTasks.filter(t=>t.owner_id===m.user_id&&!t.done_at).length;
  return {userId:m.user_id,name:m.display_name,open:mine.length,load,overdue,blocked,pendingHandoffs,onboarding,absent:absent.has(m.user_id),overloaded:load>threshold};
 });
 const totals=rows.reduce((a,r)=>({open:a.open+r.open,overdue:a.overdue+r.overdue,blocked:a.blocked+r.blocked,load:a.load+r.load}),{open:0,overdue:0,blocked:0,load:0});
 const alerts=[];
 for(const r of rows){
  if(r.overloaded)alerts.push({kind:'overload',userId:r.userId,detail:{load:r.load,threshold}});
  if(r.absent&&r.open>0)alerts.push({kind:'absent_with_work',userId:r.userId,detail:{open:r.open}});
  if(r.blocked>0)alerts.push({kind:'blocked',userId:r.userId,detail:{blocked:r.blocked}});
 }
 return {rows,totals:{...totals,members:rows.length,absent:rows.filter(r=>r.absent).length,compliance:complianceRate(tasks)},alerts,recommendations:recommendSupport(rows,threshold)};
}
/** Sugerencias de apoyo (nunca se ejecutan solas): mover carga de sobrecargados/ausentes a quien tiene margen. */
export function recommendSupport(rows,threshold){
 const givers=rows.filter(r=>(r.overloaded||r.absent)&&r.open>0);
 const takers=rows.filter(r=>!r.absent&&r.load<threshold*0.6).sort((a,b)=>a.load-b.load);
 const out=[];
 for(const g of givers){const t=takers.find(x=>x.userId!==g.userId);if(t)out.push({from:g.userId,to:t.userId,reason:g.absent?'absence':'overload'});}
 return out;
}
/** Comparación con un corte histórico. Devuelve null si no hay corte previo. */
export function compareSnapshot(current,previous){
 if(!previous)return null;
 const out={};
 for(const k of ['open','overdue','blocked','load','absent'])if(typeof previous[k]==='number'&&typeof current[k]==='number')out[k]=current[k]-previous[k];
 return out;
}

/** Riesgos de continuidad para un puesto crítico. */
export function coverageRisks(role,{absences=[],today=new Date().toISOString().slice(0,10)}={}){
 const risks=[];
 const away=new Set(absences.filter(a=>a.starts_on<=today&&a.ends_on>=today).map(a=>a.user_id));
 const backups=role.backup_ids??[];
 if(!backups.length)risks.push('no_backup');
 if(role.holder_id&&away.has(role.holder_id)&&backups.every(b=>away.has(b)))risks.push('all_absent');
 if(!role.substitution_plan||role.substitution_plan.trim().length<10)risks.push('no_plan');
 if(!(role.knowledge_article_ids??[]).length)risks.push('no_knowledge');
 return risks;
}
const RISK_WEIGHT={no_backup:3,all_absent:4,no_plan:1,no_knowledge:1},CRIT={low:1,medium:2,high:3};
export function riskScore(role,risks){return risks.reduce((s,r)=>s+(RISK_WEIGHT[r]??1),0)*(CRIT[role.criticality]??2);}
export function riskLevel(score){return score>=9?'high':score>=4?'medium':score>0?'low':'none';}

export function onboardingProgress(tasks){
 const phases={day1:[0,0],d30:[0,0],d60:[0,0],d90:[0,0]};
 for(const t of tasks){const p=phases[t.phase];if(!p)continue;p[1]++;if(t.done_at)p[0]++;}
 const done=tasks.filter(t=>t.done_at).length;
 return {done,total:tasks.length,percent:tasks.length?Math.round(done/tasks.length*100):0,phases:Object.fromEntries(Object.entries(phases).map(([k,[d,n]])=>[k,{done:d,total:n}])),ready:tasks.length>0&&done===tasks.length};
}
export function articleFreshness(a,today=new Date().toISOString().slice(0,10)){
 if(a.status!=='published')return a.status;
 if(!a.review_due_at)return 'current';
 return a.review_due_at<today?'stale':'current';
}
/** Construye una consulta segura para to_tsquery('simple'). */
export function searchTerms(q){
 return String(q??'').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').split(/\s+/).filter(w=>w.length>1).slice(0,8);
}
export function parseList(v,max=30){return String(v??'').split(/[,\n]/).map(s=>s.trim()).filter(Boolean).slice(0,max);}

/** Plantilla: líneas "Título | prioridad | días | aprobación | dependencias(1,2)". Valida índices previos. */
export function parseWorkflowSteps(text){
 const lines=String(text??'').split('\n').map(l=>l.trim()).filter(Boolean);
 if(!lines.length||lines.length>60)throw Error('INVALID_STEPS');
 return lines.map((line,i)=>{
  const [title,priority='normal',days='0',approval='',deps='']=line.split('|').map(s=>s.trim());
  if(!title||title.length<2||title.length>200)throw Error('INVALID_STEPS');
  if(!['low','normal','high','critical'].includes(priority))throw Error('INVALID_PRIORITY');
  const offset=Number(days);if(!Number.isInteger(offset)||offset<0||offset>365)throw Error('INVALID_OFFSET');
  const depends=deps?deps.split(/[ ,]+/).filter(Boolean).map(n=>Number(n)-1):[];
  if(depends.some(d=>!Number.isInteger(d)||d<0||d>=i))throw Error('INVALID_DEPENDENCY');
  return {title,priority,offset_days:offset,requires_approval:/^(s|si|sí|y|yes|true|1)$/i.test(approval),depends_on:depends};
 });
}
/** Hitos 30/60/90 de Personas que se confirman a mano (MANUAL_MILESTONE_KEYS en lib/people-development.ts). */
export const LINKABLE_MILESTONES=Object.freeze(['d30-tools-ready','d30-first-one-on-one','d60-playbook-applied','d60-feedback','d90-reviewed-deliverable','d90-autonomy-review']);
/** Hitos que una tarea de esa fase puede representar y que otra tarea de la misma incorporación no usa ya. */
export function availableMilestones(phase,usedKeys=[]){return LINKABLE_MILESTONES.filter(k=>k.startsWith(phase+'-')&&!usedKeys.includes(k));}
/** Plantilla de onboarding: "Título | fase(day1,d30,d60,d90) | área(hr,it,manager,employee) | tipo(task,tool,document) | evidencia | hito(opcional)". */
export function parseOnboardingTasks(text){
 const lines=String(text??'').split('\n').map(l=>l.trim()).filter(Boolean);
 if(!lines.length||lines.length>80)throw Error('INVALID_TASKS');
 const used=new Set();
 return lines.map(line=>{
  const [title,phase='d30',area='manager',kind='task',evidence='',milestone='']=line.split('|').map(s=>s.trim());
  if(!title||title.length<2||title.length>200)throw Error('INVALID_TASKS');
  if(!['day1','d30','d60','d90'].includes(phase)||!['hr','it','manager','employee'].includes(area)||!['task','tool','document'].includes(kind))throw Error('INVALID_TASKS');
  if(milestone){if(!availableMilestones(phase,[...used]).includes(milestone))throw Error('INVALID_MILESTONE');used.add(milestone);}
  return {title,phase,area,kind,requires_evidence:/^(s|si|sí|y|yes|true|1)$/i.test(evidence),...(milestone?{milestone_key:milestone}:{})};
 });
}

const cell=v=>{const s=v==null?'':String(v);const safe=/^[=+\-@\t\r]/.test(s)?"'"+s:s;return /[",\n;]/.test(safe)?'"'+safe.replace(/"/g,'""')+'"':safe;};
/** CSV con neutralización de fórmulas (inyección CSV). */
export function toCsv(headers,rows){return '﻿'+[headers.map(cell).join(','),...rows.map(r=>headers.map(h=>cell(r[h])).join(','))].join('\r\n');}
export function hoursBetween(a,b){if(!a||!b)return null;const d=(Date.parse(b)-Date.parse(a))/3600000;return Number.isFinite(d)?Math.round(d*10)/10:null;}
