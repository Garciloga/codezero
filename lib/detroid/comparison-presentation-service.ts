import type {Actor} from './attempt-service.ts';
import {savedComparisonService,type SavedComparisonDependencies,type SavedComparisonInput} from './saved-comparison-service.ts';
import {presentSavedComparison,type ComparisonPresentation} from './comparison-presentation.ts';

/** Private server-side adapter for the integration team. Every invocation checks
 * BOTH attempts through savedComparisonService before projecting the redacted DTO.
 * Requires verified actor, trusted dependencies and no-store HTTP outside this module.
 * No repository writes, and it does not create a public endpoint.
 */
export function comparisonPresentationService(deps:SavedComparisonDependencies){
 const service=savedComparisonService(deps);
 return {
  async compare(actor:Actor,input:SavedComparisonInput):Promise<ComparisonPresentation>{
   return presentSavedComparison(await service.compare(actor,input));
  },
 };
}
