"use client";
import LocalizedClient from "../../components/localization/client";
import {useState} from "react";
import Link from "next/link";
import s from "../asistencia.module.css";
import { Button, Checkbox, Slider } from "../../ui";
type Branch={id:string;name:string;hasFence:boolean};
type Policy={branch_id:string;enabled:boolean;radius_meters:number;alerts_enabled:boolean};
type Config={enabled:boolean;radius:number;alerts:boolean};
export function PresenceShieldSettings({organizationId,branches,initial}:{
 organizationId:string;branches:Branch[];initial:Policy[];
}){
 const [values,setValues]=useState<Record<string,Config>>({});
 function currentConfig(id:string):Config{
  const row=initial.find(p=>p.branch_id===id);
  return values[id]??{enabled:row?.enabled??false,radius:row?.radius_meters??50,alerts:row?.alerts_enabled??true};
 }
 const [pending,setPending]=useState<string|null>(null),[status,setStatus]=useState<Record<string,string>>({});
 function change(id:string,patch:Partial<Config>){
  const base=currentConfig(id);
  setValues(prev=>({...prev,[id]:{...base,...prev[id],...patch}}));
 }
 async function save(b:Branch){
  const cfg=currentConfig(b.id);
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
 return <LocalizedClient><section id="presence-shield" className={s.panel}>
  <h2>Garciloga Presence Shield</h2>
  <p className={s.muted}>GPS + QR temporal por sucursal. El radio inicia en 50 m, pero puedes cambiarlo de 25 a 300 m.
   Las oficinas se activan individualmente para no interrumpir marcaciones existentes.</p>
  <p className={s.muted}>Una marca hecha sin conexión se conserva como provisional y requiere revisión. La verificación presencial no sustituye el registro de tiempo trabajado.</p>
  {branches.length===0&&<p className={s.muted}>Crea una sucursal para configurar Presence Shield.</p>}
  <div className={s.grid2}>
   {branches.map(b=>{
    const cfg=currentConfig(b.id);
    return <fieldset key={b.id} className={s.panel} style={{minWidth:0}}>
     <legend className={s.name}>{b.name}</legend>
     <Checkbox isSelected={cfg.enabled} onChange={e=>change(b.id,{enabled:e})}>Requerir GPS + QR para Clock In</Checkbox>
     <div style={{marginTop:12}}>
      <Slider id={`presence-radius-${b.id}`} label="Radio permitido" minValue={25} maxValue={300} step={25} value={cfg.radius} onChange={v=>change(b.id,{radius:v})} formatValue={v=>`${v} metros`} />
      <div className={s.row} style={{justifyContent:"space-between"}}><span className={s.muted}>25 m</span><span className={s.muted}>300 m</span></div>
     </div>
     <Checkbox isSelected={cfg.alerts} onChange={e=>change(b.id,{alerts:e})}>Avisar a RH de marcaciones sin presencia validada</Checkbox>
     {!b.hasFence&&<p className={s.muted}>Falta el punto GPS de esta oficina. <a href="#geocercas">Configurar geocerca</a>.</p>}
     <div className={s.row}>
      <Button onClick={()=>void save(b)} disabled={pending===b.id}>
       {pending===b.id?"Guardando…":"Guardar"}
      </Button>
      {cfg.enabled&&<Link className={s.btnGhost}
        href={`/asistencia/presencia?empresa=${organizationId}&sucursal=${b.id}`}>
        Pantalla QR
       </Link>}
     </div>
     {status[b.id]&&<p role="status" className={s.muted}>{status[b.id]}</p>}
    </fieldset>;
   })}
  </div>
 </section></LocalizedClient>;
}
