"use client";

import { useCallback, useEffect, useState } from "react";

// Presentational component only. An authenticated backend must inject
// authorization-enforced loadOverview and retryRun adapters. No public route,
// cookie parsing, credential retrieval, tenant switching or privileged worker
// execution is implemented here.
type Status = "all" | "queued" | "running" | "succeeded" | "dead";
type HistoryEntry = { type: string; at: number; attempt?: number | null; errorCode?: string | null };
type Run = {
  id: string; workflowId: string; status: string; attempts: number; maxAttempts: number;
  nextAt: number; leaseUntil?: number | null; lastError?: string | null;
  history: HistoryEntry[];
};
type Connector = { id:string; label:string; kind:"simulated" | "external"; version:string };
export type IntegrationOverview = {
  tenantId:string;
  counts:Record<Exclude<Status,"all">,number>;
  total:number;
  runs:Run[];
  catalog:Connector[];
  hasMore:boolean;
  partialWindow:boolean;
};
type Props = {
  loadOverview: (filter: { status:Status; page:number; pageSize:number }) => Promise<IntegrationOverview>;
  retryRun?: (runId:string) => Promise<{retried:boolean}>;
};

const badge: Record<string,string> = {
  queued:"Pendiente",running:"Ejecutando",succeeded:"Completado",dead:"Fallido",
};
const readableTime = (ms:number | null | undefined) =>
  typeof ms === "number" && Number.isFinite(ms)
    ? new Intl.DateTimeFormat("es-MX", {dateStyle:"short",timeStyle:"short",timeZone:"UTC"}).format(new Date(ms))+" UTC"
    : "—";

export function IntegrationOperatorPanel({loadOverview,retryRun}:Props) {
  const [status,setStatus] = useState<Status>("all");
  const [page,setPage] = useState(1);
  const [data,setData] = useState<IntegrationOverview|null>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState<string|null>(null);
  const [busyRun,setBusyRun] = useState<string|null>(null);
  const [revision,setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value+1), []);
  useEffect(()=>{
    let active=true;
    setLoading(true);
    setError(null);
    // All tenant authorization is enforced by the server-side adapter.
    loadOverview({status,page,pageSize:25})
      .then(result=>{if(active)setData(result);})
      .catch(()=>{if(active){setData(null);setError("No fue posible consultar las automatizaciones.");}})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false};
  },[loadOverview,status,page,revision]);
  const retry = async (runId:string) => {
    if(!retryRun || busyRun!==null)return;
    setBusyRun(runId);
    setError(null);
    try {
      const result = await retryRun(runId);
      if(!result.retried)setError("El trabajo ya no está disponible para reintento.");
      refresh();
    } catch {
      setError("No se pudo reintentar el trabajo.");
    } finally { setBusyRun(null); }
  };
  return (
    <section aria-label="Administración de integraciones" style={{padding:24,maxWidth:1150,margin:"0 auto"}}>
      <header style={{display:"flex",justifyContent:"space-between",gap:16,alignItems:"center",flexWrap:"wrap"}}>
        <div>
          <h1 style={{fontSize:24,margin:"0 0 4px"}}>Integraciones y automatizaciones</h1>
          <p style={{margin:0,opacity:.7}}>Seguimiento de ejecuciones, conectores y recuperación de fallos.</p>
        </div>
        <button type="button" onClick={refresh} disabled={loading} aria-label="Actualizar ejecuciones">
          Actualizar
        </button>
      </header>
      {error && <p role="alert" style={{marginTop:16}}>{error}</p>}
      <div role="group" aria-label="Estado de ejecuciones" style={{display:"flex",gap:8,margin:"24px 0",flexWrap:"wrap"}}>
        {(["all","queued","running","succeeded","dead"] as const).map(value=>
          <button key={value} type="button" aria-pressed={status===value}
            onClick={()=>{setStatus(value);setPage(1);}}
            style={{padding:"8px 12px",borderRadius:8,border:"1px solid currentColor",opacity:status===value?1:.65}}>
            {value==="all"?"Todas":badge[value]}
            {data && value!=="all" ? " ("+data.counts[value]+")" : ""}
          </button>
        )}
      </div>
      <div aria-live="polite" aria-atomic="true">
        {loading && <p>Cargando ejecuciones…</p>}
        {!loading && data && <>
          <p>{data.total} ejecuciones en la ventana consultada</p>
          <div style={{overflowX:"auto"}}>
            <table style={{width:"100%",borderCollapse:"collapse",textAlign:"left"}}>
              <thead><tr>
                {["Workflow","Ejecución","Estado","Intentos","Siguiente evento","Acciones"].map(h=>
                  <th key={h} scope="col" style={{padding:10,borderBottom:"1px solid #888"}}>{h}</th>)}
              </tr></thead>
              <tbody>
              {data.runs.map(run=><tr key={run.id}>
                <td style={{padding:10}}>{run.workflowId}</td>
                <td style={{padding:10}}><code>{run.id}</code></td>
                <td style={{padding:10}}>{badge[run.status]??"Desconocido"}</td>
                <td style={{padding:10}}>{run.attempts}/{run.maxAttempts}</td>
                <td style={{padding:10}}>{readableTime(run.nextAt)}</td>
                <td style={{padding:10}}>
                  {run.status==="dead" && retryRun &&
                    <button type="button" disabled={busyRun!==null} onClick={()=>void retry(run.id)}
                      aria-label={"Reintentar "+run.id}>
                      {busyRun===run.id?"Reintentando…":"Reintentar"}
                    </button>}
                </td>
              </tr>)}
              </tbody>
            </table>
            {data.runs.length===0 && <p>No hay ejecuciones para este filtro.</p>}
          </div>
          {data.partialWindow && <p>Mostrando únicamente los últimos 200 registros disponibles.</p>}
          <div style={{display:"flex",gap:12,marginTop:16}}>
            <button type="button" disabled={page===1} onClick={()=>setPage(n=>Math.max(1,n-1))}>Anterior</button>
            <span>Página {page}</span>
            <button type="button" disabled={!data.hasMore || page===20} onClick={()=>setPage(n=>n+1)}>Siguiente</button>
          </div>
          <h2 style={{fontSize:18,marginTop:30}}>Catálogo de conectores</h2>
          <ul>{data.catalog.map(connector=><li key={connector.id}>
            {connector.label} (v{connector.version}) · {connector.kind==="simulated"?"Simulado":"Externo"}
          </li>)}</ul>
          <p style={{fontSize:12,opacity:.7}}>
            Este panel no ejecuta workers ni muestra cargas de eventos, credenciales o secretos.
          </p>
        </>}
      </div>
    </section>
  );
}
