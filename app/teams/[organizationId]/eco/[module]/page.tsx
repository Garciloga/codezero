import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../../components/localization/server';
import {aiRecommendation,categoryTree,inCategory,languageLevel,ecosystemEnabled,KIND_LABELS,STATE_LABELS,buildTree,launchReadiness,moduleInfo,offlineStatus,pulseQueue,searchItems,studyStreak,type ItemState,type ModuleKey,type TreeNode} from '../../../../../lib/eco/ecosystem';
import {ecoContext,ecoItems,orgCredentials,orgPeople,orgTeams,ownProgress,type EcoItem} from '../../../../../lib/eco/server';
import {Act,Flash,ItemForm} from '../ui';
import OfflinePanel from '../offline-panel';
import {workshopsEnabled} from '../../../../../lib/workshops';
import {createServerSupabase} from '../../../../../lib/supabase-server';
export const dynamic='force-dynamic';
type Q={done?:string;error?:string;result?:string;new?:string;q?:string;tag?:string;plan?:string;cat?:string};

function Tree({org,module,nodes,progress}:{org:string;module:string;nodes:TreeNode<EcoItem>[];progress:Map<string,{status:string}>}){
 return <ul className="eco-tree">{nodes.map(n=><li key={n.item.id}>
  <Link prefetch={false} href={`/teams/${org}/eco/${module}/${n.item.id}`}>{KIND_LABELS[n.item.kind]}: {n.item.title}</Link>
  {n.item.state!=='published'&&<span className="pill"> {STATE_LABELS[n.item.state as ItemState]}</span>}
  {progress.get(n.item.id)?.status==='completed'&&<span className="pill eco-ok"> Completado</span>}
  {n.children.length>0&&<Tree org={org} module={module} nodes={n.children} progress={progress}/>}</li>)}</ul>;
}

