import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {createServerSupabase} from '../../../../../lib/supabase-server';
import {workspaceEnabled} from '../../../../../lib/workspace-sandbox';
import {readPendingInvitations} from '../../../../../lib/identity-access/invitation-admin.mjs';

type PageProps = {params:Promise<{organizationId:string}>;searchParams:Promise<{revocada?:string}>};

export default async function IdentityInvitationsPage({params,searchParams}:PageProps) {
  if (!workspaceEnabled()) notFound();
  const {organizationId} = await params;
  const client = await createServerSupabase();
  const {data,error} = await client.auth.getUser();
  const user = data?.user;
  if (error || !user || !user.email_confirmed_at || user.is_anonymous === true) redirect('/login');
  const result = await readPendingInvitations(client,user.id,organizationId);
  if (result.status === 400 || result.status === 403) notFound();
  if (result.status !== 200 || !result.invitations) throw new Error('IDENTITY_INVITATIONS_UNAVAILABLE');
  const {revocada} = await searchParams;
  return <main className="wrap">
    <div className="nav"><div><span className="pill">IDENTIDAD Y ACCESO</span>
      <h1>Invitaciones de {result.organizationName}</h1>
      <p className="muted">Revisa y revoca las invitaciones pendientes de esta organización.</p>
    </div><Link className="btn secondary" href={'/identity-access/organizations/'+organizationId+'/memberships'}>
      Volver a accesos</Link></div>
    {revocada === '1' && <p role="status">La solicitud de revocación se completó.</p>}
    {result.invitations.length === 0 ? <section className="card"><p>No hay invitaciones pendientes vigentes.</p></section> :
      <div className="grid" style={{gap:16}}>{result.invitations.map(invitation=><section className="card" key={invitation.id}>
        <h2>{invitation.email}</h2>
        <p className="muted">Rol previsto: {invitation.role} · Vence: {new Date(invitation.expiresAt).toLocaleDateString('es-MX',{timeZone:'UTC'})}</p>
        <form method="post" action="/api/identity-access/invitations/revoke">
          <input type="hidden" name="organization_id" value={organizationId}/>
          <input type="hidden" name="invitation_id" value={invitation.id}/>
          <button type="submit" className="btn secondary">Revocar invitación</button>
        </form>
      </section>)}</div>}
    <p className="muted">Las invitaciones aceptadas, vencidas o previamente revocadas no aparecen aquí.
      La autorización y el estado se comprueban nuevamente en el servidor antes de procesar una revocación.</p>
  </main>;
}
