"use client";
import {useCallback,useEffect,useState} from "react";

type Report={
 phase:"read_only_preflight";
 cronRegisteredInSource:true;
 cronScheduleUtc:"15 13 * * 1";
 cronSecretConfigured:boolean;
 cronExecutionObserved:false;
 cronRunCertified:false;
 draftPreparationConfigured:boolean;
 bufferDirectRead:"disabled"|"missing_credentials"|"not_allowlisted"|
   "unavailable"|"partial"|"available";
 metricoolDirectRead:"unavailable_from_backend";
 activePublisher:"chatgpt"|"backend";
 backendPublishingBlocked:boolean;
 paidSpendProhibited:boolean;
 publicationAuthorized:false;
 handoverAuthorized:false;
 scheduledInternalJobs:number;
 draftsInQueue:number;
 blockers:string[];
 observedAt:string;
 error?:string;
};
const bufferText:Record<Report["bufferDirectRead"],string>={
 disabled:"Lectura directa apagada",
 missing_credentials:"Falta la credencial independiente de Buffer o los ID de cuenta",
 not_allowlisted:"La cuenta de Buffer no coincide con la lista autorizada",
 unavailable:"Se intentó consultar Buffer, pero la respuesta no fue verificable",
 partial:"Lectura de Buffer parcial, con paginación incompleta",
 available:"Buffer respondió con paginación completa para la cuenta autorizada"
};
const blockers:Record<string,string>={
 NARA_QUEUE_DISABLED:"Panel editorial desactivado",
 EDITORIAL_DRAFT_STAGES_DISABLED:"Falta habilitar ideas o borradores",
 CRON_SECRET_NOT_VERIFIED:"No está confirmada una credencial CRON_SECRET de al menos 32 caracteres",
 OWNER_OR_TARGETS_NOT_CONFIGURED:"Falta vincular al propietario y las cuentas autorizadas",
 ORGANIC_ZERO_SPEND_POLICY_NOT_READY:"Política de gasto cero pendiente o inválida",
 DIRECT_BUFFER_READ_NOT_CERTIFIED:"La conexión independiente de Buffer no está certificada",
 DIRECT_METRICOOL_READ_UNAVAILABLE:"Metricool solo se consulta mediante conectores externos de ChatGPT",
 FIRST_CRON_EXECUTION_NOT_OBSERVED:"Aún no hay una ejecución real del cron semanal certificada",
 PHASE3_PUBLISHER_SAFETY_GUARD_NOT_MET:"Una bandera de publicación está activa: revisar antes de continuar"
};
export default function NaraPhase3Readiness(){
  const [data,setData]=useState<Report|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const refresh=useCallback(async()=>{
    setLoading(true);setError("");
    try{
      const response=await fetch("/api/admin/nara-phase3-readiness",{
        credentials:"same-origin",cache:"no-store"
      });
      if(!response.ok)throw Error(response.status===429
        ?"Límite de consultas alcanzado. Reintenta más adelante."
        :"No fue posible comprobar la configuración de Nara.");
      setData(await response.json() as Report);
    }catch(e){setError(e instanceof Error?e.message:"Error de diagnóstico");}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void refresh();},[refresh]);
  return <section className="card" aria-label="Nara fase 3: conexiones y ejecución" style={{marginTop:16}}>
    <h2>Nara · Fase 3: conexiones y ejecución</h2>
    <p className="muted">
      Diagnóstico de solo lectura para el propietario. Comprueba las banderas de
      preparación, la credencial del cron y, si hay conexión independiente,
      realiza una consulta de inventario a Buffer. No programa ni publica.
    </p>
    <button type="button" className="btn secondary" disabled={loading}
      onClick={()=>void refresh()}>{loading?"Comprobando…":"Verificar ahora"}</button>
    {error&&<p role="alert">{error}</p>}
    {data&&<>
      <p className="muted">
        Última consulta: {new Date(data.observedAt).toLocaleString("es-MX",{
          timeZone:"America/Mexico_City"
        })} (CDMX).
      </p>
      <ul style={{paddingLeft:20}}>
        <li>Cron semanal declarado: lunes 13:15 UTC (07:15 CDMX).
          {" "}Credencial configurada: <strong>{data.cronSecretConfigured?"sí":"no"}</strong>.
          {" "}Primera ejecución comprobada: <strong>no</strong>.
        </li>
        <li>Generación autónoma de ideas y borradores:
          {" "}<strong>{data.draftPreparationConfigured
            ?"Configuración preparada; ejecución pendiente de confirmar"
            :"Configuración incompleta"}</strong>.
        </li>
        <li>Buffer (lectura directa del servidor):
          {" "}<strong>{bufferText[data.bufferDirectRead]}</strong>.
        </li>
        <li>Metricool: <strong>sin consulta independiente certificada en el backend</strong>.
          Las observaciones guardadas por ChatGPT no sustituyen esa conexión.
        </li>
        <li>Ejecutor autorizado:
          {" "}<strong>{data.activePublisher==="chatgpt"?"ChatGPT":"backend"}</strong>.
          {" "}Publicador del backend bloqueado:
          {" "}<strong>{data.backendPublishingBlocked?"sí":"se requiere revisión"}</strong>.
          {" "}Gasto prohibido: <strong>{data.paidSpendProhibited?"sí":"se requiere revisión"}</strong>.
        </li>
        <li>Cola Nara: {data.draftsInQueue} borradores,
          {" "}{data.scheduledInternalJobs} trabajos de envío o programación.</li>
      </ul>
      {data.blockers.length>0&&<details style={{marginTop:12}}>
        <summary style={{cursor:"pointer",fontWeight:650}}>
          Ver verificaciones pendientes ({data.blockers.length})
        </summary>
        <ul style={{paddingLeft:20}}>
          {data.blockers.map(code=><li key={code}>{blockers[code]??code}</li>)}
        </ul>
      </details>}
      <p className="muted">
        <strong>Este diagnóstico nunca autoriza una publicación ni certifica
        una transferencia de publicador.</strong> La primera ejecución del cron
        solo puede acreditarse con evidencia real posterior a su horario.
      </p>
    </>}
  </section>;
}
