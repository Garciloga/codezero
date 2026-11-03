import Link from 'next/link';
import {notFound} from 'next/navigation';
import {getServerUser,createServerSupabase} from '../../../lib/supabase-server';
import {requireOwner} from '../../../lib/admin';
import {supportSession} from '../../../lib/support-session';
import {ANNOUNCEMENT_KINDS,ANNOUNCEMENT_SCOPES,type Announcement} from '../../../lib/announcements';
import AnnouncementPreview from './preview';
export const dynamic='force-dynamic';
export default async function Announcements({searchParams}:{searchParams:Promise<{edit?:string;result?:string}>}){
 const {data:{user}}=await getServerUser();if(!user||await supportSession())notFound();
 try{await requireOwner(user.id);}catch{notFound();}
 const params=await searchParams,db=await createServerSupabase();
 const [rows,receipts]=await Promise.all([db.from('platform_announcements').select('*').order('created_at',{ascending:false}).limit(200),db.from('announcement_receipts').select('announcement_id,dismissed').limit(10001)]);
 if(rows.error||receipts.error)return <main className="wrap"><h1>Comunicados</h1><p role="alert">No se pudieron cargar los comunicados. Revisa que la migración esté aplicada.</p></main>;
 const items=(rows.data??[]) as Announcement[],edit=items.find(a=>a.id===params.edit);
 const f=(key:keyof Announcement)=>String(edit?.[key]??'');
 return <main className="wrap"><Link href="/admin/direccion">Dirección general</Link><h1>Centro global de comunicados</h1><p>Solo el propietario publica. Las audiencias se comprueban en la base de datos. Las horas utilizan UTC.</p>{params.result&&<p role={params.result==='saved'?'status':'alert'}>{params.result==='saved'?'Cambios guardados.':'No se pudo guardar.'}</p>}
 <section className="card"><h2>{edit?'Editar comunicado':'Nuevo comunicado'}</h2><form method="post" action="/api/announcements"><input type="hidden" name="action" value="save"/><input type="hidden" name="id" value={edit?.id??''}/>
 <label>Título<input name="title" required minLength={3} maxLength={160} defaultValue={f('title')}/></label><label>Mensaje<textarea name="body" required minLength={3} maxLength={4000} rows={5} defaultValue={f('body')}/></label>
 <div className="grid grid2"><label>Tipo<select name="kind" defaultValue={edit?.kind??'operational'}>{Object.entries(ANNOUNCEMENT_KINDS).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
 <label>Prioridad<select name="priority" defaultValue={edit?.priority??1}>{['Baja','Normal','Alta','Crítica'].map((label,i)=><option key={i} value={i}>{label}</option>)}</select></label>
 <label>Color semántico<select name="tone" defaultValue={edit?.tone??'info'}>{[['info','Información'],['success','Restablecimiento'],['warning','Atención'],['danger','Incidencia crítica']].map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
 <label>Alcance<select name="scope" defaultValue={edit?.scope??'global'}>{Object.entries(ANNOUNCEMENT_SCOPES).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
 <label>Empresa (ID para empresa, grupo o rol)<input name="organization_id" defaultValue={f('organization_id')}/></label><label>Grupo (ID)<input name="team_id" defaultValue={f('team_id')}/></label>
 <label>Rol de empresa<select name="target_role" defaultValue={edit?.target_role??'learner'}>{['owner','admin','manager','supervisor','learner'].map(r=><option key={r}>{r}</option>)}</select></label>
 <label>Usuarios (hasta 100 IDs separados por coma)<input name="target_users" defaultValue={edit?.target_users.join(',')??''}/></label>
 <label>Publicación (UTC)<input name="starts_at" type="datetime-local" required defaultValue={(edit?.starts_at??new Date().toISOString()).slice(0,16)}/></label><label>Caducidad (UTC)<input name="ends_at" type="datetime-local" defaultValue={edit?.ends_at?.slice(0,16)??''}/></label>
 <label>Estado<select name="state" defaultValue={edit?.state??'draft'}><option value="draft">Borrador</option><option value="published">Publicado / programado</option><option value="canceled">Desactivado</option></select></label><label><input type="checkbox" name="dismissible" defaultChecked={edit?.dismissible??true}/>Permitir ocultar</label></div>
 <AnnouncementPreview/><button className="btn">Guardar comunicado</button></form></section>
 <section className="card"><h2>Historial de publicaciones</h2>{receipts.data.length>10000&&<p>Conteos parciales: más de 10,000 lecturas.</p>}{items.map(a=><article className="card" key={a.id}><h3>{a.title}</h3><p>{a.state} · {ANNOUNCEMENT_SCOPES[a.scope]} · {a.starts_at} · {a.ends_at??'Sin caducidad'}</p><p>{receipts.data.filter(r=>r.announcement_id===a.id).length} lecturas · {receipts.data.filter(r=>r.announcement_id===a.id&&r.dismissed).length} descartados</p><Link className="btn secondary" href={'/admin/announcements?edit='+a.id}>Editar</Link><form action="/api/announcements" method="post"><input type="hidden" name="action" value="cancel"/><input type="hidden" name="id" value={a.id}/><button className="btn secondary">Desactivar</button></form></article>)}{!items.length&&<p>Sin publicaciones.</p>}</section></main>;
}
