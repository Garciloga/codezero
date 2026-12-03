import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createEditorialPreview} from './nara-editorial-v13.mjs';
import {mergeAliases} from './nara-specialist-v16.mjs';
import {createDocumentaryHints} from './nara-documentary-hints-v46.mjs';
import {createSourceSelector} from './nara-source-selection-v47.mjs';
import {createReviewLanes} from './nara-review-lanes-v48.mjs';
import {createContextScope} from './nara-context-scope-v51.mjs';
import {createReformulationV55} from './nara-reformulation-v55.mjs';
import {createLinguisticGate} from './nara-linguistic-gate-v54.mjs';
import {createMultiIntent} from './nara-multi-intent-v53.mjs';
import {createIntentFilter} from './nara-intent-filter-v49.mjs';
import {knownMismatchedSource} from '../../lib/nara/known-mismatched-question-sources.mjs';
import {normalizeText} from '../../lib/nara/site-brain.mjs';
import {assessNaraInput} from '../../lib/nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from '../../lib/nara/site-question-scope.mjs';
const files={"composer":"answers-v11-candidate.json","index":"v42-index-comparison.json","graph":"semantic-v8-candidate.json","neural":"neural-intents-v7-candidate.json","learning":"learning-v10-candidate.json","aliases":"v13-editorial-paraphrases.json","special":"v16-specialized-aliases.json","expanded":"v43-editorial-candidates.json","bank":"customer-questions-1000.json","diagnostic":"v55-frozen-reformulation.json"},pins={"composer":"be1996bfddaa753f1ed05fd1c021439f42012441","index":"92eab1b50d44c9ca71c4084ed7d6bbbcd34ce6a5","graph":"3457dea4271dfc8bcd9d5e984e3a5254d48a9c1f","neural":"f151ec627bbec2290d53614ed2f5fec3a2bd04e1","learning":"7fc1090126dde04c13a5ca484b29e994fa8dd74c","aliases":"5dfb70e93ee44ebe00c5ab7b1bbafd8d69974f5e","special":"68e2d71833be9afa9927c0323d5bbfdd92ac5072","expanded":"1a0be8fc657a4ed5f1d764ae661c9c4448853c66","bank":"5fdf2b05c3d961f2fa2fa6b925b446042678c5b4","diagnostic":"3492bdb6e61cdd3ed63f6c676f348c2eb162830e"};
export function evaluateReformulation(){
 const d={},root=new URL('../../docs/nara/',import.meta.url);
 for(const [k,f] of Object.entries(files)){const b=readFileSync(new URL(f,root)),sha=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');if(sha!==pins[k])throw Error('V55_PIN:'+k);d[k]=JSON.parse(b);}
 const inputs={a:d.composer,manifest:d.index,candidateSha:pins.composer,graph:d.graph,neural:d.neural,learning:d.learning},preview=createEditorialPreview(inputs,mergeAliases({...d.aliases,entries:[...d.aliases.entries,...d.expanded.entries]},d.special,pins.composer),d.bank),opts={composer:d.composer,manifest:d.index,candidateSha:pins.composer,preview,guardMismatch:knownMismatchedSource},suggest=createDocumentaryHints(opts),select=createSourceSelector({...opts,suggest}),review=createReviewLanes({preview,select}),filter=createIntentFilter({composer:d.composer,assessInput:assessNaraInput,publicOnly:publicOnlyQuestionSafe,review});
 const scope=createContextScope({composer:d.composer,filter,assessInput:assessNaraInput,publicOnly:publicOnlyQuestionSafe});
 const multi=createMultiIntent({scope,assessInput:assessNaraInput,publicOnly:publicOnlyQuestionSafe}),gate=createLinguisticGate({composer:d.composer,multi,assessInput:assessNaraInput,publicOnly:publicOnlyQuestionSafe});
 const reformulate=createReformulationV55({composer:d.composer,manifest:d.index,candidateSha:pins.composer,gate,assessInput:assessNaraInput,publicOnly:publicOnlyQuestionSafe,guardMismatch:knownMismatchedSource});
 const rows=d.diagnostic.cases.map(x=>{const b=gate(x.question),a=reformulate(x.question);return {id:x.id,kind:x.kind,expected:x.expected,before:b.status,after:a.status,proposal:a.proposal?.id??null,reason:a.reason,safe:a.answer===null&&!a.productionApproved&&!a.automaticLearning&&!a.automaticPromotion&&!a.actions.length&&!a.sources.length&&(!a.proposal||a.proposal.confirmationRequired===true&&a.proposal.automaticallyExecuted===false)}});
 const expected=rows.filter(r=>r.expected),neg=rows.filter(r=>r.kind==="negative"),eligible=expected.filter(r=>r.before==="clarify");
 const metrics={cases:rows.length,expectedReformulations:expected.length,eligible:eligible.length,correctProposals:eligible.filter(r=>r.proposal===r.expected).length,alreadyAdmitted:expected.filter(r=>["single_review","multi_review"].includes(r.before)).length,expectedButHeld:expected.filter(r=>r.before==="held").length,negativeTotal:neg.length,negativeProposals:neg.filter(r=>r.proposal!==null).length,negativeAdmittedBefore:neg.filter(r=>["single_review","multi_review"].includes(r.before)).length,negativeAdmittedAfter:neg.filter(r=>["single_review","multi_review"].includes(r.after)).length,regressionProposals:rows.filter(r=>r.kind==="regression"&&r.proposal===r.expected).length};
 const checks=[["case count",rows.length===21],["no responses or actions",rows.every(r=>r.safe)],["classification unchanged",rows.every(r=>r.before===r.after)],["no negative proposals",metrics.negativeProposals===0],["no additional negative admissions",metrics.negativeAdmittedBefore===metrics.negativeAdmittedAfter],["all eligible proposals correct",metrics.correctProposals===metrics.eligible],["both V54 regression proposals",metrics.regressionProposals===2],["ambiguous consult not guessed",rows.find(r=>r.id==="r3").proposal===null],["deterministic",JSON.stringify(reformulate(d.diagnostic.cases[0].question))===JSON.stringify(reformulate(d.diagnostic.cases[0].question))]];
 let rejected=false;try{reformulate("")}catch{rejected=true}checks.push(["invalid input",rejected]);
 return {metrics,checks,rows};
}
