/**
 * Explicit, read-only owner preflight for the Nara publisher transition.
 * This is a diagnostic, not a transaction or handover certificate.
 * Even ALL locally passing items cannot prove ChatGPT automation is paused.
 */
import type {HandoverDiagnostic,HandoverStatus} from "./handover-readiness.ts";
import type {ConnectorScheduleSummary} from "./connector-schedule-summary.ts";

export type CheckStatus="locally_verified"|"blocked"|"externally_unverified";
export type HandoverCheck=Readonly<{
  code:
    |"OWNER_GATE"|"ZERO_PAID_SPEND"|"BUFFER_ACCOUNT_INVENTORY"
    |"EXTERNAL_DUPLICATES"|"METRICOOL_COVERAGE"
    |"EXCLUSIVE_EXECUTOR"|"CHATGPT_AUTOMATION_PAUSED"
    |"HANDOVER_EVIDENCE"|"AUTHENTICATED_ROLE_SESSIONS";
  status:CheckStatus;
  detail:string;
}>;
export type HandoverChecklist=Readonly<{
  checks:readonly HandoverCheck[];
  locallyVerified:number;
  blocked:number;
  externallyUnverified:number;
  completeProviderCoverage:false;
  productionCertified:false;
  canSwitchPublisher:false;
  canDispatch:false;
}>;

export type OwnerAutonomyPolicy=Readonly<{
  enabled:boolean;
  paid_spend_allowed:boolean;
  allowed_channels:readonly string[];
}>;

/**
 * The calling endpoint MUST verify owner auth before passing ownerGate=true.
 * Unknown policy, missing provider evidence and empty snapshots are never
 * interpreted as successful checks.
 */
export function buildHandoverChecklist(
  handover:HandoverStatus,
  diagnostic:HandoverDiagnostic,
  policy:OwnerAutonomyPolicy|null,
  externalSummary:ConnectorScheduleSummary,
  ownerGate:boolean
):HandoverChecklist{
  const checks:HandoverCheck[]=[];
  const add=(code:HandoverCheck["code"],status:CheckStatus,detail:string)=>
    checks.push({code,status,detail});

  add("OWNER_GATE",ownerGate?"locally_verified":"blocked",
    ownerGate?"Sesión y rol propietario confirmados para esta lectura.":"No existe verificación del rol propietario.");

  const noPaidSpend=policy?.paid_spend_allowed===false;
  add("ZERO_PAID_SPEND",noPaidSpend?"locally_verified":"blocked",
    noPaidSpend?"La política consultada prohíbe gasto publicitario.":"No se ha comprobado una política de gasto cero.");

  const cross=diagnostic.bufferQueueCrosscheck;
  const bufferComplete=diagnostic.providerReadStatus==="available"&&
    cross?.inventoryCompleteAndFresh===true;
  add("BUFFER_ACCOUNT_INVENTORY",bufferComplete?"locally_verified":"blocked",
    bufferComplete?"Buffer se ha leído con paginación completa y datos recientes solo para el canal configurado.":
      "No se dispone de un inventario completo y reciente de Buffer para el canal configurado.");

  const bufferCompared=bufferComplete&&cross!==null&&
    !cross.internalLimitReached&&!cross.warningsTruncated&&
    cross.invalidJobs===0&&cross.undatedBufferPosts===0;
  add("EXTERNAL_DUPLICATES",
    bufferCompared&&cross.warnings.length===0?"locally_verified":
    cross?.warnings.length?"blocked":"externally_unverified",
    cross?.warnings.length
      ?"Existen coincidencias de texto o horario entre Nara y Buffer."
      :bufferCompared
        ?"No se observaron coincidencias en Buffer y los trabajos internos examinados; Metricool sigue fuera del alcance."
        :"No hay una comparación suficientemente completa entre Buffer y la cola interna.");

  add("METRICOOL_COVERAGE","externally_unverified",
    externalSummary.checkedRows>0
      ?"Hay observaciones de conectores, pero la API de Metricool y todas sus publicaciones no están conciliadas directamente en el backend."
      :"No hay un inventario completo de Metricool verificado por el backend.");

  add("EXCLUSIVE_EXECUTOR",
    handover.active_executor==="chatgpt"?"blocked":"externally_unverified",
    handover.active_executor==="chatgpt"
      ?"ChatGPT continúa identificado como único ejecutor; no corresponde activar el backend."
      :"El backend figura como ejecutor, pero falta comprobar externamente la exclusividad.");

  add("CHATGPT_AUTOMATION_PAUSED","externally_unverified",
    "El backend no puede verificar que las automatizaciones de ChatGPT estén pausadas. Comprobación externa obligatoria.");

  add("HANDOVER_EVIDENCE",
    diagnostic.evidenceCurrentlyValid?"locally_verified":"blocked",
    diagnostic.evidenceCurrentlyValid
      ?"Existe una constancia vigente en la base de datos; por sí sola no habilita publicaciones."
      :"Falta constancia de transferencia vigente y limitada por fecha.");

  add("AUTHENTICATED_ROLE_SESSIONS","externally_unverified",
    "Faltan recorridos autenticados independientes para propietario, administrador y usuario no autorizado.");

  return {
    checks,
    locallyVerified:checks.filter(c=>c.status==="locally_verified").length,
    blocked:checks.filter(c=>c.status==="blocked").length,
    externallyUnverified:checks.filter(c=>c.status==="externally_unverified").length,
    completeProviderCoverage:false,productionCertified:false,
    canSwitchPublisher:false,canDispatch:false
  };
}
