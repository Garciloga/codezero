/**
 * Fase 5: simulación de supervisión editorial de solo lectura.
 *
 * La comparación utiliza observaciones parciales de los conectores y NO es
 * un comprobante de los proveedores. Incluso con todas las verificaciones
 * locales aprobadas, este módulo jamás autoriza transferir ni publicar.
 */
import type {Phase3Readiness} from "./phase3-runtime-readiness.ts";
import type {DraftReconciliationResult} from "./phase2-draft-reconciliation.ts";

type State="locally_verified"|"blocked"|"externally_unverified";
export type Phase5ShadowCheck=Readonly<{
  code:string;
  state:State;
  detail:string;
}>;
export type Phase5ShadowInput=Readonly<{
  phase3:Phase3Readiness;
  reconciliation:DraftReconciliationResult;
  latestAuthenticatedCronSuccess:unknown;
  observedAt:string;
}>;
export type Phase5ShadowReport=Readonly<{
  phase:"supervised_shadow_read_only";
  observedAt:string;
  draftsCompared:number;
  externalPostsObserved:number;
  possibleCollisions:number;
  draftsUnverified:number;
  cronEndpointReceiptFresh:boolean;
  schedulerOriginVerified:false;
  directMetricoolVerified:false;
  shadowReviewReady:boolean;
  readyForPublisherHandover:false;
  canSchedule:false;
  canPublish:false;
  canSpendOnAds:false;
  checks:readonly Phase5ShadowCheck[];
}>;

function freshCronReceipt(value:unknown,now:number):boolean{
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const receipt=value as Record<string,unknown>;
  const completed=typeof receipt.completed_at==="string"
    ?Date.parse(receipt.completed_at):NaN;
  const ideaCount=receipt.idea_count;
  const draftCount=receipt.draft_count;
  return receipt.source==="authenticated_editorial_route" &&
    typeof receipt.week_start==="string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(receipt.week_start) &&
    Number.isFinite(Date.parse(receipt.week_start+"T00:00:00Z")) &&
    Number.isFinite(completed) && completed<=now &&
    now-completed<=8*86400_000 &&
    Number.isInteger(ideaCount) && typeof ideaCount==="number" &&
    ideaCount>=1 && ideaCount<=3 && ideaCount===draftCount;
}

export function assessNaraPhase5Shadow(input:Phase5ShadowInput):Phase5ShadowReport{
  const now=Date.parse(input.observedAt);
  if(!Number.isFinite(now))throw Error("NARA_PHASE5_INVALID_TIME");
  const phase3=input.phase3;
  const comparison=input.reconciliation;
  if(comparison.source!=="chatgpt_connector_attested" ||
     !Number.isSafeInteger(comparison.checkedJobs) ||
     !Number.isSafeInteger(comparison.checkedExternalPosts) ||
     comparison.checkedJobs<0 || comparison.checkedExternalPosts<0 ||
     comparison.checkedJobs>100 || comparison.checkedExternalPosts>100 ||
     !Array.isArray(comparison.drafts) ||
     comparison.drafts.length>100)
    throw Error("NARA_PHASE5_INVALID_RECONCILIATION");

  const collisions=comparison.drafts.filter(
    draft=>draft.status==="potential_collision").length;
  const unknown=comparison.drafts.filter(
    draft=>draft.status==="unverified").length;
  const receiptFresh=freshCronReceipt(input.latestAuthenticatedCronSuccess,now);
  const safety=phase3.backendPublishingBlocked &&
    phase3.activePublisher==="chatgpt" &&
    phase3.scheduledInternalJobs===0;
  const noSpend=phase3.paidSpendProhibited;
  const draftPipeline=phase3.draftPreparationConfigured;
  const bufferComplete=phase3.bufferDirectRead==="available";
  // A clean comparison of connector observations is not provider coverage.
  const comparable=comparison.checkedJobs>0 &&
    comparison.checkedJobs===comparison.drafts.length &&
    comparison.checkedExternalPosts>0 &&
    !comparison.observationLimitReached &&
    comparison.invalidRows===0 &&
    collisions===0 && unknown===0;
  const checks:Phase5ShadowCheck[]=[];
  const add=(code:string,state:State,detail:string)=>{
    checks.push({code,state,detail});
  };
  add("SINGLE_PUBLISHER_AND_EMPTY_DISPATCH_QUEUE",
    safety?"locally_verified":"blocked",
    safety?"ChatGPT sigue como único ejecutor; no hay envíos internos pendientes.":
      "El ejecutor o la cola interna requieren revisión antes de observar.");
  add("ZERO_PAID_SPEND",noSpend?"locally_verified":"blocked",
    noSpend?"La política prohíbe anuncios pagados.":
      "La política de gasto cero no está comprobada.");
  add("DRAFT_PREPARATION",draftPipeline?"locally_verified":"blocked",
    draftPipeline?"Las etapas de ideas y borradores están configuradas.":
      "El circuito de ideas y borradores aún no está listo.");
  add("AUTHENTICATED_CRON_RECEIPT",receiptFresh?"locally_verified":"blocked",
    receiptFresh?"Existe un recibo reciente del endpoint autenticado.":
      "Falta un recibo reciente y verificable del endpoint autenticado.");
  add("SCHEDULER_ORIGIN","externally_unverified",
    "El recibo no demuestra si Vercel inició automáticamente el cron.");
  add("DIRECT_BUFFER_READ",bufferComplete?"locally_verified":"blocked",
    bufferComplete?"Buffer devolvió una lectura completa del canal permitido.":
      "Falta la lectura directa completa y reciente del canal Buffer.");
  add("OBSERVED_DUPLICATES",collisions?"blocked":
      comparable?"locally_verified":"externally_unverified",
    collisions?"Hay posibles duplicados de contenido u horario: revisión obligatoria.":
      comparable?"Sin coincidencias en las observaciones examinadas; no es cobertura total.":
        "Observaciones incompletas, antiguas o insuficientes para descartar duplicados.");
  add("DIRECT_METRICOOL_READ","externally_unverified",
    "No hay inventario directo y completo de Metricool desde Garciloga.");
  add("CHATGPT_AUTOMATION_STATE","externally_unverified",
    "El backend no puede constatar por sí solo el estado de las tareas de ChatGPT.");
  return {
    phase:"supervised_shadow_read_only",observedAt:input.observedAt,
    draftsCompared:comparison.checkedJobs,
    externalPostsObserved:comparison.checkedExternalPosts,
    possibleCollisions:collisions,draftsUnverified:unknown,
    cronEndpointReceiptFresh:receiptFresh,
    schedulerOriginVerified:false,directMetricoolVerified:false,
    shadowReviewReady:safety&&noSpend&&draftPipeline&&
      receiptFresh&&bufferComplete&&comparable,
    readyForPublisherHandover:false,canSchedule:false,
    canPublish:false,canSpendOnAds:false,checks
  };
}
