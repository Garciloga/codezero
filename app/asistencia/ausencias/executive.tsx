import LocalizedServer from "../../components/localization/server";
import {serverTranslator,localeContext} from "../../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../../lib/localization/shared";
import "server-only";
import Link from "next/link";
import {createAdminSupabase} from "../../../lib/admin";
import {dateInZone} from "../../../lib/leave/engine";
import {CalendarDays, CalendarCheck, Clock3, CheckCircle2, XCircle, Users, Palmtree, Bell, Hourglass, TriangleAlert, ChevronLeft, ChevronRight, ArrowRight} from "lucide-react";
import e from "./executive.module.css";

type Filters={mes?:string;sucursal?:string;persona?:string;tipo?:string;estado?:string};
const labels:Record<string,string>={PENDING_APPROVAL:"Pendiente",APPROVED:"Aprobada",REJECTED:"Rechazada",CANCELLED:"Cancelada",INTERRUPTED_BY_SICK_LEAVE:"Interrumpida"};
const number=(v:number|null,tag="es-MX")=>v===null?"—":new Intl.NumberFormat(tag,{maximumFractionDigits:2}).format(v);
const iso=(d:Date)=>d.toISOString().slice(0,10);
const day=(s:string)=>new Date(s+"T12:00:00Z");
const shiftMonth=(m:string,n:number)=>new Date(Date.UTC(Number(m.slice(0,4)),Number(m.slice(5,7))-1+n,1)).toISOString().slice(0,7);
const dateLabel=(s:string,tag="es-MX")=>day(s).toLocaleDateString(tag,{day:"numeric",month:"short",timeZone:"UTC"});
const tone=(c:string)=>c==="VACATION_STATUTORY"?"vacation":c.startsWith("SICK_LEAVE")?"sick":c==="PERSONAL_PTO"||c==="UNPAID_LEAVE"?"permission":"other";

export function VacationArtwork(){
 return <LocalizedServer><svg viewBox="0 0 380 150" className={e.art} aria-hidden="true" focusable="false">
 <defs><linearGradient id="leave-bag" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#6ce6bc"/><stop offset=".4" stopColor="#0b795e"/><stop offset="1" stopColor="#063c36"/></linearGradient><linearGradient id="leave-sea" x2="0" y2="1"><stop stopColor="#64d9d0"/><stop offset="1" stopColor="#d9fff4"/></linearGradient><linearGradient id="leave-hat" x2=".7" y2="1"><stop stopColor="#ffe5a8"/><stop offset="1" stopColor="#c79239"/></linearGradient></defs>
 <path d="M0 100Q110 80 180 98T380 90V150H0Z" fill="url(#leave-sea)" opacity=".7"/><path d="M0 132Q100 113 200 132T380 126V150H0Z" fill="#efd4a0" opacity=".75"/>
 <path d="M75 142Q66 72 110 15" fill="none" stroke="#9d7849" strokeWidth="10" strokeLinecap="round"/><g fill="#217d50"><path d="M110 20Q60-9 14 25Q63 13 110 20"/><path d="M110 20Q52 20 30 67Q67 36 110 20"/><path d="M110 20Q109-12 170 1Q143 7 110 20"/><path d="M110 20Q168 3 199 49Q149 24 110 20"/><path d="M110 20Q150 34 152 75Q128 46 110 20"/></g>
 <ellipse cx="253" cy="140" rx="73" ry="7" fill="#043f3529"/><rect x="243" y="15" width="43" height="44" rx="9" fill="none" stroke="#15423a" strokeWidth="6"/>
 <rect x="204" y="48" width="107" height="91" rx="15" fill="url(#leave-bag)" stroke="#c4ffe3" strokeWidth="2"/><path d="M219 60V126M237 60V126M279 60V126M296 60V126" stroke="#c0ffdf" strokeOpacity=".36" strokeWidth="3" strokeLinecap="round"/>
 <circle cx="258" cy="94" r="15" fill="#e4ba65"/><path d="M265 87a10 10 0 1 0 0 14v-7h-8" fill="none" stroke="#0b5142" strokeWidth="3" strokeLinecap="round"/>
 <g transform="translate(204 43) rotate(-23)"><ellipse cx="0" cy="0" rx="51" ry="17" fill="url(#leave-hat)" stroke="#b88531"/><path d="M-27 0L-20-29Q0-44 20-29L27 0Z" fill="url(#leave-hat)" stroke="#c49a4c"/><path d="M-25-7Q0 4 25-7" fill="none" stroke="#114638" strokeWidth="7"/></g>
 </svg></LocalizedServer>
}

