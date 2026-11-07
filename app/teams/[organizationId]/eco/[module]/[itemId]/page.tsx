import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../../../components/localization/server';
import {searchThreads,ecosystemEnabled,KIND_LABELS,STATE_LABELS,moduleInfo,type ItemState,type ModuleKey,type RubricCriterion} from '../../../../../../lib/eco/ecosystem';
import {courseCompleters,ecoContext,ecoItem,ecoItems,orgCredentials,orgPeople,orgTeams,ownProgress} from '../../../../../../lib/eco/server';
import {Act,Body,Flash,ItemForm} from '../../ui';
import ListenPanel from '../../listen-panel';
import {activityHref} from '../../../../../../lib/company-academy-server';
import {findTrainingActivity} from '../../../../../../lib/role-training-content';
export const dynamic='force-dynamic';
type Q={done?:string;error?:string;result?:string;edit?:string;q?:string};
const when=(iso:string)=>new Date(iso).toLocaleString('es-MX',{dateStyle:'full',timeStyle:'short',timeZone:'America/Mexico_City'});

/** Detalle común de un elemento con las acciones propias de cada módulo. */
export default async function EcoItemPage({params,searchParams}:{params:Promise<{organizationId:string;module:string;itemId:string}>;searchParams:Promise<Q>}){
 const {organizationId:org,module:key,itemId}=await params;const info=moduleInfo(key);if(!ecosystemEnabled()||!info)notFound();
 const c=await ecoContext(org);if(!c)redirect('/dashboard');
 const item=await ecoItem(c,itemId);if(!item||item.module_key!==key)notFound();
 if(!c.modules.find(m=>m.key===key)?.enabled&&!c.editor)notFound();
 const q=await searchParams,module=key as ModuleKey,base=`/teams/${org}/eco/${module}`;
 const content=item.content as {body?:string;rubric?:RubricCriterion[];question?:string;options?:string[];visibility?:string;high_integrity?:boolean;language?:string;source_item?:string;tasks?:unknown[];starter?:boolean};
 const rubric=content.rubric??[];
 const progress=(await ownProgress(c,[item.id])).get(item.id);
 const published=item.state==='published';
 const needsPeople=c.manager||c.editor;
 const people=needsPeople?await orgPeople(c):[];
 const name=new Map(people.map(p=>[p.user_id,p.display_name]));
 const teams=c.manager?await orgTeams(c):[];

 // Datos por módulo
 const [versions,team,seats,mySeat,members,children,posts,guildMembers,prereq]=await Promise.all([
  c.editor?c.admin.from('eco_item_versions').select('version,published_at,published_by,approved_by').eq('item_id',item.id).order('version',{ascending:false}).limit(20):Promise.resolve({data:[]}),
  c.manager&&published&&module!=='guilds'&&module!=='live'?c.admin.from('eco_progress').select('user_id,status,score,answers,updated_at').eq('item_id',item.id).order('updated_at',{ascending:false}).limit(500):Promise.resolve({data:[]}),
  module==='live'&&(c.manager||item.owner_id===c.user.id)?c.admin.from('eco_session_seats').select('user_id,status').eq('item_id',item.id):Promise.resolve({data:[]}),
  module==='live'?c.admin.from('eco_session_seats').select('status').eq('item_id',item.id).eq('user_id',c.user.id).maybeSingle():Promise.resolve({data:null}),
  module==='partner'&&item.kind==='portal'&&c.editor?c.admin.from('eco_portal_members').select('user_id,cohort_id').eq('portal_id',item.id):Promise.resolve({data:[]}),
  c.admin.from('eco_items').select('id,kind,title,state').eq('organization_id',org).eq('parent_id',item.id).neq('state','retired').limit(200),
  module==='guilds'?c.admin.from('eco_posts').select('id,parent_id,author_id,title,body,resource_url,state,created_at').eq('guild_id',item.id).order('created_at',{ascending:true}).limit(300):Promise.resolve({data:[]}),
  module==='guilds'?c.admin.from('eco_guild_members').select('user_id,role').eq('guild_id',item.id):Promise.resolve({data:[]}),
  item.prerequisites.length?c.admin.from('eco_items').select('id,title,module_key').in('id',item.prerequisites).eq('organization_id',org):Promise.resolve({data:[]})]);
 const assets=(await c.admin.from('eco_assets').select('id,name,mime,bytes').eq('item_id',item.id).eq('organization_id',org).order('created_at')).data??[];
 const parentAccent=item.parent_id?((await c.admin.from('eco_items').select('content').eq('id',item.parent_id).eq('organization_id',org).maybeSingle()).data?.content as {accent?:string}|undefined)?.accent:undefined;
 const accent=(content as {accent?:string}).accent??parentAccent;
 if(module==='partner'&&item.kind==='portal'&&c.editor)await c.admin.rpc('eco_apply_portal_invites',{p_org:org});
 const pendingInvites=module==='partner'&&item.kind==='portal'&&c.editor?(await c.admin.from('eco_portal_invites').select('id,invitation_id,created_at').eq('portal_id',item.id).is('applied_at',null).limit(100)).data??[]:[];
 const portalReport=module==='partner'&&item.kind==='portal'&&c.editor&&(members.data??[]).length?await (async()=>{
  const ids=(children.data??[]).filter(x=>x.state==='published').map(x=>x.id);const users=(members.data??[]).map(m=>m.user_id);
  const pr=ids.length?await c.admin.from('eco_progress').select('item_id,user_id,status').in('item_id',ids).in('user_id',users).limit(20000):{data:[]};
  const done=(pr.data??[]).filter(r=>r.status==='completed');
  const cohorts=new Map<string,{n:number;done:number}>();
  for(const m of members.data??[]){const k=m.cohort_id??'';const v=cohorts.get(k)??{n:0,done:0};v.n++;v.done+=done.filter(d=>d.user_id===m.user_id).length;cohorts.set(k,v);}
  return {items:ids.length,people:users.length,completed:done.length,active:new Set((pr.data??[]).map(r=>r.user_id)).size,cohorts:[...cohorts]};})():null;
 const kc=content as {category?:string;playbook_ids?:string[];activity_keys?:string[]};
 const playbooks=module==='knowledge'&&kc.playbook_ids?.length?(await c.admin.from('organization_playbooks').select('id,content').eq('organization_id',org).eq('state','published').in('id',kc.playbook_ids)).data??[]:[];
 const activities=(module==='studio'?kc.activity_keys??[]:[]).map(k=>({key:k,a:findTrainingActivity(k)})).filter(x=>x.a);
 const credentialId=(content as {credential_id?:string}).credential_id;
 const credentialName=credentialId&&c.manager?(await orgCredentials(c)).find(x=>x.id===credentialId)?.name:undefined;
 const completers=credentialName&&published?await courseCompleters(c,item.id):new Set<string>();
 const visibleChildren=(children.data??[]).filter(ch=>c.editor||ch.state==='published');
 const matches=searchThreads((posts.data??[]) as {id:string;parent_id:string|null;title:string|null;body:string}[],q.q??'');
 const myGuildRole=(guildMembers.data??[]).find(m=>m.user_id===c.user.id)?.role;
 const moderator=c.editor||myGuildRole==='moderator';
 const registered=(seats.data??[]).filter(s=>s.status!=='cancelled');
 const taken=module==='live'?(await c.admin.from('eco_session_seats').select('user_id',{count:'exact',head:true}).eq('item_id',item.id).eq('status','registered')).count??0:0;
 const mySeatStatus=(mySeat.data as {status?:string}|null)?.status;
 const startsPast=item.starts_at?Date.parse(item.starts_at)<Date.now():false;
 const editable=c.editor&&item.state!=='retired';
 const parents=c.editor&&q.edit?(await ecoItems(c,module)).filter(i=>!['lesson','micro','session','template','guild','case','scenario'].includes(i.kind)):[];

 return <LocalizedContent><main className="wrap eco eco-item" data-module={module} data-branded={accent?'true':undefined} style={accent&&/^#[0-9a-f]{6}$/.test(accent)?{['--eco-accent' as string]:accent}:undefined}>
  <nav aria-label="Ruta"><Link prefetch={false} href={`/teams/${org}/eco`}>Academia 360°</Link> › <Link prefetch={false} href={base}>{info.name.es}</Link></nav>
  <header className="gx-heading"><p className="gx-eyebrow">{KIND_LABELS[item.kind]}{c.editor?' · '+STATE_LABELS[item.state as ItemState]:''}{item.version?' · versión '+item.version:''}</p><h1>{item.title}</h1></header>{item.summary&&<p className="eco-lead">{item.summary}</p>}
  <Flash q={q}/>
  {q.result==='correct'&&<p role="status">¡Correcto! Volverás a verla más adelante.</p>}{q.result==='incorrect'&&<p role="status">No era esa opción. La repasarás pronto.</p>}
  {content.starter&&c.editor&&<p role="note">Contenido inicial de Garciloga: revísalo y adáptalo a tu empresa antes de publicarlo.</p>}
  {item.review_due&&<p className="muted">Propietario: {name.get(item.owner_id??'')??'—'} · revisión programada: {item.review_due}{item.review_due<new Date().toISOString().slice(0,10)?' (vencida)':''}</p>}
  {kc.category&&<p className="muted">Categoría: <Link prefetch={false} href={`${base}?cat=${encodeURIComponent(kc.category)}`}>{kc.category}</Link></p>}
  {playbooks.length>0&&<p className="muted">Procesos relacionados: {playbooks.map(p=><Link prefetch={false} key={p.id} href={`/teams/${org}/playbooks/${p.id}`}>{(p.content as {title?:string})?.title??'Playbook'} </Link>)}</p>}
  {activities.length>0&&<section className="card"><h2>Práctica del catálogo</h2><ul className="eco-list">{activities.map(x=><li key={x.key}><Link prefetch={false} href={activityHref(org,x.key)}>{x.a!.title}</Link></li>)}</ul></section>}
  {item.tags.length>0&&<p className="eco-chips">{item.tags.map(t=><Link prefetch={false} key={t} className="pill" href={`${base}?tag=${encodeURIComponent(t)}`}>{t}</Link>)}</p>}
  {item.competency_keys.length>0&&<p className="muted">Competencias: {item.competency_keys.join(', ')}</p>}
  {(prereq.data??[]).length>0&&<p className="muted">Prerrequisitos: {(prereq.data??[]).map(p=><Link prefetch={false} key={p.id} href={`/teams/${org}/eco/${p.module_key}/${p.id}`}>{p.title} </Link>)}</p>}
  {content.source_item&&<p className="muted">Basado en un artículo del <Link prefetch={false} href={`/teams/${org}/eco/knowledge/${content.source_item}`}>Centro de conocimiento</Link>.</p>}

  {module==='live'&&item.starts_at&&<section className="card eco-live" aria-label="Sesión">
   <p><strong>{when(item.starts_at)}</strong> · {item.duration_minutes} min · {item.capacity?`${taken} de ${item.capacity} lugares`:'sin límite de cupo'}</p>
   {mySeatStatus==='registered'&&item.meeting_url&&<p><a className="btn" href={item.meeting_url} target="_blank" rel="noopener noreferrer">Entrar a la reunión</a></p>}
   {mySeatStatus==='waitlisted'&&<p role="note">Estás en lista de espera. Te avisaremos si se libera un lugar.</p>}
   {published&&!startsPast&&<div className="eco-row">{mySeatStatus==='registered'||mySeatStatus==='waitlisted'
    ?<Act org={org} action="cancel" module={module} item={item.id} label="Cancelar inscripción" secondary/>
    :<Act org={org} action="register" module={module} item={item.id} label="Inscribirme"/>}
    <a className="btn secondary" href={`/api/teams/eco/ics?organization_id=${org}&item_id=${item.id}`}>Añadir al calendario (.ics)</a></div>}
   {startsPast&&<p className="muted">La sesión ya ocurrió.</p>}
  </section>}

  {module==='pulse'&&published?<section className="card eco-pulse-card"><Body text={content.body??''} org={org}/>
   {content.question&&(content.options??[]).length>0&&<form method="post" action="/api/teams/eco"><fieldset><legend>{content.question}</legend>
    <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="pulse_answer"/><input type="hidden" name="module" value="pulse"/><input type="hidden" name="item_id" value={item.id}/>
    {(content.options??[]).map((o,i)=><label className="eco-option" key={i}><input type="radio" name="option" value={i} required/> {o}</label>)}
    <button className="btn" type="submit">Responder</button></fieldset></form>}
   {!content.question&&<div className="eco-row" aria-label="¿Qué tan bien lo recordaste?">{[['Lo olvidé','1'],['Me costó','3'],['Fácil','5']].map(([l,v])=><Act key={v} org={org} action="pulse_review" module="pulse" item={item.id} extra={{quality:v}} label={l} secondary={v!=='5'}/>)}</div>}
  </section>:module!=='live'&&content.body?<section className="card">{module==='language'&&<><ListenPanel text={content.body} language={content.language??'en'}/><p className="muted">La lectura usa la voz de tu dispositivo. La práctica de pronunciación con evaluación sigue pendiente hasta contar con un servicio comprobado.</p></>}<Body text={content.body} org={org}/></section>:module==='live'&&content.body?<section className="card"><h2>Materiales</h2><Body text={content.body} org={org}/></section>:null}

  {rubric.length>0&&<section className="card eco-rubric"><h2>Criterios de evaluación</h2><p className="muted">Una persona responsable revisa tu entrega con estos criterios. No hay calificación automática.</p>
   <table><thead><tr><th scope="col">Criterio</th><th scope="col">Puntos</th><th scope="col">Qué se espera</th></tr></thead><tbody>{rubric.map(r=><tr key={r.name}><td>{r.name}</td><td>{r.max}</td><td>{r.descriptor}</td></tr>)}</tbody></table></section>}

  {published&&!['guilds','pulse','launchpad'].includes(module)&&!(module==='partner'&&item.kind==='portal')&&(module!=='live'||mySeatStatus==='attended')&&<section className="card eco-progress" aria-label="Tu avance">
   <h2>{module==='live'?'Evaluación de la sesión':'Tu avance'}</h2>
   {progress?<p className="pill eco-ok">{progress.status==='completed'?'Completado':'En curso'}{progress.score!=null?` · ${progress.score}%`:''}</p>:<p className="gds-empty-inline">Aún no registras avance.</p>}
   {progress?.status!=='completed'&&<form method="post" action="/api/teams/eco" className="eco-inline">
    <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="progress"/><input type="hidden" name="module" value={module}/><input type="hidden" name="item_id" value={item.id}/>
    {module==='live'&&<label>¿Qué aplicarás de esta sesión y qué mejorarías?<textarea name="answer" rows={4} maxLength={8000} required/></label>}
    {rubric.length>0&&<label>Tu entrega<textarea name="answer" rows={6} maxLength={8000} required/></label>}
    <button className="btn" name="status" value="completed" type="submit">{module==='live'?'Enviar evaluación':rubric.length?'Enviar entrega':'Marcar como completado'}</button>
    {!rubric.length&&module!=='live'&&<button className="btn secondary" name="status" value="in_progress" type="submit">Lo estoy haciendo</button>}</form>}
   {content.high_integrity&&<p role="note">Alta integridad: solo se acredita en línea y nunca desde la copia sin conexión.</p>}
   {c.modules.find(m=>m.key==='offline')?.enabled&&module!=='live'&&<Act org={org} action="offline_grant" module={module} item={item.id} label="Disponible sin conexión" secondary/>}
  </section>}

  {(assets.length>0||c.editor)&&<section className="card eco-assets" aria-label="Archivos"><h2>Archivos</h2>
   {assets.length?<ul className="eco-list">{assets.map(a=><li key={a.id}><a href={`/api/teams/eco/assets?organization_id=${org}&asset_id=${a.id}`}>{a.name}</a> <span className="muted">{a.mime==='application/pdf'?'PDF':'Imagen'} · {Math.max(1,Math.round(a.bytes/1024))} KB</span>
    {c.editor&&<form method="post" action="/api/teams/eco/assets" className="eco-act"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="item_id" value={item.id}/><input type="hidden" name="module" value={module}/><input type="hidden" name="action" value="remove"/><input type="hidden" name="asset_id" value={a.id}/><button className="btn secondary" type="submit">Quitar</button></form>}</li>)}</ul>
    :<p className="gds-empty-inline">Sin archivos.</p>}
   {c.editor&&item.state!=='retired'&&<form method="post" action="/api/teams/eco/assets" encType="multipart/form-data" className="eco-inline">
    <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="item_id" value={item.id}/><input type="hidden" name="module" value={module}/>
    <label>Subir PDF o imagen (máx. 4 MB)<input type="file" name="file" accept="application/pdf,image/png,image/jpeg,image/webp" required/></label>
    <p className="muted">Las imágenes se convierten a WebP sin metadatos; los PDF con scripts, formularios o adjuntos se rechazan. Para video o audio usa un enlace https a tu proveedor.</p>
    <button className="btn secondary" type="submit">Subir</button></form>}</section>}
  {visibleChildren.length>0&&<section className="card"><h2>Contenido</h2><ul className="eco-list">{visibleChildren.map(ch=><li key={ch.id}><Link prefetch={false} href={`${base}/${ch.id}`}>{KIND_LABELS[ch.kind]}: {ch.title}</Link>{c.editor&&ch.state!=='published'&&<span className="pill"> {STATE_LABELS[ch.state as ItemState]}</span>}</li>)}</ul></section>}

  {module==='guilds'&&published&&<section className="card eco-guild" aria-label="Conversación">
   <p className="muted">{content.visibility==='private'?'Comunidad privada':'Comunidad corporativa'} · {(guildMembers.data??[]).length} miembros{myGuildRole?` · eres ${myGuildRole==='moderator'?'moderador(a)':'miembro'}`:''}</p>
   <div className="eco-row">{myGuildRole?<Act org={org} action="guild_leave" module={module} item={item.id} label="Salir" secondary/>:content.visibility!=='private'&&<Act org={org} action="guild_join" module={module} item={item.id} label="Unirme"/>}</div>
   <form className="eco-search" role="search" method="get"><label className="sr-only" htmlFor="eco-pq">Buscar en la conversación</label><input id="eco-pq" name="q" type="search" placeholder="Buscar en publicaciones y respuestas" defaultValue={q.q}/><button className="btn secondary" type="submit">Buscar</button></form>
   {q.q&&!matches.size&&<p className="eco-empty">Sin resultados en esta comunidad.</p>}
   {(posts.data??[]).filter(p=>!p.parent_id&&matches.has(p.id)&&(p.state==='visible'||moderator)).map(p=><article key={p.id} className="eco-post" data-state={p.state}>
    <h3>{p.title??'Publicación'}</h3><p className="muted">{name.get(p.author_id)??'Persona'} · {new Date(p.created_at).toLocaleDateString('es-MX')}{p.state==='hidden'?' · oculta':''}</p><Body text={p.body}/>
    {p.resource_url&&<p><a href={p.resource_url} target="_blank" rel="noopener noreferrer nofollow">Recurso</a></p>}
    <ul className="eco-replies">{(posts.data??[]).filter(r=>r.parent_id===p.id&&(r.state==='visible'||moderator)).map(r=><li key={r.id} data-state={r.state}><strong>{name.get(r.author_id)??'Persona'}:</strong> {r.body}
     {moderator&&<Act org={org} action="moderate" module={module} item={item.id} extra={{post_id:r.id,hide:r.state==='hidden'?'0':'1'}} label={r.state==='hidden'?'Mostrar':'Ocultar'} secondary/>}</li>)}</ul>
    <div className="eco-row">
     <Act org={org} action="post" module={module} item={item.id} extra={{parent_id:p.id}} label="Responder" secondary><label className="sr-only" htmlFor={'re'+p.id}>Respuesta</label><input id={'re'+p.id} name="body" required minLength={2} maxLength={8000} placeholder="Escribe una respuesta"/></Act>
     <Act org={org} action="report" module={module} item={item.id} extra={{post_id:p.id,reason:'Reportado desde la comunidad'}} label="Reportar" secondary/>
     {moderator&&<Act org={org} action="moderate" module={module} item={item.id} extra={{post_id:p.id,hide:p.state==='hidden'?'0':'1'}} label={p.state==='hidden'?'Mostrar':'Ocultar'} secondary/>}</div>
   </article>)}
   {!(posts.data??[]).some(p=>!p.parent_id)&&<p className="eco-empty">Todavía no hay publicaciones.</p>}
   <form method="post" action="/api/teams/eco" className="eco-inline"><h3>Nueva publicación</h3>
    <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="post"/><input type="hidden" name="module" value={module}/><input type="hidden" name="item_id" value={item.id}/>
    <label>Título<input name="title" minLength={3} maxLength={200}/></label><label>Mensaje<textarea name="body" rows={4} required minLength={2} maxLength={8000}/></label>
    <label>Enlace a recurso (https, opcional)<input name="resource_url" type="url" pattern="https://.*"/></label><button className="btn" type="submit">Publicar</button></form>
   {moderator&&<details><summary>Agregar personas</summary><Act org={org} action="guild_add" module={module} item={item.id} label="Agregar">
    <label>Persona<select name="user_id" required>{people.filter(p=>p.member_kind==='employee').map(p=><option key={p.user_id} value={p.user_id}>{p.display_name}</option>)}</select></label>
    {c.editor&&<label>Rol<select name="role"><option value="member">Miembro</option><option value="moderator">Moderador(a)</option></select></label>}</Act></details>}
  </section>}

  {module==='launchpad'&&published&&c.manager&&<section className="card"><h2>Crear plan desde esta plantilla</h2>
   <Act org={org} action="launch_start" module={module} item={item.id} label="Crear plan 30/60/90">
    <label>Persona<select name="user_id" required>{people.filter(p=>p.member_kind==='employee').map(p=><option key={p.user_id} value={p.user_id}>{p.display_name}</option>)}</select></label>
    <label>Manager responsable<select name="manager_id"><option value="">—</option>{people.filter(p=>p.member_kind==='employee'&&p.role!=='learner').map(p=><option key={p.user_id} value={p.user_id}>{p.display_name}</option>)}</select></label>
    <label>Fecha de inicio<input type="date" name="start_on"/></label></Act>
   {c.editor&&item.position_keys.length>0&&<div className="eco-row"><p className="muted">{item.auto_assign?'Autoasignación activa: se crea el plan cada vez que entra alguien con estos puestos.':'Autoasignación desactivada.'}</p>
    <Act org={org} action="auto_assign" module={module} item={item.id} extra={{on:item.auto_assign?'0':'1'}} label={item.auto_assign?'Desactivar autoasignación':'Activar autoasignación'} secondary/></div>}
   {item.position_keys.length>0&&<p className="muted">Sugerida para los puestos: {item.position_keys.join(', ')}. Personas con ese puesto: {people.filter(p=>item.position_keys.includes(p.learning_position_key??'')).map(p=>p.display_name).join(', ')||'ninguna'}.</p>}
  </section>}

  {module==='partner'&&item.kind==='portal'&&c.editor&&<section className="card"><h2>Partners del portal</h2>
   <p className="muted">Solo miembros marcados como partner pueden entrar. Invítalos por correo aquí o agrega partners que ya están en el equipo.</p>
   <ul className="eco-list">{(members.data??[]).map(m=><li key={m.user_id}>{name.get(m.user_id)??'Partner'}{m.cohort_id?' · '+(visibleChildren.find(x=>x.id===m.cohort_id)?.title??'cohorte'):''}
    <Act org={org} action="portal_member" module={module} item={item.id} extra={{user_id:m.user_id,remove:'1'}} label="Quitar" secondary/></li>)}</ul>
   {portalReport&&<div className="eco-report" aria-label="Reporte del portal"><h3>Reporte</h3>
    <p>{portalReport.people} partners · {portalReport.active} con actividad · {portalReport.completed} de {portalReport.items*portalReport.people} completados</p>
    <ul className="eco-list">{portalReport.cohorts.map(([k,v])=><li key={k||'none'}><span>{k?(visibleChildren.find(x=>x.id===k)?.title??'Cohorte'):'Sin cohorte'}</span><span className="pill">{v.n} partners · {portalReport.items?Math.round(100*v.done/(v.n*portalReport.items)):0}% de avance</span></li>)}</ul></div>}
   {published&&<Act org={org} action="invite_partner" module={module} item={item.id} label="Invitar por correo" secondary>
    <label>Correo del partner<input type="email" name="email" required maxLength={200} autoComplete="off"/></label>
    <label>Cohorte<select name="cohort_id"><option value="">—</option>{visibleChildren.filter(x=>x.kind==='cohort').map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label></Act>}
   {pendingInvites.length>0&&<p className="muted">{pendingInvites.length} invitaciones pendientes de aceptar; al aceptarlas, la persona entra como partner a este portal.</p>}
   <Act org={org} action="portal_member" module={module} item={item.id} label="Agregar al portal">
    <label>Partner<select name="user_id" required>{people.filter(p=>p.member_kind==='partner').map(p=><option key={p.user_id} value={p.user_id}>{p.display_name}</option>)}</select></label>
    <label>Cohorte<select name="cohort_id"><option value="">—</option>{visibleChildren.filter(x=>x.kind==='cohort').map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label></Act>
  </section>}

  {module==='live'&&(c.manager||item.owner_id===c.user.id)&&registered.length>0&&<section className="card"><h2>Participantes y asistencia</h2>
   <ul className="eco-list">{registered.map(s=><li key={s.user_id}>{name.get(s.user_id)??'Persona'} · {({registered:'inscrito',waitlisted:'en espera',attended:'asistió',absent:'no asistió'} as Record<string,string>)[s.status]}
    {s.status!=='waitlisted'&&<span className="eco-row"><Act org={org} action="attendance" module={module} item={item.id} extra={{user_id:s.user_id,attended:'1'}} label="Asistió" secondary/><Act org={org} action="attendance" module={module} item={item.id} extra={{user_id:s.user_id,attended:'0'}} label="No asistió" secondary/></span>}</li>)}</ul></section>}

  {c.manager&&published&&!['guilds','partner'].includes(module)&&<section className="card"><h2>Asignar</h2>
   <Act org={org} action="assign" module={module} item={item.id} label="Asignar">
    <label>A<select name="target_kind"><option value="user">Persona</option><option value="team">Equipo</option><option value="position">Puesto (clave)</option></select></label>
    <label>Destino<input name="target" list="eco-targets" required maxLength={120} placeholder="Identificador de persona/equipo o clave de puesto"/></label>
    <datalist id="eco-targets">{people.filter(p=>p.member_kind==='employee').map(p=><option key={p.user_id} value={p.user_id}>{p.display_name}</option>)}{teams.map(t=><option key={t.id} value={t.id}>{'Equipo: '+t.name}</option>)}{[...new Set(people.map(p=>p.learning_position_key).filter(Boolean))].map(k=><option key={k!} value={k!}>{'Puesto: '+k}</option>)}</datalist>
    <label>Fecha límite<input type="date" name="due_on"/></label></Act></section>}

  {credentialName&&<section className="card eco-credential" aria-label="Credencial"><h2>Credencial: {credentialName}</h2>
   <p className="muted">Completar el curso hace elegible a la persona; una persona gestora que la acompaña otorga la credencial. No cambia puesto, sueldo ni permisos.</p>
   {completers.size?<ul className="eco-list">{[...completers].filter(u=>u!==c.user.id).map(u=><li key={u}>{name.get(u)??'Persona'} <Act org={org} action="award_credential" module={module} item={item.id} extra={{user_id:u}} label="Otorgar credencial" secondary/></li>)}</ul>:<p className="eco-empty">Nadie ha completado el curso todavía.</p>}</section>}
  {!c.manager&&credentialId&&<p role="note">Al completar todas las lecciones serás elegible para una credencial interna, que otorga una persona gestora.</p>}
  {c.manager&&(team.data??[]).length>0&&<section className="card eco-team"><h2>Avance del equipo</h2>
   <table><thead><tr><th scope="col">Persona</th><th scope="col">Estado</th><th scope="col">Puntaje</th>{rubric.length>0&&<th scope="col">Revisión</th>}</tr></thead><tbody>
    {(team.data??[]).map(p=>{const a=p.answers as {text?:string;graded_by?:string};return <tr key={p.user_id}><td>{name.get(p.user_id)??'Persona'}</td><td>{p.status==='completed'?'Completado':'En curso'}</td><td>{p.score??'—'}</td>
     {rubric.length>0&&<td>{a.text&&<details><summary>Ver entrega</summary><p style={{whiteSpace:'pre-wrap'}}>{a.text}</p></details>}
      {p.user_id!==c.user.id&&<Act org={org} action="grade" module={module} item={item.id} extra={{user_id:p.user_id}} label={a.graded_by?'Recalificar':'Calificar'} secondary>
       {rubric.map((r,i)=><label key={r.name}>{r.name} (0–{r.max})<input type="number" name={'p'+i} min={0} max={r.max} required/></label>)}</Act>}</td>}</tr>;})}
   </tbody></table></section>}

  {c.editor&&<section className="card eco-editorial" aria-label="Edición"><h2>Edición</h2>
   <div className="eco-row">
    {editable&&!q.edit&&<Link prefetch={false} className="btn secondary" href={`?edit=1`}>Editar</Link>}
    {item.state==='draft'&&module==='knowledge'&&<Act org={org} action="submit" module={module} item={item.id} label="Enviar a revisión"/>}
    {item.state==='draft'&&module!=='knowledge'&&<Act org={org} action="publish" module={module} item={item.id} label="Publicar"/>}
    {item.state==='in_review'&&item.submitted_by!==c.user.id&&<><Act org={org} action="approve" module={module} item={item.id} label="Aprobar y publicar"/><Act org={org} action="reject" module={module} item={item.id} label="Devolver" secondary/></>}
    {item.state==='in_review'&&item.submitted_by===c.user.id&&<p className="muted">Esperando aprobación de otra persona editora.</p>}
    {module==='knowledge'&&published&&c.modules.find(m=>m.key==='studio')?.enabled&&<Act org={org} action="convert" module={module} item={item.id} label="Convertir en lección de Studio" secondary/>}
    {item.state!=='retired'&&<Act org={org} action="retire" module={module} item={item.id} label="Retirar" secondary/>}
   </div>
   {editable&&q.edit&&<ItemForm org={org} module={module} kind={item.kind} kinds={info.kinds} item={item} parents={parents} teams={await orgTeams(c)} assets={assets} credentials={module==='studio'?await orgCredentials(c):[]}/>}
   {(versions.data??[]).length>0&&<details><summary>Historial de versiones</summary><ul>{(versions.data??[]).map(v=><li key={v.version}>Versión {v.version} · {new Date(v.published_at).toLocaleString('es-MX')} · publicó {name.get(v.published_by)??'—'}{v.approved_by?' · aprobó '+(name.get(v.approved_by)??'—'):''}</li>)}</ul></details>}
  </section>}
  <p><Link className="btn secondary" href={base}>Volver</Link></p>
 </main></LocalizedContent>;
}
