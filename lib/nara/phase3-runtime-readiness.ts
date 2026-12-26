/**
 * Nara phase 3: conservative readiness snapshot.
 * This module is pure and never contacts providers, starts crons, schedules
 * posts, certifies handover, or authorizes external publishing.
 * Only the authenticated owner endpoint may provide its boolean inputs.
 */
export type BufferReadState =
  "disabled"|"missing_credentials"|"not_allowlisted"|
  "unavailable"|"partial"|"available";

export type Phase3Input=Readonly<{
  queueEnabled:boolean;
  planEnabled:boolean;
  draftsEnabled:boolean;
  cronSecretValid:boolean;
  ownerConfigured:boolean;
  targetConfigured:boolean;
  policyEnabled:boolean;
  paidSpendAllowed:boolean;
  bufferReadState:BufferReadState;
  activePublisher:"chatgpt"|"backend";
  backendReady:boolean;
  backendPublishFlag:boolean;
  internalAutoscheduleFlag:boolean;
  autonomousSchedulingFlag:boolean;
  pendingInternalJobs:number;
  recordedDrafts:number;
}>;

export type Phase3Readiness=Readonly<{
  phase:"read_only_preflight";
  cronRegisteredInSource:true;
  cronScheduleUtc:"15 13 * * 1";
  cronSecretConfigured:boolean;
  cronExecutionObserved:false;
  cronRunCertified:false;
  draftPreparationConfigured:boolean;
  bufferDirectRead:BufferReadState;
  metricoolDirectRead:"unavailable_from_backend";
  chatgptConnectorReadIsIndependent:true;
  providerCoverageComplete:false;
  activePublisher:"chatgpt"|"backend";
  backendPublishingBlocked:boolean;
  paidSpendProhibited:boolean;
  publicationAuthorized:false;
  handoverAuthorized:false;
  scheduledInternalJobs:number;
  draftsInQueue:number;
  blockers:readonly string[];
}>;

export function assessNaraPhase3(input:Phase3Input):Phase3Readiness{
  if(!Number.isSafeInteger(input.pendingInternalJobs)||
     !Number.isSafeInteger(input.recordedDrafts)||
     input.pendingInternalJobs<0||input.recordedDrafts<0)
    throw Error("NARA_PHASE3_INVALID_COUNTS");
  const blockers:string[]=[];
  const add=(condition:boolean,code:string)=>{if(condition)blockers.push(code);};
  add(!input.queueEnabled,"NARA_QUEUE_DISABLED");
  add(!input.planEnabled||!input.draftsEnabled,"EDITORIAL_DRAFT_STAGES_DISABLED");
  add(!input.cronSecretValid,"CRON_SECRET_NOT_VERIFIED");
  add(!input.ownerConfigured||!input.targetConfigured,"OWNER_OR_TARGETS_NOT_CONFIGURED");
  add(!input.policyEnabled||input.paidSpendAllowed,"ORGANIC_ZERO_SPEND_POLICY_NOT_READY");
  const preparationConfigured=input.queueEnabled&&input.planEnabled&&
    input.draftsEnabled&&input.cronSecretValid&&input.ownerConfigured&&
    input.targetConfigured&&input.policyEnabled&&!input.paidSpendAllowed;
  add(input.bufferReadState!=="available","DIRECT_BUFFER_READ_NOT_CERTIFIED");
  // Server-side Metricool access and the ChatGPT worker cannot be inferred.
  blockers.push("DIRECT_METRICOOL_READ_UNAVAILABLE");
  blockers.push("FIRST_CRON_EXECUTION_NOT_OBSERVED");
  const backendPublishingBlocked=
    !input.backendPublishFlag&&!input.internalAutoscheduleFlag&&
    !input.autonomousSchedulingFlag&&input.activePublisher==="chatgpt"&&
    !input.backendReady;
  add(!backendPublishingBlocked,"PHASE3_PUBLISHER_SAFETY_GUARD_NOT_MET");
  return {
    phase:"read_only_preflight",
    cronRegisteredInSource:true,
    cronScheduleUtc:"15 13 * * 1",
    cronSecretConfigured:input.cronSecretValid,
    cronExecutionObserved:false,
    cronRunCertified:false,
    draftPreparationConfigured:preparationConfigured,
    bufferDirectRead:input.bufferReadState,
    metricoolDirectRead:"unavailable_from_backend",
    chatgptConnectorReadIsIndependent:true,
    providerCoverageComplete:false,
    activePublisher:input.activePublisher,
    backendPublishingBlocked,
    paidSpendProhibited:!input.paidSpendAllowed,
    publicationAuthorized:false,handoverAuthorized:false,
    scheduledInternalJobs:input.pendingInternalJobs,
    draftsInQueue:input.recordedDrafts,
    blockers
  };
}
