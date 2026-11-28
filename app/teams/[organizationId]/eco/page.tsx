import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {ecosystemEnabled} from '../../../../lib/eco/ecosystem';
import {ecoContext} from '../../../../lib/eco/server';
import {Flash} from './ui';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
export const dynamic='force-dynamic';

/** Academia 360°: punto de entrada común a los diez módulos del Prompt 1. */
export default async function EcoHome({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{done?:string;error?:string}>}){
 const {organizationId:org}=await params;if(!ecosystemEnabled())notFound();
 const c=await ecoContext(org);if(!c)redirect('/dashboard');
 const q=await searchParams;
 const [progress,assigned,seats,plan]=await Promise.all([
  c.admin.from('eco_progress').select('status',{count:'exact'}).eq('organization_id',org).eq('user_id',c.user.id),
  c.admin.from('eco_assignments').select('item_id,due_on,target_kind,target').eq('organization_id',org).limit(500),
  c.admin.from('eco_session_seats').select('item_id,status').eq('organization_id',org).eq('user_id',c.user.id).in('status',['registered','waitlisted']),
  c.admin.from('eco_launch_plans').select('id,start_on').eq('organization_id',org).eq('user_id',c.user.id).eq('state','active').maybeSingle()]);
 const failed=[progress,assigned,seats,plan].some(r=>r.error);
 const done=(progress.data??[]).filter(p=>p.status==='completed').length;
 const mine=(assigned.data??[]).filter(a=>(a.target_kind==='user'&&a.target===c.user.id)||(a.target_kind==='position'&&a.target===c.position));
 const visible=c.modules.filter(m=>m.enabled&&!(c.partner&&!['partner','studio','knowledge','pulse','ai_readiness','language','offline'].includes(m.key)));
 return <LocalizedContent><main className="wrap gx-page gds-app eco"><header className="gx-heading"><p className="gx-eyebrow">{c.organization.name}</p><h1>Academia 360°</h1></header>
  <p>Todo el aprendizaje de tu organización en un solo lugar: cursos, conocimiento, incorporación, práctica diaria, sesiones en vivo y comunidades.</p>
  <Flash q={q}/>{failed&&<p role="alert">No pudimos cargar parte de tu resumen. Intenta de nuevo.</p>}
  <section className="gds-kpis eco-stats" aria-label="Tu resumen">
   <div className="card gds-kpi"><span className="gds-kpi-label">Actividades completadas</span><div className="gds-kpi-value">{done}</div></div>
   <div className="card gds-kpi"><span className="gds-kpi-label">Asignaciones para ti</span><div className="gds-kpi-value">{mine.length}</div></div>
   <div className="card gds-kpi"><span className="gds-kpi-label">Sesiones inscritas</span><div className="gds-kpi-value">{(seats.data??[]).length}</div></div>
   <div className="card gds-kpi"><span className="gds-kpi-label">Plan de incorporación</span><div className="gds-kpi-value">{plan.data?'Activo':'—'}</div>{plan.data&&<Link prefetch={false} href={`/teams/${org}/eco/launchpad`}>Ver mis tareas</Link>}</div>
  </section>
  {c.admin_role&&<p><Link prefetch={false} className="btn secondary" href={`/teams/${org}/eco/settings`}>Activar o desactivar módulos</Link></p>}
  {!visible.length&&<p className="eco-empty">{c.admin_role?'Todavía no hay módulos activos. Actívalos según tu plan.':'Tu organización todavía no activa módulos de la Academia 360°.'}</p>}
  <div className="grid grid2 eco-modules">{visible.map(m=><article className="card eco-module" key={m.key} data-module={m.key}>
   <span className="pill">Módulo {m.number}</span><h2>{m.name.es}</h2><p>{m.tagline}</p>
   <Link prefetch={false} className="btn" href={`/teams/${org}/eco/${m.key}`}>Abrir</Link></article>)}</div>
  <p><Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></p>
 </main></LocalizedContent>;
}
