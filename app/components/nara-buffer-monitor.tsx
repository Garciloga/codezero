"use client";
import LocalizedClient from "./localization/client";
import {useCallback,useEffect,useState} from "react";
import { Button } from "../ui";

type Post = {id:string;text:string;status:"scheduled"|"sent"|"error";
  dueAt:string|null;sentAt:string|null;createdAt:string|null};
type Snapshot = {readOnly:true;provider:"buffer";observedAt:string;
  posts:Post[];truncated:boolean;crossProviderCoverageComplete:false};
type Result = {configured?:boolean;reason?:string;error?:string;snapshot?:Snapshot};
const local = (iso: string|null) => iso
  ? new Date(iso).toLocaleString("es-MX",{timeZone:"America/Mexico_City"}) : "Sin fecha";
export default function NaraBufferMonitor(){
  const [loading,setLoading]=useState(true);
  const [data,setData]=useState<Result|null>(null);
  const [error,setError]=useState("");
  const refresh=useCallback(async()=>{
    setLoading(true);setError("");
    try{
      const r=await fetch("/api/admin/nara-buffer",{credentials:"same-origin",cache:"no-store"});
      if(!r.ok)throw Error(r.status===429?"Demasiadas consultas; inténtalo después.":"Lectura de Buffer no disponible.");
      setData(await r.json() as Result);
    }catch(err){setError(err instanceof Error?err.message:"No se pudo consultar Buffer");}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void refresh();},[refresh]);
  const posts=data?.snapshot?.posts??[];
  const scheduled=posts.filter(p=>p.status==="scheduled").length;
  const sent=posts.filter(p=>p.status==="sent").length;
  const failed=posts.filter(p=>p.status==="error").length;
  return <LocalizedClient><section className="card" aria-label="Supervisión externa de Buffer" style={{marginTop:16}}>
    <h2>Supervisión de LinkedIn · Buffer</h2>
    <p className="muted">Lectura del proveedor desde el servidor. No publica, edita ni cancela contenido.
      El estado «sent» indica envío reportado por Buffer, no certificación de impacto o conversiones.</p>
    <Button variant="secondary" disabled={loading} onClick={()=>void refresh()}>
      {loading?"Consultando…":"Actualizar estado externo"}
    </Button>
    {error&&<p role="alert">{error}</p>}
    {!loading&&!error&&data?.configured===false&&<p role="status" className="muted">
      Conector directo del backend pendiente de configuración ({data.reason}).
      La conexión de Buffer en ChatGPT sigue siendo independiente.
    </p>}
    {data?.configured && data.snapshot&&<>
      <p className="muted">Consultado: {local(data.snapshot.observedAt)} ·
        {data.snapshot.truncated?" Datos parciales por límite de páginas.":" Fin de páginas consultadas."}</p>
      <div style={{display:"flex",gap:18,flexWrap:"wrap"}}>
        <strong>En Buffer programadas: {scheduled}</strong>
        <strong>Enviadas: {sent}</strong>
        <strong>Con error: {failed}</strong>
      </div>
      <p className="muted">Esta consulta NO cubre Metricool ni demuestra ausencia de duplicados en otras redes.</p>
      <ul style={{paddingLeft:20,marginTop:12}}>
        {posts.slice(0,12).map(post=><li key={post.id} style={{marginBottom:12,overflowWrap:"anywhere"}}>
          <strong>{post.status==="scheduled"?"Programada":post.status==="sent"?"Enviada":"Error"} ·
            {local(post.status==="sent"?post.sentAt:post.dueAt)}</strong>
          <div style={{whiteSpace:"pre-wrap"}}>{post.text.slice(0,400)}</div>
          <small className="muted">ID: {post.id}</small>
        </li>)}
      </ul>
      {posts.length===0&&<p className="gds-empty-inline">No hay publicaciones en los estados consultados.</p>}
    </>}
  </section></LocalizedClient>;
}
