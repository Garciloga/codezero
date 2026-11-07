import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {workspaceUser} from '../../../../lib/workspace-server';
import {freeOrganizationForCurrentUser,FREE_EMPLOYEE_LIMIT} from '../../../../lib/free-organization-server';
import CopyInvitation from '../../../components/copy-invitation';
import LocalizedContent from '../../../components/localization/server';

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
 return <LocalizedContent><main className="wrap" style={{paddingBlock:'2rem'}}>
  <header className="editorial-hero">
   <header className="gx-heading"><p className="gx-eyebrow">Plan Gratis · Empresa</p><h1 translate="no">{organization.name}</h1></header>
   <p>{isOwner?'Eres responsable de esta organización.':'Perteneces a esta organización como colaborador.'}
    {' '}El plan es gratuito y no habilita módulos empresariales premium.</p>
  </header>
  {result&&<p role="status" className="card">{messages[result]??messages.FAILED}</p>}
  {query.upgrade==='processing'&&<p role="status" className="card">Stripe recibió tu solicitud. La organización seguirá gratuita hasta que se confirme el pago y la migración. Actualiza esta página para verificar su estado; no vuelvas a contratar mientras se procesa.</p>}
  {query.upgrade==='cancelled'&&<section className="card">
   <p role="status">Regresaste sin completar el pago. La organización se mantiene gratuita.</p>
   {isOwner&&<form action="/api/organizations/free/upgrade/cancel" method="post">
    <input type="hidden" name="organization_id" value={organization.id}/>
    <button className="btn secondary" type="submit">Cancelar checkout y liberar la reserva</button>
   </form>}
  </section>}
  {isOwner&&<section className="card"><h2>Da el siguiente paso con tu empresa</h2>
   <p>Conserva a tu equipo y activa el plan empresarial al confirmarse el pago. Selecciona Starter o Pro, y después contrata los módulos disponibles que necesites.</p>
   <Link className="btn" href={'/organizations/free/'+organization.id+'/upgrade'}>Mejorar mi organización</Link>
  </section>}
  <section className="card"><h2>Operación básica · incluida sin costo</h2>
   <p>Tú y tus cinco empleados pueden registrar entradas, descansos y salidas, consultar horas trabajadas, solicitar permisos y revisar su estado. El responsable puede aprobar ausencias y descargar un CSV de los últimos 30 días.</p>
   <Link className="btn" href={'/organizations/free/'+organization.id+'/work'}>Abrir Clock In · Time Tracking · Time Off</Link>
  </section>
  <section className="card"><h2>Cupo gratuito</h2>
   <p><strong>{occupied} de {FREE_EMPLOYEE_LIMIT} lugares</strong> para empleados utilizados o reservados por invitaciones pendientes. El responsable no cuenta dentro de esos cinco.</p>
   <p>Disponibles: <strong>{remaining}</strong>. Las invitaciones expiran en siete días y puedes revocarlas.</p>
  </section>
  <section className="card"><h2>Directorio de personas</h2>
   <ul>{members.map(person=><li key={person.user_id}>
     <span translate="no">{person.display_name}</span> · {person.role==='owner'?'Responsable':'Empleado'}
     {isOwner&&person.role==='employee'&&<form action="/api/organizations/free" method="post" style={{display:'inline-block',marginInlineStart:12}}>
       {hidden('remove')}<input type="hidden" name="user_id" value={person.user_id}/>
       <button className="btn secondary" type="submit">Retirar</button>
     </form>}
    </li>)}</ul>
  </section>
  {isOwner&&<>
   <section id="invitaciones" className="card" style={{scrollMarginTop:100}}><h2>Invitar empleados</h2>
    <p>Comparte con cada persona su enlace privado. Debe iniciar sesión usando el correo invitado y confirmarlo antes de entrar.</p>
    <form action="/api/organizations/free" method="post">
     {hidden('invite')}<label htmlFor="free-invite-email">Correo de empleado</label>
     <input id="free-invite-email" type="email" name="email" placeholder="empleado@empresa.com"
       maxLength={200} autoComplete="off" required disabled={remaining===0||isUpgradePending}/>
     <button className="btn" type="submit" disabled={remaining===0}>Crear invitación gratuita</button>
    </form>
    {remaining===0&&<p>Ya no hay lugares disponibles. Puedes revocar una invitación pendiente o retirar a un empleado.</p>}
    {isUpgradePending&&<p role="status">Hay un checkout en curso: las altas están pausadas hasta confirmar el cobro, cancelar o expirar la sesión.</p>}
   </section>
   <section className="card"><h2>Invitaciones pendientes</h2>
    {invitations.length?<ul>{invitations.map(invite=><li key={invite.id}>
      <strong translate="no">{invite.email}</strong> · Expira: <time dateTime={invite.expires_at}>
        {new Date(invite.expires_at).toLocaleDateString('es-MX',{timeZone:'UTC'})}</time>
      <CopyInvitation path={'/organizations/free/join?id='+invite.id}/>
      <form action="/api/organizations/free" method="post">
       {hidden('revoke')}<input type="hidden" name="invitation_id" value={invite.id}/>
       <button className="btn secondary" type="submit">Revocar invitación</button>
      </form>
     </li>)}</ul>:<p>No tienes invitaciones pendientes.</p>}
   </section>
   <section id="datos-organizacion" className="card" style={{scrollMarginTop:100}}><h2>Datos de la organización</h2>
    <form action="/api/organizations/free" method="post">
     {hidden('rename')}<label htmlFor="free-company-name">Nombre</label>
     <input id="free-company-name" name="name" defaultValue={organization.name} minLength={2} maxLength={120} required/>
     <button className="btn secondary" type="submit">Guardar nombre</button>
    </form>
   </section>
  </>}
  <section className="card"><h2>Explora Garciloga</h2>
   <p>Este espacio permite organizar personas e invitaciones. Las rutas de aprendizaje personales del plan Free siguen disponibles en tu cuenta. Para evaluaciones de equipo, Suite Empresarial 360, automatizaciones, Talent y Harkat se requiere un plan empresarial.</p>
   <p><Link className="btn secondary" href="/inicio">Mi espacio personal</Link>{' '}
    <Link className="btn" href="/companies">Conocer planes empresariales</Link></p>
  </section>
  <p><Link href="/organizations/free">Mis organizaciones gratuitas</Link></p>
 </main></LocalizedContent>;
}
