"use client";
import LocalizedClient from "./localization/client";
import {useCallback,useEffect,useState} from "react";
import { Button } from "../ui";

type Phase5ShadowReport={
 phase:"supervised_shadow_read_only";
 draftsCompared:number; externalPostsObserved:number;
 possibleCollisions:number; draftsUnverified:number;
 cronEndpointReceiptFresh:boolean; shadowReviewReady:boolean;
 readyForPublisherHandover:false; canPublish:false; canSchedule:false;
 canSpendOnAds:false;
 checks:{code:string;state:"locally_verified"|"blocked"|"externally_unverified";detail:string}[];
};
type ConnectorEvidenceFreshness={
 observedAt:string;
 providerRows:{buffer:number;metricool:number};
 distinctRows:number;freshRows:number;staleRows:number;
 invalidRows:number;missingTextRows:number;
 observationLimitReached:boolean;
 oldestObservedAt:string|null;newestObservedAt:string|null;
 sampleFreshNow:boolean;
 automatedRefreshVerified:false;
 directProviderCoverageVerified:false;
 publisherHandoverAuthorized:false;
 readOnly:true;
};
type Report={
 connectorEvidenceFreshness:ConnectorEvidenceFreshness;
 phase5Shadow:Phase5ShadowReport;
 phase:"read_only_preflight";
 cronRegisteredInSource:true;
 cronScheduleUtc:"15 13 * * 1";
 cronNextExpectedAtUtc:string;
 cronRegisteredOnVercelVerified:false;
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
 latestAuthenticatedCronSuccess:null|{
   week_start:string;
   completed_at:string;
   idea_count:number;
   draft_count:number;
   source:"authenticated_editorial_route";
 };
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
  return <LocalizedClient><section className="card" aria-label="Nara fase 3: conexiones y ejecución" style={{marginTop:16}}>
    <h2>Nara · Fase 3: conexiones y ejecución</h2>
    <p className="muted">
      Diagnóstico de solo lectura para el propietario. Comprueba las banderas de
      preparación, la credencial del cron y, si hay conexión independiente,
      realiza una consulta de inventario a Buffer. No programa ni publica.
    </p>
    <Button variant="secondary" disabled={loading} onClick={()=>void refresh()}>{loading?"Comprobando…":"Verificar ahora"}</Button>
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
        <li>Próxima ejecución prevista por el horario declarado:
          {" "}<strong>{new Date(data.cronNextExpectedAtUtc).toLocaleString(
            "es-MX",{timeZone:"America/Mexico_City",dateStyle:"full",timeStyle:"short"}
          )} (CDMX)</strong>.
          {" "}Registro activo del cron en Vercel:
          {" "}<strong>{data.cronRegisteredOnVercelVerified
            ?"verificado":"aún sin verificar"}</strong>.
          Este cálculo no demuestra que Vercel vaya a invocarlo ni que haya ocurrido.
        </li>
        <li>Última ejecución correcta del endpoint autenticado:
          {" "}<strong>{data.latestAuthenticatedCronSuccess
            ?new Date(data.latestAuthenticatedCronSuccess.completed_at).toLocaleString(
                "es-MX",{timeZone:"America/Mexico_City"})
            :"Sin comprobante registrado"}</strong>.
          {data.latestAuthenticatedCronSuccess&&
            <> Semana {data.latestAuthenticatedCronSuccess.week_start}:
              {" "}{data.latestAuthenticatedCronSuccess.idea_count} ideas y
              {" "}{data.latestAuthenticatedCronSuccess.draft_count} borradores.
            </>}
          {" "}Esta constancia no demuestra por sí sola que Vercel haya
          iniciado la tarea automáticamente.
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
      <div style={{marginTop:12,padding:12,borderRadius:12,
        background:"var(--surface-secondary,rgba(100,100,100,.08))"}}>
        <h3>Fase 4 · Preparación del traspaso supervisado</h3>
        <p className="muted">
          Sin una lectura independiente de Buffer, cobertura verificable de
          Metricool y constancia de ejecución del cron no procede entregar
          el publicador a Nara.
        </p>
        <p className="muted">
          Secuencia segura cuando se complete la evidencia: conciliar toda
          la agenda de redes; verificar que ChatGPT haya dejado de publicar;
          emitir una constancia temporal de transferencia; permitir solo
          LinkedIn primero y verificar su comprobante remoto. Si falla
          cualquier paso, mantener el backend apagado, sin reintentos ciegos.
        </p>
        <strong role="status">Traspaso no ejecutado. No hay publicaciones nuevas.</strong>
      </div>
      <div style={{marginTop:12,padding:12,borderRadius:12,
        border:"1px solid var(--border,rgba(100,100,100,.18))"}}>
        <h3>Fase 5 · Simulación sin publicar</h3>
        <p className="muted">
          Compara borradores con observaciones de Buffer y Metricool, sin
          programar, publicar ni gastar. Es una revisión parcial: la información
          de conectores no equivale a inventario remoto certificado.
        </p>
        <p>
          <strong>{data.phase5Shadow.shadowReviewReady
            ?"La revisión local del subconjunto observado está lista"
            :"La revisión paralela tiene verificaciones pendientes"}</strong>.
          {" "}{data.phase5Shadow.draftsCompared} trabajos comparados,
          {" "}{data.phase5Shadow.externalPostsObserved} publicaciones externas
          observadas, {" "}{data.phase5Shadow.possibleCollisions} posibles
          duplicados y {" "}{data.phase5Shadow.draftsUnverified} sin verificar.
        </p>
        <details>
          <summary style={{cursor:"pointer",fontWeight:650}}>
            Ver controles de la Fase 5 ({data.phase5Shadow.checks.length})
          </summary>
          <ul style={{paddingLeft:20}}>
            {data.phase5Shadow.checks.map(check=><li key={check.code}>
              <strong>{check.state==="locally_verified"?"Comprobado localmente":
                check.state==="blocked"?"Bloqueado":"Pendiente externo"}</strong>
              : {" "}{check.detail}
            </li>)}
          </ul>
        </details>
        <p className="muted">
          El publicador sigue siendo ChatGPT. No existe permiso de programación,
          publicación ni traspaso automático. La primera verificación real del
          cron y la cobertura de Metricool siguen pendientes.
        </p>
      </div>
      <div style={{marginTop:12,padding:12,borderRadius:12,
        border:"1px solid var(--border,rgba(100,100,100,.18))"}}>
        <h3>Evidencia de conectores · lectura actual</h3>
        <p>
          <strong>{data.connectorEvidenceFreshness.sampleFreshNow
            ?"La muestra registrada está fresca por ahora"
            :"La muestra no tiene frescura o cobertura suficiente"}</strong>.
          {" "}{data.connectorEvidenceFreshness.freshRows} registros recientes de
          {" "}{data.connectorEvidenceFreshness.distinctRows}
          {" "}(Buffer: {data.connectorEvidenceFreshness.providerRows.buffer};
          {" "}Metricool: {data.connectorEvidenceFreshness.providerRows.metricool}).
        </p>
        <p className="muted">
          Observaciones vencidas: {data.connectorEvidenceFreshness.staleRows}.
          {" "}Registros inválidos: {data.connectorEvidenceFreshness.invalidRows}.
          {" "}Textos faltantes: {data.connectorEvidenceFreshness.missingTextRows}.
          {data.connectorEvidenceFreshness.observationLimitReached
            ?" La lectura alcanzó su límite de 100 registros.":""}
        </p>
        <p className="muted">
          Última observación registrada:
          {" "}<strong>{data.connectorEvidenceFreshness.newestObservedAt
            ?new Date(data.connectorEvidenceFreshness.newestObservedAt)
              .toLocaleString("es-MX",{timeZone:"America/Mexico_City"})
            :"Sin observaciones"}</strong> (CDMX).
        </p>
        <p className="muted">
          No acredita actualización automática, inventario total de proveedores
          ni traspaso al publicador de Nara. Esta lectura puede vencer
          transcurridos 15 minutos, incluso si hubo una conciliación manual.
        </p>
      </div>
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
  </section></LocalizedClient>;
}
