import {redirect} from 'next/navigation';
import {getServerUser} from '../../lib/supabase-server';
import {getInternalAccess} from '../../lib/internal-access';
export default async function InternalHome(){
  const {data:{user}}=await getServerUser();if(!user)redirect('/login');
  const access=await getInternalAccess(user.id);if(!access.staff)redirect('/dashboard');
  const cards=[
    {permission:'finance.view',href:'/internal/finance',title:'Finanzas México',detail:'Registro de operaciones y estimaciones fiscales preliminares, no declaraciones.'},
    {permission:'staff.view',href:'/internal/team',title:'Usuarios y permisos',detail:'Altas y revocaciones: solamente propietario.'},
    {permission:'support.view',href:'/admin',title:'Soporte',detail:'La migración de controles para soporte existente está pendiente de validación.'},
    {permission:'cs.view',href:'',title:'Customer Success',detail:'Módulo pendiente de integrar con permisos.'},
    {permission:'sales.view',href:'',title:'Ventas',detail:'Módulo pendiente de integrar con permisos.'},
    {permission:'marketing.view',href:'',title:'Marketing',detail:'Módulo pendiente de integrar con permisos.'},
    {permission:'academic.view',href:'',title:'Académico',detail:'Módulo pendiente de integrar con permisos.'},
    {permission:'engineering.view',href:'',title:'Tecnología',detail:'Módulo pendiente de integrar con permisos.'},
    {permission:'security.audit',href:'',title:'Auditoría',detail:'Módulo pendiente de integrar con permisos.'}
  ] as const;
  return <main className="wrap"><div className="nav"><div><span className="pill">Administración interna</span><h1>Centro corporativo</h1><p className="muted">Solo usuarios internos autorizados. Las cuentas de empresas mantienen sus propios roles.</p></div><a className="btn secondary" href="/dashboard">Mi cuenta</a></div>
  <section className="grid grid3">{cards.filter(c=>access.permissions.has(c.permission)).map(c=><article className="card" key={c.title}><h2>{c.title}</h2><p>{c.detail}</p>{c.href && (c.href!=='/admin'||access.owner) && (c.href!=='/internal/team'||access.owner)?<a className="btn secondary" href={c.href}>Abrir módulo</a>:<p className="muted">Próximamente</p>}</article>)}</section>
  {access.owner&&<p className="muted">Propietario: acceso a todos los módulos. Solo el propietario puede otorgar o revocar privilegios.</p>}
  </main>;
}
