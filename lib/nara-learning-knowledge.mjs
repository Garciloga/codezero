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
export function recordNaraEditorialDecision(proposal,review){
  if(!proposal||proposal.status!=='pending_review'||!review||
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
  if(!Array.isArray(proposals))return Object.freeze({pending:0,invalid:0});
  return Object.freeze({pending:proposals.filter(p=>p?.status==='pending_review').length,
    invalid:proposals.filter(p=>p?.status!=='pending_review').length});
}
