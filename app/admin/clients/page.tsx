import styles from './clients.module.css';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {clientOperator,clientRpc} from '../../../lib/client-core-server';
import {clientPage,clientHealth,CLIENT_DATA_CONTRACT} from '../../../lib/client-core';
import LocalizedContent from '../../components/localization/server';
import { Button, TextField } from "../../ui";
type Row={id:string;name:string;active:boolean;plan_name:string|null;seats:number|null;contract_active:boolean|null;valid_until:string|null;members:number;teams:number;used:number;alerts:number;last_seen:string|null};
export default async function Clients({searchParams}:{searchParams:Promise<{q?:string;page?:string}>}){
 const staff=await clientOperator();if(!staff)notFound();
 const params=await searchParams,q=String(params.q??'').slice(0,120),page=clientPage(params.page);
 const data=await clientRpc('client_core_list',{p_actor:staff.user.id,p_search:q,p_page:page}) as {rows:Row[];total:number};
 const url=(p:number)=>'/admin/clients?'+new URLSearchParams({q,page:String(p)});
 return <LocalizedContent><main className={`wrap ${styles.page}`}><p><Link href="/admin">Administración</Link> · <Link href="/admin/crm">CRM y alertas</Link> · <Link href="/admin/companies">Contratos y altas</Link></p>
 <header className="gx-heading"><h1>Clientes y núcleo empresarial</h1></header><p>Una ficha por compañía: identidad, acceso, equipos, contrato y continuidad.</p>
 <form method="get" className="card"><TextField label="Buscar compañía" name="q" maxLength={120} defaultValue={q} /><Button type="submit">Buscar</Button></form>
 <p role="status">{data.total} compañías · Página {page}</p>
 <section className={styles.clients} aria-label="Clientes">{data.rows.map(c=><article className="card" key={c.id}><h2><Link href={'/admin/clients/'+c.id} translate="no">{c.name}</Link></h2><p className="pill">{clientHealth(c)}</p><p>{c.members} integrantes · {c.teams} equipos</p><p>{c.used} / {c.seats??'—'} asientos · {c.plan_name??'Sin contrato'}</p><p>{c.alerts} alertas · Última actividad: {c.last_seen?.slice(0,10)??'Sin registro'}</p></article>)}</section>
 {!data.rows.length&&<p className="gds-empty-inline">No hay compañías para esta búsqueda.</p>}
 <nav aria-label="Paginación de clientes">{page>1&&<Link className="btn secondary" href={url(page-1)}>Anterior</Link>} {page*25<data.total&&<Link className="btn secondary" href={url(page+1)}>Siguiente</Link>}</nav>
 <details className="card"><summary>Contrato de datos y fuentes</summary><p>Los contactos de CRM son identidades comerciales; las cuentas personales y membresías mantienen permisos separados.</p><dl>{CLIENT_DATA_CONTRACT.map(d=><div key={d.table}><dt><code>{d.table}</code> · {d.key}</dt><dd>{d.purpose}</dd></div>)}</dl></details>
 </main></LocalizedContent>;
}
