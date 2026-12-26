import type {Attempt} from './attempt-service.ts';
import type {Scenario} from './engine.ts';
import {replay} from './engine.ts';
import {proposeDecisionEvidence, type EvidenceMapping} from './evidence-candidates.ts';
import type {CompetencyKey} from '../competency-matrix.ts';

/** Private projection containing participant text. Requires live server access. */
export type DecisionSignalScope = {userId:string; organizationId:string|null; canRead:boolean};
export type DecisionSignal = {
 candidateKey:string; subjectUserId:string; organizationId:string|null;
 attemptId:string; attemptRevision:number; scenarioId:string; scenarioVersion:number;
 nodeId:string; sourceEventId:string; sequence:number; competencyKey:CompetencyKey;
 criterionKey:string; rubricVersion:string; independentKey:string;
 decision:{choiceId:string; justification:string; helpDeclared:string; confidenceDeclared:number};
 observation:{observedAt:null; autonomyObserved:null; reviewState:'pending_human_review'};
 provenance:{sourceType:'detroid_committed_decision';sourceKey:string;simulated:true};
};
/** No timestamp, academic score, observed autonomy or certificate is inferred.
 * Only already committed, replayed paths of finished attempts are eligible. */
export function decisionSignals(attempt:Attempt,scenario:Scenario,mapping:EvidenceMapping,scope:DecisionSignalScope):DecisionSignal[]{
 if(scope?.canRead!==true||!scope.userId?.trim()||(scope.organizationId!==null&&!scope.organizationId?.trim())
  ||scope.userId!==attempt.ownerId||scope.organizationId!==attempt.organizationId)throw Error('FORBIDDEN');
 const proposal=proposeDecisionEvidence(attempt,scenario,mapping);
 const events=replay(scenario,attempt.commands).events;
 return proposal.candidates.map(candidate=>{
  const event=events[candidate.eventSequence-1];
  if(!event||event.requestId!==candidate.sourceEventId||event.node!==candidate.causalNodeRef)throw Error('INCONSISTENT_DECISION_PROVENANCE');
  return {
   candidateKey:candidate.candidateKey,subjectUserId:candidate.subjectUserId,organizationId:candidate.organizationId,
   attemptId:attempt.id,attemptRevision:attempt.revision,scenarioId:candidate.scenarioId,scenarioVersion:candidate.scenarioVersion,
   nodeId:candidate.causalNodeRef,sourceEventId:candidate.sourceEventId,sequence:candidate.eventSequence,
   competencyKey:candidate.competencyKey,criterionKey:candidate.criterionKey,rubricVersion:candidate.rubricVersion,
   independentKey:candidate.independentKey,
   decision:{choiceId:event.choice,justification:event.reason,helpDeclared:event.assistance,confidenceDeclared:event.confidence},
   observation:{observedAt:null,autonomyObserved:null,reviewState:'pending_human_review' as const},
   provenance:{sourceType:'detroid_committed_decision' as const,sourceKey:candidate.candidateKey,simulated:true as const},
  };
 });
}
