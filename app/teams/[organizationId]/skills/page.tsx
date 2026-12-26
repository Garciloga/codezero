import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {toolLabsEnabled} from '../../../../lib/tool-labs';
import {LAB_ENTRIES,teamProgress,type ProgressRow} from '../../../../lib/activity-attempts';
import {prioritySkillKeys} from '../../../../lib/role-skills';
import {ROLE_WORKFLOWS} from '../../../../lib/career-role-workflows';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import {serverTranslator} from '../../../../lib/localization/server';
import "../team-governance.css";

const SKILLS=LAB_ENTRIES.filter(e=>e.level==='skill');
/** Lote 5 · avance por puesto en la compañía: prioridades del puesto de cada miembro visible, solo con intentos hechos desde esta compañía. */
export default async function TeamSkills({params}:{params:Promise<{organizationId:string}>}){
 if(!toolLabsEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const admin=createAdminSupabase();
 const [{data,error},t]=await Promise.all([admin.rpc('organization_activity_progress',{p_org:org,p_actor:session.user.id}),serverTranslator()]);
 if(error)notFound();
 const rows=((data??[]) as (ProgressRow&{user_id:string;display_name:string|null})[]).filter(r=>r.activity_key.startsWith('skill-'));
 const people=teamProgress(rows,SKILLS);
 // Members already authorized by the RPC above; only their position key is read.
 const ids=people.map(p=>p.user_id);
 const positions=ids.length?await admin.from('organization_memberships').select('user_id,learning_position_key').eq('organization_id',org).in('user_id',ids):{data:[],error:null};
 if(positions.error)notFound();
 const positionOf=new Map((positions.data??[]).map(m=>[m.user_id,m.learning_position_key as string|null]));
 const view=people.map(p=>{const pos=positionOf.get(p.user_id)??null,keys=prioritySkillKeys(pos),done=new Set(rows.filter(r=>r.user_id===p.user_id&&r.mastered).map(r=>r.activity_key));
  return {...p,pos,priority:keys.length,priorityMastered:keys.filter(k=>done.has(k)).length};});
 return <LocalizedContent><main className="wrap gx-page gds-app team-governance"><header className="gx-heading"><p className="gx-eyebrow">SKILLS INTELLIGENCE · EQUIPO</p><h1>Avance por puesto</h1>
  <p>Habilidades prioritarias del puesto de cada persona, con práctica hecha desde esta compañía. Mide práctica, no desempeño laboral ni competencia validada.</p></header>
  <div className="gds-kpis"><div className="card gds-kpi"><span className="gds-kpi-label">Personas con práctica</span><strong className="gds-kpi-value">{view.length}</strong></div><div className="card gds-kpi"><span className="gds-kpi-label">Habilidades disponibles</span><strong className="gds-kpi-value">{SKILLS.length}</strong></div></div>
  <section className="card">
   {view.length?<div className="vivo-table-scroll"><table className="ds-mobile-cards"><thead><tr><th scope="col">Persona</th><th scope="col">Puesto</th><th scope="col">Prioritarias dominadas</th><th scope="col">Habilidades dominadas</th><th scope="col">Intentos</th></tr></thead>
    <tbody>{view.map(p=><tr key={p.user_id}><th scope="row" translate="no">{p.name||p.user_id.slice(0,8)}</th><td><span className="ds-cell-label">Puesto</span>{p.pos&&Object.hasOwn(ROLE_WORKFLOWS,p.pos)?t(ROLE_WORKFLOWS[p.pos as keyof typeof ROLE_WORKFLOWS].title):'—'}</td><td><span className="ds-cell-label">Prioritarias dominadas</span>{p.priority?`${p.priorityMastered} / ${p.priority}`:'—'}</td><td><span className="ds-cell-label">Habilidades dominadas</span>{p.mastered}</td><td><span className="ds-cell-label">Intentos</span>{p.attempts}</td></tr>)}</tbody></table></div>
   :<p className="gds-empty-inline">Todavía no hay práctica por puesto desde esta compañía.</p>}</section>
  <nav className="gds-link-grid" aria-label="Herramientas de habilidades del equipo"><Link href={`/role-skills?organization_id=${org}`}>Abrir formación por puesto</Link><Link href={`/teams/${org}/labs`}>Avance en laboratorios</Link><Link href={`/teams/${org}/radar`}>Team Radar</Link><Link href={`/teams/${org}/readiness`}>Preparación formativa</Link><Link href={`/teams/${org}/plans`}>Planes de formación</Link><Link href={`/teams/${org}/academy`}>Academia de la empresa</Link><Link href={`/teams/${org}/evidence`}>Competencias validadas</Link><Link href={`/teams/${org}/credentials`}>Credenciales internas</Link><Link href={`/teams/${org}/feedback`}>Feedback y mentorías</Link><Link href={`/teams/${org}/succession`}>Sucesión</Link><Link href={`/teams/${org}/impact`}>Impacto</Link></nav>
  <div className="gds-app-actions"><Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></div>
 </main></LocalizedContent>;
}
