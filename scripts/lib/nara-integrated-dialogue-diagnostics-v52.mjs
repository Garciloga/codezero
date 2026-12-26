import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createEditorialPreview} from './nara-editorial-v13.mjs';
import {mergeAliases} from './nara-specialist-v16.mjs';
import {createDocumentaryHints} from './nara-documentary-hints-v46.mjs';
import {createSourceSelector} from './nara-source-selection-v47.mjs';
import {createReviewLanes} from './nara-review-lanes-v48.mjs';
import {createContextScope} from './nara-context-scope-v51.mjs';
import {createClarificationFlow} from './nara-clarification-v50.mjs';
import {createIntegratedDialogue} from './nara-integrated-dialogue-v52.mjs';
import {createIntentFilter} from './nara-intent-filter-v49.mjs';
import {knownMismatchedSource} from '../../lib/nara/known-mismatched-question-sources.mjs';
import {normalizeText} from '../../lib/nara/site-brain.mjs';
import {assessNaraInput} from '../../lib/nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from '../../lib/nara/site-question-scope.mjs';
const files={"composer":"answers-v11-candidate.json","index":"v42-index-comparison.json","graph":"semantic-v8-candidate.json","neural":"neural-intents-v7-candidate.json","learning":"learning-v10-candidate.json","aliases":"v13-editorial-paraphrases.json","special":"v16-specialized-aliases.json","expanded":"v43-editorial-candidates.json","bank":"customer-questions-1000.json","diagnostic":"v52-dialogue-scenarios.json"},pins={"composer":"be1996bfddaa753f1ed05fd1c021439f42012441","index":"92eab1b50d44c9ca71c4084ed7d6bbbcd34ce6a5","graph":"3457dea4271dfc8bcd9d5e984e3a5254d48a9c1f","neural":"f151ec627bbec2290d53614ed2f5fec3a2bd04e1","learning":"7fc1090126dde04c13a5ca484b29e994fa8dd74c","aliases":"5dfb70e93ee44ebe00c5ab7b1bbafd8d69974f5e","special":"68e2d71833be9afa9927c0323d5bbfdd92ac5072","expanded":"1a0be8fc657a4ed5f1d764ae661c9c4448853c66","bank":"5fdf2b05c3d961f2fa2fa6b925b446042678c5b4","diagnostic":"056edf21f6ed94fd91da1843508ddc60f70c5e61"};
export function evaluateIntegratedDialogue(){
 const d={},root=new URL('../../docs/nara/',import.meta.url);
 for(const [k,f] of Object.entries(files)){const b=readFileSync(new URL(f,root)),sha=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');if(sha!==pins[k])throw Error('V52_PIN:'+k);d[k]=JSON.parse(b);}
 const inputs={a:d.composer,manifest:d.index,candidateSha:pins.composer,graph:d.graph,neural:d.neural,learning:d.learning},preview=createEditorialPreview(inputs,mergeAliases({...d.aliases,entries:[...d.aliases.entries,...d.expanded.entries]},d.special,pins.composer),d.bank),opts={composer:d.composer,manifest:d.index,candidateSha:pins.composer,preview,guardMismatch:knownMismatchedSource},suggest=createDocumentaryHints(opts),select=createSourceSelector({...opts,suggest}),review=createReviewLanes({preview,select}),filter=createIntentFilter({composer:d.composer,assessInput:assessNaraInput,publicOnly:publicOnlyQuestionSafe,review});
 const scope=createContextScope({composer:d.composer,filter,assessInput:assessNaraInput,publicOnly:publicOnlyQuestionSafe});
 const make=clock=>createIntegratedDialogue({composer:d.composer,scope,createClarificationFlow,assessInput:assessNaraInput,publicOnly:publicOnlyQuestionSafe,session:"synthetic_V52",clock});
 let time=1000;const flow=make(()=>time),q=question=>flow.dispatch({kind:"question",question}),choose=(r,choice)=>flow.dispatch({kind:"choice",expectedRevision:r.revision,choice}),all=[];
 const cases=d.diagnostic.cases.map(x=>{const a=q(x.question),b=choose(a,x.choice),c=q(x.followup),replay=choose(a,x.choice);all.push(a,b,c,replay);return {id:x.id,start:a.status,choice:b.status,followup:c.status,replay:replay.status,followupExpected:scope(x.followup).intent};});
 const direct=d.diagnostic.direct.map(question=>{const r=q(question);all.push(r);return {question,status:r.status,scope:scope(question).intent};});
 const a=q("¿Dónde encuentro esa opción que me falta?");time+=300000;const expired=choose(a,"absence"),b=q("¿Dónde encuentro esa opción que me falta?"),cancel=choose(b,"cancel"),c=q("¿Dónde encuentro esa opción que me falta?"),invalid=choose(c,"private_data"),replayed=choose(c,"absence"),e=q("¿Dónde encuentro esa opción que me falta?"),newQuestion=q("¿Cómo solicito horas extra?"),superseded=choose(e,"absence");
 all.push(a,expired,b,cancel,c,invalid,replayed,e,newQuestion,superseded);
 const checks=[["six conversations",cases.length===6],["six direct questions",direct.length===6],["topic selections",cases.filter(x=>x.id!=="s4").every(x=>x.choice==="topic_selected")],["billing confirmation",cases.find(x=>x.id==="s4").choice==="documentary_review_only"],["fresh followups",cases.every(x=>x.followup===(x.followupExpected==="hold"?"held":x.followupExpected==="documentary_review"?"documentary_review_only":"clarification_required"))],["replay rejected",cases.every(x=>x.replay==="stale_or_missing_context")],["no answers or actions",all.every(x=>x.answer===null&&x.sources.length===0&&x.actions.length===0&&!x.productionApproved&&!x.automaticPromotion&&!x.automaticLearning)],["expiry",expired.status==="expired"],["cancel",cancel.status==="cancelled"],["invalid choice consumed",invalid.status==="invalid_topic"&&replayed.status==="stale_or_missing_context"],["new question invalidates",superseded.status==="stale_or_missing_context"],["no raw question in outputs",all.every(x=>!Object.hasOwn(x,"question"))]];
 let rejected=false;try{flow.dispatch({kind:"choice",expectedRevision:1,choice:"absence",permission:true})}catch{rejected=true}checks.push(["extra fields rejected",rejected]);
 time--;rejected=false;try{q("¿Cómo solicito horas extra?")}catch{rejected=true}checks.push(["clock rollback",rejected]);
 return {checks,cases,direct,totalOutputs:all.length};
}
