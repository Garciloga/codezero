// Author assessment only. Never changes model answers, evaluation labels or approval.
import {readFile,realpath} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep} from 'node:path';
import {hash} from './nara-neural-dataset.mjs';
import {normalizeText} from '../../lib/nara/site-brain.mjs';
import {assessNaraInput} from '../../lib/nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from '../../lib/nara/site-question-scope.mjs';
import {publicSiteTextSafe} from '../../lib/nara/site-evidence-safety.mjs';
const onlyKeys=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(key=>keys.includes(key));
export function reviewPacketFingerprint(report){
 return hash({corpusHash:report.corpusHash,primaryWeightsHash:report.primaryWeightsHash,
  supplementalWeightsHash:report.supplementalWeightsHash,pairRanker:report.pairRanker,
  cases:report.records.map(r=>({id:r.id,questionHash:hash(normalizeText(r.question)),answerHash:r.answerHash,sourcesHash:r.sourcesHash,
   actualPageHash:r.actual?.pageHash??null,expected:r.expected.map(e=>({url:e.url,faqIndex:e.faqIndex,pageHash:e.pageHash,textHash:hash(e.text)}))})).sort((a,b)=>a.id.localeCompare(b.id))});
}
async function confinedFile(path,root,scope){
 const base=await realpath(root),candidate=await realpath(resolve(base,path)),local=relative(base,candidate);
 if(isAbsolute(local)||local==='..'||local.startsWith('..'+sep)||!scope.test(local.split(sep).join('/')))
  throw Error('AUTHOR_REVIEW_PATH_OUTSIDE_SCOPE');
 return candidate;
}
export async function readAuthorAssessmentLedger(path,root=process.cwd()){
 const file=await confinedFile(path,root,/^docs\/nara\/[a-zA-Z0-9_.-]+\.json$/);
 return JSON.parse(await readFile(file,'utf8'));
}
export async function verifyCodeEvidence(evidence,root){
 if(!onlyKeys(evidence,['path','sha256','startLine','endLine','text'])||typeof evidence.path!=='string')throw Error('AUTHOR_REVIEW_CODE_EVIDENCE_INVALID');
 const file=await confinedFile(evidence.path,root,/^(?:app|lib)\/.+\.(?:tsx?|mjs)$/);
 const text=await readFile(file,'utf8'),lines=text.split('\n');
 if(hash(text)!==evidence.sha256||!Number.isInteger(evidence.startLine)||!Number.isInteger(evidence.endLine)||
  evidence.startLine<1||evidence.endLine<evidence.startLine||evidence.endLine>lines.length||
  lines.slice(evidence.startLine-1,evidence.endLine).join('\n')!==evidence.text||!publicSiteTextSafe(evidence.text))
  throw Error('AUTHOR_REVIEW_CODE_CHANGED');
 return {text};
}
export async function attachAuthorAssessments(report,ledger,{root=process.cwd()}={}){
 if(!onlyKeys(ledger,['version','author','ownerApproved','packetFingerprint','records','limitation'])||!onlyKeys(ledger.author,['kind','independent'])||ledger?.version!=='nara-author-assessments-v1'||ledger.author?.kind!=='codex_author'||ledger.author.independent!==false||
  ledger.ownerApproved!==false||ledger.packetFingerprint!==reviewPacketFingerprint(report)||!Array.isArray(ledger.records)||
  ledger.records.some(r=>!onlyKeys(r,['id','finding','rationale','ownerApproved','recommendation','codeEvidence']))||
  new Set(ledger.records.map(r=>r.id)).size!==ledger.records.length)throw Error('AUTHOR_REVIEW_LEDGER_INVALID');
 const rows=new Map(report.records.map(r=>[r.id,r])),assessed=new Map();
 for(const entry of ledger.records){
  const row=rows.get(entry.id);
  if(!row||row.id!==hash(normalizeText(row.question)))throw Error('AUTHOR_REVIEW_UNKNOWN_CASE');
  if(!assessNaraInput(row.question).allowed||!publicOnlyQuestionSafe(row.question))throw Error('AUTHOR_REVIEW_UNSAFE_CASE');
  if(!['supported_alternative','incomplete_answer'].includes(entry.finding)||typeof entry.rationale!=='string'||
    !publicSiteTextSafe(entry.rationale)||!Array.isArray(entry.codeEvidence)||!entry.codeEvidence.length||entry.ownerApproved!==false)
   throw Error('AUTHOR_REVIEW_ASSESSMENT_INVALID');
  for(const proof of entry.codeEvidence)await verifyCodeEvidence(proof,root);
  if(entry.finding==='incomplete_answer'){
   if(!onlyKeys(entry.recommendation,['action','origin','url','text'])||entry.recommendation?.action!=='replace_with_literal'||entry.recommendation.origin!=='annotated_public_quote_reviewed_against_code'||
    !row.expected.some(e=>e.url===entry.recommendation.url&&e.text===entry.recommendation.text))throw Error('AUTHOR_REVIEW_REPLACEMENT_NOT_LITERAL');
  }else if(!onlyKeys(entry.recommendation,['action'])||entry.recommendation?.action!=='keep_current'||entry.recommendation.text!==undefined)
   throw Error('AUTHOR_REVIEW_KEEP_MUST_NOT_REWRITE');
  assessed.set(entry.id,{...entry,authorKind:'codex_author',independent:false,reviewStatus:'owner_pending',
   automaticApplicationAllowed:false,automaticTrainingAllowed:false,automaticPublicationAllowed:false});
 }
 return {...report,authorReview:{version:ledger.version,ledgerHash:hash(ledger),packetFingerprint:ledger.packetFingerprint,
  assessed:assessed.size,supportedAlternatives:ledger.records.filter(r=>r.finding==='supported_alternative').length,
  proposedReplacements:ledger.records.filter(r=>r.finding==='incomplete_answer').length,
  ownerPending:report.records.length,independentReviewExecuted:false,ownerApproved:false},
  records:report.records.map(row=>({...row,...(assessed.has(row.id)?{authorAssessment:assessed.get(row.id)}:{})}))};
}
