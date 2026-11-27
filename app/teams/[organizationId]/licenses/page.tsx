import {notFound} from 'next/navigation';
import Link from 'next/link';
import {createAdminSupabase} from '../../../../lib/admin';
import {operationsCompany} from '../../../../lib/operations-server';
import {companyCapacity} from '../../../../lib/company-server';
import {isPlatformInternalOrganization} from '../../../../lib/platform-internal-server';
import {ORGANIZATION_ROLES,type OrganizationRole} from '../../../../lib/organization-metrics';
import {seatStatus,OFFBOARDING_STEPS,SEAT_ERROR_LABELS} from '../../../../lib/seat-lifecycle';
import LocalizedContent from '../../../components/localization/server';
import {buttonClass} from '../../../ui';
import styles from '../licensing.module.css';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import { Button, Checkbox, Select, TextField } from "../../../ui";
import BulkDepartures from './bulk-departures';
const REASONS={left_company:'Dejó la empresa',role_change:'Cambio de función',other:'Otro motivo'};
/** BILL-SEAT-01 · LIC-02 · OFF-01: who uses each seat, safe offboarding and reassignment. */
export default async function LicensesPage({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{result?:string;page?:string;invitePage?:string}>}){
 const {organizationId:org}=await params,session=await operationsCompany(org);if(!session)notFound();
 const {result,page:pageParam,invitePage:invitePageParam}=await searchParams,admin=createAdminSupabase();
 const requestedPage=Number(pageParam??'1');
 const page=Number.isSafeInteger(requestedPage)&&requestedPage>0?Math.min(requestedPage,100000):1;
 const requestedInvitePage=Number(invitePageParam??'1');
 const invitePage=Number.isSafeInteger(requestedInvitePage)&&requestedInvitePage>0?Math.min(requestedInvitePage,100000):1;
 const pageSize=50;
 const internal=await isPlatformInternalOrganization(org);
 const [members,successors,invites,events,teams,capacity]=await Promise.all([
  admin.from('organization_memberships').select('user_id,display_name,role,job_title',{count:'exact'}).eq('organization_id',org).eq('active',true).neq('role','owner').neq('user_id',session.user.id).order('display_name').order('user_id').range((page-1)*pageSize,page*pageSize-1),
  admin.from('organization_memberships').select('user_id,display_name,role').eq('organization_id',org).eq('active',true).in('role',['owner','admin','manager','supervisor']).order('display_name').limit(1001),
  admin.from('organization_invitations').select('id,email,role,invited_name,expires_at',{count:'exact'}).eq('organization_id',org).is('accepted_at',null).is('revoked_at',null).gt('expires_at',new Date().toISOString()).order('expires_at').order('id').range((invitePage-1)*pageSize,invitePage*pageSize-1),
  admin.from('company_seat_events').select('id,action,reason,target_id,created_at').eq('organization_id',org).order('created_at',{ascending:false}).limit(20),
  admin.from('organization_teams').select('id,name').eq('organization_id',org).order('name'),companyCapacity(org)]);
 if(members.error||successors.error||invites.error||events.error||teams.error)throw Error('COMPANY_DATA_UNAVAILABLE');
 const s=seatStatus({seatLimit:capacity.contract?.seat_limit??0,used:capacity.used,active:Boolean(capacity.contract?.active),validUntil:capacity.contract?.valid_until??null});
 const supervisors=successors.data??[];
 const pages=Math.max(1,Math.ceil((members.count??0)/pageSize));
 const invitePages=Math.max(1,Math.ceil((invites.count??0)/pageSize));
 const hidden=(action:string,user?:string)=><><input type="hidden" name="action" value={action}/>{user&&<input type="hidden" name="user_id" value={user}/>}</>;
 const route=`/api/teams/${org}/seats`;
 return <LocalizedContent><main className={`wrap gds-app ${styles.page}`}>
  <header className="gx-heading gds-app-heading-row"><div><p className="gx-eyebrow" translate="no">{session.company.name}</p><h1>Licencias y bajas</h1><p><Link href={`/teams/${org}`}>← Volver a mi compañía</Link></p></div><div className="gds-heading-actions"><Link className="btn secondary" href={`/teams/${org}/import`}>Alta masiva por Excel</Link><Link className="btn secondary" href={`/teams/${org}/evaluation`}>Informes de evaluación</Link><Link className="btn secondary" href={`/teams/${org}/departures`}>Bajas programadas y licencias reservadas</Link><Link className="btn secondary" href={`/teams/${org}/rotacion`}>Rotación de personal</Link><Link className="btn secondary" href={`/teams/${org}/recontratacion`}>Recontratación</Link></div></header>
  {result&&<p role="status">{result==='saved'?'Cambios guardados.':SEAT_ERROR_LABELS[result]??SEAT_ERROR_LABELS.FAILED}</p>}
  <section className={`${styles.metrics} gds-kpis`} aria-label="Estado de licencias">
   <div className="card gds-kpi"><span className="gds-kpi-label">{internal?'Licencias internas':'Asientos contratados'}</span><div className="gds-kpi-value">{internal?'Sin límite':capacity.contract?.seat_limit??0}</div></div>
   <div className="card gds-kpi"><span className="gds-kpi-label">En uso (miembros + invitaciones)</span><div className="gds-kpi-value">{capacity.used}</div>{!internal&&<><div className="bar"><i style={{width:Math.round(s.utilization*100)+'%'}}/></div><span className={styles.utilization}>{Math.round(s.utilization*100)}%</span></>}</div>
   <div className="card gds-kpi"><span className="gds-kpi-label">Disponibles</span><div className="gds-kpi-value">{internal?'Sin límite':s.available}</div></div>
   <div className="card gds-kpi"><span className="gds-kpi-label">Vigencia</span><div className="gds-kpi-value">{internal?'Interna, sin cobro':s.daysLeft==null?'—':s.valid?s.daysLeft+' días':'Vencido'}</div></div>
  </section>
  {!internal&&s.overLimit&&<p role="alert">Hay más asientos ocupados que contratados. Da de baja o libera invitaciones, o amplía el contrato.</p>}
  <section className="card"><h2>Qué pasa al dar de baja</h2><ul>{OFFBOARDING_STEPS.map(x=><li key={x}>{x}</li>)}</ul></section>
  <section className="card"><h2>Invitaciones que reservan asiento</h2><p>{invites.count??'No disponible'} invitaciones vigentes · Página {invitePage} de {invitePages}</p>{invites.data?.length?<ul>{invites.data.map(i=><li key={i.id}><span translate="no">{i.invited_name?`${i.invited_name} · `:''}{i.email}</span> · {ORGANIZATION_ROLES[i.role as OrganizationRole]} · vence {i.expires_at.slice(0,10)} <form action={route} method="post" style={{display:'inline'}}>{hidden('release')}<input type="hidden" name="invitation_id" value={i.id}/><Button variant="secondary" type="submit">Liberar asiento</Button></form></li>)}</ul>:<p className="gds-empty-inline">No hay invitaciones pendientes en esta página.</p>}<nav aria-label="Páginas de invitaciones">{invitePage>1&&<Link className="btn secondary" href={`/teams/${org}/licenses?page=${page}&invitePage=${invitePage-1}`}>Anterior</Link>} {invitePage<invitePages&&<Link className="btn secondary" href={`/teams/${org}/licenses?page=${page}&invitePage=${invitePage+1}`}>Siguiente</Link>}</nav></section>
  <p>Personas disponibles para gestionar: {members.count??'No disponible'} · Página {page} de {pages}</p>
  {supervisors.length>1000&&<p role="alert">Hay más de 1000 responsables disponibles. Solicita apoyo para elegir un sucesor que no aparece en esta lista.</p>}
  <BulkDepartures org={org} members={members.data??[]} successors={supervisors}/>
  {members.data?.map(m=><section className="card" key={m.user_id}>
   <h2 translate="no">{m.display_name}</h2><p>{ORGANIZATION_ROLES[m.role as OrganizationRole]}{m.job_title&&<> · <span translate="no">{m.job_title}</span></>}</p>
   <details><summary>Dar de baja</summary><form action={route} method="post">{hidden('offboard',m.user_id)}
    <Select label="Motivo" name="reason" options={[...Object.entries(REASONS).map(([k,v]) => ({ id: String(k), label: String(v) }))]} />
    <label>Sus reportes directos pasan a<select name="successor_id" defaultValue=""><option value="">Su jefe actual</option>{supervisors.filter(x=>x.user_id!==m.user_id).map(x=><option key={x.user_id} value={x.user_id} translate="no">{x.display_name}</option>)}</select></label>
    <Checkbox name="confirm" value="1" isRequired>Confirmo la baja y que el asiento quedará libre</Checkbox><Button type="submit">Dar de baja</Button></form></details>
   <details><summary>Reasignar su licencia a otra persona</summary><form action={route} method="post">{hidden('reassign',m.user_id)}
    <TextField label="Correo de la nueva persona" name="email" maxLength={200} isRequired type="email" />
    <Select label="Rol" name="role" defaultValue="learner" options={[...(['learner','supervisor','manager','admin'] as const).map((r) => ({ id: String(r), label: String(ORGANIZATION_ROLES[r]) }))]} />
    <label>Equipo<select name="team_id" defaultValue=""><option value="">Sin equipo</option>{teams.data?.map(t=><option key={t.id} value={t.id} translate="no">{t.name}</option>)}</select></label>
    <Checkbox name="confirm" value="1" isRequired>Confirmo la baja de esta persona y la invitación a la nueva</Checkbox><Button type="submit">Reasignar licencia</Button></form></details>
  </section>)}
  <nav aria-label="Páginas de personas">{page>1&&<Link className="btn secondary" href={`/teams/${org}/licenses?page=${page-1}&invitePage=${invitePage}`}>Anterior</Link>} {page<pages&&<Link className="btn secondary" href={`/teams/${org}/licenses?page=${page+1}&invitePage=${invitePage}`}>Siguiente</Link>}</nav>
  <section className={`card ${styles.section}`}><h2>Historial reciente</h2>{events.data?.length?<ul>{events.data.map(e=><li key={e.id}>{e.created_at.slice(0,10)} · {e.action==='reassigned'?'Licencia reasignada':'Baja'} · <span translate="no">{members.data?.find(m=>m.user_id===e.target_id)?.display_name??'Exmiembro'}</span></li>)}</ul>:<p className="gds-empty-inline">Sin bajas registradas.</p>}</section>
 </main></LocalizedContent>;
}
