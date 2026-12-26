import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {toolLabsEnabled} from '../../../../lib/tool-labs';
import {TOOL_LAB_ENTRIES,teamProgress,type ProgressRow} from '../../../../lib/activity-attempts';
import {localeContext} from '../../../../lib/localization/server';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import {LANGUAGE_TAGS} from '../../../../lib/localization/shared';
import "../team-governance.css";

/** Lote 4 · avance de laboratorios por compañía: solo intentos hechos en esta compañía y solo de miembros visibles para quien consulta. */
export default async function TeamLabs({params}:{params:Promise<{organizationId:string}>}){
 if(!toolLabsEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const [{data,error},{locale}]=await Promise.all([createAdminSupabase().rpc('organization_activity_progress',{p_org:org,p_actor:session.user.id}),localeContext()]);
 if(error)notFound();
 const people=teamProgress((data??[]) as (ProgressRow&{user_id:string;display_name:string|null})[]);
 const date=(v:string)=>v?new Date(v).toLocaleDateString(LANGUAGE_TAGS[locale],{timeZone:'America/Mexico_City'}):'—';
 return <LocalizedContent><main className="wrap gx-page gds-app team-governance"><header className="gx-heading gds-app-heading-row"><div><p className="gx-eyebrow">SKILLS INTELLIGENCE · EQUIPO</p><h1>Avance en laboratorios</h1><p>Práctica con datos ficticios hecha desde esta compañía. Mide constancia y dominio de herramientas; no es una evaluación de desempeño ni evidencia de competencia.</p></div><Link className="btn" href={`/tool-labs?organization_id=${org}`}>Abrir laboratorios</Link></header>
  <div className="gds-kpis"><div className="card gds-kpi"><span className="gds-kpi-label">Personas con intentos</span><strong className="gds-kpi-value">{people.length}</strong></div><div className="card gds-kpi"><span className="gds-kpi-label">Laboratorios disponibles</span><strong className="gds-kpi-value">{TOOL_LAB_ENTRIES.length}</strong></div></div>
  <section className="card">
   {people.length?<div className="vivo-table-scroll"><table><thead><tr><th scope="col">Persona</th><th scope="col">Laboratorios dominados</th><th scope="col">Laboratorios iniciados</th><th scope="col">Intentos</th><th scope="col">Último intento</th></tr></thead>
    <tbody>{people.map(p=><tr key={p.user_id}><th scope="row" translate="no">{p.name||p.user_id.slice(0,8)}</th><td>{p.mastered}</td><td>{p.started}</td><td>{p.attempts}</td><td>{date(p.last_at)}</td></tr>)}</tbody></table></div>
   :<p className="gds-empty-inline">Todavía no hay intentos desde esta compañía.</p>}</section>
  <div className="gds-app-actions"><Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></div>
 </main></LocalizedContent>;
}
