import type {Actor,Attempt,Dependencies} from './attempt-service.ts';
import {validateScenario} from './engine.ts';
import {auditObservedCausality,type CausalAudit} from './causal-audit.ts';
import {comparisonSnapshot} from './comparison-snapshot.ts';

export type CausalAuditRequest={attemptId:string;expectedRevision:number};
export type CausalAuditDependencies=Pick<Dependencies,'repository'|'access'|'scenario'> & {
 /** Explicit policy from trusted server dependencies. Missing policy means deny. */
 allowCausalAudit?(actor:Actor,attempt:Attempt):Promise<boolean>;
};
const validId=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(value);
const validRevision=(value:unknown):value is number=>Number.isSafeInteger(value)&&(value as number)>=0;

/** Private single-attempt counterpart to savedComparisonService. No public route,
 * writes, tenant-wide access or client-provided commands. The adapter supplies
 * verified Actor, current RLS-backed reads and immutable scenario versions.
 * Multiple reads narrow stale windows but DO NOT make a transaction/snapshot.
 */
export function causalAuditService(deps:CausalAuditDependencies){
 return {
  async audit(actor:Actor,input:CausalAuditRequest):Promise<CausalAudit>{
   if(actor?.active!==true||!validId(actor.id))throw Error('FORBIDDEN');
   if(!input||!validId(input.attemptId)||!validRevision(input.expectedRevision))throw Error('INVALID_CAUSAL_AUDIT');
   const authenticatedId=actor.id;
   const verify=async(attempt:Attempt|null)=>{
    if(!attempt||attempt.id!==input.attemptId||attempt.ownerId!==authenticatedId||attempt.organizationId!==null)throw Error('NOT_FOUND');
    if((await deps.access(actor,attempt))?.read!==true)throw Error('NOT_FOUND');
    return attempt;
   };
   const first=await verify(await deps.repository.read(input.attemptId));
   const fingerprint=comparisonSnapshot(first);
   if(first.revision!==input.expectedRevision)throw Error('REVISION_CONFLICT');
   if(!deps.allowCausalAudit||(await deps.allowCausalAudit(actor,first))!==true)throw Error('CAUSAL_AUDIT_FORBIDDEN');
   const scenario=await deps.scenario(first.scenarioId,first.scenarioVersion);
   if(!scenario||scenario.id!==first.scenarioId||scenario.version!==first.scenarioVersion)throw Error('SCENARIO_UNAVAILABLE');
   trustedScenario(scenario);
   const second=await verify(await deps.repository.read(input.attemptId));
   if(second.revision!==input.expectedRevision||comparisonSnapshot(second)!==fingerprint)throw Error('REVISION_CONFLICT');
   if((await deps.allowCausalAudit(actor,second))!==true)throw Error('CAUSAL_AUDIT_FORBIDDEN');
   // Policy checks are asynchronous and may revoke access or mutate reused rows.
   if(actor.active!==true||actor.id!==authenticatedId)throw Error('FORBIDDEN');
   if((await deps.access(actor,second))?.read!==true)throw Error('NOT_FOUND');
   if(actor.active!==true||actor.id!==authenticatedId||second.ownerId!==authenticatedId||second.organizationId!==null)throw Error('FORBIDDEN');
   if(second.revision!==input.expectedRevision||comparisonSnapshot(second)!==fingerprint)throw Error('REVISION_CONFLICT');
   // Finish requirement and all numeric consequences validated by the pure motor.
   return auditObservedCausality(scenario,second.commands);
  },
 };
}

/** A registry entry that is not a structurally valid scenario fails closed with a
 * contract error instead of leaking a TypeError from the engine. */
function trustedScenario(scenario:unknown):void{
 try{validateScenario(scenario as Parameters<typeof validateScenario>[0]);}catch{throw Error('SCENARIO_UNAVAILABLE');}
}