/** Vista de un módulo: búsqueda, árbol o lista, creación (editoras) y el panel propio del módulo. */
export default async function EcoModule({params,searchParams}:{params:Promise<{organizationId:string;module:string}>;searchParams:Promise<Q>}){
 const {organizationId:org,module:key}=await params;const info=moduleInfo(key);if(!ecosystemEnabled()||!info)notFound();
 const c=await ecoContext(org);if(!c)redirect('/dashboard');
 const mod=c.modules.find(m=>m.key===key)!;const q=await searchParams;
 if(!mod.enabled)return <LocalizedContent><main className="wrap eco"><h1>{info.name.es}</h1><p role="alert">Este módulo no está activo para tu organización{mod.planOk?'':' o tu plan no lo incluye'}.</p><p><Link className="btn secondary" href={`/teams/${org}/eco`}>Volver</Link></p></main></LocalizedContent>;
 if(c.partner&&['guilds','launchpad','live'].includes(key))return <LocalizedContent><main className="wrap eco"><h1>{info.name.es}</h1><p role="alert">Acceso denegado: este espacio es interno de la organización.</p></main></LocalizedContent>;
 const module=key as ModuleKey;
 const sourceModule:ModuleKey=module==='offline'?'studio':module;
 let items:EcoItem[]=[];let loadError=false;
 try{items=module==='offline'?(await Promise.all((['studio','knowledge','pulse','ai_readiness','language','partner'] as ModuleKey[]).filter(k=>c.modules.find(m=>m.key===k)?.enabled).map(k=>ecoItems(c,k)))).flat().filter(i=>i.state==='published'):await ecoItems(c,sourceModule);}catch{loadError=true;}
 const progress=await ownProgress(c,items.map(i=>i.id)).catch(()=>new Map());
 const catOf=(i:EcoItem)=>(i.content as {category?:string})?.category;
 const filtered=searchItems(items,q.q??'',q.tag??'').filter(i=>module!=='knowledge'||inCategory(catOf(i),q.cat??''));
 const cats=module==='knowledge'?categoryTree(items.map(catOf)):[];
 const tags=[...new Set(items.flatMap(i=>i.tags))].sort().slice(0,40);
 const teams=c.editor?await orgTeams(c).catch(()=>[]):[];
 const newKind=q.new&&info.kinds.includes(q.new)?q.new:null;
 const parents=items.filter(i=>!['lesson','micro','session','template','guild','case','scenario'].includes(i.kind));

 // Paneles por módulo
 let panel:React.ReactNode=null;
 if(module==='pulse'){
  const [cards,prefs]=await Promise.all([c.admin.from('eco_pulse_cards').select('item_id,due_on,last_reviewed_at').eq('organization_id',org).eq('user_id',c.user.id),
   c.admin.from('eco_pulse_preferences').select('daily_goal,reminder_hour,email_reminder').eq('user_id',c.user.id).maybeSingle()]);
  const goal=prefs.data?.daily_goal??3,pub=items.filter(i=>i.state==='published');
  const queue=pulseQueue(pub,cards.data??[],goal);const streak=studyStreak((cards.data??[]).map(x=>x.last_reviewed_at).filter(Boolean) as string[]);
  panel=<section className="card eco-pulse" aria-label="Tu práctica de hoy"><h2>Tu práctica de hoy</h2>
   <p>{queue.due} repasos pendientes · {queue.fresh} microlecciones nuevas · racha de {streak} {streak===1?'día':'días'}</p>
   {queue.next.length?<ol>{queue.next.map(i=><li key={i.id}><Link prefetch={false} href={`/teams/${org}/eco/pulse/${i.id}`}>{i.title}</Link></li>)}</ol>:<p className="eco-empty">No hay microlecciones publicadas todavía.</p>}
   <details><summary>Meta diaria y recordatorio</summary>
    <form method="post" action="/api/teams/eco" className="eco-inline"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="pulse_prefs"/>
     <label>Meta diaria<input type="number" name="daily_goal" min={1} max={20} defaultValue={goal}/></label>
     <label>Hora del recordatorio (0–23, vacío = sin recordatorio)<input type="number" name="reminder_hour" min={0} max={23} defaultValue={prefs.data?.reminder_hour??''}/></label>
     <label className="eco-check"><input type="checkbox" name="email_reminder" defaultChecked={Boolean(prefs.data?.email_reminder)}/> Recibir también el recordatorio por correo</label>
     <button className="btn secondary" type="submit">Guardar</button></form>
    <p className="muted">El recordatorio llega como aviso en la app (y como notificación en tu teléfono si la activaste) a la hora elegida (UTC); el correo es opcional.</p></details>
   <p className="muted">Pulse complementa la microformación académica y Pocket Coach existentes: aquí solo viven las microlecciones propias de tu empresa.</p></section>;
 }
 if(module==='launchpad'){
  const own=await c.admin.from('eco_launch_plans').select('id,start_on,state,template_id,user_id,manager_id').eq('organization_id',org).or(`user_id.eq.${c.user.id},manager_id.eq.${c.user.id}`).eq('state','active').limit(50);
  const all=c.manager?await c.admin.from('eco_launch_plans').select('id,start_on,state,template_id,user_id,manager_id').eq('organization_id',org).order('start_on',{ascending:false}).limit(100):{data:[]};
  const plans=[...new Map([...(own.data??[]),...(all.data??[])].map(p=>[p.id,p])).values()];
  const tasks=plans.length?await c.admin.from('eco_launch_tasks').select('id,plan_id,position,phase,title,owner,due_on,depends_on,status,blocked_reason').in('plan_id',plans.map(p=>p.id)).order('position'):{data:[]};
  const people=new Map((await orgPeople(c).catch(()=>[])).map(p=>[p.user_id,p.display_name]));
  const selected=plans.find(p=>p.id===q.plan)??plans.find(p=>p.user_id===c.user.id)??plans[0];
  panel=<section className="card eco-launch" aria-label="Planes de incorporación"><h2>Planes 30/60/90</h2>
   {!plans.length&&<p className="eco-empty">{c.manager?'Aún no hay planes. Publica una plantilla y créalo desde ella.':'No tienes un plan de incorporación activo.'}</p>}
   {plans.length>1&&<nav className="eco-chips" aria-label="Elegir plan">{plans.map(p=><Link prefetch={false} key={p.id} className={p.id===selected?.id?'pill eco-ok':'pill'} href={`?plan=${p.id}`}>{people.get(p.user_id)??'Persona'} · {p.state==='completed'?'completado':p.start_on}</Link>)}</nav>}
   {selected&&(()=>{const t=(tasks.data??[]).filter(x=>x.plan_id===selected.id);const r=launchReadiness(t);
    return <><p><strong>{people.get(selected.user_id)??'Persona'}</strong> · inicio {selected.start_on} · avance {r.percent}% · 30 d: {r.phase30??'—'}% · 60 d: {r.phase60??'—'}% · 90 d: {r.phase90??'—'}% · vencidas {r.overdue} · bloqueadas {r.blocked} · estado: {r.level}</p>
     <p className="muted">La preparación es orientativa para acompañar a la persona; no es una evaluación de desempeño.</p>
     <ol className="eco-tasks">{t.map(x=>{const mayAct=(x.owner==='person'&&selected.user_id===c.user.id)||selected.manager_id===c.user.id||c.manager;
      return <li key={x.id} data-status={x.status}><span className="pill">{x.phase} d</span> <strong>{x.title}</strong> · {x.owner==='manager'?'responsable: manager':'responsable: persona'} · vence {x.due_on}{x.depends_on!==null?` · depende de la tarea ${x.depends_on+1}`:''}
       {x.status==='blocked'&&<p role="note">Bloqueada: {x.blocked_reason}</p>}
       {mayAct&&selected.state==='active'&&<div className="eco-row">{x.status!=='done'&&<Act org={org} action="launch_task" item={selected.id} extra={{task_id:x.id,op:'done'}} label="Completar"/>}
        {x.status==='pending'&&<Act org={org} action="launch_task" item={selected.id} extra={{task_id:x.id,op:'block'}} label="Reportar bloqueo" secondary><label className="sr-only" htmlFor={'r'+x.id}>Motivo</label><input id={'r'+x.id} name="reason" placeholder="Motivo del bloqueo" minLength={3} maxLength={500} required/></Act>}
        {x.status!=='pending'&&<Act org={org} action="launch_task" item={selected.id} extra={{task_id:x.id,op:'reopen'}} label="Reabrir" secondary/>}</div>}
      </li>;})}</ol></>;})()}
  </section>;
 }
 if(module==='live'&&!c.partner){
  // Calendario unificado: sesiones de la organización (aquí) y talleres guiados de la plataforma (/workshops).
  const now=new Date().toISOString();
  const ws=workshopsEnabled()?await (await createServerSupabase()).from('workshops').select('id,title,starts_at,duration_minutes').eq('state','published').gte('starts_at',now).order('starts_at').limit(20):{data:[]};
  const cal=[...items.filter(i=>i.state==='published'&&i.starts_at&&i.starts_at>=now).map(i=>({key:'o'+i.id,title:i.title,starts_at:i.starts_at!,minutes:i.duration_minutes??0,href:`/teams/${org}/eco/live/${i.id}`,source:'Tu organización'})),
   ...(ws.data??[]).map(w=>({key:'w'+w.id,title:w.title as string,starts_at:w.starts_at as string,minutes:w.duration_minutes as number,href:`/workshops#w-${w.id}`,source:'Taller Garciloga'}))].sort((a,b)=>a.starts_at.localeCompare(b.starts_at));
  panel=<section className="card eco-calendar" aria-label="Próximas sesiones"><h2>Próximas sesiones</h2>
   {cal.length?<ol className="eco-list">{cal.map(x=><li key={x.key}><span><Link prefetch={false} href={x.href}>{x.title}</Link> <span className="pill">{x.source}</span></span>
    <time dateTime={x.starts_at}>{new Date(x.starts_at).toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'})} · {x.minutes} min</time></li>)}</ol>:<p className="eco-empty">No hay sesiones próximas.</p>}
   <p className="muted">Las sesiones de tu organización y los talleres guiados de Garciloga aparecen juntos; la inscripción de cada uno se gestiona en su propia página.</p></section>;
 }
 if(module==='guilds'&&!c.partner){
  // Comunidades públicas de otras organizaciones; RLS (eco_can_view) decide qué se ve.
  const net=await (await createServerSupabase()).from('eco_items').select('id,title,summary,content').eq('module_key','guilds').eq('state','published').neq('organization_id',org).limit(50);
  const pub=(net.data??[]).filter(g=>(g.content as {visibility?:string})?.visibility==='public');
  panel=<section className="card eco-network" aria-label="Comunidades de la red"><h2>Comunidades de la red</h2>
   {pub.length?<ul className="eco-list">{pub.map(g=><li key={g.id}><Link prefetch={false} href={`/teams/${org}/eco/network/${g.id}`}>{g.title}</Link><span className="muted">{g.summary}</span></li>)}</ul>:<p className="eco-empty">Todavía no hay comunidades públicas de otras organizaciones.</p>}
   <p className="muted">Son comunidades abiertas a personas de otras empresas con Guilds activo. No se comparten nombres ni datos internos de ninguna organización.</p></section>;
 }
 if(module==='ai_readiness'){
  const diag=items.find(i=>i.kind==='diagnostic'&&i.state==='published');const p=diag?progress.get(diag.id):undefined;
  const rec=aiRecommendation(items.filter(i=>i.state==='published'),c.position,p?.score??null);
  panel=<section className="card eco-reco" aria-label="Tu recomendación"><h2>Tu recomendación</h2>
   <p>Etapa sugerida: <strong>{rec.stage}</strong>.{rec.path?<> Ruta: <Link prefetch={false} href={`/teams/${org}/eco/ai_readiness/${rec.path.id}`}>{rec.path.title}</Link>.</>:' Todavía no hay rutas publicadas.'}</p>
   {diag&&p?.score==null&&<p>Empieza por el <Link prefetch={false} href={`/teams/${org}/eco/ai_readiness/${diag.id}`}>diagnóstico</Link>; una persona responsable lo califica con la rúbrica.</p>}
   {rec.cases&&<p>Ya puedes trabajar los casos prácticos de la biblioteca.</p>}
   <p className="muted">La recomendación usa tu puesto y la calificación humana del diagnóstico. No hay evaluación automática con IA.</p></section>;
 }
 if(module==='language'){
  const byLang=new Map<string,number[]>();
  for(const i of items){const p=progress.get(i.id);if(p?.score==null)continue;const l=String(i.content?.language??'en');byLang.set(l,[...(byLang.get(l)??[]),p.score]);}
  const NAMES:Record<string,string>={es:'Español',en:'English',pt:'Português',fr:'Français'};
  panel=<section className="card eco-levels" aria-label="Tus niveles"><h2>Tus niveles</h2>
   {byLang.size?<ul className="eco-list">{[...byLang].map(([l,sc])=>{const lv=languageLevel(sc);return <li key={l}><span>{NAMES[l]??l}</span><span className="pill">{lv?`${lv.level} · promedio ${lv.average}% · ${lv.samples} entregas`:`${sc.length} de 3 entregas calificadas para estimar nivel`}</span></li>;})}</ul>
    :<p className="eco-empty">Envía ejercicios: con tres entregas calificadas estimamos tu nivel por idioma.</p>}
   <p className="muted">Nivel orientativo en escala MCER según calificaciones humanas; no es una certificación oficial. Pronunciación y voz: pendientes hasta contar con un servicio comprobado.</p></section>;
 }
 if(module==='offline'){
  const grants=await c.admin.from('eco_offline_grants').select('item_id,version,expires_at,revoked_at').eq('organization_id',org).eq('user_id',c.user.id);
  const g=new Map((grants.data??[]).map(x=>[x.item_id,x]));
  panel=<section className="card eco-offline" aria-label="Contenido sin conexión"><h2>Descargas permitidas</h2>
   <p>Elige qué contenido publicado quieres consultar sin conexión. Cada descarga vence a los 14 días o cuando se retira o actualiza el contenido. Los exámenes de alta integridad se pueden estudiar, pero solo se acreditan en línea.</p>
   <OfflinePanel org={org}/>
   <ul className="eco-list">{items.filter(i=>i.content?.offline_allowed!==false).slice(0,100).map(i=>{const st=offlineStatus(g.get(i.id)??null,i.version);
    return <li key={i.id}><span>{i.title} <span className="pill">{moduleInfo(i.module_key)?.name.es}</span> <span className="pill" data-status={st}>{st.replace('_',' ')}</span></span>
     {st!=='vigente'&&<Act org={org} action="offline_grant" module="offline" item={i.id} label={st==='sin_descarga'?'Permitir descarga':'Renovar'} secondary/>}</li>;})}</ul>
   <p className="muted">En Android e iOS se reutiliza el almacenamiento offline de la app móvil con este mismo contrato (/api/teams/eco/sync).</p></section>;
 }

 const isTree=module==='studio'||module==='partner';
 return <LocalizedContent><main className="wrap eco" data-module={module}><span className="pill">{c.organization.name} · Módulo {info.number}</span><h1>{info.name.es}</h1><p>{info.tagline}</p>
  <Flash q={q}/>{loadError&&<p role="alert">No pudimos cargar el contenido. Intenta de nuevo.</p>}
  {panel}
  {module!=='offline'&&<>
   <form className="eco-search" role="search" method="get"><label className="sr-only" htmlFor="eco-q">Buscar</label><input id="eco-q" name="q" type="search" placeholder="Buscar por título, resumen o etiqueta" defaultValue={q.q}/>
    {tags.length>0&&<><label className="sr-only" htmlFor="eco-tag">Etiqueta</label><select id="eco-tag" name="tag" defaultValue={q.tag??''}><option value="">Todas las etiquetas</option>{tags.map(t=><option key={t} value={t}>{t}</option>)}</select></>}
    {cats.length>0&&<><label className="sr-only" htmlFor="eco-cat">Categoría</label><select id="eco-cat" name="cat" defaultValue={q.cat??''}><option value="">Todas las categorías</option>{cats.map(x=><option key={x.path} value={x.path}>{'— '.repeat(x.depth)+x.label+' ('+x.count+')'}</option>)}</select></>}
    <button className="btn secondary" type="submit">Buscar</button></form>
   {c.editor&&<div className="eco-row">{info.kinds.map(k=><Link prefetch={false} key={k} className="btn secondary" href={`?new=${k}`}>Nuevo: {KIND_LABELS[k]}</Link>)}
    {(module==='ai_readiness'||module==='language')&&<Act org={org} action="install_starter" module={module} label="Instalar contenido inicial revisable" secondary/>}</div>}
   {c.editor&&newKind&&<ItemForm org={org} module={module} kind={newKind} kinds={info.kinds} parents={parents} teams={teams} credentials={module==='studio'?await orgCredentials(c):[]}/>}
   {!filtered.length?<p className="eco-empty">{items.length?'Sin resultados para esa búsqueda.':c.editor?'Todavía no hay contenido. Crea el primero.':'Todavía no hay contenido publicado para ti.'}</p>
    :isTree&&!q.q&&!q.tag?<Tree org={org} module={module} nodes={buildTree(filtered)} progress={progress}/>
    :<div className="grid grid2 eco-cards">{filtered.map(i=><article className="card" key={i.id} data-state={i.state}>
      <span className="pill">{KIND_LABELS[i.kind]}{c.editor?' · '+STATE_LABELS[i.state as ItemState]:''}{i.version?' · v'+i.version:''}</span>
      <h2>{i.title}</h2><p>{i.summary}</p>
      {i.starts_at&&<p className="muted">{new Date(i.starts_at).toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'})} · {i.duration_minutes} min</p>}
      {catOf(i)&&<p className="muted">{catOf(i)}</p>}
      {i.review_due&&<p className="muted">Revisión: {i.review_due}</p>}
      {progress.get(i.id)&&<p className="pill eco-ok">{progress.get(i.id)!.status==='completed'?'Completado':'En curso'}</p>}
      <Link prefetch={false} className="btn secondary" href={`/teams/${org}/eco/${module}/${i.id}`}>Abrir</Link></article>)}</div>}</>}
  <p><Link className="btn secondary" href={`/teams/${org}/eco`}>Volver a la Academia 360°</Link></p>
 </main></LocalizedContent>;
}
