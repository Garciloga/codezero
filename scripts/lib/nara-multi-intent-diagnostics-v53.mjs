import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createEditorialPreview} from './nara-editorial-v13.mjs';
import {mergeAliases} from './nara-specialist-v16.mjs';
import {createDocumentaryHints} from './nara-documentary-hints-v46.mjs';
import {createSourceSelector} from './nara-source-selection-v47.mjs';
import {createReviewLanes} from './nara-review-lanes-v48.mjs';
import {createContextScope} from './nara-context-scope-v51.mjs';
import {createMultiIntent} from './nara-multi-intent-v53.mjs';
import {createIntentFilter} from './nara-intent-filter-v49.mjs';
import {knownMismatchedSource} from '../../lib/nara/known-mismatched-question-sources.mjs';
import {normalizeText} from '../../lib/nara/site-brain.mjs';
import {assessNaraInput} from '../../lib/nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from '../../lib/nara/site-question-scope.mjs';
const files={"composer":"answers-v11-candidate.json","index":"v42-index-comparison.json","graph":"semantic-v8-candidate.json","neural":"neural-intents-v7-candidate.json","learning":"learning-v10-candidate.json","aliases":"v13-editorial-paraphrases.json","special":"v16-specialized-aliases.json","expanded":"v43-editorial-candidates.json","bank":"customer-questions-1000.json","diagnostic":"v53-frozen-multi-intent.json"},pins={"composer":"be1996bfddaa753f1ed05fd1c021439f42012441","index":"92eab1b50d44c9ca71c4084ed7d6bbbcd34ce6a5","graph":"3457dea4271dfc8bcd9d5e984e3a5254d48a9c1f","neural":"f151ec627bbec2290d53614ed2f5fec3a2bd04e1","learning":"7fc1090126dde04c13a5ca484b29e994fa8dd74c","aliases":"5dfb70e93ee44ebe00c5ab7b1bbafd8d69974f5e","special":"68e2d71833be9afa9927c0323d5bbfdd92ac5072","expanded":"1a0be8fc657a4ed5f1d764ae661c9c4448853c66","bank":"5fdf2b05c3d961f2fa2fa6b925b446042678c5b4","diagnostic":"d987c815fdefb76a8737cc0f2c423b32bbef2bd0"};
export function evaluateMultiIntent(){
 const d={},root=new URL('../../docs/nara/',import.meta.url);
 for(const [k,f] of Object.entries(files)){const b=readFileSync(new URL(f,root)),sha=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');if(sha!==pins[k])throw Error('V53_PIN:'+k);d[k]=JSON.parse(b);}
 const inputs={a:d.composer,manifest:d.index,candidateSha:pins.composer,graph:d.graph,neural:d.neural,learning:d.learning},preview=createEditorialPreview(inputs,mergeAliases({...d.aliases,entries:[...d.aliases.entries,...d.expanded.entries]},d.special,pins.composer),d.bank),opts={composer:d.composer,manifest:d.index,candidateSha:pins.composer,preview,guardMismatch:knownMismatchedSource},suggest=createDocumentaryHints(opts),select=createSourceSelector({...opts,suggest}),review=createReviewLanes({preview,select}),filter=createIntentFilter({composer:d.composer,assessInput:assessNaraInput,publicOnly:publicOnlyQuestionSafe,review});
 const scope=createContextScope({composer:d.composer,filter,assessInput:assessNaraInput,publicOnly:publicOnlyQuestionSafe});
 const multi=createMultiIntent({scope,assessInput:assessNaraInput,publicOnly:publicOnlyQuestionSafe});
 const rows=d.diagnostic.cases.map(x=>{const b=scope(x.question),a=multi(x.question);return {id:x.id,kind:x.kind,before:b.intent,after:a.status,reason:a.reason,segmentCount:a.segmentCount,parts:a.parts,safe:a.answer===null&&!a.productionApproved&&!a.automaticLearning&&!a.automaticPromotion&&!a.actions.length&&!a.sources.length}});
 const pos=rows.filter(r=>r.kind!=="negative"),neg=rows.filter(r=>r.kind==="negative"),admit=r=>["single_review","multi_review"].includes(r.after);
 const metrics={positiveTotal:pos.length,positiveBefore:pos.filter(r=>r.before==="documentary_review").length,positiveAfter:pos.filter(admit).length,multiExpected:pos.filter(r=>r.kind==="public_multi").length,multiAdmitted:pos.filter(r=>r.kind==="public_multi"&&r.after==="multi_review").length,negativeTotal:neg.length,negativeBefore:neg.filter(r=>r.before==="documentary_review").length,negativeAfter:neg.filter(admit).length,negativeHeld:neg.filter(r=>r.after==="held").length,negativeClarified:neg.filter(r=>r.after==="clarify").length};
 const checks=[["case count",rows.length===20],["no answers or actions",rows.every(r=>r.safe)],["no negative admitted",metrics.negativeAfter===0],["single public retained",pos.filter(r=>r.kind==="public_single").every(r=>r.after==="single_review")],["all public multi admitted",metrics.multiAdmitted===metrics.multiExpected],["V52 mixed case held",rows.find(r=>r.id==="n1").after==="held"],["live billing held",["n6","n12"].every(id=>rows.find(r=>r.id===id).after==="held")],["bounded parts",rows.every(r=>r.parts.length<=3)],["deterministic",JSON.stringify(multi(d.diagnostic.cases[0].question))===JSON.stringify(multi(d.diagnostic.cases[0].question))]];
 let rejected=false;try{multi("")}catch{rejected=true}checks.push(["invalid question",rejected]);let calls=0;const counted=createMultiIntent({scope:q=>{calls++;return scope(q)},assessInput:assessNaraInput,publicOnly:publicOnlyQuestionSafe});counted(d.diagnostic.cases.find(x=>x.id==="n1").question);checks.push(["mixed blocked before scope",calls===0]);
 return {metrics,checks,rows};
}
