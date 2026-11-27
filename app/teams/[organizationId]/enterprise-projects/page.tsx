import Link from 'next/link';
import LocalizedContent from '../../../components/localization/server';
import {notFound,redirect} from 'next/navigation';
import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {growthAdvancedEnabled} from '../../../../lib/growth-suite/advanced-feature';
import {trainingPlanContext} from '../../../../lib/training-plans-server';
import styles from '../../../suite-desarrollo/suite.module.css';
import '../project-workspace.css';
import { Button, DatePicker, Select, TextArea, TextField } from "../../../ui";
export const dynamic='force-dynamic';
type P={id:string;organization_id:string;assigned_to:string;assigned_by:string;title:string;brief:string;due_at:string;state:string;evidence:string;review_note:string;revision:number};
type E={id:number;project_id:string;actor_id:string;action:string;from_state:string|null;to_state:string;project_revision:number;evidence_snapshot:string;review_snapshot:string;occurred_at:string};
const cols='id,organization_id,assigned_by,assigned_to,title,brief,due_at,state,evidence,review_note,revision';
const STATE_LABELS:Record<string,string>={assigned:'Asignado',submitted:'En revisión',approved:'Aprobado',changes_requested:'Cambios solicitados',canceled:'Cancelado'};
function Hidden({org,p}:{org:string;p:P}){return <><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="project_id" value={p.id}/><input type="hidden" name="revision" value={p.revision}/></>}
export default async function CorporateProjects({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{done?:string;error?:string}>}){
 if(!growthAdvancedEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const s=await workspaceUser();if(!s)redirect('/login');
 const membership=await s.supabase.from('organization_memberships').select('active').eq('organization_id',org).eq('user_id',s.user.id).eq('active',true).maybeSingle();
 if(!membership.data||membership.error)notFound();
 const manager=await trainingPlanContext(org);
 const mine=await s.supabase.from('suite_enterprise_projects').select(cols).eq('organization_id',org).eq('assigned_to',s.user.id).limit(100);
 const others=manager?.people.length?await createAdminSupabase().from('suite_enterprise_projects').select(cols).eq('organization_id',org).eq('assigned_by',s.user.id).in('assigned_to',manager.people.map(p=>p.user_id)).limit(100):{data:[],error:null};
 if(mine.error||others.error)throw Error('CORPORATE_PROJECTS_UNAVAILABLE');
 const projects=[...((mine.data??[]) as P[]),...((others.data??[]) as P[])];
 const ids=[...new Set(projects.map(p=>p.id))];
 const events=ids.length?await s.supabase.from('suite_enterprise_project_events')
  .select('id,project_id,actor_id,action,from_state,to_state,project_revision,evidence_snapshot,review_snapshot,occurred_at')
  .eq('organization_id',org).in('project_id',ids).order('project_revision',{ascending:true}).limit(500)
  :{data:[] as E[],error:null};
 if(events.error)throw Error('CORPORATE_PROJECT_HISTORY_UNAVAILABLE');
 const history=new Map<string,E[]>();
 for(const event of (events.data??[]) as E[])history.set(event.project_id,[...(history.get(event.project_id)??[]),event]);
 const timeline=(p:P)=><details style={{marginTop:12}}><summary>Historial de revisiones · {(history.get(p.id)??[]).length}</summary>
  <ol>{(history.get(p.id)??[]).map(e=><li key={e.id}>
   <strong>Revisión {e.project_revision} · {e.action.replaceAll('_',' ')}</strong>
   <small>{e.occurred_at.slice(0,16).replace('T',' ')} UTC · {e.to_state}</small>
   {e.evidence_snapshot&&<p>Evidencia conservada: {e.evidence_snapshot}</p>}
   {e.review_snapshot&&<p>Comentario de revisión: {e.review_snapshot}</p>}
  </li>)}</ol>
  <small>Los eventos documentan cambios internos, no una certificación automática.</small>
 </details>;
 const q=await searchParams;
 return <LocalizedContent><main className={'wrap '+styles.page+' team-project-workspace'}>
 <header className={styles.hero}><span className={styles.eyebrow}>GARCILOGA · PROJECTPROOF</span><header className="gx-heading"><h1>Proyectos empresariales verificables</h1></header><p>El responsable asigna un proyecto, el empleado entrega su evidencia y el responsable aprueba o solicita cambios. La aprobación no emite un certificado automáticamente.</p><Link href="/suite-desarrollo">Desarrollo integral →</Link></header>
 <nav className="project-jumps" aria-label="Secciones de proyectos">{manager&&<a href="#asignar">Asignar proyecto</a>}<a href="#mis-proyectos">Mis proyectos</a>{manager&&<a href="#asignados">Proyectos asignados</a>}</nav>
 <div className="project-overview" aria-label="Resumen de proyectos"><div><strong>{(mine.data??[]).length}</strong><span>Proyectos recibidos</span></div><div><strong>{(mine.data??[]).filter(p=>p.state==='changes_requested').length}</strong><span>Con cambios solicitados</span></div>{manager&&<div><strong>{(others.data??[]).filter(p=>p.state==='submitted').length}</strong><span>Pendientes de mi revisión</span></div>}</div>
 {q.done&&<p role="status">Cambio guardado.</p>}{q.error&&<p role="alert">No se pudo guardar. Revisa tus permisos.</p>}
 {manager&&<section id="asignar" className={styles.panel}><h2>Asignar proyecto</h2><form method="post" action="/api/teams/enterprise-projects" className={styles.form}>
 <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="create"/>
 <Select label="Persona" name="target" mark="required" options={[...manager.people.map((p) => ({ id: String(p.user_id), label: String(p.name) }))]} />
 <TextField label="Título" name="title" maxLength={120} minLength={5} isRequired />
 <TextArea label="Objetivo, resultado esperado y criterios de aceptación" name="brief" maxLength={4000} minLength={10} isRequired rows={3} />
 <DatePicker label="Fecha límite" name="due" mark="required" /><button className={styles.primary} disabled={!manager.people.length}>Asignar</button></form></section>}
 <section id="mis-proyectos" className={styles.panel}><h2>Mis proyectos</h2>{!mine.data?.length?<p>No hay proyectos asignados.</p>:<ul className={styles.focus}>{(mine.data as P[]).map(p=><li key={p.id}><strong>{p.title} · {STATE_LABELS[p.state]??p.state}</strong><p>{p.brief}</p><small>Fecha límite: {p.due_at}</small>{p.review_note&&<p>Revisión: {p.review_note}</p>}
 {['assigned','changes_requested'].includes(p.state)&&<form method="post" action="/api/teams/enterprise-projects" className={styles.form}><Hidden org={org} p={p}/><TextArea label="Evidencia" name="evidence" maxLength={5000} minLength={10} defaultValue={p.evidence} isRequired rows={3} /><button className={styles.primary} name="action" value="submit">Enviar para revisión</button></form>}
 {timeline(p)}
 </li>)}</ul>}</section>
 {manager&&<section id="asignados" className={styles.panel}><h2>Proyectos asignados por mí</h2>{!others.data?.length?<p>Aún no has asignado proyectos.</p>:<ul className={styles.focus}>{(others.data as P[]).map(p=><li key={p.id}><strong>{p.title} · {STATE_LABELS[p.state]??p.state}</strong><p>{p.brief}</p>{p.evidence&&<p>Evidencia: {p.evidence}</p>}
 {p.state==='submitted'&&<form method="post" action="/api/teams/enterprise-projects" className={styles.form}><Hidden org={org} p={p}/><TextArea label="Feedback" name="review_note" maxLength={2000} minLength={10} isRequired rows={3} /><button className={styles.primary} name="action" value="approve">Aprobar revisión</button><button className={styles.primary} name="action" value="changes_requested">Solicitar cambios</button></form>}
 {['assigned','changes_requested'].includes(p.state)&&<form method="post" action="/api/teams/enterprise-projects"><Hidden org={org} p={p}/><Button variant="secondary" type="submit" name="action" value="cancel">Cancelar</Button></form>}
 {timeline(p)}
 </li>)}</ul>}</section>}
 <p className={styles.footnote}>Los proyectos solo se muestran a la persona asignada y al responsable autorizado. No implican certificación, publicación o decisión laboral.</p>
 </main></LocalizedContent>;
}
