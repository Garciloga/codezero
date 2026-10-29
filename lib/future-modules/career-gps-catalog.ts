import type { CareerGPSDraft } from './career-gps.ts';
import type { CompetencyCatalogPort } from '../detroid/competency-catalog-port.ts';
import { validId } from './shared.ts';

/** Formative suggestions from the existing publication-controlled catalog.
 * It never turns a suggested activity into proof of a professional level. */
export type CareerLearningSuggestion = {
  readonly competencyId: string;
  readonly gap: number|null;
  readonly evidenceUnknown: boolean;
  readonly activities: readonly string[];
  readonly isEvidence: false;
};
export function careerGPSLearningSuggestions(input:{
  organizationId:string; draft:CareerGPSDraft; catalog:CompetencyCatalogPort;
  candidateActivityKeys:readonly string[]; matrixRevision:string;catalogRevision:string;
}):readonly CareerLearningSuggestion[]{
  if(!input||!validId(input.organizationId)||!input.draft||
     !Array.isArray(input.draft.gaps)||input.draft.isHiringRecommendation!==false||
     input.draft.manualDecisionRequired!==true||!input.catalog||
     input.catalog.organizationId!==input.organizationId||
     !Array.isArray(input.candidateActivityKeys)||input.candidateActivityKeys.length>100||
     new Set(input.candidateActivityKeys).size!==input.candidateActivityKeys.length||
     !input.candidateActivityKeys.every(validId))throw Error('CAREER_CATALOG_INVALID');
  input.catalog.assertCurrent(input.matrixRevision,input.catalogRevision);
  const candidates=input.candidateActivityKeys.flatMap(key=>{
    const resolved=input.catalog.resolve(key);
    if(!resolved)return [];
    if(resolved.kind!=='formative_context'||resolved.isEvidence!==false||
       resolved.catalogRevision!==input.catalogRevision||
       resolved.matrixRevision!==input.matrixRevision||resolved.activityKey!==key)
       throw Error('CAREER_CATALOG_INVALID');
    return [resolved];
  });
  return input.draft.gaps.map(gap=>{
    if(!validId(gap.competencyId)||gap.gap!==null&&(!Number.isFinite(gap.gap)||gap.gap<0))
      throw Error('CAREER_GAP_INVALID');
    const needed=gap.gap===null||gap.gap>0;
    return {competencyId:gap.competencyId,gap:gap.gap,
      evidenceUnknown:gap.gap===null,
      activities:needed?candidates.filter(item=>item.competencyKeys.includes(gap.competencyId as never))
        .map(item=>item.activityKey).slice(0,5):[],
      isEvidence:false as const};
  });
}
