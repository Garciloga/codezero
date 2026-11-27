import {notFound} from 'next/navigation';
import Link from 'next/link';
import {createAdminSupabase} from '../../../../lib/admin';
import {operationsStaff} from '../../../../lib/operations-server';
import {supportSession} from '../../../../lib/support-session';
import {loadLeadInbox} from '../../../../lib/crm-leads-server';
import {channelLabel,contactMethod,productLabel} from '../../../../lib/crm-leads';
import '../crm-premium.css';
import './solicitudes.css';
import { Button } from "../../../ui";
import styles from './inbox.module.css';

export const dynamic='force-dynamic';
const FILTERS={pendientes:'pending',leidas:'read',todas:'all',archivadas:'archived'} as const;
const date=(iso:string)=>new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'}).format(new Date(iso));

/** CRM-03: private prospect notification center (owner/admin only, service-role reads after staff check). */
export default async function LeadInbox({searchParams}:{searchParams:Promise<{filtro?:string;id?:string}>}){
 const staff=await operationsStaff();if(!staff||await supportSession())notFound();
 const sp=await searchParams,key=(sp.filtro&&sp.filtro in FILTERS?sp.filtro:sp.id?'todas':'pendientes') as keyof typeof FILTERS;
 const {items,pending,total,archived,filteredTotal,truncated}=await loadLeadInbox(createAdminSupabase(),staff.user.id,FILTERS[key]);
 return <main className={`wrap crm-x ${styles.page}`}>
  <header className={`crm-head ${styles.header}`}><div className="gx-heading"><p className="gx-eyebrow">Privado · Personal autorizado</p><h1>Solicitudes de prospectos</h1>
   <p className="crm-sub">Cada solicitud comercial recibida crea o actualiza su prospecto en Harkat. {pending} pendiente{pending===1?'':'s'} de {total} activas · {archived} archivada{archived===1?'':'s'}. Archivar oculta solicitudes sin borrar sus expedientes.</p></div>
   <nav className={`crm-links ${styles.related}`} aria-label="Accesos relacionados"><Link prefetch={false} href="/admin/crm">Harkat</Link><Link prefetch={false} href="/admin/nara-sales">Nara Sales</Link><Link prefetch={false} href="/notifications">Centro de notificaciones</Link></nav>
  </header>
  <section className={styles.stats} aria-label="Resumen de solicitudes"><div className={styles.stat}><span>Pendientes</span><strong>{pending}</strong></div><div className={styles.stat}><span>Activas</span><strong>{total}</strong></div><div className={styles.stat}><span>Archivadas</span><strong>{archived}</strong></div></section>
  <div className={styles.toolbar}><nav className={styles.filters} aria-label="Filtro">{Object.keys(FILTERS).map(f=><Link prefetch={false} key={f} href={'/admin/crm/solicitudes?filtro='+f} aria-current={f===key?'page':undefined}>{f==='pendientes'?`Pendientes (${pending})`:f==='leidas'?'Leídas':f==='archivadas'?`Archivadas (${archived})`:'Todas'}</Link>)}</nav><div className={styles.downloads} aria-label="Descargar solicitudes"><a href={"/api/admin/crm/leads/export?filtro="+key}>Esta vista · CSV</a><a href="/api/admin/crm/leads/export?filtro=everything">Todas · CSV</a></div></div>
  {key==="pendientes"&&pending>0&&<form method="post" action="/api/admin/crm/leads"><input type="hidden" name="action" value="read_all"/><input type="hidden" name="filtro" value={key}/><Button variant="secondary" type="submit">Marcar pendientes visibles como leídas</Button></form>}
  {truncated&&<p className={styles.notice} role="status">Existe más información que el límite de lectura de esta vista. Usa la exportación de datos para verificar el conjunto completo.</p>}
  {filteredTotal>items.length&&<p className={styles.notice}>Mostrando {items.length} de {filteredTotal} solicitudes de este filtro. Puedes descargarlas todas en CSV.</p>}
  {items.length===0?<p className={styles.notice} role="status">No hay solicitudes en esta vista.</p>:<ul className={styles.list} aria-label="Solicitudes">{items.map(r=>
   <li key={r.id} id={'solicitud-'+r.id} data-state={r.archived?'archived':r.read?'read':'pending'} aria-current={sp.id===r.id?'true':undefined} className={styles.request}>
    <div className={styles.requestHead}><div><span className={styles.pill}>{r.archived?'Archivada':r.read?'Leída':'Pendiente'}</span><h2>{r.company??r.contact_name??'Solicitud web'}</h2></div><p>{r.account_created?'Prospecto nuevo':'Prospecto actualizado'}{r.repeat_count>0?` · ${r.repeat_count} reintento${r.repeat_count===1?'':'s'} agrupado${r.repeat_count===1?'':'s'}`:''}</p></div>
    <dl className={styles.details}>
     <div><dt>Nombre</dt><dd>{r.contact_name??'—'}</dd></div>
     <div><dt>Empresa</dt><dd>{r.company??'—'}</dd></div>
     <div><dt>Medio de contacto</dt><dd>{contactMethod(r)}{r.contact_email?<> · <a href={'mailto:'+r.contact_email}>{r.contact_email}</a></>:null}{r.contact_phone?' · '+r.contact_phone:''}</dd></div>
     <div><dt>Producto de interés</dt><dd>{productLabel(r.product)}</dd></div>
     <div><dt>Fecha</dt><dd><time dateTime={r.created_at}>{date(r.created_at)}</time></dd></div>
     <div><dt>Origen</dt><dd>{channelLabel(r.channel)}{r.origin?` (${r.origin})`:''}</dd></div>
    </dl>
    <form className={styles.requestActions} method="post" action="/api/admin/crm/leads"><input type="hidden" name="id" value={r.id}/><input type="hidden" name="filtro" value={key}/>
     <Button type="submit" name="action" value="open">Abrir expediente</Button>
     {!r.read&&!r.archived&&<Button variant="secondary" type="submit" name="action" value="read">Marcar como leída</Button>}
     <Button variant="secondary" type="submit" name="action" value={r.archived?'restore':'archive'}>{r.archived?'Restaurar solicitud':'Archivar solicitud'}</Button>
    </form>
   </li>)}</ul>}
 </main>;
}
