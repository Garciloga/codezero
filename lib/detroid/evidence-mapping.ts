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
