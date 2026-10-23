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
import {serverTranslator} from '../../../../lib/localization/server';
import {talentCoreEnabled} from '../../../../lib/talent-core';
import {integrationsEnabled} from '../../../../lib/integrations-core';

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
 return <LocalizedContent><main className="wrap"><h1>Avance por puesto</h1>
  <p>Habilidades prioritarias del puesto de cada persona, con práctica hecha desde esta compañía. Mide práctica, no desempeño laboral ni competencia validada.</p>
  <section className="card"><p>Personas con práctica · {view.length}</p><p>Habilidades disponibles · {SKILLS.length}</p>
   {view.length?<div className="vivo-table-scroll"><table><thead><tr><th scope="col">Persona</th><th scope="col">Puesto</th><th scope="col">Prioritarias dominadas</th><th scope="col">Habilidades dominadas</th><th scope="col">Intentos</th></tr></thead>
    <tbody>{view.map(p=><tr key={p.user_id}><th scope="row" translate="no">{p.name||p.user_id.slice(0,8)}</th><td>{p.pos&&Object.hasOwn(ROLE_WORKFLOWS,p.pos)?t(ROLE_WORKFLOWS[p.pos as keyof typeof ROLE_WORKFLOWS].title):'—'}</td><td>{p.priority?`${p.priorityMastered} / ${p.priority}`:'—'}</td><td>{p.mastered}</td><td>{p.attempts}</td></tr>)}</tbody></table></div>
   :<p>Todavía no hay práctica por puesto desde esta compañía.</p>}</section>
  <p><Link className="btn secondary" href={`/role-skills?organization_id=${org}`}>Abrir formación por puesto</Link> <Link className="btn secondary" href={`/teams/${org}/labs`}>Avance en laboratorios</Link> <Link className="btn secondary" href={`/teams/${org}/radar`}>Team Radar</Link> <Link className="btn secondary" href={`/teams/${org}/readiness`}>Preparación formativa</Link> <Link className="btn secondary" href={`/teams/${org}/plans`}>Planes de formación</Link> <Link className="btn secondary" href={`/teams/${org}/academy`}>Academia de la empresa</Link> <Link className="btn secondary" href={`/teams/${org}/evidence`}>Competencias validadas</Link> <Link className="btn secondary" href={`/teams/${org}/credentials`}>Credenciales internas</Link>{talentCoreEnabled()&&<> <Link className="btn secondary" href={`/teams/${org}/compliance`}>Formación obligatoria</Link> <Link className="btn secondary" href={`/teams/${org}/schedule`}>Agenda de formación</Link> <Link className="btn secondary" href={`/teams/${org}/projects`}>Proyectos internos</Link> <Link className="btn secondary" href={`/teams/${org}/passport`}>Skill Passport</Link> <Link className="btn secondary" href={`/teams/${org}/connect`}>Conectores</Link>{integrationsEnabled()&&<> <Link className="btn secondary" href={`/teams/${org}/integrations`}>Integraciones</Link></>}</>} <Link className="btn secondary" href={`/teams/${org}/feedback`}>Feedback y mentorías</Link> <Link className="btn secondary" href={`/teams/${org}/succession`}>Sucesión</Link> <Link className="btn secondary" href={`/teams/${org}/impact`}>Impacto</Link> <Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></p>
 </main></LocalizedContent>;
}
