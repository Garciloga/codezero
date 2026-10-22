/**
 * Bloque 3 · B3.2 · Planes de formación. Cálculo puro de avance: una actividad cuenta como hecha
 * con evidencia completada en la organización o con revisión humana (manager/admin). Es seguimiento
 * formativo; no evalúa desempeño, no ordena personas y no decide ascensos.
 */
export const PLAN_STATES={draft:'Borrador',active:'Activo',closed:'Cerrado'} as const;
export type PlanState=keyof typeof PLAN_STATES;
export type PlanAssignment={user_id:string;activity_key:string;due_at:string|null};
export type PlanEvidence={user_id:string;activity_key:string;completed:boolean};
export type PersonPlanProgress={user_id:string;done:number;total:number;overdue:number;status:'done'|'on_track'|'overdue'|'not_started'};

export function planProgress(targets:readonly string[],activityIds:readonly number[],assignments:readonly PlanAssignment[],evidence:readonly PlanEvidence[],now=Date.now()){
 const keys=activityIds.map(id=>'route_unit:'+id);
 const doneSet=new Set(evidence.filter(e=>e.completed).map(e=>e.user_id+'|'+e.activity_key));
 const people:PersonPlanProgress[]=targets.map(user_id=>{
  const mine=assignments.filter(a=>a.user_id===user_id&&keys.includes(a.activity_key));
  const done=keys.filter(k=>doneSet.has(user_id+'|'+k)).length;
  const overdue=mine.filter(a=>!doneSet.has(user_id+'|'+a.activity_key)&&a.due_at&&Date.parse(a.due_at)<now).length;
  const status=done===keys.length?'done':overdue>0?'overdue':done>0?'on_track':'not_started';
  return {user_id,done,total:keys.length,overdue,status};
 });
 const total=people.length*keys.length,done=people.reduce((n,p)=>n+p.done,0);
 return {people,percent:total?Math.round(done/total*100):0,completedPeople:people.filter(p=>p.status==='done').length,overduePeople:people.filter(p=>p.status==='overdue').length};
}

/** Human-reviewed history uses the catalog content key; map it back to the assignment key. */
export function evidenceFromHistory(history:readonly {user_id:string;activity_key:string;review_source:string}[],catalog:readonly {id:number;content_key:string}[]):PlanEvidence[]{
 const byKey=new Map(catalog.map(c=>[c.content_key,'route_unit:'+c.id]));
 return history.filter(h=>h.review_source==='manager'||h.review_source==='admin').flatMap(h=>{const key=h.activity_key.startsWith('route_unit:')?h.activity_key:byKey.get(h.activity_key);return key?[{user_id:h.user_id,activity_key:key,completed:true}]:[];});
}

export function parsePlanForm(f:{name:unknown;objective:unknown;owner:unknown;due:unknown;activities:unknown[];targets:unknown[]}){
 const name=String(f.name??'').trim(),objective=String(f.objective??'').trim(),owner=String(f.owner??''),due=String(f.due??'');
 const activities=[...new Set(f.activities.map(Number))].filter(n=>Number.isSafeInteger(n)&&n>0);
 const targets=[...new Set(f.targets.map(String))];
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
 if(name.length<3||name.length>120||objective.length<10||objective.length>1500)return null;
 if(!uuid.test(owner)||!/^20\d{2}-\d{2}-\d{2}$/.test(due)||Number.isNaN(Date.parse(due+'T12:00:00Z')))return null;
 if(activities.length<1||activities.length>50||targets.length>500||!targets.every(t=>uuid.test(t)))return null;
 return {name,objective,owner,due,activities,targets};
}
