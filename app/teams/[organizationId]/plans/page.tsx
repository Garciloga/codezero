import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {trainingPlanContext} from '../../../../lib/training-plans-server';
import {PLAN_STATES,type PlanState} from '../../../../lib/training-plans';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import PlanForm from './plan-form';
import {buttonClass} from '../../../ui';
import styles from './plans.module.css';
export const dynamic='force-dynamic';
const ERRORS:Record<string,string>={INVALID_PLAN:'Revisa el plan: nombre (3+), objetivo (10+), responsable, fecha y al menos una actividad.',INVALID_DUE:'La fecha límite no puede estar en el pasado.',INVALID_OWNER:'La persona responsable debe ser owner, admin, manager o supervisor activo.',FORBIDDEN_TARGET:'Incluiste a alguien que no puedes gestionar.',INVALID_ACTIVITIES:'Alguna actividad ya no está disponible.',FORBIDDEN:'No tienes permiso para gestionar planes aquí.',SAVE_FAILED:'No se pudo guardar. Inténtalo de nuevo.'};

/** B3.2 · Planes de formación de la organización. */
export default async function TrainingPlans({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{error?:string}>}){
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const c=await trainingPlanContext(org);if(!c)redirect('/dashboard');
 const q=await searchParams;
 const plans=await c.admin.from('training_plans').select('id,name,due_date,state,owner_id').eq('organization_id',org).order('due_date',{ascending:true}).limit(200);
 if(plans.error)throw Error('TRAINING_PLANS_UNAVAILABLE');
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'});
 return <LocalizedContent><main className={`wrap team-development-page gx-page gds-app ${styles.page}`}><header className={`gx-heading ${styles.header}`}><p className="gx-eyebrow">{c.organization.name}</p><h1>Planes de formación</h1>
  <p>Agrupa actividades del catálogo, asigna una persona responsable y una fecha límite, y sigue el avance de cada persona. Es seguimiento formativo: no evalúa desempeño ni decide ascensos.</p></header>
  {q.error&&<p role="alert">{ERRORS[q.error]??ERRORS.SAVE_FAILED}</p>}
  <div className={styles.layout}><div className={styles.mainColumn}>
  <section className={styles.panel}><h2>Planes · {(plans.data??[]).length}</h2>
   {(plans.data??[]).length?<ul className={styles.planList}>{(plans.data??[]).map(p=><li key={p.id}><Link prefetch={false} href={`/teams/${org}/plans/${p.id}`}>{p.name}</Link><span>{PLAN_STATES[p.state as PlanState]} · vence {p.due_date}{p.state==='active'&&p.due_date<today?' · vencido':''}</span><small>Responsable: {c.names.get(p.owner_id)??'—'}</small></li>)}</ul>:<p className={styles.empty}>Aún no hay planes.</p>}
  </section>
  </div><aside className={styles.sideColumn}><PlanForm org={org} people={c.people} owners={c.owners} catalog={c.catalog} initial={{name:'',objective:'',owner_id:c.user.id,due_date:'',activities:[],targets:[]}}/></aside></div>
  <div className={styles.actions}><Link className={buttonClass({variant:'secondary'})} href={`/teams/${org}`}>Volver al equipo</Link></div>
 </main></LocalizedContent>;
}
