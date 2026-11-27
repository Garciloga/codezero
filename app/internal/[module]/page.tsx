import Link from 'next/link';
import {notFound} from 'next/navigation';
import {createAdminSupabase} from '../../../lib/admin';
import {workspaceSession} from '../../../lib/internal-workspace-server';
import {isWorkspace,WORKSPACES,PRIORITIES} from '../../../lib/internal-workspaces';
import {CRM_STAGES,CRM_STAGE_LABELS,CRM_LOST_LABELS,crmCanMove,formatMxn} from '../../../lib/crm';
import type {CrmStage} from '../../../lib/crm';
import {ALERT_LABELS,type AlertKind} from '../../../lib/retention-alerts';
import LocalizedContent from '../../components/localization/server';
import styles from './workspace.module.css';
import { Button, DatePicker, TextArea, TextField } from "../../ui";

export const dynamic='force-dynamic';
export const metadata={title:'Centro corporativo · Garciloga',robots:{index:false,follow:false}};
const date=(value:string|null)=>value?new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'}).format(new Date(value)):'Sin fecha';
function workspaceQuery(admin:ReturnType<typeof createAdminSupabase>,source:string,columns:string){
 return admin.from(source).select(columns,{count:'exact'});
}
type Props={params:Promise<{module:string}>;searchParams:Promise<{q?:string;status?:string;page?:string;result?:string;ticket?:string}>};
export default async function Workspace({params,searchParams}:Props){
 const {module}=await params;if(!isWorkspace(module))notFound();
 const session=await workspaceSession(module);if(!session)notFound();
 const config=WORKSPACES[module],admin=createAdminSupabase(),p=await searchParams;
 const page=/^\d{1,6}$/.test(p.page??'')?Math.max(1,Number(p.page)):1;
 const q=String(p.q??'').trim().slice(0,120).replace(/[%_\\]/g,''),status=Object.hasOwn(config.states,p.status??'')?p.status!:'';
 const states=config.states as Record<string,string>,endpoint=`/api/internal/workspaces/${module}`;
 const columns=module==='support'?'id,subject,description,status,priority,updated_at,created_at':module==='sales'?'id,name,stage,source,next_step,next_step_at,expected_mxn_cents,lost_reason,updated_at':module==='audit'?'id,actor_user_id,action,target_type,target_id,created_at':'id,title,body,contact,channel,organization_id,status,due_date,outcome,updated_at';
 let query=workspaceQuery(admin,config.source,columns).order(module==='audit'?'created_at':'updated_at',{ascending:false});
 if(module==='cs'||module==='marketing')query=query.eq('module',module);
 if(status)query=query.eq(module==='sales'?'stage':'status',status);
 if(q)query=query.ilike(module==='audit'?'action':module==='support'?'subject':module==='sales'?'name':'title',`%${q}%`);
 const ticketId=module==='support'&&/^\d{1,15}$/.test(p.ticket??'')?p.ticket!:null;
 const [result,companies,alerts,messages]=await Promise.all([
  query.range((page-1)*25,page*25-1),
  module==='cs'?admin.from('organizations').select('id,name').eq('active',true).order('name').limit(500):Promise.resolve({data:[],error:null}),
  module==='cs'?admin.from('retention_alerts').select('id,kind,severity,organization_id,created_at').is('resolved_at',null).order('created_at',{ascending:false}).limit(50):Promise.resolve({data:[],error:null}),
  ticketId?admin.from('support_ticket_messages').select('id,body,sender_role,created_at').eq('ticket_id',ticketId).order('created_at',{ascending:false}).limit(100):Promise.resolve({data:[],error:null})
 ]);
 const rows=(result.data??[]) as unknown as Record<string,string|null>[];
 const canWrite=module!=='audit'&&(module!=='support'||session.access.permissions.has('support.reply'));
 const url=(n:number)=>`/internal/${module}?${new URLSearchParams({q,status,page:String(n)})}`;
 const fields=(action:string,id?:string|null,version?:string|null)=><><input type="hidden" name="action" value={action}/>{id&&<input type="hidden" name="id" value={id}/ >}{version&&<input type="hidden" name="version" value={version}/ >}</>;
 return <LocalizedContent><main className={`wrap ${styles.workspace}`}>
  <header className="nav"><div><header className="gx-heading"><p className="gx-eyebrow">Centro corporativo</p><h1>{config.title}</h1></header><p>{config.description}</p></div><Link className="btn secondary" href="/internal">Volver al centro</Link></header>
  <nav className={styles.tabs} aria-label="Módulos internos">{Object.entries(WORKSPACES).filter(([,v])=>session.access.permissions.has(v.permission)).map(([key,v])=><Link key={key} className="pill" href={`/internal/${key}`} aria-current={key===module?'page':undefined}>{v.title}</Link>)}</nav>
  {p.result&&<p className="card" role={p.result==='saved'?'status':'alert'}>{p.result==='saved'?'Cambios guardados.':p.result==='conflict'?'Otra persona actualizó este registro. Revisa la información actual y vuelve a intentar.':'No se pudo guardar. Revisa los campos y vuelve a intentar.'}</p>}
  <form method="get" className={`card ${styles.filters}`}><label>Buscar {module==='audit'?'por acción':''}<input name="q" maxLength={120} defaultValue={q}/></label>{Object.keys(states).length>0&&<label>Estado<select name="status" defaultValue={status}><option value="">Todos</option>{Object.entries(states).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>}<Button type="submit">Filtrar</Button><Link href={`/internal/${module}`}>Limpiar</Link></form>
  {result.error?<section className="card" role="alert"><h2>No se pudo consultar la información</h2><p>Vuelve a cargar el módulo para reintentar.</p><Link className="btn secondary" href={url(page)}>Reintentar</Link></section>:<p role="status">{result.count??0} registros · Página {page} · Consulta: {date(new Date().toISOString())}</p>}
  {module==='cs'&&<section className="card"><h2>Alertas de continuidad</h2>{alerts.error?<p role="alert">No se pudieron cargar las alertas.</p>:!alerts.data?.length?<p>Sin alertas abiertas.</p>:alerts.data.map(a=><article key={a.id} className={styles.alert}><strong>{ALERT_LABELS[a.kind as AlertKind]??'Alerta de continuidad'}</strong><p>{a.severity==='critical'?'Crítica':a.severity==='warning'?'Atención':'Informativa'} · {companies.data?.find(c=>c.id===a.organization_id)?.name??'Seguimiento individual'} · {date(a.created_at)}</p><form action={endpoint} method="post">{fields('resolve_alert',a.id)}<Button variant="secondary" type="submit">Marcar atendida</Button></form></article>)}</section>}
  {canWrite&&module!=='support'&&<details className="card"><summary>{module==='sales'?'Nuevo prospecto':module==='marketing'?'Nueva campaña':'Nuevo plan de acompañamiento'}</summary><form action={endpoint} method="post" className={styles.form}>{fields('create')}
   <label>{module==='sales'?'Empresa o persona':module==='marketing'?'Nombre de la campaña':'Objetivo del plan'}<input name="title" required minLength={3} maxLength={module==='sales'?160:180}/></label>
   <label>{module==='marketing'?'Responsable':'Contacto o responsable'}<input name="contact" maxLength={200}/></label>
   {module==='sales'?<TextField label="Valor mensual estimado (MXN)" name="amount" inputMode="decimal" />:module==='marketing'?<TextField label="Canal" name="channel" maxLength={80} placeholder="Correo, redes, evento…" />:<label>Compañía<select name="organization_id"><option value="">Seguimiento individual</option>{companies.data?.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
   <label>{module==='sales'?'Fecha del próximo paso':'Fecha objetivo'}<input name="due_date" type="date"/></label><label className={styles.wide}>{module==='sales'?'Próximo paso':'Descripción y objetivo'}<textarea name="body" maxLength={module==='sales'?300:4000} rows={3}/></label>
   <div><Button type="submit">Guardar</Button></div>
  </form></details>}
  <section aria-label={`Registros de ${config.title}`} className={styles.records}>
   {!result.error&&!rows.length&&<article className="card"><h2>Sin registros</h2><p>{q||status?'Prueba otros filtros.':'Los registros aparecerán aquí conforme se utilice el módulo.'}</p></article>}
   {rows.map(r=><article className="card" key={r.id}>
    <h2 translate="no">{module==='support'?`#${r.id} · ${r.subject}`:module==='sales'?r.name:module==='audit'?r.action:r.title}</h2>
    {module==='audit'?<dl><dt>Fecha</dt><dd>{date(r.created_at)}</dd><dt>Responsable (ID)</dt><dd>{r.actor_user_id??'Sistema'}</dd><dt>Tipo de registro</dt><dd>{r.target_type}</dd><dt>Registro (ID)</dt><dd>{r.target_id??'—'}</dd></dl>:<>
     <p><span className="pill">{states[r.status??r.stage??'']??r.status??r.stage}</span>{module==='sales'&&<> · {formatMxn(r.expected_mxn_cents?Number(r.expected_mxn_cents):null)} al mes</>}{module==='support'&&<> · {PRIORITIES[r.priority as keyof typeof PRIORITIES]}</>}</p>
     <p className={styles.text}>{r.description??r.body??r.next_step}</p>
     {(r.contact||r.channel)&&<p translate="no">{[r.contact,r.channel].filter(Boolean).join(' · ')}</p>}
     {r.organization_id&&<p>{companies.data?.find(c=>c.id===r.organization_id)?.name??'Compañía vinculada'}</p>}
     {(r.due_date||r.next_step_at)&&<p>Fecha objetivo: {(r.due_date??r.next_step_at)?.slice(0,10)}</p>}
     {r.outcome&&<p className={styles.text}>Resultado: {r.outcome}</p>}
     <p className="muted">Actualizado: {date(r.updated_at)}</p>
     {module==='support'&&<><Link className="btn secondary" href={`${url(page)}&ticket=${r.id}#ticket-${r.id}`}>Ver conversación</Link>{ticketId===String(r.id)&&<section id={`ticket-${r.id}`}><h3>Conversación · últimos 100 mensajes</h3>{messages.error?<p role="alert">No se pudo cargar la conversación.</p>:!messages.data?.length?<p>Sin mensajes.</p>:messages.data.map(m=><blockquote key={m.id}><p className={styles.text}>{m.body}</p><footer>{m.sender_role==='user'?'Usuario':m.sender_role==='admin'?'Soporte':'Sistema'} · {date(m.created_at)}</footer></blockquote>)}</section>}</>}
     {canWrite&&<details><summary>{module==='support'?'Atender ticket':'Actualizar seguimiento'}</summary><form action={endpoint} method="post" className={styles.form}>
      {fields('update',r.id,r.updated_at)}
      <label>Estado<select name="status" defaultValue={r.status??r.stage??''}>{Object.entries(states).filter(([v])=>module!=='sales'||v===r.stage||crmCanMove(r.stage as CrmStage,v as CrmStage)).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>
      {module==='support'?<label>Prioridad<select name="priority" defaultValue={r.priority??'normal'}>{Object.entries(PRIORITIES).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>:<DatePicker label="Fecha objetivo" name="due_date" defaultValue={(r.due_date??r.next_step_at??'').slice(0,10)} />}
      {module==='sales'&&<><TextField label="Próximo paso" name="next_step" maxLength={300} defaultValue={r.next_step??''} /><label>Motivo si se pierde<select name="lost_reason" defaultValue={r.lost_reason??''}><option value="">Seleccionar</option>{Object.entries(CRM_LOST_LABELS).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label></>}
      <label className={styles.wide}>{module==='support'?'Respuesta al usuario':module==='sales'?'Nota de seguimiento':'Descripción y objetivo'}<textarea name="body" rows={3} maxLength={module==='support'?8000:module==='sales'?2000:4000} defaultValue={module==='cs'||module==='marketing'?r.body??'':''}/></label>
      {(module==='cs'||module==='marketing')&&<TextArea label="Resultado y observaciones" className={styles.wide} name="outcome" maxLength={2000} defaultValue={r.outcome??''} />}
      <div><Button type="submit">Guardar cambios</Button></div>
     </form></details>}
    </>}
   </article>)}
  </section>
  <nav className={styles.tabs} aria-label="Paginación">{page>1&&<Link className="btn secondary" href={url(page-1)}>Anterior</Link>}{page*25<(result.count??0)&&<Link className="btn secondary" href={url(page+1)}>Siguiente</Link>}</nav>
 </main></LocalizedContent>;
}
