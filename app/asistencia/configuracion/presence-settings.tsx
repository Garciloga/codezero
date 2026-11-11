"use client";
import {useState} from "react";
import Link from "next/link";
import {postJson,explain} from "../api";
import s from "../asistencia.module.css";
export type PresenceSettingsRow={branch_id:string;enabled:boolean;radius_meters:number;alerts_enabled:boolean};
type Branch={id:string;name:string;active:boolean};
export function PresenceSettings({organizationId,branches,initial}:{
 organizationId:string;branches:Branch[];initial:PresenceSettingsRow[];
}){
 const [rows,setRows]=useState(initial);
 const [branchId,setBranchId]=useState(branches.find(x=>x.active)?.id??"");
 const current=rows.find(x=>x.branch_id===branchId);
 const [enabled,setEnabled]=useState(current?.enabled??false);
 const [radius,setRadius]=useState(current?.radius_meters??50);
 const [alerts,setAlerts]=useState(current?.alerts_enabled??true);
 const [saving,setSaving]=useState(false),[message,setMessage]=useState("");
 function choose(id:string){
  setBranchId(id);const cfg=rows.find(x=>x.branch_id===id);
  setEnabled(cfg?.enabled??false);setRadius(cfg?.radius_meters??50);setAlerts(cfg?.alerts_enabled??true);setMessage("");
 }
 async function save(){
  setSaving(true);setMessage("");
  const r=await postJson<{ok:boolean}>("/api/v1/presence/settings",{
   organizationId,branchId,enabled,radiusMeters:radius,alertsEnabled:alerts
  });
  setSaving(false);
  if(!r.ok){setMessage(r.code==="PRESENCE_GEOFENCE_REQUIRED"?
   "Crea primero una geocerca circular activa para esta sucursal.":explain(r.code));return;}
  setRows(v=>[...v.filter(x=>x.branch_id!==branchId),{
   branch_id:branchId,enabled,radius_meters:radius,alerts_enabled:alerts
  }]);
  setMessage("Presence Shield configurado para esta sucursal.");
 }
 return <section id="presence" className={s.panel}>
   <h2>Garciloga Presence Shield</h2>
   <p className={s.muted}>Modo seguro: GPS + código QR que cambia cada 30 segundos. Radio inicial: 50 m. Sin conexión: registro provisional y revisión. Activación independiente por sucursal, sin modificar otras empresas ni equipos remotos.</p>
   <div className={s.grid2}>
    <label>Sucursal
      <select className={s.input} value={branchId} onChange={e=>choose(e.target.value)}>
       {branches.filter(x=>x.active).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
    </label>
    <label>Radio de verificación (m)
      <input className={s.input} type="number" min={10} max={300} step={5} value={radius}
       onChange={e=>setRadius(Number(e.target.value))}/>
    </label>
   </div>
   <div className={s.row}>
    <label><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/> Habilitar validación presencial obligatoria</label>
    <label><input type="checkbox" checked={alerts} onChange={e=>setAlerts(e.target.checked)}/> Avisar a responsables sobre marcaciones provisionales</label>
   </div>
   <p className={s.muted}>La oficina debe tener una geocerca circular activa. No se solicita ubicación continuamente: solo durante la marcación. Una excepción aprobada no se convierte en presencia GPS verificada.</p>
   <div className={s.row}>
    <button className={s.btn} type="button" disabled={!branchId||saving||!Number.isInteger(radius)||radius<10||radius>300}
     onClick={save}>{saving?"Guardando…":"Guardar configuración"}</button>
    {branchId&&enabled&&<Link className={s.btnGhost} href={`/asistencia/presencia?empresa=${organizationId}&sucursal=${branchId}`}>Abrir QR de recepción</Link>}
   </div>
   {message&&<p role="status" className={s.muted}>{message}</p>}
 </section>;
}
