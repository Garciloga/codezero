// Offline only: reuse the same source, input and ambiguity guards as v2.
import {validFaqPairArtifactUsing,rankFaqPairEvidenceUsing,proposeFaqPairSupplementUsing} from './faq-pair-ranker.mjs';
import {CANDIDATE_PAIR_SCHEMA,CANDIDATE_PAIR_FEATURES,candidateFaqPairFeatures} from './faq-pair-candidate-features.mjs';
export function validStructureArtifact(artifact){
 return validFaqPairArtifactUsing(artifact,{version:'nara-faq-structure-experiment-v1',schema:CANDIDATE_PAIR_SCHEMA,
  featureNames:CANDIDATE_PAIR_FEATURES,input:18,parameters:338})&&
  ['generative','privateData','autoPublish','runtimeIntegrated','productionApproved','liveWebsiteVerified'].every(k=>artifact.restrictions[k]===false);
}
export function rankStructureEvidence(artifact,pages,records,question){
 return rankFaqPairEvidenceUsing(artifact,pages,records,question,{validate:validStructureArtifact,encode:candidateFaqPairFeatures});
}
export function inspectStructureEvidence(artifact,pages,records,question){
 return rankFaqPairEvidenceUsing(artifact,pages,records,question,{validate:validStructureArtifact,encode:candidateFaqPairFeatures,trace:true});
}
export function proposeStructureSupplement(artifact,pages,records,question,previous){
 return proposeFaqPairSupplementUsing(artifact,pages,records,question,previous,{rank:rankStructureEvidence,
  engine:'garciloga-faq-structure-experiment',answerReason:'own_structure_model_and_literal_evidence'});
}
