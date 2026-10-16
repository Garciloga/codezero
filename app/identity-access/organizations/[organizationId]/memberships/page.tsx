import Link from 'next/link';
import {notFound, redirect} from 'next/navigation';
import {createServerSupabase} from '../../../../../lib/supabase-server';
import {workspaceEnabled} from '../../../../../lib/workspace-sandbox';
import {readManageableMemberships} from '../../../../../lib/identity-access/member-directory.mjs';
import MembershipEditor from './membership-editor';

type PageProps = {params:Promise<{organizationId:string}>};

export default async function IdentityMembershipsPage({params}:PageProps) {
  if (!workspaceEnabled()) notFound();
  const {organizationId} = await params;
  const client = await createServerSupabase();
  const {data,error} = await client.auth.getUser();
  const user = data?.user;
  if (error || !user || !user.email_confirmed_at || user.is_anonymous === true) redirect('/login');
  const result = await readManageableMemberships(client,user.id,organizationId);
  if (result.status === 400 || result.status === 403) notFound();
  if (result.status !== 200 || !result.body) throw new Error('IDENTITY_MEMBERSHIPS_UNAVAILABLE');
  const {organizationName,actorRole,actorId,members} = result.body;
  return <main className="wrap">
    <div className="nav"><div><span className="pill">IDENTIDAD Y ACCESO</span>
      <h1>Accesos de {organizationName}</h1>
      <p className="muted">Administra los roles y el acceso de los miembros activos de esta organización.</p>
    </div><Link className="btn secondary" href="/identity-access/organizations">Mis organizaciones</Link></div>
    {members.length === 0 ? <section className="card"><p>No hay miembros activos visibles.</p></section> :
      <div className="grid" style={{gap:16}}>{members.map(member =>
        <section className="card" key={member.id}>
          <h2>{member.name}</h2>
          <p className="muted">Rol actual: {member.role}{member.id===actorId ? ' · Tu cuenta' : ''}</p>
          {member.id === actorId ? <p>No puedes cambiar tu propia membresía desde este formulario.</p> :
            <MembershipEditor member={member} allMembers={members} actorRole={actorRole} organizationId={organizationId}/>}
        </section>)}</div>}
    <p><Link className="btn secondary" href={'/identity-access/organizations/'+organizationId+'/invitations'}>Ver invitaciones pendientes</Link></p>
    <p className="muted">Solo se muestran membresías activas que la base de datos permite consultar.
      Los cambios de rol y de responsables están sujetos a controles adicionales en el servidor.</p>
  </main>;
}