export async function LeaveExecutive({org,timeZone,filters}:{org:string;timeZone:string;filters:Filters}){
  const t=await serverTranslator(),{locale}=await localeContext();
 const admin=createAdminSupabase();
 const today=dateInZone(new Date().toISOString(),timeZone);
 const month=typeof filters.mes==="string"&&/^20\d{2}-(0[1-9]|1[0-2])$/.test(filters.mes)?filters.mes:today.slice(0,7);
 const first=month+"-01",next=shiftMonth(month,1)+"-01",last=iso(new Date(day(next).getTime()-86400000));
 const [staff,branchRows,policyRows,requestRows,todayRows,bucketRows]=await Promise.all([
  admin.from("tt_employees").select("id,display_name,employee_number,branch_id,active",{count:"exact"}).eq("organization_id",org).order("display_name").order("id").limit(1000),
  admin.from("tt_branches").select("id,name",{count:"exact"}).eq("organization_id",org).order("name").limit(1000),
  admin.from("time_off_policies").select("id,name,category,policy_config",{count:"exact"}).eq("tenant_id",org).order("name").limit(1000),
  admin.from("leave_requests").select("id,employee_id,policy_id,start_date,end_date,status,net_deductible_units,team_concurrency_warning_triggered",{count:"exact"}).eq("tenant_id",org).lte("start_date",last).gte("end_date",first).order("start_date").order("id").limit(1000),
  admin.from("leave_requests").select("id,employee_id,policy_id",{count:"exact"}).eq("tenant_id",org).eq("status","APPROVED").lte("start_date",today).gte("end_date",today).limit(1000),
  admin.from("leave_bucket_balances").select("employee_id,policy_id,expires_at,available_units",{count:"exact"}).eq("tenant_id",org).lte("effective_from",today).or("expires_at.is.null,expires_at.gte."+today).limit(1000),
 ]);
 const complete=(r:{error:unknown;count:number|null;data:unknown[]|null})=>!r.error&&r.count!==null&&r.count===r.data?.length;
 const staffOK=complete(staff),policyOK=complete(policyRows),branchOK=complete(branchRows);
 const employees=staffOK?staff.data??[]:[],policies=policyOK?policyRows.data??[]:[],branches=branchOK?branchRows.data??[]:[];
 const people=new Map(employees.map(x=>[x.id,x])),policy=new Map(policies.map(x=>[x.id,x]));
 const branch=branches.some(x=>x.id===filters.sucursal)?filters.sucursal:"";
 const person=employees.some(x=>x.id===filters.persona)?filters.persona:"";
 const type=policies.some(x=>x.id===filters.tipo)?filters.tipo:"";
 const status=Object.keys(labels).includes(filters.estado??"")?filters.estado:"";
 const validScope=(!filters.sucursal||branch===filters.sucursal)&&(!filters.persona||person===filters.persona)&&(!filters.tipo||type===filters.tipo)&&(!filters.estado||status===filters.estado);
 const inScope=(employeeId:string,policyId?:string)=>{const p=people.get(employeeId);return (!branch||p?.branch_id===branch)&&(!person||employeeId===person)&&(!type||policyId===type)};
 const ready=staffOK&&policyOK&&validScope&&complete(requestRows);
 const rows=ready?(requestRows.data??[]).filter(r=>inScope(r.employee_id,r.policy_id)&&(!status||r.status===status)):[];
 const active=employees.filter(x=>x.active&&(!branch||x.branch_id===branch)&&(!person||x.id===person));
 const todayOK=staffOK&&validScope&&complete(todayRows);
 const absent=todayOK?new Set((todayRows.data??[]).filter(r=>inScope(r.employee_id,r.policy_id)&&people.get(r.employee_id)?.active).map(r=>r.employee_id)):null;
 const balanceOK=staffOK&&policyOK&&validScope&&complete(bucketRows);
 const vacationBuckets=balanceOK?(bucketRows.data??[]).filter(r=>{const p=policy.get(r.policy_id);return inScope(r.employee_id,r.policy_id)&&people.get(r.employee_id)?.active&&p?.category==="VACATION_STATUTORY"&&((p.policy_config as {unit_settings?:{tracking_unit?:string}}|null)?.unit_settings?.tracking_unit??"DAYS")==="DAYS";}):[];
 const available=balanceOK?vacationBuckets.reduce((n,r)=>n+Number(r.available_units),0):null;
 const until=iso(new Date(day(today).getTime()+30*86400000));
 const expiring=balanceOK?new Set(vacationBuckets.filter(r=>r.expires_at&&r.expires_at<=until&&Number(r.available_units)>0).map(r=>r.employee_id)).size:null;
 const count=(s:string)=>ready?rows.filter(r=>r.status===s).length:null;
 const warning=ready?rows.filter(r=>r.status==="PENDING_APPROVAL"&&r.team_concurrency_warning_triggered).length:null;
 const coverage=absent&&active.length>0&&!type&&!status?Math.max(0,100*(active.length-absent.size)/active.length):null;
 const href=(m:string)=>"/time-off?"+new URLSearchParams({empresa:org,mes:m,...(branch?{sucursal:branch}:{}),...(person?{persona:person}:{}),...(type?{tipo:type}:{}),...(status?{estado:status}:{})}).toString()+"#leave-overview";
 const approval="/time-off/aprobaciones?empresa="+encodeURIComponent(org);
 const startOffset=(day(first).getUTCDay()+6)%7,days=Number(last.slice(8)),cells=Math.ceil((startOffset+days)/7)*7;
 const monthLabel=day(first).toLocaleDateString(LANGUAGE_TAGS[locale],{month:"long",year:"numeric",timeZone:"UTC"});
 const cards=[{name:"Vacaciones disponibles",value:available===null?"—":number(available,LANGUAGE_TAGS[locale])+" días",detail:"Saldo vigente · días",icon:Palmtree,color:"green",href:"#leave-balances-summary"},{name:"Solicitudes pendientes",value:number(count("PENDING_APPROVAL"),LANGUAGE_TAGS[locale]),detail:"Periodo seleccionado",icon:Clock3,color:"amber",href:"#leave-team-requests"},{name:"Solicitudes aprobadas",value:number(count("APPROVED"),LANGUAGE_TAGS[locale]),detail:"Periodo seleccionado",icon:CheckCircle2,color:"green",href:"#leave-team-requests"},{name:"Solicitudes rechazadas",value:number(count("REJECTED"),LANGUAGE_TAGS[locale]),detail:"Periodo seleccionado",icon:XCircle,color:"red",href:"#leave-team-requests"},{name:"Ausencias activas hoy",value:number(absent?.size??null,LANGUAGE_TAGS[locale]),detail:"Personas con ausencia aprobada",icon:Users,color:"purple",href:"#leave-calendar"}];
 return <LocalizedServer><section id="leave-overview" className={e.dashboard} data-hz-group aria-label="Vista general de vacaciones y ausencias de la empresa">
  <form className={e.filters} method="get" action="/time-off#leave-overview">
   <input type="hidden" name="empresa" value={org}/>
   <label>Periodo<input name="mes" type="month" defaultValue={month} min="2000-01" max="2099-12"/></label>
   <label>Sucursal<select name="sucursal" defaultValue={branch} disabled={!branchOK}><option value="">Todas las sucursales</option>{branches.map(x=><option translate="no" key={x.id} value={x.id}>{x.name}</option>)}</select></label>
   <label>Colaborador<select name="persona" defaultValue={person} disabled={!staffOK}><option value="">Todos los colaboradores</option>{employees.map(x=><option translate="no" key={x.id} value={x.id}>{x.display_name}</option>)}</select></label>
   <label>Tipo de ausencia<select name="tipo" defaultValue={type} disabled={!policyOK}><option value="">Todos los tipos</option>{policies.map(x=><option translate="no" key={x.id} value={x.id}>{x.name}</option>)}</select></label>
   <label>Estado<select name="estado" defaultValue={status}><option value="">Todos los estados</option>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
   <button type="submit">Filtrar</button><Link href={"/time-off?empresa="+encodeURIComponent(org)+"#leave-overview"}>Limpiar</Link>
  </form>
  {(!ready||!todayOK||!balanceOK)&&<p role="alert" className={e.note}>Algunos datos no están disponibles o exceden el límite de consulta. No se muestran totales incompletos.</p>}
  <div className={e.kpis}>{cards.map(({icon:Icon,...c})=><a className={e.kpi} key={c.name} data-tone={c.color} href={c.href}><span className={e.icon}><Icon size={23} aria-hidden="true"/></span><div><small>{c.name}</small><strong>{c.value}</strong><span>{c.detail}</span></div></a>)}
   <div className={e.kpi}><span className={e.ring} aria-hidden="true" style={{background:coverage===null?"var(--lv-edge)":`conic-gradient(#10b981 ${coverage}%,var(--lv-edge) 0)`}}/><div><small>Disponibilidad estimada</small><strong>{coverage===null?"—":number(coverage,LANGUAGE_TAGS[locale])+"%"}</strong><span>Plantilla activa sin ausencia aprobada; no mide turnos.</span></div></div>
  </div>
  <div className={e.columns}>
   <section className={e.card} id="leave-calendar"><h2><CalendarDays size={21}/> Calendario de solicitudes</h2><div className={e.month}><Link aria-label="Mes anterior" href={href(shiftMonth(month,-1))}><ChevronLeft size={18}/></Link><strong translate="no">{monthLabel}</strong><Link aria-label="Mes siguiente" href={href(shiftMonth(month,1))}><ChevronRight size={18}/></Link></div>
    <div className={e.legend}>{[["vacation","Vacaciones"],["permission","Permiso"],["sick","Incapacidad"],["other","Otra ausencia"]].map(([k,v])=><span key={k} data-category={k}>{v}</span>)}</div>
    <div className={e.calendar} aria-label={"Calendario "+monthLabel}>{["Lun","Mar","Mié","Jue","Vie","Sáb","Dom"].map(d=><b key={d}>{d}</b>)}
    {Array.from({length:cells},(_,i)=>{const n=i-startOffset+1;if(n<1||n>days)return <div key={i} className={e.blank}/>;const date=month+"-"+String(n).padStart(2,"0"),events=rows.filter(r=>["APPROVED","PENDING_APPROVAL"].includes(r.status)&&r.start_date<=date&&r.end_date>=date);return <div className={e.day} data-today={date===today} key={i}><strong>{n}</strong>{events.slice(0,2).map(r=><a href="#leave-team-requests" key={r.id} className={e.event} data-category={tone(policy.get(r.policy_id)?.category??"")} title={(people.get(r.employee_id)?.display_name??"Colaborador")+" · "+(labels[r.status]??r.status)}><span translate="no">{people.get(r.employee_id)?.display_name??t("Colaborador")}</span></a>)}{events.length>2&&<small>+{events.length-2}</small>}</div>})}</div>
    <p className={e.note}>Incluye solicitudes aprobadas y pendientes; una fecha pendiente no confirma una ausencia.</p>
   </section>
   <section className={e.card} id="leave-team-requests"><h2><Users size={21}/> Solicitudes del equipo <span>{ready?rows.length:"—"}</span></h2>
    <div className={e.tableScroll}><table className={e.table}><thead><tr><th>Colaborador</th><th>Tipo</th><th>Periodo</th><th>Unidades</th><th>Estado</th></tr></thead><tbody>{rows.slice(0,12).map(r=>{const p=people.get(r.employee_id),q=policy.get(r.policy_id);return <tr key={r.id}><td><span className={e.person}><i>{(p?.display_name??"C").trim().split(/\s+/).slice(0,2).map((x:string)=>x.charAt(0)).join("").toUpperCase()}</i><span><strong translate="no">{p?.display_name??t("Colaborador")}</strong><small translate="no">{p?.employee_number??""}</small></span></span></td><td translate="no">{q?.name??t("Ausencia")}</td><td><span translate="no">{dateLabel(r.start_date,LANGUAGE_TAGS[locale])}</span> – <span translate="no">{dateLabel(r.end_date,LANGUAGE_TAGS[locale])}</span></td><td>{number(Number(r.net_deductible_units),LANGUAGE_TAGS[locale])}</td><td><span className={e.status} data-status={r.status}>{labels[r.status]??r.status}</span></td></tr>})}</tbody></table></div>
    {ready&&!rows.length&&<p className={e.note}>No hay solicitudes en este periodo y alcance.</p>}{rows.length>12&&<p className={e.note}>Vista previa de 12 de {rows.length}. Acota los filtros para consultar otros registros.</p>}
    <Link className={e.textLink} href={approval}>Ir a aprobaciones <ArrowRight size={15}/></Link>
   </section>
   <section className={e.card} aria-label="Bandeja prioritaria"><h2><Bell size={21}/> Bandeja prioritaria</h2><div className={e.priorityList}>
    <Link className={e.priority} href={approval}><Clock3 size={22}/><span><strong>Solicitudes pendientes</strong><small>Consultar flujo de aprobación</small></span><b>{number(count("PENDING_APPROVAL"),LANGUAGE_TAGS[locale])}</b></Link>
    <Link className={e.priority} href={approval}><TriangleAlert size={22}/><span><strong>Alertas de cobertura</strong><small>Advertencias registradas en solicitudes</small></span><b>{number(warning,LANGUAGE_TAGS[locale])}</b></Link>
    <a className={e.priority} href="#leave-balances-summary"><Hourglass size={22}/><span><strong>Saldos por vencer</strong><small>Colaboradores · próximos 30 días</small></span><b>{number(expiring,LANGUAGE_TAGS[locale])}</b></a>
    <Link className={e.priority} href={"/time-off/operaciones?empresa="+encodeURIComponent(org)}><CalendarCheck size={22}/><span><strong>Operación y auditoría</strong><small>Revisar conciliaciones y festivos</small></span><ChevronRight size={18}/></Link>
   </div></section>
  </div>
  <section className={e.card+" "+e.balanceSummary} id="leave-balances-summary"><h2><Palmtree size={21}/> Saldos de vacaciones</h2><div><strong>{available===null?"—":number(available,LANGUAGE_TAGS[locale])+" días"}</strong><span>Saldo vigente de colaboradores activos · fecha {today}</span></div><div><strong>{number(expiring,LANGUAGE_TAGS[locale])}</strong><span>Personas con saldo próximo a vencer</span></div><Link className={e.textLink} href={"/time-off/configuracion?empresa="+encodeURIComponent(org)}>Políticas y asignaciones <ArrowRight size={15}/></Link></section>
  <p className={e.note}>Las métricas de solicitudes corresponden al mes y filtros seleccionados. Los saldos y las ausencias activas se calculan al día de hoy; la disponibilidad es una estimación y no sustituye la cobertura programada.</p>
 </section></LocalizedServer>
}
