// Author proposal only: shared UI actions are not automatic semantic equivalence.
import {hash} from './nara-neural-dataset.mjs';
import {normalizeText} from '../../lib/nara/site-brain.mjs';
import {publicQuestionVariants} from './nara-public-query-variants.mjs';
import {verifyCodeEvidence} from './nara-author-review.mjs';
import {allowedNeuralPage} from '../../lib/nara/neural-features.mjs';
import {assessNaraInput} from '../../lib/nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from '../../lib/nara/site-question-scope.mjs';
const keys=(v,allowed)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>allowed.includes(k));
const escaped=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const restricted=text=>/\b(?:no|nunca|sin|solo|solamente|si|cuando|antes|despues|excepto|salvo|hasta|maximo|minimo|limite|requiere|requieres|requieren|necesita|necesitas|necesitan|necesario|necesaria|debe|debes|deben|permiso|permisos|autorizacion|administrador|administradores)\b|\d/.test(normalizeText(text));
function actionSentence(answer,rule){
 if(restricted(answer))return null;
 const hits=answer.split(/(?<=[.!?])\s+/).filter(s=>new RegExp('\\bpulsa\\s+«'+escaped(rule.label)+'»','i').test(s)&&new RegExp('^en (?:tu )?'+escaped(normalizeText(rule.scope))+'\\b').test(normalizeText(s)));
 return hits.length===1?hits[0]:null;
}
export function matchActionReviewClauses(query,targetAnswer,candidateAnswer,rule){
 if(!assessNaraInput(query).allowed||!publicOnlyQuestionSafe(query)||restricted(query)||/\by\b|\b(?:elimin\w*|borr\w*|cancel\w*|retir\w*|compr\w*)\b/.test(normalizeText(query))||
  !normalizeText(query).split(' ').some(t=>t.startsWith(rule.queryStem)))return null;
 // Require the literal object named by the button (e.g. "mis datos").
 // Sharing a download verb does not make other people's data the same action.
 const object=normalizeText(rule.label).split(' ').slice(1).join(' ');
 if(!object||!new RegExp('\\b'+escaped(object)+'\\b').test(normalizeText(query)))return null;
 const targetSentence=actionSentence(targetAnswer,rule),candidateSentence=actionSentence(candidateAnswer,rule);
 return targetSentence&&candidateSentence?{targetSentence,candidateSentence}:null;
}
export async function reviewSharedActions(packet,ledger,{pages,root=process.cwd()}={}){
 if(!keys(ledger,['version','packetHash','ownerApproved','independent','rules'])||ledger.version!=='nara-action-review-rules-v1'||ledger.packetHash!==hash(packet)||ledger.ownerApproved!==false||ledger.independent!==false||!Array.isArray(ledger.rules)||
  packet?.version!=='nara-training-pair-provenance-v1'||!Array.isArray(packet.pairs)||packet.pairs.some(p=>![0,1].includes(p.label)||!Number.isSafeInteger(p.count)||p.count<1))throw Error('ACTION_REVIEW_INVALID_LEDGER');
 const ids=new Set();
 for(const rule of ledger.rules){
  if(!keys(rule,['id','label','scope','queryStem','urls','href','codeEvidence'])||!/^[-a-z_]+$/.test(rule.id)||ids.has(rule.id)||
   !/^[\p{L} ]{3,80}$/u.test(rule.label)||!/^[\p{L} ]{3,40}$/u.test(rule.scope)||!/^[a-z]{3,20}$/.test(rule.queryStem)||
   !/^\/[a-zA-Z0-9/_-]+$/.test(rule.href)||!Array.isArray(rule.urls)||rule.urls.length<2||new Set(rule.urls).size!==rule.urls.length||
   rule.urls.some(url=>!/^https:\/\/garciloga\.com\/guias\/[a-z0-9-]+$/.test(url)))throw Error('ACTION_REVIEW_INVALID_RULE');
  ids.add(rule.id);await verifyCodeEvidence(rule.codeEvidence,root);
  const anchor=new RegExp('<a\\b[^>]*\\bhref=["\']'+escaped(rule.href)+'["\'][^>]*>\\s*'+escaped(rule.label)+'\\s*</a>');
  if(!anchor.test(rule.codeEvidence.text))throw Error('ACTION_REVIEW_CODE_ACTION_MISMATCH');
 }
 const literal=f=>{
  if(!keys(f,['url','faqIndex','question','answer','pageHash'])||!Number.isInteger(f.faqIndex)||f.faqIndex<0||typeof f.question!=='string'||typeof f.answer!=='string')throw Error('ACTION_REVIEW_INVALID_SOURCE');
  const page=pages.find(p=>p.url===f.url);
  if(!page||!allowedNeuralPage(page)||hash(page)!==f.pageHash||!page.text.includes(f.question+' '+f.answer))throw Error('ACTION_REVIEW_SOURCE_CHANGED');
 };
 const rows=[];
 for(const pair of packet.pairs.filter(p=>p.label===0)){
  literal(pair.target);literal(pair.candidate);
  if(!/^[a-f0-9]{64}$/.test(pair.queryHash)||!/^[a-f0-9]{64}$/.test(pair.featureHash))throw Error('ACTION_REVIEW_INVALID_PAIR_HASH');
  // Recover only known public question forms. Redaction cannot establish intent.
  const forms=[pair.target.question,normalizeText(pair.target.question).replace(/^(como|donde|que|puedo) /,''),...publicQuestionVariants(pair.target.question)];
  const query=forms.find(q=>hash(normalizeText(q))===pair.queryHash);
  const matches=[];
  if(query)for(const rule of ledger.rules){
   if(!rule.urls.includes(pair.target.url)||!rule.urls.includes(pair.candidate.url))continue;
   const clauses=matchActionReviewClauses(query,pair.target.answer,pair.candidate.answer,rule);
   if(clauses)matches.push({ruleId:rule.id,label:rule.label,href:rule.href,...clauses});
  }
  if(matches.length>1)throw Error('ACTION_REVIEW_AMBIGUOUS_RULES');
  rows.push({featureHash:pair.featureHash,queryHash:pair.queryHash,count:pair.count,target:pair.target,candidate:pair.candidate,
   queryReconstructed:!!query,result:matches.length?'propose_shared_action_review':'no_scoped_rule_match',proposal:matches[0]??null,
   independentReview:'pending',ownerApproved:false,labelChanged:false,automaticTrainingAllowed:false,automaticPublicationAllowed:false});
 }
 const proposed=rows.filter(r=>r.proposal);
 return {version:'nara-shared-action-review-v1',packetHash:hash(packet),rulesHash:hash(ledger),
  negativeRowsReviewed:rows.reduce((n,r)=>n+r.count,0),proposedRows:proposed.reduce((n,r)=>n+r.count,0),
  candidateRelations:new Set(proposed.map(r=>hash({target:r.target,candidate:r.candidate,rule:r.proposal.ruleId}))).size,
  labelChangesApplied:0,trainingPerformed:false,runtimeIntegrated:false,productionApproved:false,records:rows,
  limitation:'Author proposal based on an exact shared UI action, limited query forms and literal source evidence. Not independent approval, semantic equivalence certification or permission to train/publish.'};
}
