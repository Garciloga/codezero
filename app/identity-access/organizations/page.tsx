import Link from 'next/link';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { createServerSupabase } from '../../../lib/supabase-server';
import { workspaceEnabled } from '../../../lib/workspace-sandbox';
import { readOwnOrganizations, ORGANIZATION_CONTEXT_COOKIE }
  from '../../../lib/identity-access/organization-selection.mjs';

type PageProps = {searchParams: Promise<{seleccionada?: string}>};

/** Only verified, active memberships are ever offered as switch targets. */
export default async function OrganizationsPage({searchParams}: PageProps) {
  if (!workspaceEnabled()) notFound();
  const supabase = await createServerSupabase();
  const {data,error} = await supabase.auth.getUser();
  const user = data?.user;
  if (error || !user || !user.email_confirmed_at || user.is_anonymous === true) redirect('/login');
  const listing = await readOwnOrganizations(supabase,user.id);
  if (listing.status === 403) redirect('/dashboard');
  if (listing.status !== 200 || !listing.organizations) throw new Error('IDENTITY_ORGANIZATIONS_UNAVAILABLE');
  const selected = (await cookies()).get(ORGANIZATION_CONTEXT_COOKIE)?.value;
  const selectedVerified = listing.organizations.find(organization=>organization.id===selected);
  const {seleccionada} = await searchParams;
  return <main className="wrap">
    <div className="nav"><div>
      <span className="pill">IDENTIDAD Y ACCESO</span>
      <h1>Mis organizaciones</h1>
      <p className="muted">Selecciona en qué organización deseas trabajar. Solo aparecen aquellas a las que tienes acceso activo.</p>
    </div><Link className="btn secondary" href="/identity-access">Seguridad de la cuenta</Link></div>
    {seleccionada==='1' && selectedVerified && <p role="status">Ahora estás trabajando con {selectedVerified.name}.</p>}
    {listing.organizations.length===0 ? <section className="card">
      <p>No tienes organizaciones activas asignadas.</p>
    </section> : <section className="card"><h2>Seleccionar organización</h2>
      <div className="grid" style={{gap:16}}>
        {listing.organizations.map(organization=><div key={organization.id}>
          <form method="post" action="/api/identity-access/organizations/select"
            style={{display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:12}}>
            <div><b>{organization.name}</b><p className="muted">Rol: {organization.role}
              {selectedVerified?.id===organization.id ? ' · Selección actual' : ''}</p></div>
            <input type="hidden" name="organization_id" value={organization.id}/>
            <button type="submit" className="btn secondary" aria-label={'Seleccionar '+organization.name}
              disabled={selectedVerified?.id===organization.id}>Seleccionar</button>
          </form>
          {['owner','admin'].includes(organization.role) &&
            <p><Link href={'/identity-access/organizations/'+organization.id+'/memberships'}>
              Administrar accesos de esta organización</Link></p>}
        </div>)}
      </div>
    </section>}
  </main>;
}
