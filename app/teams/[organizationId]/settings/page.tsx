import {notFound} from 'next/navigation';
import Link from 'next/link';
import {companyContext,companyCapacity} from '../../../../lib/company-server';
import {isPlatformInternalOrganization} from '../../../../lib/platform-internal-server';
import {createAdminSupabase} from '../../../../lib/admin';
import CompanyBrandEditor from '../../../components/enterprise/company-brand-editor';
import LocalizedContent from '../../../components/localization/server';
import {operationsEnabled} from '../../../../lib/operations-feature';
import {readCompanyMobileExperience} from '../../../../lib/company-mobile-experience';
import CompanyMobileModeSetting from '../../../components/enterprise/company-mobile-mode-setting';
import MemberModulePermissions from '../../../components/enterprise/member-module-permissions';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import styles from '../team-journey.module.css';
import {Button,TextField} from '../../../ui';
export default async function CompanySettings({params,searchParams}:{params:Promise<{organizationId:string}>,searchParams:Promise<{result?:string;mobile?:string;mobile_org?:string}>}){
 const {organizationId:org}=await params,session=await companyContext(org);if(!session)notFound();
 const internal=await isPlatformInternalOrganization(org);
 const mobileMode=await readCompanyMobileExperience(session.supabase,org);
 const mobileStatus=await searchParams;
 const [{data:teams,error:teamError},{data:members,error:memberError},{data:grants,error:grantError},{data:teamMembers,error:teamMembersError},capacity]=await Promise.all([
 session.supabase.from('organization_teams').select('id,name').eq('organization_id',org).order('name'),
 session.supabase.from('organization_memberships').select('user_id,display_name,role,can_brand').eq('organization_id',org).eq('active',true).order('display_name'),
 session.supabase.from('organization_team_grants').select('team_id,user_id,can_view,can_invite').eq('organization_id',org),
 session.supabase.from('organization_team_members').select('team_id,user_id').eq('organization_id',org),companyCapacity(org)]);
 if(teamError||memberError||grantError||teamMembersError)throw Error('COMPANY_DATA_UNAVAILABLE');
 const hidden=(action:string)=><><input type="hidden" name="action" value={action}/><input type="hidden" name="organization_id" value={org}/></>;
 return <LocalizedContent><main className={`wrap gds-app ${styles.page}`}><header className="gx-heading gds-app-heading-row"><div><p className="gx-eyebrow" translate="no">{session.company.name}</p><h1>Configuración de empresa y equipos</h1><p><Link href={`/ajustes?empresa=${encodeURIComponent(org)}#empresa`}>← Volver a Ajustes</Link>{' · '}<Link href={`/teams/${org}`}>Mi compañía</Link></p></div>{session.manager&&<div className="gds-heading-actions"><Link href={`/teams/${org}/ampliar`} className="btn secondary">{internal?'Mi acceso Enterprise interno':'Ampliar plan y módulos'}</Link>{operationsEnabled()&&<Link href={`/teams/${org}/licenses`} className="btn secondary">Licencias e informes</Link>}</div>}</header>{internal?<p>Organización Enterprise interna: <strong>sin límite comercial de empleados</strong>. Miembros e invitaciones: {capacity.used}.</p>:<div className="gds-kpis"><div className="card gds-kpi"><p className="gds-kpi-label">Cupo contratado</p><p className="gds-kpi-value">{capacity.contract?.seat_limit??0}</p></div><div className="card gds-kpi"><p className="gds-kpi-label">Miembros e invitaciones</p><p className="gds-kpi-value">{capacity.used}</p></div><div className="card gds-kpi"><p className="gds-kpi-label">Asientos disponibles</p><p className="gds-kpi-value">{capacity.available}</p></div></div>}<p>Una persona usa un asiento por compañía aunque esté en varios equipos. Las invitaciones vigentes reservan un asiento; revocarlas o dejarlas expirar libera esa reserva.</p>{(await searchParams).result&&<p role="status">{(await searchParams).result==='saved'?'Cambios guardados.':'No se pudo guardar. Revisa tus permisos y los datos.'}</p>}
 {session.manager&&<div id="experiencia-movil"><CompanyMobileModeSetting organizationId={org} companyName={session.company.name} current={mobileMode} status={mobileStatus.mobile}/></div>}
 {session.canBrand&&<div id="marca" style={{scrollMarginTop:100}}><CompanyBrandEditor org={org}/></div>}
 {session.manager&&<><MemberModulePermissions organizationId={org}/><section id="equipos" className={styles.panel} style={{scrollMarginTop:100}}><h2>Crear equipo interno</h2><form action="/api/company/manage" method="post">{hidden('team')}<TextField label="Nombre del equipo" name="name" minLength={2} maxLength={120} isRequired/><Button type="submit">Crear equipo</Button></form></section>
 <div className={styles.sectionList}>{teams?.map(team=><section className={styles.panel} key={team.id}><div className={styles.panelHeader}><h2 translate="no">{team.name}</h2><small>{members?.length??0} personas disponibles</small></div><p>El permiso de ver este equipo se concede a una persona y no abre acceso al resto de su equipo. Invitar permite incorporar colaboradores; elevar roles sigue reservado a Dueño/Admin.</p><div className={styles.permissionGrid}>{members?.map(member=>{const grant=grants?.find(g=>g.team_id===team.id&&g.user_id===member.user_id),belongs=teamMembers?.some(m=>m.team_id===team.id&&m.user_id===member.user_id);return <form className={styles.permissionRow} action="/api/company/manage" method="post" key={member.user_id}>{hidden('team')}<input type="hidden" name="team_id" value={team.id}/><input type="hidden" name="user_id" value={member.user_id}/><strong translate="no">{member.display_name}</strong><label><input name="member" type="checkbox" value="1" defaultChecked={belongs}/>Pertenece al equipo</label><label><input name="can_view" type="checkbox" value="1" defaultChecked={grant?.can_view}/>Puede ver este equipo</label><label><input name="can_invite" type="checkbox" value="1" defaultChecked={grant?.can_invite}/>Puede invitar a este equipo</label><Button variant="secondary" type="submit">Guardar permisos</Button></form>;})}</div></section>)}</div>
 <section id="permisos" className={styles.panel} style={{scrollMarginTop:100}}><h2>Permiso de personalizar marca</h2><div className={styles.permissionGrid}>{members?.map(m=><form className={styles.permissionRow} key={m.user_id} action="/api/company/manage" method="post">{hidden('brand_permission')}<input type="hidden" name="user_id" value={m.user_id}/><strong translate="no">{m.display_name}</strong><label><input name="enabled" value="1" type="checkbox" defaultChecked={m.can_brand}/>Puede editar logo e imagen</label><Button variant="secondary" type="submit">Guardar permiso</Button></form>)}</div></section></>}
 {!session.manager&&<section className={styles.panel}><h2>Mis equipos</h2><ul>{teams?.map(t=><li key={t.id} translate="no">{t.name}</li>)}</ul><p>Solo ves equipos permitidos. Los datos de otras compañías permanecen separados.</p></section>}
 </main></LocalizedContent>;
}
