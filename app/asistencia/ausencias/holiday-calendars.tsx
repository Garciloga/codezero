"use client";
import {useCallback,useEffect,useState} from "react";
import s from "./leave.module.css";
type Holiday={date:string;name:string};
type Calendar={id:string;name:string;countryCode:string;regionCode:string|null;
 holidays:Holiday[];latestRevision:number};
async function call<T>(url:string,body?:unknown):Promise<T>{
 const r=await fetch(url,{method:body?"POST":"GET",credentials:"same-origin",
 cache:"no-store",headers:body?{"Content-Type":"application/json"}:undefined,
 body:body?JSON.stringify(body):undefined});
 const data=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(String(data.detail??data.error??"No fue posible publicar el calendario"));
 return data as T;
}
export function LeaveHolidayCalendars({organizationId}:{organizationId:string}){
 const [calendars,setCalendars]=useState<Calendar[]>([]);
 const [country,setCountry]=useState("MX");
 const [region,setRegion]=useState("");
 const [name,setName]=useState("Calendario general");
 const [dates,setDates]=useState<Holiday[]>([]);
 const [reason,setReason]=useState("");
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const reload=useCallback(async()=>{
  const result=await call<{calendars:Calendar[]}>(
    "/api/v1/leave/holidays?organizationId="+encodeURIComponent(organizationId));
  setCalendars(result.calendars);
 },[organizationId]);
 useEffect(()=>{void reload().catch(e=>setNotice((e as Error).message));},[reload]);
 const selected=calendars.find(x=>x.countryCode===country&&
  (x.regionCode??"")===(region||""));
 function editCalendar(c:Calendar){
  setCountry(c.countryCode);setRegion(c.regionCode??"");
  setName(c.name);setDates(c.holidays.map(h=>({date:h.date,name:h.name??""})));
  setReason("");
 }
 async function publish(){
  setBusy(true);setNotice("");
  try{
   const result=await call<{published:{revision:number;holidayCount:number}}>(
     "/api/v1/leave/holidays",{
       organizationId,countryCode:country.trim().toUpperCase(),
       regionCode:region.trim().toUpperCase()||null,
       name:name.trim(),holidays:dates,reason:reason.trim()
     });
   setNotice("Calendario publicado en revisión "+result.published.revision+
     ". La versión anterior queda en auditoría; las ausencias aprobadas no se reescriben.");
   setReason("");await reload();
  }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
 }
 const invalid=country.length!==2||name.trim().length<3||reason.trim().length<10||
  dates.some(d=>!/^\\d{4}-\\d{2}-\\d{2}$/.test(d.date)||d.name.trim().length<3)||
  new Set(dates.map(d=>d.date)).size!==dates.length;
 return <section className={s.preview} aria-label="Calendarios festivos por región">
  <p className={s.eyebrow}>FESTIVOS · ADMINISTRACIÓN</p>
  <h2>Calendarios por país y región</h2>
  <p className={s.muted}>Los días publicados se consideran al calcular nuevas solicitudes según su política. Cada cambio queda versionado; no recalcula ni borra automáticamente ausencias aprobadas.</p>
  <div className={s.requestList}>
   {calendars.map(c=><article key={c.id} className={s.request}>
    <div><strong>{c.name}</strong>
     <p>{c.countryCode}{c.regionCode?" · "+c.regionCode:" · Nacional"} · Revisión {c.latestRevision}</p>
     <p>{c.holidays.length} día(s) registrados</p>
    </div>
    <button type="button" disabled={busy} onClick={()=>editCalendar(c)}>Editar nueva revisión</button>
   </article>)}
  </div>
  <div className={s.form}>
   <div className={s.two}>
    <label>País (ISO de dos letras)
     <input maxLength={2} value={country} onChange={e=>setCountry(e.target.value.toUpperCase())}/>
    </label>
    <label>Región (opcional, por ejemplo MX-CMX)
     <input maxLength={24} value={region} onChange={e=>setRegion(e.target.value.toUpperCase())}/>
    </label>
   </div>
   <label>Nombre del calendario<input maxLength={120} value={name}
    onChange={e=>setName(e.target.value)}/></label>
   <h3>{selected?"Nueva revisión de "+selected.name:"Nuevo calendario"}</h3>
   <div className={s.requestList}>
    {dates.map((d,i)=><div key={i} className={s.request}>
     <label>Fecha<input type="date" value={d.date}
      onChange={e=>setDates(old=>old.map((x,j)=>j===i?{...x,date:e.target.value}:x))}/></label>
     <label>Festivo<input value={d.name} maxLength={120}
      onChange={e=>setDates(old=>old.map((x,j)=>j===i?{...x,name:e.target.value}:x))}/></label>
     <button type="button" disabled={busy}
      onClick={()=>setDates(old=>old.filter((_,j)=>j!==i))}>Quitar</button>
    </div>)}
   </div>
   <button type="button" disabled={busy||dates.length>=370} onClick={()=>
    setDates(old=>[...old,{date:"",name:""}])}>Añadir festivo</button>
   <label>Motivo de publicación o cambio<textarea rows={2} value={reason}
    onChange={e=>setReason(e.target.value)}/></label>
   <button type="button" className={s.primary} disabled={busy||invalid}
    onClick={()=>void publish()}>Publicar con auditoría</button>
  </div>
  {notice&&<p className={s.notice} role="status">{notice}</p>}
 </section>;
}
