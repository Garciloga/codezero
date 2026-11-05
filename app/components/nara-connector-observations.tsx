"use client";
import {useCallback,useEffect,useState} from "react";

type Observation={
  provider:"buffer"|"metricool";
  channel:"linkedin"|"facebook"|"instagram"|"tiktok";
  account_identity:string;
  external_post_id:string;
  remote_label:string;
  reported_text:string|null;
  due_at:string|null;
  observed_at:string;
  provenance:"chatgpt_connector_attested";
};
type ObservationsResponse={
  observations:Observation[];
  source:"chatgpt_connector_attested";
  providerVerified:false;
  publishedReceipts:false;
  automaticHandoverAuthorized:false;
};
const local=(value:string|null)=>value
  ?new Date(value).toLocaleString("es-MX",{timeZone:"America/Mexico_City"}):"Sin fecha";
export default function NaraConnectorObservations(){
  const [data,setData]=useState<ObservationsResponse|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const refresh=useCallback(async()=>{
    setLoading(true);setError("");
    try{
      const result=await fetch("/api/admin/nara-connector-observations",{
        credentials:"same-origin",cache:"no-store"
      });
      if(!result.ok)throw Error("No fue posible consultar las observaciones.");
      setData(await result.json() as ObservationsResponse);
    }catch(err){setError(err instanceof Error?err.message:"Error de consulta");}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void refresh();},[refresh]);
  return <section className="card" aria-label="Observaciones de conectores" style={{marginBottom:16}}>
    <h2>Observaciones de Buffer y Metricool</h2>
    <p className="muted">Estados informados por los conectores de ChatGPT.
      Se conservan como observaciones, no como comprobantes de envío.
      No autorizan una transferencia de publicador.</p>
    <button type="button" className="btn secondary" disabled={loading}
      onClick={()=>void refresh()}>{loading?"Consultando…":"Actualizar observaciones"}</button>
    {error&&<p role="alert">{error}</p>}
    {!loading&&!error&&data&&<>
      {data.observations.length===0
        ?<p className="muted">Aún no hay observaciones recibidas por el puente.
          La conexión actual de ChatGPT sigue operando por separado.</p>
        :<ul style={{paddingLeft:20}}>
          {data.observations.slice(0,30).map(post=><li
            key={post.provider+":"+post.account_identity+":"+post.external_post_id}
            style={{marginBottom:14,overflowWrap:"anywhere"}}>
            <strong>{post.channel.toUpperCase()} · {post.provider} · {post.remote_label}</strong>
            <div className="muted">Observado: {local(post.observed_at)}
              {post.due_at?" · Programación informada: "+local(post.due_at):""}</div>
            {post.reported_text&&<div style={{whiteSpace:"pre-wrap"}}>
              {post.reported_text.slice(0,320)}</div>}
            <small className="muted">ID remoto informado: {post.external_post_id}</small>
          </li>)}
        </ul>}
      <p className="muted">Los estados `SENT` y `PUBLISHED` informados aquí
        no sustituyen la confirmación independiente del proveedor.</p>
    </>}
  </section>;
}
