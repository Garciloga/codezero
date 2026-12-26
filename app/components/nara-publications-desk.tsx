"use client";
import LocalizedClient from "./localization/client";
import {useLanguage} from "./localization/provider";
import { useCallback, useEffect, useState } from "react";
import NaraPublicationEditor from "./nara-publication-editor";
import NaraBufferMonitor from "./nara-buffer-monitor";
import NaraEditorialIdeas from "./nara-editorial-ideas";
import NaraHandoverDiagnostics from "./nara-handover-diagnostics";
import NaraPhase3Readiness from "./nara-phase3-readiness";
import NaraConnectorObservations from "./nara-connector-observations";
import NaraAutonomySettings, { type AutonomyPolicyView } from "./nara-autonomy-settings";
import type { Target } from "../../lib/nara/publication-authoring";
import { Button } from "../ui";

type Job = {
  id: string; workspace_id: string; channel: string; account_id: string; account_identity: string; provider: string;
  revision: number; status: string; due_at: string; approved_at: string | null;
  attempts: number; created_at: string; preview_text: string | null;
  content_hash: string; locale: string | null; media_count: number;
};
type Receipt = {
  job_id: string; channel: string; account_identity: string; provider: string;
  provider_post_id: string; network_url: string | null;
  provider_confirmed_at: string; retrieved_at: string;
};
type ExecutionView = {active_executor:"chatgpt"|"backend"; backend_ready:boolean};
type HandoverView = {
  active_executor:"chatgpt"|"backend";
  backend_ready:boolean;
  handover_attested:boolean;
  evidence_valid_until:string|null;
  external_weekly_posts:number|null;
  evidence_week:string|null;
};
type QueueResponse = { jobs?: Job[]; receipts?: Receipt[]; targets?: Target[]; error?: string; publishingEnabled?: boolean; autonomy?: AutonomyPolicyView; autonomousSchedulingAvailable?: boolean; execution?: ExecutionView; handover?: HandoverView };
function verifiedNetworkLink(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return null;
    const hosts = ["linkedin.com", "facebook.com", "instagram.com", "tiktok.com"];
    if (!hosts.some(host => url.hostname === host || url.hostname.endsWith("."+host))) return null;
    return url.toString();
  } catch { return null; }
}
const labels: Record<string,string> = {
  draft:"Borrador",pending_approval:"Pendiente de aprobación",approved:"Aprobada",
  scheduled:"En cola interna (sin enviar)",dispatching:"En proceso",
  external_scheduled:"Programada en Buffer (pendiente de envío)",reconcile:"Conciliación",
  published:"Publicada",retry_wait:"Reintento pendiente",failed:"Fallida",cancelled:"Cancelada"
};
function availableActions(job: Job, autonomous: boolean): Array<{action:string;label:string}> {
  const actions: Array<{action:string;label:string}> = [];
  if (!autonomous && job.status === "draft") actions.push({action:"submit",label:"Enviar a revisión"});
  if (!autonomous && job.status === "pending_approval") actions.push(
    {action:"approve",label:"Aprobar esta versión"},
    {action:"reject",label:"Rechazar"}
  );
  if (!autonomous && job.status === "approved") actions.push({action:"schedule",label:"Colocar en cola interna"});
  if (job.attempts === 0 && ["draft","pending_approval","approved","scheduled"].includes(job.status))
    actions.push({action:"cancel",label:"Cancelar en Nara"});
  return actions;
}
export default function NaraPublicationsDesk() {
  const {t: translated} = useLanguage();
  const [jobs,setJobs]=useState<Job[]>([]);
  const [receipts,setReceipts]=useState<Receipt[]>([]);
  const [targets,setTargets]=useState<Target[]>([]);
  const [autonomy,setAutonomy]=useState<AutonomyPolicyView>({enabled:false,max_posts_per_day:2,allowed_channels:["linkedin","facebook","instagram","tiktok"],policy_revision:null,paid_spend_allowed:false});
  const [autonomyAvailable,setAutonomyAvailable]=useState(false);
  const [execution,setExecution]=useState<ExecutionView>({active_executor:"chatgpt",backend_ready:false});
  const [handover,setHandover]=useState<HandoverView>({
    active_executor:"chatgpt",backend_ready:false,handover_attested:false,
    evidence_valid_until:null,external_weekly_posts:null,evidence_week:null
  });
  const [editing,setEditing]=useState<Job|null>(null);
  const [loading,setLoading]=useState(true);
  const [working,setWorking]=useState<string|null>(null);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const load=useCallback(async()=>{
    try{
      const response=await fetch("/api/admin/nara-publications",{cache:"no-store",credentials:"same-origin"});
      if(!response.ok)throw Error(response.status===404?"Cola desactivada": "No fue posible consultar la cola");
      const body:QueueResponse=await response.json();
      setJobs(body.jobs??[]);
      setReceipts(body.receipts??[]);
      setTargets(body.targets??[]);
      if(body.autonomy) setAutonomy(body.autonomy);
      setAutonomyAvailable(body.autonomousSchedulingAvailable===true);
      if(body.execution) setExecution(body.execution);
      if(body.handover) setHandover(body.handover);
      setError("");
    }catch(err){setError(err instanceof Error?err.message:"Error de consulta");}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void load();},[load]);
  const act=async(job:Job,action:string)=>{
    if(working)return;
    if(action==="approve" && (!job.preview_text || !job.content_hash || job.media_count > 0)){
      setError("No es posible aprobar: falta vista previa, huella del contenido o hay archivos multimedia aún sin vista previa completa.");return;
    }
    if(action==="approve" && !window.confirm(
      translated("Autorizar exclusivamente esta versión ("+job.revision+") en "+job.channel+
      " / "+job.account_id+" (cuenta social "+job.account_identity+") mediante "+job.provider+" para "+job.due_at+
      "? Esta aprobación NO realiza un envío inmediato.")
    ))return;
    if(action==="cancel" && !window.confirm(
      translated("¿Cancelar esta publicación solo en la cola interna de Nara? "+
      "Esta acción NO cancela publicaciones previamente programadas en Buffer o Metricool.")
    ))return;
    setWorking(job.id);setError("");setNotice("");
    try {
      const response=await fetch("/api/admin/nara-publications",{
        method:"POST", credentials:"same-origin",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({jobId:job.id,action,expectedRevision:job.revision,expectedStatus:job.status,
          expectedContentHash:job.content_hash,expectedDueAt:job.due_at,
          expectedProvider:job.provider,expectedChannel:job.channel,expectedAccountId:job.account_id})
      });
      if(!response.ok)throw Error(response.status===409?"La publicación cambió o la acción fue rechazada. Actualiza la lista.":"No se pudo guardar la acción");
      setNotice(action==="cancel"
        ? "Publicación cancelada solo en la cola interna de Nara. Buffer y Metricool no se modificaron."
        : "Acción guardada. La programación no implica publicación confirmada.");
      await load();
    }catch(err){setError(err instanceof Error?err.message:"Error al actualizar");}
    finally{setWorking(null);}
  };
  return <LocalizedClient><section aria-label="Cola de Nara Copilot">
    <div className="card" style={{marginBottom:16}}>
      <h2>Cola editorial · Nara Copilot</h2>
      <p className="muted">Nara puede organizar y programar contenido mediante una política permanente. El envío externo sigue inactivo hasta habilitar y verificar los conectores.</p>
      <p className="muted">Ejecutor autorizado de marketing: <strong>
        {execution.active_executor==="chatgpt"?"Autopiloto de ChatGPT":"Backend de Garciloga"}
      </strong>. El segundo publicador permanece bloqueado hasta una transferencia verificada.
      {execution.active_executor==="backend"&&!execution.backend_ready?" El backend aún no está habilitado para enviar.":""}</p>
      <p className="muted">Transferencia de publicador:
        <strong> {handover.handover_attested?"Constancia vigente":"Sin constancia vigente"}</strong>.
        {handover.evidence_valid_until
          ? " Válida hasta "+new Date(handover.evidence_valid_until).toLocaleString("es-MX",{timeZone:"America/Mexico_City"})+" (CDMX)."
          : " Nara no activará el nuevo backend de publicación sin conciliar las redes y detener el ejecutor anterior."}
      </p>
      {handover.evidence_week&&<p className="muted">
        Semana revisada: {handover.evidence_week} · Publicaciones externas declaradas en la constancia:
        {" "}{handover.external_weekly_posts??"sin dato"}.
        Los datos son una constancia operativa; no certifican automáticamente el estado de Buffer o Metricool.
      </p>}
      <Button variant="secondary" disabled={loading||!!working} onClick={()=>void load()}>Actualizar</Button>
    </div>
    {loading&&<p role="status">Cargando publicaciones…</p>}
    {error&&<div className="card" role="alert">{error}</div>}
    {notice&&<div className="card" role="status">{notice}</div>}
    {!loading&&!error&&jobs.length===0&&<div className="card">No hay publicaciones en la cola interna. Las publicaciones ya programadas en Buffer y Metricool permanecen allí y no se importan automáticamente.</div>}
    {!loading&&!error&&<NaraAutonomySettings policy={autonomy} targets={targets}
      available={autonomyAvailable} onSaved={load}/>}
    {!loading&&!error&&<NaraPublicationEditor key={editing ? editing.id+":"+editing.revision : "create"}
      targets={targets} initial={editing} onSaved={load} onCancel={()=>setEditing(null)}/>}
    <div className="grid" style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,320px),1fr))",gap:16}}>
      {jobs.map(job=><article key={job.id} className="card" style={{minWidth:0,overflowWrap:"anywhere"}}>
        <div className="pill">{labels[job.status]??job.status}</div>
        <h3>{job.channel.toUpperCase()} · {job.locale??"Sin idioma"}</h3>
        <p className="muted">Cuenta: {job.account_id} · Identidad social: {job.account_identity} · Proveedor: {job.provider}</p>
        <p className="muted">Fecha prevista (no enviada): {new Date(job.due_at).toLocaleString("es-MX",{timeZone:"America/Mexico_City"})} (México)</p>
        <p className="muted">Revisión {job.revision} · Intentos {job.attempts} · Medios {job.media_count}</p>
        <div style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",padding:12,borderRadius:12,background:"var(--surface-secondary,rgba(100,100,100,.08))"}}>
          {job.preview_text || "Sin vista previa: no se debe aprobar"}
        </div>
        <p className="muted" style={{fontSize:12}}>SHA-256: {job.content_hash}</p>
        <div style={{display:"flex",flexWrap:"wrap",gap:8,marginTop:12}}>
          {["draft","pending_approval","approved","scheduled"].includes(job.status) &&
            <Button variant="secondary" disabled={!!working} onClick={()=>setEditing(job)}>Editar borrador</Button>}
          {availableActions(job,autonomy.enabled&&autonomyAvailable).map(({action,label})=>
            <button type="button" key={action} className={action==="reject"||action==="cancel"?"btn secondary":"btn"}
              disabled={!!working || (action==="approve"&&(!job.preview_text || job.media_count > 0))}
              onClick={()=>void act(job,action)}>{working===job.id?"Guardando…":label}</button>)}
        </div>
      </article>)}
    </div>
    {!loading&&!error&&<NaraPhase3Readiness/>}
    {!loading&&!error&&<NaraHandoverDiagnostics/>}
    {!loading&&!error&&<NaraConnectorObservations/>}
    {!loading&&!error&&<NaraEditorialIdeas/>}
    {!loading&&!error&&<NaraBufferMonitor/>}
    {!loading && !error && <section className="card" aria-label="Comprobantes de publicación" style={{marginTop:16}}>
      <h2>Comprobantes confirmados</h2>
      <p className="muted">Solo publicaciones con confirmación real del proveedor y comprobante inmutable. Las programadas no aparecen aquí.</p>
      {receipts.length===0 ? <p className="muted">Todavía no existen comprobantes confirmados en la cola interna de Nara.</p> :
        <ul>{receipts.map(receipt=>{
          const link=verifiedNetworkLink(receipt.network_url);
          return <li key={receipt.job_id} style={{marginBottom:12,overflowWrap:"anywhere"}}>
            <strong>{receipt.channel.toUpperCase()} · {receipt.provider}</strong>
            <div className="muted">Cuenta: {receipt.account_identity} · ID externo: {receipt.provider_post_id}</div>
            <div className="muted">Confirmada: {new Date(receipt.provider_confirmed_at).toLocaleString("es-MX",{timeZone:"America/Mexico_City"})}</div>
            {link && <a href={link} target="_blank" rel="noopener noreferrer">Abrir publicación confirmada</a>}
          </li>;
        })}</ul>}
    </section>}
  </section></LocalizedClient>;
}
