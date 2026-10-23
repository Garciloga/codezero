import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {isUuid,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {workspaceUser} from '../../../../lib/workspace-server';
import {organizationView} from '../../../../lib/organization-server';
import {EVALUATION_LABELS,MANAGER_ROLES,PARTICIPATION_LABELS,TALENT_ERRORS,talentCoreEnabled} from '../../../../lib/talent-core';
export const dynamic='force-dynamic';
const DONE:Record<string,string>={'projects.create':'Proyecto publicado para tu organización.','projects.status':'Estado del proyecto actualizado.','projects.apply':'Postulación enviada. La persona responsable recibió un aviso.','projects.participation':'Participación actualizada.'};
const STATUS:Record<string,string>={open:'Abierto a postulaciones',in_progress:'En curso',closed:'Cerrado'};
type Project={id:string;title:string;summary:string;skills:string[];slots:number;hours_per_week:number;status:string;owner_id:string};
type Part={project_id:string;user_id:string;status:string;motivation:string;evidence_note:string|null;evaluation:string|null;evaluation_note:string|null};

/** RV-3 · EXP-ENT-05 Internal Projects: misiones internas voluntarias con evidencia y evaluación humana. Separado de vacantes externas. */
export default async function Projects({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|undefined>>}){
 if(!workspaceEnabled()||!talentCoreEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const q=await searchParams,uid=session.user.id;
 const me=await session.supabase.from('organization_memberships').select('role,member_kind').eq('organization_id',org).eq('user_id',uid).eq('active',true).maybeSingle();
 if(me.error||!me.data)notFound();
 const manager=MANAGER_ROLES.includes(me.data.role),owner=['owner','admin'].includes(me.data.role),employee=(me.data.member_kind??'employee')==='employee';
 const view=manager?await organizationView(org,MANAGER_ROLES):null;
 const [projects,parts]=await Promise.all([
  session.supabase.from('internal_projects').select('id,title,summary,skills,slots,hours_per_week,status,owner_id').eq('organization_id',org).order('created_at',{ascending:false}).limit(300),
  session.supabase.from('internal_project_participants').select('project_id,user_id,status,motivation,evidence_note,evaluation,evaluation_note').eq('organization_id',org).limit(5000),
 ]);
 if(projects.error||parts.error)throw Error('PROJECTS_UNAVAILABLE');
 const names=new Map((view?.people??[]).map(p=>[p.user_id,p.display_name]));const name=(id:string)=>id===uid?'Tú':names.get(id)??'Persona';
 const list=(projects.data??[]) as Project[],all=(parts.data??[]) as Part[];
 const mineByProject=new Map(all.filter(p=>p.user_id===uid).map(p=>[p.project_id,p]));
 const hidden=(extra:Record<string,string>)=><><input type="hidden" name="organization_id" value={org}/>{Object.entries(extra).map(([k,v])=><input key={k} type="hidden" name={k} value={v}/>)}</>;
 const step=(p:Project,u:string,s:string,label:string,extra?:React.ReactNode)=><form method="post" action="/api/teams/talent" style={extra?undefined:{display:'inline'}}>{hidden({action:'projects.participation',project_id:p.id,user_id:u,step:s})}{extra} <button className="btn secondary">{label}</button></form>;
 return <LocalizedContent><main className="wrap"><span className="pill">Proyectos internos</span><h1>Proyectos y misiones internas</h1>
  <p>Proyectos voluntarios para desarrollar habilidades dentro de tu organización. Postularte es opcional; la evaluación la hace una persona distinta con base en tu evidencia. No cambia puesto, sueldo ni permisos y es independiente de la búsqueda de vacantes externas.</p>
  {q.error&&<p role="alert">{TALENT_ERRORS[q.error]??TALENT_ERRORS.SAVE_FAILED}</p>}{q.done&&<p role="status">{DONE[q.done]??'Listo.'}</p>}
  {list.length===0&&<p>Todavía no hay proyectos internos publicados.</p>}
  {list.map(p=>{const mine=mineByProject.get(p.id),team=all.filter(x=>x.project_id===p.id&&x.user_id!==uid),taken=all.filter(x=>x.project_id===p.id&&(x.status==='accepted'||x.status==='completed')).length;
   const lead=p.owner_id===uid||owner||manager;
   return <section key={p.id} className="card"><h2>{p.title}</h2><p>{STATUS[p.status]} · {taken}/{p.slots} lugares · {p.hours_per_week} h/semana{p.skills.length?` · ${p.skills.join(', ')}`:''}</p><p>{p.summary}</p>
    {mine?<div><p><strong>Tu participación:</strong> {PARTICIPATION_LABELS[mine.status]}{mine.evaluation?` · ${EVALUATION_LABELS[mine.evaluation]}`:''}</p>{mine.evaluation_note&&<p className="muted">{mine.evaluation_note}</p>}
      {mine.status==='accepted'&&step(p,uid,'evidence',mine.evidence_note?'Actualizar evidencia':'Registrar evidencia',<label>Evidencia de lo realizado<textarea name="text" rows={3} required minLength={20} maxLength={2000} defaultValue={mine.evidence_note??''}/></label>)}
      {(mine.status==='applied'||mine.status==='accepted')&&step(p,uid,'withdraw','Retirarme')}</div>
     :p.status==='open'&&employee&&p.owner_id!==uid&&<form method="post" action="/api/teams/talent">{hidden({action:'projects.apply',project_id:p.id})}<label>¿Por qué te interesa y qué quieres desarrollar?<textarea name="motivation" rows={3} required minLength={20} maxLength={1000}/></label><button className="btn">Postularme</button></form>}
    {mine&&(mine.status==='withdrawn'||mine.status==='declined')&&p.status==='open'&&<form method="post" action="/api/teams/talent">{hidden({action:'projects.apply',project_id:p.id})}<label>Volver a postularme<textarea name="motivation" rows={2} required minLength={20} maxLength={1000}/></label><button className="btn secondary">Enviar</button></form>}
    {lead&&team.length>0&&<details open={p.owner_id===uid}><summary>Participantes ({team.length})</summary><ul>{team.map(x=><li key={x.user_id}><strong translate="no">{name(x.user_id)}</strong> · {PARTICIPATION_LABELS[x.status]}{x.evaluation?` · ${EVALUATION_LABELS[x.evaluation]}`:''}<p className="muted">{x.motivation}</p>
     {x.status==='applied'&&<>{step(p,x.user_id,'accept','Aceptar')}{step(p,x.user_id,'decline','No avanzar')}</>}
     {x.status==='accepted'&&(x.evidence_note?<><p>Evidencia: {x.evidence_note}</p>{step(p,x.user_id,'evaluate','Registrar evaluación',<><label>Resultado<select name="evaluation" required><option value="meets">{EVALUATION_LABELS.meets}</option><option value="developing">{EVALUATION_LABELS.developing}</option></select></label><label>Retroalimentación<textarea name="text" rows={2} required minLength={10} maxLength={2000}/></label></>)}</>:<p className="muted">Esperando evidencia de la persona.</p>)}</li>)}</ul></details>}
    {(p.owner_id===uid||owner)&&p.status!=='closed'&&<p>{(['open','in_progress','closed'] as const).filter(s=>s!==p.status).map(s=><form key={s} method="post" action="/api/teams/talent" style={{display:'inline'}}>{hidden({action:'projects.status',project_id:p.id,status:s})}<button className="btn secondary">{s==='open'?'Reabrir postulaciones':s==='in_progress'?'Marcar en curso':'Cerrar proyecto'}</button> </form>)}</p>}
   </section>;})}
  {manager&&<form className="card" method="post" action="/api/teams/talent"><h2>Publicar proyecto interno</h2>{hidden({action:'projects.create'})}
   <label>Título<input name="title" required minLength={3} maxLength={160}/></label><label>Descripción y resultados esperados<textarea name="summary" rows={4} required minLength={20} maxLength={2000}/></label>
   <label>Habilidades que desarrolla (separadas por coma, hasta 10)<input name="skills" maxLength={700}/></label>
   <label>Lugares<input type="number" name="slots" min={1} max={50} defaultValue={3} required/></label><label>Horas por semana<input type="number" name="hours_per_week" min={1} max={40} defaultValue={4} required/></label>
   <button className="btn">Publicar</button></form>}
  <p><Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></p>
 </main></LocalizedContent>;
}
