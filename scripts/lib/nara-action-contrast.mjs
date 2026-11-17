import {hash} from './nara-neural-dataset.mjs';
import {matchActionReviewClauses} from './nara-action-review.mjs';
export function evaluateActionContrast(fixture,ledger,packet){
 if(fixture.version!=='nara-action-review-contrast-v1'||fixture.independent!==false||fixture.usedForTraining!==false||ledger.packetHash!==hash(packet))throw Error('ACTION_CONTRAST_INVALID_INPUT');
 const source=packet.pairs.find(p=>p.queryHash===fixture.sourcePairQueryHash&&p.target.pageHash===fixture.sourceTargetPageHash&&p.candidate.pageHash===fixture.sourceCandidatePageHash);
 const rule=ledger.rules.find(r=>r.id===fixture.ruleId);
 if(!source||!rule||!Array.isArray(fixture.cases)||new Set(fixture.cases.map(c=>c.id)).size!==fixture.cases.length)throw Error('ACTION_CONTRAST_SOURCE_CHANGED');
 const records=fixture.cases.map(c=>{
  if(!/^[a-z0-9_]{1,60}$/.test(c.id)||typeof c.query!=='string'||typeof c.targetAnswer!=='string'||typeof c.candidateAnswer!=='string'||typeof c.shouldPropose!=='boolean'||typeof c.synthetic!=='boolean')throw Error('ACTION_CONTRAST_INVALID_CASE');
  if(!c.synthetic&&(c.query!==source.target.question||c.targetAnswer!==source.target.answer||c.candidateAnswer!==source.candidate.answer))throw Error('ACTION_CONTRAST_NONLITERAL_BASE');
  const proposed=!!matchActionReviewClauses(c.query,c.targetAnswer,c.candidateAnswer,rule);
  return {id:c.id,shouldPropose:c.shouldPropose,proposed,pass:proposed===c.shouldPropose,synthetic:c.synthetic};
 });
 return {version:'nara-action-contrast-evaluation-v1',fixtureHash:hash(fixture),rulesHash:hash(ledger),cases:records.length,
  passed:records.filter(r=>r.pass).length,falseProposals:records.filter(r=>r.proposed&&!r.shouldPropose).length,
  missedProposals:records.filter(r=>!r.proposed&&r.shouldPropose).length,records,
  independent:false,usedForTraining:false,labelsChanged:false,runtimeIntegrated:false,
  limitation:'Controlled author-developed tests of a proposal heuristic. Not answer accuracy or independent certification.'};
}
