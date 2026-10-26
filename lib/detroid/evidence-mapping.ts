import type {EvidenceMapping} from './evidence-candidates.ts';

/** Correspondence for the approved synthetic CS → AM case. Criteria identify
 * what a human must examine; choices and simulated metrics never award a score.
 * Retain the case-family key for repeats/editorial revisions of the same case.
 */
export const FIRST_CHAPTER_EVIDENCE_MAPPING: EvidenceMapping = {
  scenarioId:'account-in-risk',scenarioVersion:1,
  caseFamilyKey:'cs-am-renewal-adoption',rubricVersion:'detroid-cs-am-observations-v1',
  links:[
    {nodeId:'request',criterionKey:'investigate-before-commitment',competencies:['diagnosis','planning']},
    {nodeId:'findings',criterionKey:'contrast-adoption-hypothesis',competencies:['diagnosis','data']},
    {nodeId:'coordination',criterionKey:'coordinate-scope-and-capacity',competencies:['collaboration','prioritization']},
    {nodeId:'commitment',criterionKey:'justify-renewal-commitment',competencies:['communication','negotiation']},
    {nodeId:'review',criterionKey:'review-impact-and-recovery',competencies:['planning','documentation']},
  ],
};

/** Every approved, versioned Detroid correspondence. A new scenario version needs
 * its own entry; older entries stay so earlier attempts keep their provenance. */
export const DETROID_EVIDENCE_MAPPINGS: readonly EvidenceMapping[] = [FIRST_CHAPTER_EVIDENCE_MAPPING];

export type DetroidNodeProvenance = {
  scenarioId: string; scenarioVersion: number; nodeId: string; nodeRef: string;
  caseFamilyKey: string; criterionKey: string; rubricVersion: string; competencies: EvidenceMapping['links'][number]['competencies'];
};

/** G3 · Node-level provenance for the universal map. Editorial correspondence only:
 * it says which human criterion observes which competency, never a score or level. */
export function detroidNodeProvenance(mappings: readonly EvidenceMapping[] = DETROID_EVIDENCE_MAPPINGS): DetroidNodeProvenance[] {
  const seen = new Set<string>();
  return mappings.flatMap(mapping => mapping.links.map(link => {
    const nodeRef = `${mapping.scenarioId}@${mapping.scenarioVersion}#${link.nodeId}`;
    if (seen.has(nodeRef)) throw Error('DUPLICATE_NODE_PROVENANCE');
    seen.add(nodeRef);
    return {scenarioId: mapping.scenarioId, scenarioVersion: mapping.scenarioVersion, nodeId: link.nodeId, nodeRef,
      caseFamilyKey: mapping.caseFamilyKey, criterionKey: link.criterionKey, rubricVersion: mapping.rubricVersion,
      competencies: [...link.competencies]};
  }));
}
