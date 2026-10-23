import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {isUuid,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {workspaceUser} from '../../../../lib/workspace-server';
import {organizationView} from '../../../../lib/organization-server';
import {type Award} from '../../../../lib/internal-credentials';
import {COMPLIANCE_LABELS,MANAGER_ROLES,ROLES,TALENT_ERRORS,applies,complianceMatrix,complianceStatus,talentCoreEnabled,type Member,type Requirement} from '../../../../lib/talent-core';
export const dynamic='force-dynamic';
const ROLE_LABELS:Record<string,string>={owner:'Propietario',admin:'Administración',manager:'Manager',supervisor:'Supervisión',learner:'Colaborador'};
const DONE:Record<string,string>={'compliance.define':'Requisito creado.','compliance.toggle':'Requisito actualizado.'};

/** RV-3 · EXP-ENT-04 Compliance Center: formación obligatoria por rol o puesto ligada a credenciales internas. */
export default async function Compliance({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|undefined>>}){
 if(!workspaceEnabled()||!talentCoreEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const q=await searchParams;
 const me=await session.supabase.from('organization_memberships').select('role,job_title,member_kind').eq('organization_id',org).eq('user_id',session.user.id).eq('active',true).maybeSingle();
 if(me.error||!me.data)notFound();
 const manager=MANAGER_ROLES.includes(me.data.role),owner=['owner','admin'].includes(me.data.role);
 const view=manager?await organizationView(org,MANAGER_ROLES):null;
 const [reqs,creds,awards,members]=await Promise.all([
  session.supabase.from('compliance_requirements').select('id,name,norm_label,credential_id,target_roles,target_job_title,grace_days,active,created_at').eq('organization_id',org).order('name'),
  session.supabase.from('organization_credentials').select('id,name,active').eq('organization_id',org).order('name'),
  session.supabase.from('organization_credential_awards').select('id,credential_id,user_id,awarded_at,expires_at,superseded_at,revoked_at').eq('organization_id',org).limit(5000),
  manager?session.supabase.from('organization_memberships').select('user_id,role,job_title,member_kind').eq('organization_id',org).eq('active',true).limit(2000):Promise.resolve({data:[],error:null}),
 ]);
 if(reqs.error||creds.error||awards.error||members.error)throw Error('COMPLIANCE_UNAVAILABLE');
 const requirements=(reqs.data??[]) as Requirement[],all=(awards.data??[]) as Award[];
 const credName=new Map((creds.data??[]).map(c=>[c.id,c.name]));
 const visible=new Set((view?.people??[]).map(p=>p.user_id));
 const names=new Map((view?.people??[]).map(p=>[p.user_id,p.display_name]));
 const team=((members.data??[]) as Member[]).filter(m=>visible.has(m.user_id)&&m.user_id!==session.user.id);
 const matrix=complianceMatrix(requirements,team,all);
 const self:Member={user_id:session.user.id,role:me.data.role,job_title:me.data.job_title,member_kind:me.data.member_kind};
 const mine=requirements.filter(r=>applies(r,self)).map(r=>({r,status:complianceStatus(r,all.filter(a=>a.user_id===self.user_id))}));
 const reqName=new Map(requirements.map(r=>[r.id,r.name]));
 const pending=matrix.rows.filter(x=>x.status==='overdue'||x.status==='expiring').sort((a,b)=>a.status.localeCompare(b.status));
 return <LocalizedContent><main className="wrap"><span className="pill">Compliance Center</span><h1>Formación obligatoria</h1>
  <p>Requisitos de formación por rol o puesto, ligados a credenciales internas con vigencia. Cumplir un requisito significa tener la credencial vigente; <strong>no equivale a una certificación de cumplimiento legal</strong>. Valida la normativa aplicable con tu área jurídica.</p>
  {q.error&&<p role="alert">{TALENT_ERRORS[q.error]??TALENT_ERRORS.SAVE_FAILED}</p>}{q.done&&<p role="status">{DONE[q.done]??'Listo.'}</p>}
  <section className="card"><h2>Mis requisitos</h2>{mine.length?<ul>{mine.map(({r,status})=><li key={r.id}><strong>{r.name}</strong>{r.norm_label?` · ${r.norm_label}`:''} · {COMPLIANCE_LABELS[status]} · credencial «{credName.get(r.credential_id)??'—'}»</li>)}</ul>:<p>No tienes requisitos obligatorios activos.</p>}
   <p className="muted"><Link href={`/teams/${org}/credentials`}>Ver mis credenciales</Link></p></section>
  {manager&&<section className="card"><h2>Mi equipo</h2>
   <p>{matrix.rate===null?'Sin requisitos aplicables a tu equipo.':`Cobertura vigente ${matrix.rate}% · cumple ${matrix.counts.compliant} · por vencer ${matrix.counts.expiring} · en plazo ${matrix.counts.due} · vencido ${matrix.counts.overdue}`}</p>
   {pending.length>0&&<div style={{overflowX:'auto'}}><table><thead><tr><th scope="col">Persona</th><th scope="col">Requisito</th><th scope="col">Estado</th></tr></thead><tbody>
    {pending.slice(0,200).map(x=><tr key={x.user_id+x.requirement_id}><td translate="no">{names.get(x.user_id)??'Persona'}</td><td>{reqName.get(x.requirement_id)}</td><td>{COMPLIANCE_LABELS[x.status]}</td></tr>)}
   </tbody></table></div>}
   <p className="muted">Las personas con requisitos vencidos reciben un aviso mensual. Para regularizar, otorga o renueva la credencial con evidencia en <Link href={`/teams/${org}/credentials`}>Credenciales internas</Link>.</p></section>}
  {owner&&<form className="card" method="post" action="/api/teams/talent"><h2>Nuevo requisito</h2><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="compliance.define"/>
   {(creds.data??[]).some(c=>c.active)?<>
   <label>Nombre<input name="name" required minLength={3} maxLength={120}/></label>
   <label>Norma o política de referencia (opcional)<input name="norm_label" maxLength={120} placeholder="Política interna de seguridad"/></label>
   <label>Credencial que acredita el requisito<select name="credential_id" required>{(creds.data??[]).filter(c=>c.active).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   <fieldset><legend>Roles a los que aplica (ninguno = todos)</legend>{ROLES.map(r=><label key={r} style={{display:'inline-flex',gap:6,marginRight:12,minHeight:44,alignItems:'center'}}><input type="checkbox" name="role" value={r}/>{ROLE_LABELS[r]}</label>)}</fieldset>
   <label>Solo para el puesto (opcional, texto exacto)<input name="job_title" maxLength={120}/></label>
   <label>Días de plazo para cumplirlo<input type="number" name="grace_days" min={0} max={180} defaultValue={30} required/></label>
   <button className="btn">Crear requisito</button></>:<p>Primero crea una credencial interna en <Link href={`/teams/${org}/credentials`}>Credenciales internas</Link>.</p>}</form>}
  {requirements.length>0&&<section className="card"><h2>Requisitos definidos</h2><ul>{requirements.map(r=><li key={r.id}><strong>{r.name}</strong>{r.active?'':' · inactivo'} · {r.target_roles.length?r.target_roles.map(x=>ROLE_LABELS[x]??x).join(', '):'todos los roles'}{r.target_job_title?` · puesto «${r.target_job_title}»`:''} · plazo {r.grace_days} días
   {owner&&<form method="post" action="/api/teams/talent" style={{display:'inline'}}><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="compliance.toggle"/><input type="hidden" name="requirement_id" value={r.id}/><input type="hidden" name="active" value={r.active?'0':'1'}/> <button className="btn secondary">{r.active?'Desactivar':'Activar'}</button></form>}</li>)}</ul></section>}
  <p><Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></p>
 </main></LocalizedContent>;
}
