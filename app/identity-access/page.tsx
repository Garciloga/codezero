import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerUser } from '../../lib/supabase-server';
import { workspaceEnabled } from '../../lib/workspace-sandbox';
import SessionControls from './session-controls';

export default async function IdentityAccessPage() {
  const {data: {user}, error} = await getServerUser();
  if (error || !user) redirect('/login');
  return <main className="wrap">
    <div className="nav"><div>
      <span className="pill">SEGURIDAD DE LA CUENTA</span>
      <h1>Identidad y acceso</h1>
      <p className="muted">Administra tu contraseña y las sesiones de tu cuenta.</p>
    </div><Link className="btn secondary" href="/profile">Mi perfil</Link></div>
    <section className="card"><h2>Contraseña</h2>
      <p>Cambia tu contraseña proporcionando la actual. Nunca te pediremos que la compartas por correo.</p>
      <Link className="btn" href="/identity-access/change-password">Cambiar contraseña</Link>
    </section>
    {workspaceEnabled() && <section className="card" style={{marginTop:16}}><h2>Organizaciones</h2>
      <p>Consulta tus organizaciones activas y cambia el contexto de trabajo.</p>
      <Link className="btn secondary" href="/identity-access/organizations">Mis organizaciones</Link>
    </section>}
    <section className="card" style={{marginTop:16}}><h2>Sesiones</h2>
      <p>Si no reconoces un inicio de sesión, puedes revocar las sesiones de todos tus dispositivos y volver a entrar.</p>
      <SessionControls />
      <p className="muted">Los tokens de acceso emitidos pueden conservar validez hasta su vencimiento.</p>
    </section>
  </main>;
}
