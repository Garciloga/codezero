// Nara 0.3: offline knowledge intake. This file never publishes articles or queries user data.
// A proposal is untrusted text until editorial review and a separate code/deployment gate.
import {createHash} from 'node:crypto';
import {inspectNaraSensitiveDetails} from './nara-privacy-check.mjs';

const ID=/^[a-z][a-z0-9-]{5,63}$/;
const PATH=/^(docs|lib|app)\/[a-zA-Z0-9_./-]{3,240}$/;
const SHA=/^[a-f0-9]{40}$/i;
const DATE=/^\d{4}-\d{2}-\d{2}$/;
const CATEGORIES=new Set([
  'Cuenta y acceso','Aprendizaje y progreso','Planes y facturación',
  'Problemas técnicos','Práctica ejecutable','Privacidad y datos',
  'Certificados','Tutor IA','Equipos y compañías'
]);
const EMAIL=/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const UUID=/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
const URL=/\b(?:https?:\/\/|www\.)[^\s]+/i;
const PHONE=/(?:\+?\d[\s().-]*){10,15}/;
function trim(value,max){
  return typeof value==='string'&&value.trim().length<=max?value.trim():null;
}
export function naraKnowledgePrivacyFlags(values){
  if(!Array.isArray(values))return ['invalid-input'];
  const text=values.join('\n');
  const flags=[];
  if(EMAIL.test(text))flags.push('email');
  if(UUID.test(text))flags.push('identifier');
  if(URL.test(text))flags.push('external-link');
  if(PHONE.test(text))flags.push('possible-phone');
  for(const value of values){
    if(typeof value!=='string'||value.length>280){flags.push('overlong');continue;}
    if(inspectNaraSensitiveDetails([value]).length)flags.push('sensitive');
  }
  return [...new Set(flags)];
}
export function createNaraKnowledgeProposal(input){
  if(!input||typeof input!=='object'||Array.isArray(input))return null;
  const id=trim(input.id,64),question=trim(input.question,180),
    answer=trim(input.answer,280),category=trim(input.category,70),
    sourcePath=trim(input.sourcePath,245),sourceSha=trim(input.sourceSha,40),
    verifiedOn=trim(input.verifiedOn,10);
  if(!id||!ID.test(id)||!question||question.length<12||!answer||answer.length<20||
     !category||!CATEGORIES.has(category)||!sourcePath||!PATH.test(sourcePath)||
     sourcePath.includes('..')||!sourceSha||!SHA.test(sourceSha)||
     !verifiedOn||!DATE.test(verifiedOn)||Number.isNaN(Date.parse(verifiedOn+'T00:00:00Z'))||
     new Date(verifiedOn+'T00:00:00Z').toISOString().slice(0,10)!==verifiedOn)return null;
  const keywords=input.keywords;
  if(!Array.isArray(keywords)||keywords.length>8||
      keywords.some(k=>typeof k!=='string'||k.trim().length<3||k.trim().length>45))return null;
  const cleaned=[...new Set(keywords.map(k=>k.trim().toLowerCase()))];
  if(naraKnowledgePrivacyFlags([question,answer,...cleaned]).length)return null;
  const record={id,question,answer,category,keywords:cleaned,
    evidence:{sourcePath,sourceSha:sourceSha.toLowerCase(),verifiedOn}};
  const digest=createHash('sha256').update(JSON.stringify(record)).digest('hex');
  return Object.freeze({...record,keywords:Object.freeze(cleaned),
    evidence:Object.freeze(record.evidence),digest,status:'pending_review'});
}
// A proposal's checksum is not a signature or proof of source truth.
// Editorial decisions must re-check the exact canonical content, not only
// compare two caller-controlled digests. No account, tenant or ticket data.
function isUntamperedNaraKnowledgeProposal(proposal){
  if(!proposal || typeof proposal!=='object' || Array.isArray(proposal) ||
      proposal.status!=='pending_review' || typeof proposal.digest!=='string' ||
      !/^[a-f0-9]{64}$/.test(proposal.digest) ||
      !proposal.evidence || typeof proposal.evidence!=='object' ||
      Array.isArray(proposal.evidence))return false;
  const rebuilt=createNaraKnowledgeProposal({
    id:proposal.id, question:proposal.question, answer:proposal.answer,
    category:proposal.category, keywords:proposal.keywords,
    sourcePath:proposal.evidence.sourcePath,
    sourceSha:proposal.evidence.sourceSha,
    verifiedOn:proposal.evidence.verifiedOn
  });
  if(!rebuilt || rebuilt.digest!==proposal.digest)return false;
  // Canonical proposals only: extra fields could contain data that was never
  // checked by the sanitization gate.
  const keys=Object.keys(proposal).sort().join(',');
  const evidenceKeys=Object.keys(proposal.evidence).sort().join(',');
  return keys==='answer,category,digest,evidence,id,keywords,question,status' &&
    evidenceKeys==='sourcePath,sourceSha,verifiedOn' &&
    proposal.id===rebuilt.id && proposal.question===rebuilt.question &&
    proposal.answer===rebuilt.answer && proposal.category===rebuilt.category &&
    proposal.evidence.sourcePath===rebuilt.evidence.sourcePath &&
    proposal.evidence.sourceSha===rebuilt.evidence.sourceSha &&
    proposal.evidence.verifiedOn===rebuilt.evidence.verifiedOn &&
    Array.isArray(proposal.keywords) &&
    JSON.stringify(proposal.keywords)===JSON.stringify(rebuilt.keywords);
}

export function recordNaraEditorialDecision(proposal,review){
  if(!isUntamperedNaraKnowledgeProposal(proposal)||!review||
     !['approve','reject'].includes(review.decision)||
     !review.reviewerId||typeof review.reviewerId!=='string'||
     !/^[a-z0-9_-]{3,80}$/i.test(review.reviewerId)||
     review.expectedDigest!==proposal.digest||
     typeof review.reviewedOn!=='string'||!DATE.test(review.reviewedOn))return null;
  const reviewedDate=Date.parse(review.reviewedOn+'T00:00:00Z');
  const sourceDate=Date.parse(proposal.evidence?.verifiedOn+'T00:00:00Z');
  if(!Number.isFinite(reviewedDate)||!Number.isFinite(sourceDate)||reviewedDate<sourceDate ||
     new Date(reviewedDate).toISOString().slice(0,10)!==review.reviewedOn)return null;
  // Records editorial intent only. Approval is NOT publication or proof of reviewer auth.
  return Object.freeze({id:proposal.id,digest:proposal.digest,decision:review.decision,
    reviewerId:review.reviewerId,reviewedOn:review.reviewedOn,
    publication:'requires-separate-verified-release'});
}
export function naraKnowledgeQueueStats(proposals){
  if(!Array.isArray(proposals))return Object.freeze({pending:0,duplicates:0,invalid:0});
  const seen=new Set();
  let pending=0,duplicates=0,invalid=0;
  for(const proposal of proposals){
    if(!isUntamperedNaraKnowledgeProposal(proposal)){invalid++;continue;}
    if(seen.has(proposal.digest)){duplicates++;continue;}
    seen.add(proposal.digest);
    pending++;
  }
  // Counts only. No raw knowledge text, reviewer identity, hashes or case metadata.
  return Object.freeze({pending,duplicates,invalid});
}
