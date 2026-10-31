import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {growthAdvancedEnabled} from '../../../../lib/growth-suite/advanced-feature';
import {trainingPlanContext} from '../../../../lib/training-plans-server';
import styles from '../../../suite-desarrollo/suite.module.css';
export const dynamic='force-dynamic';
type P={id:string;organization_id:string;assigned_to:string;assigned_by:string;title:string;brief:string;due_at:string;state:string;evidence:string;review_note:string;revision:number};
const cols='id,organization_id,assigned_by,assigned_to,title,brief,due_at,state,evidence,review_note,revision';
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
 const q=await searchParams;
 return <main className={'wrap '+styles.page}>
 <header className={styles.hero}><span className={styles.eyebrow}>GARCILOGA · PROJECTPROOF</span><h1>Proyectos empresariales verificables</h1><p>El responsable asigna un proyecto, el empleado entrega su evidencia y el responsable aprueba o solicita cambios. La aprobación no emite un certificado automáticamente.</p><Link href="/suite-desarrollo">Desarrollo integral →</Link></header>
 {q.done&&<p role="status">Cambio guardado.</p>}{q.error&&<p role="alert">No se pudo guardar. Revisa tus permisos.</p>}
 {manager&&<section className={styles.panel}><h2>Asignar proyecto</h2><form method="post" action="/api/teams/enterprise-projects" className={styles.form}>
 <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="create"/>
 <label>Persona<select name="target" required>{manager.people.map(p=><option key={p.user_id} value={p.user_id}>{p.name}</option>)}</select></label>
 <label>Título<input name="title" minLength={5} maxLength={120} required/></label>
 <label>Objetivo, resultado esperado y criterios de aceptación<textarea name="brief" minLength={10} maxLength={4000} required rows={3}/></label>
 <label>Fecha límite<input name="due" type="date" required/></label><button className={styles.primary} disabled={!manager.people.length}>Asignar</button></form></section>}
 <section className={styles.panel}><h2>Mis proyectos</h2>{!mine.data?.length?<p>No hay proyectos asignados.</p>:<ul className={styles.focus}>{(mine.data as P[]).map(p=><li key={p.id}><strong>{p.title} · {p.state}</strong><p>{p.brief}</p><small>Fecha límite: {p.due_at}</small>{p.review_note&&<p>Revisión: {p.review_note}</p>}
 {['assigned','changes_requested'].includes(p.state)&&<form method="post" action="/api/teams/enterprise-projects" className={styles.form}><Hidden org={org} p={p}/><label>Evidencia<textarea name="evidence" required minLength={10} maxLength={5000} defaultValue={p.evidence} rows={3}/></label><button className={styles.primary} name="action" value="submit">Enviar para revisión</button></form>}
 </li>)}</ul>}</section>
 {manager&&<section className={styles.panel}><h2>Proyectos asignados por mí</h2>{!others.data?.length?<p>Aún no has asignado proyectos.</p>:<ul className={styles.focus}>{(others.data as P[]).map(p=><li key={p.id}><strong>{p.title} · {p.state}</strong><p>{p.brief}</p>{p.evidence&&<p>Evidencia: {p.evidence}</p>}
 {p.state==='submitted'&&<form method="post" action="/api/teams/enterprise-projects" className={styles.form}><Hidden org={org} p={p}/><label>Feedback<textarea name="review_note" required minLength={10} maxLength={2000} rows={3}/></label><button className={styles.primary} name="action" value="approve">Aprobar revisión</button><button className={styles.primary} name="action" value="changes_requested">Solicitar cambios</button></form>}
 {['assigned','changes_requested'].includes(p.state)&&<form method="post" action="/api/teams/enterprise-projects"><Hidden org={org} p={p}/><button className="btn secondary" name="action" value="cancel">Cancelar</button></form>}
 </li>)}</ul>}</section>}
 <p className={styles.footnote}>Los proyectos solo se muestran a la persona asignada y al responsable autorizado. No implican certificación, publicación o decisión laboral.</p>
 </main>;
}