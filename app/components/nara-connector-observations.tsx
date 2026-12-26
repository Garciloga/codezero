"use client";
import LocalizedClient from "./localization/client";
import {useCallback,useEffect,useState} from "react";
import { Button } from "../ui";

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
type AttestedRun={
  source_run_id:string;
  first_observed_at:string;
  last_observed_at:string;
  last_recorded_at:string;
  buffer_rows:number;
  metricool_rows:number;
  total_rows:number;
};
type ObservationsResponse={
  observations:Observation[];
  runs:AttestedRun[];
  runAuditAvailable:boolean;
  source:"chatgpt_connector_attested";
  providerVerified:false;
  automatedRefreshVerified:false;
  directProviderCoverageVerified:false;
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
  return <LocalizedClient><section className="card" aria-label="Observaciones de conectores" style={{marginBottom:16}}>
    <h2>Observaciones de Buffer y Metricool</h2>
    <p className="muted">Estados informados por los conectores de ChatGPT.
      Se conservan como observaciones, no como comprobantes de envío.
      No autorizan una transferencia de publicador.</p>
    <Button variant="secondary" disabled={loading} onClick={()=>void refresh()}>{loading?"Consultando…":"Actualizar observaciones"}</Button>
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
      <div style={{marginTop:14,padding:12,borderRadius:12,
        border:"1px solid var(--border,rgba(100,100,100,.18))"}}>
        <h3>Historial de sincronización de evidencias</h3>
        <p className="muted">Cada lote es una declaración de lectura registrada
          en Garciloga, no un certificado de ejecución de una automatización
          ni una prueba de inventario completo de Buffer o Metricool.</p>
        {!data.runAuditAvailable
          ?<p role="status">No fue posible verificar el historial de lotes.</p>
          :data.runs.length===0
            ?<p className="muted">Todavía no hay lotes registrados.</p>
            :<ul style={{paddingLeft:20}}>
              {data.runs.slice(0,5).map(run=><li key={run.source_run_id}>
                <strong>{run.total_rows} observaciones</strong>
                {" "}(Buffer: {run.buffer_rows}, Metricool: {run.metricool_rows}).
                {" "}Última observación: {local(run.last_observed_at)} (CDMX).
                {" "}Registrado en Garciloga: {local(run.last_recorded_at)}.
                {" "}Origen declarado: <code>{run.source_run_id}</code>.
              </li>)}
            </ul>}
        <p className="muted">Refresco automático:
          {" "}<strong>{data.automatedRefreshVerified?"verificado":"no verificado"}</strong>.
          {" "}Cobertura directa de proveedores:
          {" "}<strong>no verificada</strong>.
          Los registros históricos pueden quedar obsoletos después de un cambio de ID
          o de programación; la fecha de lectura importa más que el estado anterior.
        </p>
      </div>
      <p className="muted">Los estados `SENT` y `PUBLISHED` informados aquí
        no sustituyen la confirmación independiente del proveedor.</p>
    </>}
  </section></LocalizedClient>;
}
