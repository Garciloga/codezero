import {verifiedForFollowup} from './organic-email-verification.ts';
/** CRM-03: pure helpers for inbound prospect requests and owner notifications.
 * Shared by the public intake adapter, the staff inbox and tests. No I/O. */
export type LeadCapture={channel:string;origin:string|null;company:string|null;name:string|null;email:string|null;phone:string|null;product:string|null;detail:Record<string,unknown>};
export const LEAD_CHANNEL_LABELS:Record<string,string>={talent_commercial:'Formulario Garciloga Talent',web:'Sitio web'};
export const LEAD_PRODUCT_LABELS:Record<string,string>={search:'Búsqueda de talento',assessment:'Evaluación',intelligence:'Inteligencia de talento',development:'Desarrollo',workforce:'Asistencias y tiempo',time_off:'Vacaciones y ausencias',prisma:'Prisma y decisiones',talent:'Garciloga Talent',enterprise:'Suite empresarial modular',general:'Orientación comercial',advisory:'Consultoría',success:'Customer Success','employer-brand':'Marca empleadora'};
/** Dedupe key: never contains raw PII; callers pass an HMAC of the request token. */
export const leadDedupeKey=(channel:string,digest:string)=>{
 const key=`${channel}:${digest}`.toLowerCase().slice(0,160);
 if(!/^[a-z0-9:_-]{8,160}$/.test(key))throw Error('INVALID_DEDUPE');
 return key;
};
export function captureArgs(actor:string,dedupe:string,l:LeadCapture){
 return {p_actor:actor,p_dedupe:dedupe,p_channel:l.channel,p_origin:l.origin,p_company:l.company,p_name:l.name,
  p_email:l.email,p_phone:l.phone,p_product:l.product,p_detail:l.detail};
}
export type IntakeRow={id:string;account_id:string;channel:string;origin:string|null;company:string|null;contact_name:string|null;contact_email:string|null;contact_phone:string|null;product:string|null;detail?:Record<string,unknown>|null;created_at:string;repeat_count:number;account_created:boolean};
export const contactMethod=(r:Pick<IntakeRow,'contact_email'|'contact_phone'>)=>[r.contact_email&&'Correo',r.contact_phone&&'Teléfono'].filter(Boolean).join(' · ')||'—';
export const productLabel=(p:string|null)=>p?LEAD_PRODUCT_LABELS[p]??p:'—';
export const channelLabel=(c:string)=>LEAD_CHANNEL_LABELS[c]??c;
/** Safe, deterministic display of stored routing metadata (not predictive scoring). */
export function organicRouteLabel(detail:Record<string,unknown>|null|undefined){
 const value=detail?.qualification;
 const route=value&&typeof value==='object'&&!Array.isArray(value)?(value as Record<string,unknown>).route:null;
 return route==='talent'?'Garciloga Talent':route==='learning'?'Desarrollo y formación':
  route==='enterprise'?'Equipo empresarial':route==='discovery'?'Orientación inicial':'Sin clasificación';
}
export function organicTeamLabel(detail:Record<string,unknown>|null|undefined){
 const size=detail?.seats;
 return typeof size==='string'&&['1-4','5-10','11-30','31-100','101+'].includes(size)?size+' personas':'Sin especificar';
}
/** A demo request is a visitor's stated intent. It is not a booking or an attended demo. */
export function organicRequestLabel(detail:Record<string,unknown>|null|undefined){
 return detail?.request_type==='demo'?'Solicita demostración':
  detail?.request_type==='information'?'Solicita información':'Tipo no indicado';
}
export function organicContactHorizonLabel(detail:Record<string,unknown>|null|undefined){
 return detail?.contact_horizon==='soon'?'Lo antes posible':
  detail?.contact_horizon==='this_month'?'Durante este mes':
  detail?.contact_horizon==='flexible'?'Flexible':'No indicada';
}
/** CRM intake summary from the rows actually fetched. Not visitor reach or sales. */
export function leadIntakeSummary(rows:readonly IntakeRow[],now=new Date()){
 const cutoff7=now.getTime()-7*86_400_000,cutoff30=now.getTime()-30*86_400_000;
 const web=rows.filter(r=>r.channel==='web');
 const byProduct=new Map<string,number>();
 const bySource=new Map<string,number>();
 let last7=0,last30=0,demoRequests=0,informationRequests=0,unclassifiedRequests=0;
 for(const r of web){
  if(r.detail?.request_type==='demo')demoRequests++;
  else if(r.detail?.request_type==='information')informationRequests++;
  else unclassifiedRequests++;
  const when=new Date(r.created_at).getTime();
  if(Number.isFinite(when)&&when<=now.getTime()){
   if(when>=cutoff7)last7++;
   if(when>=cutoff30)last30++;
  }
  const name=productLabel(r.product);
  byProduct.set(name,(byProduct.get(name)??0)+1);
  const raw=r.detail?.source;
  const source=typeof raw==='string'&&/^[a-z0-9_-]{1,60}$/i.test(raw)?raw:'directo/no informado';
  bySource.set(source,(bySource.get(source)??0)+1);
 }
 const ranked=(map:Map<string,number>)=>[...map.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,6).map(([label,count])=>({label,count}));
 return {total:web.length,last7,last30,demoRequests,informationRequests,unclassifiedRequests,byProduct:ranked(byProduct),bySource:ranked(bySource),isSample:rows.length===200};
}
/** Display only the verified state actually recorded on this exact intake. */
export function organicEmailStatus(r:IntakeRow,now=Date.now()){
 if(r.channel!=='web')return 'No aplica';
 if(r.detail?.marketing_opt_in!==true)return 'No solicitó novedades';
 return verifiedForFollowup({...r,detail:r.detail??null},now)?'Correo confirmado':'Pendiente de confirmar';
}
export const accountHref=(accountId:string)=>`/admin/crm?view=cuentas&account=${encodeURIComponent(accountId)}#detalle`;
/** Plain-text email for owners only; header-safe subject. */
export function leadEmail(r:Pick<IntakeRow,'id'|'company'|'contact_name'|'contact_email'|'contact_phone'|'product'|'channel'|'origin'|'created_at'>,appUrl:string){
 const clean=(v:string|null)=>(v??'—').replace(/[\r\n]+/g,' ').slice(0,160);
 const when=new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'}).format(new Date(r.created_at));
 return {subject:`Nuevo prospecto: ${clean(r.company??r.contact_name)}`.slice(0,200),
  text:[`Nombre: ${clean(r.contact_name)}`,`Empresa: ${clean(r.company)}`,`Contacto: ${clean(r.contact_email)}${r.contact_phone?' · '+clean(r.contact_phone):''}`,
   `Producto de interés: ${productLabel(r.product)}`,`Fecha: ${when}`,`Origen: ${channelLabel(r.channel)}${r.origin?' ('+clean(r.origin)+')':''}`,'',
   `Abrir solicitud: ${appUrl.replace(/\/$/,'')}/admin/crm/solicitudes?id=${r.id}`].join('\n')};
}
