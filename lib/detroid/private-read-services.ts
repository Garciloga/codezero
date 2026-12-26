import type {Actor,Dependencies} from './attempt-service.ts';
import {comparisonPresentationService} from './comparison-presentation-service.ts';
import type {ComparisonPresentation} from './comparison-presentation.ts';
import {causalAuditService,type CausalAuditDependencies} from './causal-audit-service.ts';
import {explorationPresentationService,type SavedExplorationDependencies} from './exploration-presentation-service.ts';
import type {SavedComparisonDependencies, SavedComparisonInput} from './saved-comparison-service.ts';
import type {CausalAuditRequest} from './causal-audit-service.ts';
import type {SavedExplorationRequest} from './exploration-presentation-service.ts';
import type {CausalAudit} from './causal-audit.ts';
import type {SavedExplorationPresentation} from './exploration-presentation-service.ts';

/** One private integration surface. Policies/actor/repository MUST come from a
 * trusted server adapter, never request JSON. Omitting any policy denies its
 * operation. Neither this factory nor its operations create an HTTP endpoint.
 *
 * Unlike savedComparisonService, the comparison exposed here is the strictly
 * redacted presentation DTO, NOT raw free-text command histories. Exploration
 * may include original reasons: only the verified personal owner can view it.
 * Read consistency and RLS must be provided transactionally by the adapter.
 */
export type PrivateReadDependencies=
  Pick<Dependencies,'repository'|'access'|'scenario'> &
  Pick<SavedComparisonDependencies,'allowSavedComparison'> &
  Pick<CausalAuditDependencies,'allowCausalAudit'> &
  Pick<SavedExplorationDependencies,'allowExploration'>;

export function privateReadServices(deps:PrivateReadDependencies){
 const comparison=comparisonPresentationService(deps);
 const audit=causalAuditService(deps);
 const exploration=explorationPresentationService(deps);
 return Object.freeze({
  compare(actor:Actor,input:SavedComparisonInput):Promise<ComparisonPresentation>{
   return comparison.compare(actor,input);
  },
  audit(actor:Actor,input:CausalAuditRequest):Promise<CausalAudit>{
   return audit.audit(actor,input);
  },
  explore(actor:Actor,input:SavedExplorationRequest):Promise<SavedExplorationPresentation>{
   return exploration.explore(actor,input);
  },
 });
}
