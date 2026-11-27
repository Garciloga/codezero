"use client";
import {useState,type FormEvent} from "react";
import LocalizedContent from "../../components/localization/client";
import { Button } from "../../ui";
const SCENARIOS=[
 {id:"synthetic-sql",label:"Consultas SQL con inventario inventado"},
 {id:"synthetic-onboarding",label:"Rescate de onboarding para una empresa ficticia"}
];
export default function InternalTutorPreviewClient(){
 const [scenario,setScenario]=useState(SCENARIOS[0].id);
 const [answer,setAnswer]=useState("");
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 async function onSubmit(e:FormEvent){
  e.preventDefault();if(busy)return;setBusy(true);setAnswer("");setError("");
  try{
   const r=await fetch("/api/ai/tutor/internal-preview",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({scenario})
   });
   const json=await r.json();
   if(!r.ok){
    setError(r.status===429?"Se alcanzó un límite de pruebas. Intenta más tarde.":
      "No fue posible obtener la respuesta. No se harán reintentos automáticos.");
    return;
   }
   setAnswer(typeof json.answer==="string"?json.answer:"Respuesta no disponible");
  }catch{setError("Error de conexión; no se enviará un reintento automático.");}
  finally{setBusy(false);}
 }
 return <LocalizedContent><form onSubmit={onSubmit}>
  <label htmlFor="internal-preview-scenario">Escenario completamente ficticio</label>
  <select id="internal-preview-scenario" value={scenario}
   onChange={e=>setScenario(e.target.value)} disabled={busy}>
   {SCENARIOS.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}
  </select>
  <p><Button type="submit" disabled={busy}>{busy?"Consultando…":"Probar respuesta"}</Button></p>
  <p role="status">{error}</p>
  {answer&&<div className="card"><h2>Resultado de la prueba</h2>
   <p style={{whiteSpace:"pre-wrap"}}>{answer}</p></div>}
 </form></LocalizedContent>;
}
