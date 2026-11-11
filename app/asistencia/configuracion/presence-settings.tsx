"use client";
import {useState} from "react";
import Link from "next/link";
import s from "../asistencia.module.css";
type Branch={id:string;name:string;hasFence:boolean};
type Policy={branch_id:string;enabled:boolean;radius_meters:number;alerts_enabled:boolean};
type Config={enabled:boolean;radius:number;alerts:boolean};
export function PresenceShieldSettings({organizationId,branches,initial}:{
 organizationId:string;branches:Branch[];initial:Policy[];
}){
 const [values,setValues]=useState<Record<string,Config>>(()=>Object.fromEntries(branches.map(b=>{
  const row=initial.find(p=>p.branch_id===b.id);
  return [b.id,{enabled:row?.enabled??false,radius:row?.radius_meters??50,alerts:row?.alerts_enabled??true}];
 })));
 const [pending,setPending]=useState<string|null>(null),[status,setStatus]=useState<Record<string,string>>({});
 function change(id:string,patch:Partial<Config>){
  setValues(prev=>({...prev,[id]:{...prev[id],...patch}}));
 }
 async function save(b:Branch){
  const cfg=values[b.id];
  if(cfg.enabled&&!b.hasFence){setStatus(prev=>({...prev,[b.id]:"Primero define una geocerca circular activa para esta oficina."}));return;}
  setPending(b.id);
  try{
   const r=await fetch("/api/v1/presence/settings",{method:"POST",credentials:"same-origin",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({organizationId,branchId:b.id,enabled:cfg.enabled,
     radiusMeters:cfg.radius,alertsEnabled:cfg.alerts})});
   const d=await r.json();
   setStatus(prev=>({...prev,[b.id]:r.ok?"Configuración guardada.":"No se pudo guardar: "+(d.error??"error")}));
  }catch{setStatus(prev=>({...prev,[b.id]:"Sin conexión; no se guardaron cambios."}));}
  finally{setPending(null);}
 }
 return <section id="presence-shield" className={s.panel}>
  <h2>Garciloga Presence Shield</h2>
  <p className={s.muted}>GPS + QR temporal por sucursal. El radio inicia en 50 m, pero puedes cambiarlo de 25 a 300 m.
   Las oficinas se activan individualmente para no interrumpir marcaciones existentes.</p>
  <p className={s.muted}>Una marca hecha sin conexión se conserva como provisional y requiere revisión. La verificación presencial no sustituye el registro de tiempo trabajado.</p>
  {branches.length===0&&<p className={s.muted}>Crea una sucursal para configurar Presence Shield.</p>}
  <div className={s.grid2}>
   {branches.map(b=>{
    const cfg=values[b.id];
    if(!cfg)return null;
    return <fieldset key={b.id} className={s.panel} style={{minWidth:0}}>
     <legend className={s.name}>{b.name}</legend>
     <label><input type="checkbox" checked={cfg.enabled}
      onChange={e=>change(b.id,{enabled:e.target.checked})}/> Requerir GPS + QR para Clock In</label>
     <div style={{marginTop:12}}>
      <label htmlFor={`presence-radius-${b.id}`} className={s.muted}>Radio permitido: <strong>{cfg.radius} metros</strong></label>
      <input id={`presence-radius-${b.id}`} type="range" min="25" max="300" step="25"
       value={cfg.radius} onChange={e=>change(b.id,{radius:Number(e.target.value)})}
       style={{width:"100%",accentColor:"var(--accent, #278f76)"}}/>
      <div className={s.row} style={{justifyContent:"space-between"}}><span className={s.muted}>25 m</span><span className={s.muted}>300 m</span></div>
     </div>
     <label><input type="checkbox" checked={cfg.alerts}
      onChange={e=>change(b.id,{alerts:e.target.checked})}/> Avisar a RH de marcaciones sin presencia validada</label>
     {!b.hasFence&&<p className={s.muted}>Falta el punto GPS de esta oficina. <a href="#geocercas">Configurar geocerca</a>.</p>}
     <div className={s.row}>
      <button type="button" className={s.btn} disabled={pending===b.id} onClick={()=>void save(b)}>
       {pending===b.id?"Guardando…":"Guardar"}
      </button>
      {cfg.enabled&&<Link className={s.btnGhost}
        href={`/asistencia/presencia?empresa=${organizationId}&sucursal=${b.id}`}>
        Pantalla QR
       </Link>}
     </div>
     {status[b.id]&&<p role="status" className={s.muted}>{status[b.id]}</p>}
    </fieldset>;
   })}
  </div>
 </section>;
}
