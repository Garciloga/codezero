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
const REASONS={left_company:'Dejó la empresa',role_change:'Cambio de función',other:'Otro motivo'};
/** BILL-SEAT-01 · LIC-02 · OFF-01: who uses each seat, safe offboarding and reassignment. */
export default async function LicensesPage({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{result?:string}>}){
 const {organizationId:org}=await params,session=await operationsCompany(org);if(!session)notFound();
 const {result}=await searchParams,admin=createAdminSupabase();
 const internal=await isPlatformInternalOrganization(org);
 const [members,invites,events,teams,capacity]=await Promise.all([
  admin.from('organization_memberships').select('user_id,display_name,role,job_title').eq('organization_id',org).eq('active',true).order('display_name'),
  admin.from('organization_invitations').select('id,email,role,invited_name,expires_at').eq('organization_id',org).is('accepted_at',null).is('revoked_at',null).gt('expires_at',new Date().toISOString()).order('expires_at'),
  admin.from('company_seat_events').select('id,action,reason,target_id,created_at').eq('organization_id',org).order('created_at',{ascending:false}).limit(20),
  admin.from('organization_teams').select('id,name').eq('organization_id',org).order('name'),companyCapacity(org)]);
 if(members.error||invites.error||events.error||teams.error)throw Error('COMPANY_DATA_UNAVAILABLE');
 const s=seatStatus({seatLimit:capacity.contract?.seat_limit??0,used:capacity.used,active:Boolean(capacity.contract?.active),validUntil:capacity.contract?.valid_until??null});
 const supervisors=(members.data??[]).filter(m=>m.role!=='learner');
 const hidden=(action:string,user?:string)=><><input type="hidden" name="action" value={action}/>{user&&<input type="hidden" name="user_id" value={user}/>}</>;
 const route=`/api/teams/${org}/seats`;
 return <LocalizedContent><main className={`wrap gds-app ${styles.page}`}>
  <header className={`gx-heading ${styles.header}`}><div><p className="gx-eyebrow" translate="no">{session.company.name}</p><h1>Licencias y bajas</h1><p><Link href={`/teams/${org}`}>← Volver a mi compañía</Link></p></div><div className={styles.actions}><Link className={buttonClass({variant:'secondary'})} href={`/teams/${org}/import`}>Alta masiva por Excel</Link><Link className={buttonClass({variant:'secondary'})} href={`/teams/${org}/evaluation`}>Informes de evaluación</Link><Link className={buttonClass({variant:'secondary'})} href={`/teams/${org}/departures`}>Bajas programadas y licencias reservadas</Link></div></header>
  {result&&<p role="status">{result==='saved'?'Cambios guardados.':SEAT_ERROR_LABELS[result]??SEAT_ERROR_LABELS.FAILED}</p>}
  <section className={`${styles.metrics} gds-kpis`} aria-label="Estado de licencias">
   <div className="card gds-kpi"><span className="gds-kpi-label">{internal?'Licencias internas':'Asientos contratados'}</span><div className="gds-kpi-value">{internal?'Sin límite':capacity.contract?.seat_limit??0}</div></div>
   <div className="card gds-kpi"><span className="gds-kpi-label">En uso (miembros + invitaciones)</span><div className="gds-kpi-value">{capacity.used}</div><div className="bar"><i style={{width:Math.round(s.utilization*100)+'%'}}/></div></div>
   <div className="card gds-kpi"><span className="gds-kpi-label">Disponibles</span><div className="gds-kpi-value">{internal?'Sin límite':s.available}</div></div>
   <div className="card gds-kpi"><span className="gds-kpi-label">Vigencia</span><div className="gds-kpi-value">{internal?'Interna, sin cobro':s.daysLeft==null?'—':s.valid?s.daysLeft+' días':'Vencido'}</div></div>
  </section>
  {!internal&&s.overLimit&&<p role="alert">Hay más asientos ocupados que contratados. Da de baja o libera invitaciones, o amplía el contrato.</p>}
  <section className={styles.panel}><h2>Qué pasa al dar de baja</h2><ul>{OFFBOARDING_STEPS.map(x=><li key={x}>{x}</li>)}</ul></section>
  <section className={styles.panel}><h2>Invitaciones que reservan asiento</h2>{invites.data?.length?<ul className={styles.list}>{invites.data.map(i=><li key={i.id}><span translate="no">{i.invited_name?`${i.invited_name} · `:''}{i.email}</span> · {ORGANIZATION_ROLES[i.role as OrganizationRole]} · vence {i.expires_at.slice(0,10)} <form action={route} method="post">{hidden('release')}<input type="hidden" name="invitation_id" value={i.id}/><button className={buttonClass({variant:'secondary'})}>Liberar asiento</button></form></li>)}</ul>:<p className="gds-empty-inline">No hay invitaciones pendientes.</p>}</section>
  {members.data?.filter(m=>m.role!=='owner'&&m.user_id!==session.user.id).map(m=><section className={styles.panel} key={m.user_id}>
   <h2 translate="no">{m.display_name}</h2><p>{ORGANIZATION_ROLES[m.role as OrganizationRole]}{m.job_title&&<> · <span translate="no">{m.job_title}</span></>}</p>
   <details className={styles.details}><summary>Dar de baja</summary><form className={styles.form} action={route} method="post">{hidden('offboard',m.user_id)}
    <label>Motivo<select name="reason">{Object.entries(REASONS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    <label>Sus reportes directos pasan a<select name="successor_id" defaultValue=""><option value="">Su jefe actual</option>{supervisors.filter(x=>x.user_id!==m.user_id).map(x=><option key={x.user_id} value={x.user_id} translate="no">{x.display_name}</option>)}</select></label>
    <label><input type="checkbox" name="confirm" value="1" required/>Confirmo la baja y que el asiento quedará libre</label><button className={buttonClass({})}>Dar de baja</button></form></details>
   <details className={styles.details}><summary>Reasignar su licencia a otra persona</summary><form className={styles.form} action={route} method="post">{hidden('reassign',m.user_id)}
    <label>Correo de la nueva persona<input name="email" type="email" required maxLength={200}/></label>
    <label>Rol<select name="role" defaultValue="learner">{(['learner','supervisor','manager','admin'] as const).map(r=><option key={r} value={r}>{ORGANIZATION_ROLES[r]}</option>)}</select></label>
    <label>Equipo<select name="team_id" defaultValue=""><option value="">Sin equipo</option>{teams.data?.map(t=><option key={t.id} value={t.id} translate="no">{t.name}</option>)}</select></label>
    <label><input type="checkbox" name="confirm" value="1" required/>Confirmo la baja de esta persona y la invitación a la nueva</label><button className={buttonClass({})}>Reasignar licencia</button></form></details>
  </section>)}
  <section className={styles.panel}><h2>Historial reciente</h2>{events.data?.length?<ul className={styles.list}>{events.data.map(e=><li key={e.id}>{e.created_at.slice(0,10)} · {e.action==='reassigned'?'Licencia reasignada':'Baja'} · <span translate="no">{members.data?.find(m=>m.user_id===e.target_id)?.display_name??'Exmiembro'}</span></li>)}</ul>:<p className="gds-empty-inline">Sin bajas registradas.</p>}</section>
 </main></LocalizedContent>;
}
