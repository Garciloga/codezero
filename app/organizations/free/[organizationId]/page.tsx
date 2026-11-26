import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {workspaceUser} from '../../../../lib/workspace-server';
import {freeOrganizationForCurrentUser,FREE_EMPLOYEE_LIMIT} from '../../../../lib/free-organization-server';
import CopyInvitation from '../../../components/copy-invitation';
import LocalizedContent from '../../../components/localization/server';
import '../../../design-system/app-components.css';
import styles from '../free-organizations.module.css';

export const metadata={title:'Mi organización gratuita · Garciloga',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
const messages:Record<string,string>={
 CREATED:'Organización creada correctamente.',
 JOINED:'Ya formas parte de esta organización.',
 SAVED:'Cambios guardados.',
 INVITED:'Invitación creada. Comparte el enlace con la persona invitada.',
 INVALID_NAME:'Escribe un nombre de 2 a 120 caracteres.',
 INVALID_EMAIL:'Ingresa un correo electrónico válido.',
 ALREADY_MEMBER:'Este usuario ya pertenece a la organización.',
 UPGRADE_PENDING:'La empresa tiene un pago de upgrade abierto. No puedes agregar personas hasta completarlo o cancelar el checkout.',
 FREE_SEAT_LIMIT:'Alcanzaste los 5 empleados gratuitos. Revoca invitaciones o retira a un empleado para liberar un lugar.',
 FORBIDDEN:'No tienes permisos para esta operación.',
 INVITATION_UNAVAILABLE:'La invitación ya no está disponible.',
 UNKNOWN_EMPLOYEE:'No se encontró ese empleado.',
 RATE_LIMITED:'Demasiadas solicitudes. Intenta más tarde.',
 FAILED:'No se pudo guardar el cambio. Comprueba los datos e inténtalo de nuevo.'
};
export default async function FreeOrganizationDetail({params,searchParams}:{
 params:Promise<{organizationId:string}>;searchParams:Promise<{result?:string;upgrade?:string}>}){
 const {organizationId}=await params;
 const data=await freeOrganizationForCurrentUser(organizationId);
 if(!data){
  const session=await workspaceUser();
  if(session){const r=await session.supabase.from('organization_memberships').select('user_id')
    .eq('organization_id',organizationId).eq('user_id',session.user.id).eq('active',true).maybeSingle();
   if(r.data)redirect('/teams/'+organizationId);}
  notFound();
 }
 const query=await searchParams,result=query.result;
 const {organization,own,members,invitations,isOwner,occupied,remaining,isUpgradePending}=data;
 const hidden=(action:string)=><><input type="hidden" name="action" value={action}/>
  <input type="hidden" name="organization_id" value={organization.id}/></>;
 const initials=(name:string)=>name.split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'?';
 return <LocalizedContent><main className={`wrap gx-page gds-app ${styles.page}`}>
  <header className="gx-heading gds-app-heading-row">
   <div><p className="gx-eyebrow">Plan Gratis · Empresa</p><h1 translate="no">{organization.name}</h1>
    <p>{isOwner?'Eres responsable de esta organización.':'Perteneces a esta organización como colaborador.'}
     {' '}El plan es gratuito y no habilita módulos empresariales premium.</p></div>
   <div className="gds-heading-actions">
    <Link className="btn" href={'/organizations/free/'+organization.id+'/work'}>Abrir Clock In · Time Tracking · Time Off</Link>
   </div>
  </header>
  {result&&<p role="status" className="gds-callout">{messages[result]??messages.FAILED}</p>}
  {query.upgrade==='processing'&&<p role="status" className="gds-callout">Stripe recibió tu solicitud. La organización seguirá gratuita hasta que se confirme el pago y la migración. Actualiza esta página para verificar su estado; no vuelvas a contratar mientras se procesa.</p>}
  {query.upgrade==='cancelled'&&<section className="card">
   <p role="status">Regresaste sin completar el pago. La organización se mantiene gratuita.</p>
   {isOwner&&<form action="/api/organizations/free/upgrade/cancel" method="post">
    <input type="hidden" name="organization_id" value={organization.id}/>
    <button className="btn secondary" type="submit">Cancelar checkout y liberar la reserva</button>
   </form>}
  </section>}
  <section className="gds-kpis" aria-label="Cupo gratuito">
   <div className="card gds-kpi"><span className="gds-kpi-label">Lugares usados</span><strong className="gds-kpi-value">{occupied} de {FREE_EMPLOYEE_LIMIT}</strong>
    <span className="gds-progress" aria-hidden="true"><span style={{width:Math.min(100,Math.round(occupied/FREE_EMPLOYEE_LIMIT*100))+'%'}}/></span></div>
   <div className="card gds-kpi"><span className="gds-kpi-label">Disponibles</span><strong className="gds-kpi-value">{remaining}</strong></div>
   <div className="card gds-kpi"><span className="gds-kpi-label">Personas</span><strong className="gds-kpi-value">{members.length}</strong></div>
   <div className="card gds-kpi"><span className="gds-kpi-label">Invitaciones pendientes</span><strong className="gds-kpi-value">{invitations.length}</strong></div>
  </section>
  <p className="muted">Cupo gratuito: lugares para empleados utilizados o reservados por invitaciones pendientes. El responsable no cuenta dentro de esos cinco. Las invitaciones expiran en siete días y puedes revocarlas.</p>
  <div className={isOwner?'gds-split':'gds-stack'}>
   <div className="gds-split-main">
    <section className="card"><h2>Directorio de personas</h2>
     <div className="gds-person-grid">{members.map(person=><div key={person.user_id} className="card gds-person gds-person-static">
      <span className="gds-avatar" aria-hidden="true">{initials(person.display_name)}</span>
      <span className="gds-person-text"><strong translate="no">{person.display_name}</strong><small>{person.role==='owner'?'Responsable':'Empleado'}</small></span>
      {isOwner&&person.role==='employee'&&<form className="gds-person-meta" action="/api/organizations/free" method="post">
        {hidden('remove')}<input type="hidden" name="user_id" value={person.user_id}/>
        <button className="btn secondary" type="submit">Retirar</button>
      </form>}
     </div>)}</div>
    </section>
    {isOwner&&<section className="card"><h2>Invitaciones pendientes</h2>
     {invitations.length?<ul className="gds-row-list">{invitations.map(invite=><li key={invite.id}>
       <span><strong translate="no">{invite.email}</strong><small>Expira: <time dateTime={invite.expires_at}>
         {new Date(invite.expires_at).toLocaleDateString('es-MX',{timeZone:'UTC'})}</time></small></span>
       <span className="gds-heading-actions"><CopyInvitation path={'/organizations/free/join?id='+invite.id}/>
       <form action="/api/organizations/free" method="post">
        {hidden('revoke')}<input type="hidden" name="invitation_id" value={invite.id}/>
        <button className="btn secondary" type="submit">Revocar invitación</button>
       </form></span>
      </li>)}</ul>:<p className="gds-empty-inline">No tienes invitaciones pendientes.</p>}
    </section>}
    <section className="card"><h2>Operación básica · incluida sin costo</h2>
     <p>Tú y tus cinco empleados pueden registrar entradas, descansos y salidas, consultar horas trabajadas, solicitar permisos y revisar su estado. El responsable puede aprobar ausencias y descargar un CSV de los últimos 30 días.</p>
    </section>
   </div>
   {isOwner&&<aside className="gds-split-side">
    <form id="invitaciones" className={`card ${styles.anchorForm}`} action="/api/organizations/free" method="post">
     <h2>Invitar empleados</h2>
     <p className="muted">Comparte con cada persona su enlace privado. Debe iniciar sesión usando el correo invitado y confirmarlo antes de entrar.</p>
     {hidden('invite')}<label htmlFor="free-invite-email">Correo de empleado
      <input id="free-invite-email" type="email" name="email" placeholder="empleado@empresa.com"
       maxLength={200} autoComplete="off" required disabled={remaining===0||isUpgradePending}/></label>
     <button className="btn" type="submit" disabled={remaining===0}>Crear invitación gratuita</button>
     {remaining===0&&<p className="gds-callout">Ya no hay lugares disponibles. Puedes revocar una invitación pendiente o retirar a un empleado.</p>}
     {isUpgradePending&&<p role="status" className="gds-callout">Hay un checkout en curso: las altas están pausadas hasta confirmar el cobro, cancelar o expirar la sesión.</p>}
    </form>
    <section className="card"><h2>Da el siguiente paso con tu empresa</h2>
     <p>Conserva a tu equipo y activa el plan empresarial al confirmarse el pago. Selecciona Starter o Pro, y después contrata los módulos disponibles que necesites.</p>
     <Link className="btn" href={'/organizations/free/'+organization.id+'/upgrade'}>Mejorar mi organización</Link>
    </section>
    <form id="datos-organizacion" className={`card ${styles.anchorForm}`} action="/api/organizations/free" method="post">
     <h2>Datos de la organización</h2>
     {hidden('rename')}<label htmlFor="free-company-name">Nombre
      <input id="free-company-name" name="name" defaultValue={organization.name} minLength={2} maxLength={120} required/></label>
     <button className="btn secondary" type="submit">Guardar nombre</button>
    </form>
   </aside>}
  </div>
  <section className="card"><h2>Explora Garciloga</h2>
   <p>Este espacio permite organizar personas e invitaciones. Las rutas de aprendizaje personales del plan Free siguen disponibles en tu cuenta. Para evaluaciones de equipo, Suite Empresarial 360, automatizaciones, Talent y Harkat se requiere un plan empresarial.</p>
   <p className="gds-heading-actions"><Link className="btn secondary" href="/inicio">Mi espacio personal</Link>
    <Link className="btn" href="/companies">Conocer planes empresariales</Link></p>
  </section>
  <p><Link href="/organizations/free">Mis organizaciones gratuitas</Link></p>
 </main></LocalizedContent>;
}
