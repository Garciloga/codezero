"use client";
import LocalizedClient from "./localization/client";
import {useCallback,useEffect,useState} from "react";
import { Button } from "../ui";

type Readiness={
  activePublisher:"chatgpt"|"backend";
  backendReady:boolean;
  evidenceCurrentlyValid:boolean;
  providerReadStatus:"available"|"incomplete"|"disabled"|"unavailable";
  buffer:null|{
    observedAt:string;totalPosts:number;scheduledPosts:number;
    sentPosts:number;errorPosts:number;truncated:boolean
  };
  bufferWeekAudits:null|Array<{
    weekStart:string;scheduled:number;sending:number;sent:number;
    queuedOrSent:number;undatedActivePosts:number;errorPosts:number;
    fullChannelInventory:boolean;
    maxRemainingWeeklySlotsUpperBound:number|null;
    crossProviderCoverageComplete:false;publishingAuthorized:false;
  }>;
  bufferQueueCrosscheck:null|{
    accountIdentity:string;
    channelId:string;
    checkedJobs:number;
    checkedBufferPosts:number;
    warnings:Array<{
      jobId:string;bufferPostId:string;bufferStatus:string;
      reason:"same_content"|"nearby_schedule"|"both";
    }>;
    warningsTruncated:boolean;
    invalidJobs:number;
    undatedBufferPosts:number;
    internalLimitReached:boolean;
    inventoryCompleteAndFresh:boolean;
    zeroCollisionVerified:false;
    crossProviderCoverageComplete:false;
    authorizesPublishing:false;
    source:"buffer_server_readonly";
  };
  metricoolDirectRead:"unavailable_from_backend";
  chatgptAutomationDisabled:"not_verified_from_backend";
  canAutomaticallyRenewHandover:false;
  publishingAllowedByThisDiagnostic:false;
  missingChecks:string[];
  checklist:{
    checks:Array<{
      code:string;status:"locally_verified"|"blocked"|"externally_unverified";
      detail:string;
    }>;
    locallyVerified:number;blocked:number;externallyUnverified:number;
    completeProviderCoverage:false;productionCertified:false;
    canSwitchPublisher:false;canDispatch:false;
  };
};
export default function NaraHandoverDiagnostics(){
  const [data,setData]=useState<Readiness|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const refresh=useCallback(async()=>{
    setLoading(true);setError("");
    try{
      const res=await fetch("/api/admin/nara-handover-readiness",{
        credentials:"same-origin",cache:"no-store"
      });
      if(!res.ok)throw Error(res.status===429
        ?"Demasiadas consultas. Intenta nuevamente después."
        :"No se pudo verificar el estado del traspaso.");
      setData(await res.json() as Readiness);
    }catch(err){setError(err instanceof Error?err.message:"Diagnóstico no disponible");}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void refresh();},[refresh]);
  return <LocalizedClient><section className="card" aria-label="Diagnóstico del traspaso de Nara" style={{marginBottom:16}}>
    <h2>Diagnóstico de transferencia · Nara</h2>
    <p className="muted">
      Estado de preparación para un futuro ejecutor dentro de Garciloga.
      Esta revisión es de solo lectura y nunca activa publicaciones ni gastos.
    </p>
    <Button variant="secondary" onClick={()=>void refresh()} disabled={loading}>
      {loading?"Verificando…":"Revisar preparación"}
    </Button>
    {error&&<p role="alert">{error}</p>}
    {!loading&&!error&&data&&<>
      <p className="muted">Publicador actual: <strong>
        {data.activePublisher==="chatgpt"?"Autopiloto de ChatGPT":"Backend de Garciloga"}
      </strong>. Constancia de transferencia:
        <strong> {data.evidenceCurrentlyValid?"vigente":"no vigente"}</strong>.
      </p>
      <p className="muted">Lectura de Buffer:
        <strong> {data.providerReadStatus==="available"?"completa en el alcance consultado":
          data.providerReadStatus==="incomplete"?"parcial":
          data.providerReadStatus==="disabled"?"deshabilitada":"no disponible"}</strong>.
      </p>
      {data.buffer&&<p className="muted">
        Buffer: {data.buffer.scheduledPosts} programadas,
        {" "}{data.buffer.sentPosts} enviadas,
        {" "}{data.buffer.errorPosts} con error.
        {" "}Lectura: {new Date(data.buffer.observedAt).toLocaleString("es-MX",{
          timeZone:"America/Mexico_City"})}.
        Estas cifras no representan toda la agenda de Metricool.
      </p>}
      {data.bufferWeekAudits&&<div className="card"
        aria-label="Agenda semanal de Buffer" style={{marginTop:12,marginBottom:12}}>
        <h3>Agenda semanal · solo LinkedIn en Buffer</h3>
        {data.bufferWeekAudits.map((w,i)=><div key={w.weekStart}
          style={{padding:"8px 0"}}>
          <strong>{i===0?"Esta semana":"Próxima semana"} · {w.weekStart}</strong>
          <p className="muted">
            {w.scheduled} programadas · {w.sending} enviándose · {w.sent} publicadas.
            {" "}Registros contados para esta cuenta: {w.queuedOrSent}.
          </p>
          <p className="muted">
            {w.fullChannelInventory
              ?`Máximo de espacios restantes estimados en Buffer: ${w.maxRemainingWeeklySlotsUpperBound}.`
              :"El inventario semanal no es suficientemente completo para estimar espacios."}
            {" "}Ni siquiera una lectura completa de Buffer incluye lo que ya esté en Metricool
            o en otras redes. No autoriza nuevas publicaciones.
          </p>
          {(w.undatedActivePosts>0||w.errorPosts>0)&&<p role="status" className="muted">
            Hay {w.undatedActivePosts} publicaciones sin fecha y
            {" "}{w.errorPosts} errores en esta semana que requieren conciliación.
          </p>}
        </div>)}
      </div>}
      {data.bufferQueueCrosscheck&&<div className="card"
        aria-label="Comparación entre Buffer y Nara" style={{marginTop:12,marginBottom:12}}>
        <h3>Coincidencias entre Nara y Buffer</h3>
        <p className="muted">
          {data.bufferQueueCrosscheck.checkedJobs} trabajos internos y
          {" "}{data.bufferQueueCrosscheck.checkedBufferPosts} publicaciones de Buffer
          examinados para la cuenta {data.bufferQueueCrosscheck.accountIdentity}.
        </p>
        {data.bufferQueueCrosscheck.warnings.length>0
          ?<div role="alert">
            <strong>{data.bufferQueueCrosscheck.warnings.length} posibles coincidencias</strong>
            <ul style={{paddingLeft:20}}>
              {data.bufferQueueCrosscheck.warnings.map((item,index)=><li
                key={item.jobId+":"+item.bufferPostId+":"+index}>
                Nara {item.jobId.slice(0,8)} · Buffer {item.bufferPostId.slice(0,16)}
                {" "}({item.bufferStatus}) ·
                {" "}{item.reason==="both"?"mismo texto y horario cercano":
                  item.reason==="same_content"?"texto repetido":"horario dentro de 30 minutos"}
              </li>)}
            </ul>
          </div>
          :<p className="muted">No se encontraron coincidencias en el alcance consultado.
            Esto no significa que la agenda completa esté libre ni autoriza publicar.</p>}
        {(data.bufferQueueCrosscheck.internalLimitReached||
          data.bufferQueueCrosscheck.warningsTruncated||
          data.bufferQueueCrosscheck.invalidJobs>0||
          data.bufferQueueCrosscheck.undatedBufferPosts>0||
          !data.bufferQueueCrosscheck.inventoryCompleteAndFresh)&&<p role="status" className="muted">
          Revisión incompleta: pueden faltar trabajos internos, fechas o publicaciones
          de Buffer. Se requiere conciliación adicional antes del traspaso.
        </p>}
        <p className="muted">Metricool y la tarea autónoma de ChatGPT no están
          comprobados por esta consulta. Ningún resultado de esta pantalla
          concede permiso de publicación.</p>
      </div>}
      {data.checklist&&<div className="card" aria-label="Requisitos antes de activar Nara"
        style={{marginTop:12,marginBottom:12}}>
        <h3>Revisión previa a la activación</h3>
        <p className="muted">
          Comprobaciones locales: <strong>{data.checklist.locallyVerified}</strong>
          {" "}· Bloqueos: <strong>{data.checklist.blocked}</strong>
          {" "}· Verificación externa pendiente: <strong>{data.checklist.externallyUnverified}</strong>.
        </p>
        <p role="status">
          <strong>Transferencia y publicación del backend: no autorizadas.</strong>
          {" "}La compilación READY tampoco acredita sesiones autenticadas,
          pausa de ChatGPT ni cobertura de todos los proveedores.
        </p>
        <details>
          <summary style={{cursor:"pointer",fontWeight:650}}>
            Ver los requisitos y su evidencia
          </summary>
          <ul style={{paddingLeft:20}}>
            {data.checklist.checks.map(check=><li key={check.code}
              style={{marginBottom:10}}>
              <strong>
                {check.status==="locally_verified"?"Verificado en esta consulta":
                 check.status==="blocked"?"Bloqueado":"Por verificar externamente"}
              </strong>: {check.detail}
            </li>)}
          </ul>
        </details>
      </div>}
      <p className="muted"><strong>La renovación autónoma del traspaso no está disponible todavía.</strong>
        {" "}No existe verificación directa de Metricool ni del estado de la tarea de ChatGPT desde el backend.
      </p>
      <ul style={{paddingLeft:20}}>
        {data.missingChecks.map((msg,i)=><li key={i} style={{marginBottom:6}}>{msg}</li>)}
      </ul>
    </>}
  </section></LocalizedClient>;
}
