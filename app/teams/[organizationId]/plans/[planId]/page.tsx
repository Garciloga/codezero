import {buttonClass} from '../../../../ui';
import styles from '../plans.module.css';
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../../components/localization/server';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {trainingPlanContext} from '../../../../../lib/training-plans-server';
import {PLAN_STATES,evidenceFromHistory,planProgress,type PlanState} from '../../../../../lib/training-plans';
import PlanForm from '../plan-form';
import { Button } from "../../../../ui";
export const dynamic='force-dynamic';
const ERRORS:Record<string,string>={INVALID_PLAN:'Revisa el plan: nombre (3+), objetivo (10+), responsable, fecha y al menos una actividad.',INVALID_DUE:'La fecha límite no puede estar en el pasado.',INVALID_OWNER:'La persona responsable debe ser owner, admin, manager o supervisor activo.',FORBIDDEN_TARGET:'El plan incluye a alguien que ya no puedes gestionar.',NOT_EDITABLE:'Solo se editan planes en borrador.',NO_TARGETS:'Agrega al menos una persona antes de activar.',CLOSED:'El plan está cerrado.',INVALID_TRANSITION:'Esa acción no aplica al estado actual.',FORBIDDEN:'No tienes permiso para esta acción.',SAVE_FAILED:'No se pudo guardar. Inténtalo de nuevo.'};
const STATUS={done:'Completó',on_track:'En avance',overdue:'Con vencidas',not_started:'Sin empezar'} as const;

/** B3.2 · Detalle del plan: edición en borrador, activación idempotente y avance por persona. */
export default async function TrainingPlan({params,searchParams}:{params:Promise<{organizationId:string;planId:string}>;searchParams:Promise<Record<string,string|undefined>>}){
 const {organizationId:org,planId}=await params;if(!isUuid(org)||!isUuid(planId))notFound();
 const c=await trainingPlanContext(org);if(!c)redirect('/dashboard');
 const q=await searchParams;
 const [plan,items,targets]=await Promise.all([
  c.admin.from('training_plans').select('id,name,objective,owner_id,due_date,state').eq('id',planId).eq('organization_id',org).maybeSingle(),
  c.admin.from('training_plan_items').select('activity_id,position').eq('plan_id',planId).order('position'),
  c.admin.from('training_plan_targets').select('user_id').eq('plan_id',planId),
 ]);
 if(plan.error||items.error||targets.error)throw Error('TRAINING_PLANS_UNAVAILABLE');
 if(!plan.data)notFound();
 const activityIds=(items.data??[]).map(i=>Number(i.activity_id));
 // Only people this actor can see appear in progress; others stay counted but unnamed.
 const visible=new Set(c.people.map(p=>p.user_id));
 const targetIds=(targets.data??[]).map(t=>t.user_id).filter(id=>visible.has(id));
 const keys=activityIds.map(id=>'route_unit:'+id);
 const [assign,evidence,history]=targetIds.length&&keys.length?await Promise.all([
  c.supabase.from('learning_assignments').select('user_id,activity_key,due_at').eq('organization_id',org).in('user_id',targetIds).in('activity_key',keys),
  c.supabase.from('learning_evidence').select('user_id,activity_key,completed').eq('organization_id',org).in('user_id',targetIds).in('activity_key',keys),
  c.supabase.from('learning_evidence_history').select('user_id,activity_key,review_source').eq('organization_id',org).in('user_id',targetIds),
 ]):[{data:[],error:null},{data:[],error:null},{data:[],error:null}];
 if(assign.error||evidence.error||history.error)throw Error('TRAINING_PLANS_UNAVAILABLE');
 const catalog=c.catalog.filter(a=>activityIds.includes(a.id));
 const reviewed=evidenceFromHistory(history.data??[],c.catalog);
 const progress=planProgress(targetIds,activityIds,assign.data??[],[...(evidence.data??[]),...reviewed]);
 const state=plan.data.state as PlanState;
 return <LocalizedContent><main className={`wrap team-development-page ${styles.page}`}><header className={`gx-heading ${styles.header}`}><p className="gx-eyebrow">{c.organization.name} · Plan de formación</p><h1>{plan.data.name}</h1>
  <p>{PLAN_STATES[state]} · vence {plan.data.due_date} · responsable: {c.names.get(plan.data.owner_id)??'—'}</p><p>{plan.data.objective}</p></header>
  {q.error&&<p role="alert">{ERRORS[q.error]??ERRORS.SAVE_FAILED}</p>}
  {q.done&&<p role="status">{q.done==='activate'?`Plan activo. Asignaciones creadas o actualizadas: ${q.n??0}.`:q.done==='close'?'Plan cerrado. Las asignaciones y la evidencia se conservan.':'Plan guardado.'}</p>}
  <section className={styles.panel}><h2>Avance</h2>
   <div className={styles.progressMetrics}><p><strong>{progress.percent}%</strong><span>actividades completadas</span></p><p><strong>{progress.completedPeople}/{targetIds.length}</strong><span>personas completaron</span></p><p><strong>{progress.overduePeople}</strong><span>con actividades vencidas</span></p></div>
   {state==='draft'&&<p className="muted">El avance empieza cuando actives el plan.</p>}
   {progress.people.length?<div className={styles.tableScroll} role="region" aria-label="Avance por persona" tabIndex={0}><table><thead><tr><th scope="col">Persona</th><th scope="col">Hechas</th><th scope="col">Vencidas</th><th scope="col">Estado</th></tr></thead><tbody>
    {progress.people.map(p=><tr key={p.user_id}><td><Link prefetch={false} href={`/teams/${org}/person/${p.user_id}`}>{c.names.get(p.user_id)??'Persona'}</Link></td><td>{p.done}/{p.total}</td><td>{p.overdue}</td><td>{STATUS[p.status]}</td></tr>)}
   </tbody></table></div>:<p className={styles.empty}>Sin personas en el plan.</p>}
   <h3>Actividades</h3><ol className={styles.activityList}>{catalog.map(a=><li key={a.id}>{a.title}</li>)}</ol>
  </section>
  {state!=='closed'&&<section className="card"><h2>Acciones</h2><div className="ds-state-actions">
   <form method="post" action="/api/teams/training-plans"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="plan_id" value={planId}/><input type="hidden" name="action" value="activate"/><Button type="submit">{state==='draft'?'Activar y asignar':'Reaplicar a todas las personas'}</Button></form>
   {state==='active'&&<form method="post" action="/api/teams/training-plans"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="plan_id" value={planId}/><input type="hidden" name="action" value="close"/><Button variant="secondary" type="submit">Cerrar plan</Button></form>}
  </div><p className="muted">Activar es seguro de repetir: no duplica asignaciones y conserva la fecha más cercana si alguien ya tenía la actividad.</p></section>}
  {state==='draft'&&<PlanForm org={org} people={c.people} owners={c.owners} catalog={c.catalog} initial={{id:planId,name:plan.data.name,objective:plan.data.objective,owner_id:plan.data.owner_id,due_date:plan.data.due_date,activities:activityIds,targets:(targets.data??[]).map(t=>t.user_id)}}/>}
  <p><Link className={buttonClass({variant:'secondary'})} href={`/teams/${org}/plans`}>Todos los planes</Link></p>
 </main></LocalizedContent>;
}
