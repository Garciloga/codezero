import {redirect} from 'next/navigation';
import {createAdminSupabase,requireOwner} from '../../../lib/admin';
import {getServerUser} from '../../../lib/supabase-server';
import {INTERNAL_ROLES,PERMISSIONS} from '../../../lib/internal-access';

export default async function InternalTeam(){
 const {data:{user}}=await getServerUser();if(!user)redirect('/login');
 try{await requireOwner(user.id)}catch{redirect('/internal')}
 const db=createAdminSupabase();
 const [{data:staff},{data:users},{data:overrides}]=await Promise.all([
  db.from('platform_staff').select('user_id,role_key,active').limit(200),
  db.from('profiles').select('id,full_name,email,role').is('deleted_at',null).limit(200),
  db.from('platform_permission_overrides').select('user_id,permission_key,effect').limit(500)
 ]);
 const names=new Map((users??[]).map(p=>[p.id,p.email]));
 return <main className="wrap">
  <div className="nav"><div><span className="pill">Solo propietario</span><h1>Colaboradores y permisos</h1><p className="muted">Empleados internos sin Stripe ni asiento de empresa; permisos comprobados en backend.</p></div><a href="/internal" className="btn secondary">Centro corporativo</a></div>
  <section className="card"><h2>Invitar colaborador</h2><form method="post" action="/api/internal/staff" style={{display:'grid',gap:12,maxWidth:540}}>
   <input type="hidden" name="action" value="invite"/><label>Nombre<input name="full_name" required minLength={2} maxLength={100}/></label><label>Correo<input name="email" required type="email"/></label>
   <label>Rol<select name="role_key">{Object.entries(INTERNAL_ROLES).map(([key,r])=><option key={key} value={key}>{r.label}</option>)}</select></label><button className="btn">Enviar invitación</button>
  </form></section>
  <section className="card"><h2>Equipo interno</h2>{(staff??[]).map(s=><article className="admin-user" key={s.user_id}>
   <div><b>{names.get(s.user_id)||s.user_id}</b><p className="muted">{s.active?'Activo':'Revocado'} · {s.role_key}</p></div>
   <form method="post" action="/api/internal/staff"><input type="hidden" name="action" value="role"/><input type="hidden" name="user_id" value={s.user_id}/><select name="role_key" defaultValue={s.role_key}>{Object.entries(INTERNAL_ROLES).map(([key,r])=><option value={key} key={key}>{r.label}</option>)}</select><button className="btn secondary">Guardar / reactivar</button></form>
   {s.active&&<form method="post" action="/api/internal/staff"><input type="hidden" name="action" value="revoke"/><input type="hidden" name="user_id" value={s.user_id}/><button className="btn secondary">Revocar acceso</button></form>}
  </article>)}{!staff?.length&&<p>No hay colaboradores.</p>}</section>
  <section className="card"><h2>Excepciones por usuario</h2><p>Denegar prevalece sobre el rol; los clientes nunca acceden a módulos internos solo por recibir una excepción. Los permisos customer.* requieren integración en las rutas educativas antes de producir efectos.</p>
   <form method="post" action="/api/internal/staff" style={{display:'grid',gap:12,maxWidth:600}}><input type="hidden" name="action" value="permission"/>
    <label>Usuario<select name="user_id">{(users??[]).filter(p=>p.role!=='owner').map(p=><option value={p.id} key={p.id}>{p.email}</option>)}</select></label>
    <label>Permiso<select name="permission_key">{PERMISSIONS.map(p=><option value={p} key={p}>{p}</option>)}</select></label>
    <label>Aplicación<select name="effect"><option value="allow">Permitir</option><option value="deny">Denegar</option><option value="inherit">Heredar del rol</option></select></label>
    <button className="btn">Guardar permiso</button>
   </form>
   <h3>Permisos personalizados</h3>{(overrides??[]).map((p,i)=><p className="muted" key={i}>{names.get(p.user_id)||p.user_id} · {p.permission_key} → {p.effect}</p>)}
   <p className="muted">Listado limitado; paginación y buscador pendientes para operación con muchos usuarios.</p>
  </section>
 </main>
}
