/**
 * Read-only operator handover diagnostics. This file NEVER produces a
 * certificate, switches an executor or authorizes publishing.
 *
 * Buffer can be inspected with a private server API key, but Metricool's
 * connected ChatGPT app and the ChatGPT automation state are NOT accessible
 * to the Garciloga backend. Treat those as missing rather than invent proof.
 */
import type {BufferWeekAudit} from "./buffer-weekly-audit.ts";
import type {BufferQueueCrosscheck} from "./buffer-queue-crosscheck.ts";
export type Publisher = "chatgpt" | "backend";
export type BufferEvidence = Readonly<{
  observedAt:string;
  accountIdentity:string;
  channelId:string;
  totalPosts:number;
  scheduledPosts:number;
  sentPosts:number;
  errorPosts:number;
  truncated:boolean;
}>;
export type HandoverStatus = Readonly<{
  active_executor:Publisher;
  backend_ready:boolean;
  handover_attested:boolean;
  evidence_valid_until:string|null;
  external_weekly_posts:number|null;
  evidence_week:string|null;
}>;
export type HandoverDiagnostic = Readonly<{
  activePublisher:Publisher;
  backendReady:boolean;
  evidenceCurrentlyValid:boolean;
  providerReadStatus:"available"|"incomplete"|"disabled"|"unavailable";
  buffer:BufferEvidence|null;
  bufferWeekAudits:readonly BufferWeekAudit[]|null;
  bufferQueueCrosscheck:BufferQueueCrosscheck|null;
  metricoolDirectRead:"unavailable_from_backend";
  chatgptAutomationDisabled:"not_verified_from_backend";
  canAutomaticallyRenewHandover:false;
  publishingAllowedByThisDiagnostic:false;
  missingChecks:readonly string[];
}>;

export function assessHandoverReadiness(
  handover:HandoverStatus,
  buffer:BufferEvidence|null,
  now:string,
  bufferConfigured:boolean,
  bufferWeekAudits:readonly BufferWeekAudit[]|null=null,
  bufferQueueCrosscheck:BufferQueueCrosscheck|null=null
):HandoverDiagnostic{
  const current=Date.parse(now);
  if(!Number.isFinite(current))throw Error("INVALID_HANDOVER_TIME");
  const expires=handover.evidence_valid_until===null
    ? NaN : Date.parse(handover.evidence_valid_until);
  const evidenceCurrentlyValid=handover.handover_attested===true &&
    Number.isFinite(expires)&&expires>current;
  const freshBuffer=Boolean(buffer&&
    Number.isFinite(Date.parse(buffer.observedAt)) &&
    Date.parse(buffer.observedAt)<=current &&
    current-Date.parse(buffer.observedAt)<=15*60_000);
  const providerReadStatus: HandoverDiagnostic["providerReadStatus"]=
    !bufferConfigured?"disabled":!buffer?"unavailable":
    (!freshBuffer||buffer.truncated)?"incomplete":"available";
  const missingChecks:string[]=[];
  if(handover.active_executor==="chatgpt")
    missingChecks.push("El publicador vigente sigue siendo ChatGPT.");
  if(!handover.backend_ready)
    missingChecks.push("El ejecutor del backend continúa deshabilitado.");
  if(!evidenceCurrentlyValid)
    missingChecks.push("No hay una constancia vigente de transferencia.");
  if(providerReadStatus!=="available")
    missingChecks.push("No existe una lectura completa y reciente de Buffer en el backend.");
  if(bufferWeekAudits?.some(week=>!week.fullChannelInventory))
    missingChecks.push("La agenda semanal de Buffer contiene registros sin fecha, errores o datos incompletos.");
  if(bufferQueueCrosscheck?.warnings.length)
    missingChecks.push("Se detectaron posibles publicaciones duplicadas entre Nara y Buffer.");
  if(bufferQueueCrosscheck?.warningsTruncated)
    missingChecks.push("Existen más colisiones que las mostradas en el panel.");
  if(bufferQueueCrosscheck?.internalLimitReached)
    missingChecks.push("La lectura de la cola interna alcanzó su límite de 100 trabajos.");
  if(bufferQueueCrosscheck?.undatedBufferPosts)
    missingChecks.push("Hay publicaciones activas de Buffer sin fecha verificable.");
  if(bufferQueueCrosscheck?.invalidJobs)
    missingChecks.push("Hay trabajos internos con datos no comparables.");
  missingChecks.push("La API de Metricool no está verificada directamente por el backend.");
  missingChecks.push("El backend no puede comprobar por sí mismo que la automatización de ChatGPT fue deshabilitada.");
  return {
    activePublisher:handover.active_executor,
    backendReady:handover.backend_ready,
    evidenceCurrentlyValid,providerReadStatus,buffer,bufferWeekAudits,
    bufferQueueCrosscheck,
    metricoolDirectRead:"unavailable_from_backend",
    chatgptAutomationDisabled:"not_verified_from_backend",
    canAutomaticallyRenewHandover:false,
    publishingAllowedByThisDiagnostic:false,missingChecks
  };
}
