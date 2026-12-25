import LocalizedServer from "./localization/server";
import {localeContext} from "../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../lib/localization/shared";
import {createAdminSupabase} from '../../lib/admin';
import {formatPresenceTime} from '../../lib/platform-presence';
import Link from 'next/link';

type Row={
 user_id:string;full_name:string|null;email:string|null;
 connected_seconds:number;active_seconds:number;
 last_seen_at:string|null;online:boolean;active_now:boolean;
};
export default async function PresenceReport({actorId,organizationId,days=30}:{
 actorId:string;organizationId?:string;days?:number;
}){
  const {locale}=await localeContext();
 const period=[7,30,90].includes(days)?days:30;
 let rows:Row[]=[];
 try{
  const {data,error}=await createAdminSupabase().rpc('platform_presence_report',{
   p_actor:actorId,p_org:organizationId??null,p_days:period,
  });
  if(error)throw error;
  rows=(data??[]) as Row[];
 }catch{
  return <LocalizedServer><section className="card" aria-label="Tiempo de uso"><h2>Tiempo de uso</h2><p role="status">No fue posible consultar el tiempo registrado.</p></section></LocalizedServer>;
 }
 const org=Boolean(organizationId);
 const total=rows.reduce((n,r)=>n+Number(r.connected_seconds||0),0);
 const active=rows.reduce((n,r)=>n+Number(r.active_seconds||0),0);
 return <LocalizedServer><section className="card" aria-label="Tiempo de uso" style={{marginTop:18}}>
  <header><h2>{org?'Conexiones del equipo':'Mi tiempo en Garciloga'}</h2>
   <p className="muted">Últimos {period} días · <strong>{formatPresenceTime(total)}</strong> conectado · <strong>{formatPresenceTime(active)}</strong> de actividad.</p>
   <p className="muted">El indicador verde significa sesión conectada; la actividad requiere uso reciente de una pestaña visible. Los registros comienzan tras activar esta función y son aproximados, no equivalen a horas trabajadas.</p>
  </header>
  <div className="vivo-table-scroll">
   <table><caption>{org?'Uso de personas de esta organización':'Actividad registrada de mi cuenta'}</caption>
    <thead><tr><th>Persona</th><th>Estado</th><th>Conectado</th><th>Activo</th><th>Última conexión</th></tr></thead>
    <tbody>{rows.map(row=><tr key={row.user_id}>
     <th scope="row"><strong translate="no">{row.full_name||row.email||'Usuario'}</strong>{org&&row.full_name&&<div className="muted" translate="no">{row.email}</div>}</th>
     <td>{row.online?<span style={{color:'var(--vivo-positive,#139968)'}}>● En línea{row.active_now?' · activo':' · inactivo'}</span>:<span>Desconectado</span>}</td>
     <td>{formatPresenceTime(Number(row.connected_seconds))}</td><td>{formatPresenceTime(Number(row.active_seconds))}</td>
     <td>{row.last_seen_at?<time dateTime={row.last_seen_at}>{new Date(row.last_seen_at).toLocaleString(LANGUAGE_TAGS[locale],{timeZone:'America/Mexico_City'})}</time>:'Sin registro'}</td>
    </tr>)}</tbody>
   </table>
  </div>
  {!rows.length&&<p className="gds-empty-inline">Sin registros disponibles para este alcance.</p>}
  {org&&<p className="muted">Solo administración de esta empresa puede consultar este reporte. No se comparten datos con otras empresas.</p>}
 </section></LocalizedServer>;
}
