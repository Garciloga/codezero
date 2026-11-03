import Link from 'next/link';
import {redirect} from 'next/navigation';
import LocalizedContent from '../../components/localization/server';
import {createServerSupabase} from '../../../lib/supabase-server';
import {createAdminSupabase,requireAdmin} from '../../../lib/admin';
import {announcementPermissions} from '../../../lib/announcements-server';
import {ANNOUNCEMENT_KINDS,ANNOUNCEMENT_PRIORITIES,ANNOUNCEMENT_ROLES,ANNOUNCEMENT_ACTIONS,STATUS_TRANSITIONS,EFFECTIVE_LABELS,effectiveStatus,audienceSummary,announcementErrorMessage,isUuid,type Announcement} from '../../../lib/announcements-policy.mjs';
type Search={edit?:string;saved?:string;error?:string};
const SAVED:Record<string,string>={draft:'Borrador guardado.',updated:'Comunicado actualizado.',published:'Comunicado publicado.',inactive:'Comunicado desactivado.',cancelled:'Comunicado cancelado.',authorize:'Autorización global otorgada.',revoke:'Autorización global revocada.'};
const STATUS_BUTTON:Record<string,string>={published:'Publicar',inactive:'Desactivar',cancelled:'Cancelar definitivamente'};
/** datetime-local en hora del Centro de México (UTC-6, sin horario de verano). */
const local=(iso:string|null)=>iso?new Date(Date.parse(iso)-6*3600e3).toISOString().slice(0,16):'';
const when=(iso:string|null)=>iso?new Date(iso).toLocaleString('es-MX',{timeZone:'America/Mexico_City',dateStyle:'medium',timeStyle:'short'}):'—';
export default async function Communications({searchParams}:{searchParams:Promise<Search>}){
 const params=await searchParams;
 const supabase=await createServerSupabase();
 const {data:{user}}=await supabase.auth.getUser();if(!user)redirect('/login');
 let role='';try{role=(await requireAdmin(user.id)).role;}catch{redirect('/dashboard');}
 const perms=await announcementPermissions(user.id);
 // Historial y auditoría se leen con el cliente RLS: cada quien ve solo lo que puede administrar.
 const [{data:rows},{data:audit},{data:orgs}]=await Promise.all([
  supabase.from('platform_announcements').select('*').order('created_at',{ascending:false}).limit(100),
  supabase.from('platform_announcement_audit').select('id,announcement_id,actor_user_id,action,target_user_id,created_at').order('created_at',{ascending:false}).limit(60),
  createAdminSupabase().from('organizations').select('id,name').eq('active',true).order('name').limit(500),
 ]);
 const list=(rows??[]) as Announcement[];
 const orgName=new Map((orgs??[]).map(o=>[o.id as string,o.name as string]));
 const editing=isUuid(params.edit)?list.find(a=>a.id===params.edit&&a.status!=='cancelled')??null:null;
 const admins=role==='owner'?(await createAdminSupabase().from('profiles').select('id,email,full_name').eq('role','admin').eq('status','active').is('deleted_at',null).limit(100)).data??[]:[];
 const {data:grants}=role==='owner'?await supabase.from('platform_announcement_authorizations').select('user_id,granted_at,revoked_at'):{data:[]};
 const active=new Set((grants??[]).filter(g=>!g.revoked_at).map(g=>g.user_id));
 const e=editing;
 return <LocalizedContent><main className="wrap">
  <p><Link href="/admin">Administración</Link> · <Link href="/notifications">Centro de avisos</Link></p>
  <h1>Centro Global de Comunicados</h1>
  <p className="muted">Mantenimientos, incidentes, novedades, actualizaciones y comunicados generales. Los anuncios globales están reservados al propietario{perms.global&&role!=='owner'?' y a administradores con autorización expresa (la tienes)':' y a administradores con autorización expresa'}. Los anuncios de empresa solo alcanzan a integrantes activos de esa empresa.</p>
  {params.saved&&SAVED[params.saved]&&<p className="card" role="status">{SAVED[params.saved]}</p>}
  {params.error&&<p className="card" role="alert">{announcementErrorMessage(params.error)}</p>}

  <section className="card" aria-labelledby="editor-title">
   <h2 id="editor-title">{e?'Editar comunicado':'Nuevo comunicado'}</h2>
   {e&&e.status==='published'&&<p className="muted">Al guardar, el comunicado vuelve a mostrarse a quienes lo habían cerrado.</p>}
   <form method="post" action="/api/admin/announcements" className="grid">
    <input type="hidden" name="action" value="save"/>{e&&<><input type="hidden" name="id" value={e.id}/><input type="hidden" name="version" value={e.version}/></>}
    <div className="grid grid2">
     <label>Tipo<select name="kind" defaultValue={e?.kind??'general'} required>{Object.entries(ANNOUNCEMENT_KINDS).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
     <label>Prioridad<select name="priority" defaultValue={e?.priority??'info'} required>{Object.entries(ANNOUNCEMENT_PRIORITIES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    </div>
    <label>Título<input name="title" required minLength={3} maxLength={140} defaultValue={e?.title}/></label>
    <label>Mensaje<textarea name="body" required minLength={3} maxLength={2000} rows={4} defaultValue={e?.body}/></label>
    <fieldset><legend>Audiencia</legend>
     <label><input type="radio" name="scope" value="global" defaultChecked={!e?.organization_id} disabled={!perms.global}/> Todos los usuarios de Garciloga {!perms.global&&'(requiere autorización del propietario)'}</label>
     <label><input type="radio" name="scope" value="organization" defaultChecked={Boolean(e?.organization_id)||!perms.global}/> Una empresa</label>
     <label>Empresa<select name="organization_id" defaultValue={e?.organization_id??''}><option value="">— Selecciona —</option>{(orgs??[]).map(o=><option key={o.id} value={o.id} translate="no">{o.name}</option>)}</select></label>
     <p className="muted">Filtros opcionales; si eliges varios, la persona debe cumplir todos.</p>
     <div role="group" aria-label="Roles">{Object.entries(ANNOUNCEMENT_ROLES).map(([k,v])=><label key={k} style={{marginRight:12}}><input type="checkbox" name="audience_roles" value={k} defaultChecked={e?.audience_roles.includes(k)}/> {v}</label>)}</div>
     <label>Grupos (ID de equipo, separados por coma; solo con empresa)<input name="audience_team_ids" defaultValue={e?.audience_team_ids.join(', ')}/></label>
     <label>Usuarios (ID de usuario, separados por coma)<input name="audience_user_ids" defaultValue={e?.audience_user_ids.join(', ')}/></label>
    </fieldset>
    <div className="grid grid2">
     <label>Inicio (hora Centro de México)<input type="datetime-local" name="starts_at" defaultValue={local(e?.starts_at??null)}/></label>
     <label>Expiración (opcional)<input type="datetime-local" name="expires_at" defaultValue={local(e?.expires_at??null)}/></label>
    </div>
    <label><input type="checkbox" name="mandatory" defaultChecked={e?.mandatory}/> Obligatorio (no se puede cerrar)</label>
    <p>{e?<><button className="btn">Guardar cambios</button> <Link className="btn secondary" href="/admin/communications">Descartar edición</Link></>:<><button className="btn" name="publish" value="1">Publicar</button> <button className="btn secondary">Guardar borrador</button></>}</p>
   </form>
  </section>

  <section aria-labelledby="history-title"><h2 id="history-title">Historial de comunicados</h2>
   {!list.length&&<p className="muted">Aún no hay comunicados.</p>}
   <div className="grid">{list.map(a=>{const eff=effectiveStatus(a);return <article className="card" key={a.id}>
    <p><span className="pill">{EFFECTIVE_LABELS[eff]}</span> <span className="pill">{ANNOUNCEMENT_KINDS[a.kind]}</span> <span className="pill">{ANNOUNCEMENT_PRIORITIES[a.priority]}</span>{a.mandatory&&<> <span className="pill">Obligatorio</span></>}</p>
    <h3>{a.title}</h3><p style={{whiteSpace:'pre-line'}}>{a.body}</p>
    <p className="muted">{audienceSummary(a,a.organization_id?orgName.get(a.organization_id):undefined)} · Del {when(a.starts_at)} al {a.expires_at?when(a.expires_at):'sin expiración'} · v{a.version}</p>
    {a.status!=='cancelled'&&<p><Link className="btn secondary" href={'/admin/communications?edit='+a.id}>Editar</Link>{' '}
     {STATUS_TRANSITIONS[a.status].map(s=><form key={s} method="post" action="/api/admin/announcements" style={{display:'inline'}}><input type="hidden" name="action" value="status"/><input type="hidden" name="id" value={a.id}/><input type="hidden" name="status" value={s}/><button className={s==='published'?'btn':'btn secondary'}>{STATUS_BUTTON[s]}</button> </form>)}</p>}
   </article>;})}</div>
  </section>

  <section className="card" aria-labelledby="audit-title"><h2 id="audit-title">Registro de auditoría</h2>
   {!audit?.length?<p className="muted">Sin movimientos.</p>:<table><thead><tr><th>Fecha</th><th>Acción</th><th>Comunicado</th><th>Actor</th></tr></thead><tbody>
    {audit.map(r=><tr key={r.id}><td>{when(r.created_at)}</td><td>{ANNOUNCEMENT_ACTIONS[r.action]??r.action}</td><td>{list.find(a=>a.id===r.announcement_id)?.title??(r.target_user_id?'Usuario '+String(r.target_user_id).slice(0,8):'—')}</td><td><code>{String(r.actor_user_id).slice(0,8)}</code></td></tr>)}
   </tbody></table>}
  </section>

  {role==='owner'&&<section className="card" aria-labelledby="auth-title"><h2 id="auth-title">Autorización para anuncios globales</h2>
   <p className="muted">Solo el propietario otorga o revoca este permiso. No cambia ningún otro permiso del administrador.</p>
   {!admins.length?<p className="muted">No hay administradores activos.</p>:<ul>{admins.map(a=><li key={a.id}>{a.full_name||a.email} <span className="muted">{a.email}</span>{' '}
    <form method="post" action="/api/admin/announcements" style={{display:'inline'}}><input type="hidden" name="action" value={active.has(a.id)?'revoke':'authorize'}/><input type="hidden" name="user_id" value={a.id}/><button className="btn secondary">{active.has(a.id)?'Revocar':'Autorizar'}</button></form></li>)}</ul>}
  </section>}
 </main></LocalizedContent>;
}
