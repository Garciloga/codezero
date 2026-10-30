// Offline Git-blob integrity check for reviewed Nara knowledge proposals.
// This only checks that the provided file bytes match the pinned SHA and proposal digest.
// It does NOT prove the documentation is factually correct, authorize reviewers, or publish.
import {createHash} from 'node:crypto';
import {createNaraKnowledgeProposal} from './nara-learning-knowledge.mjs';

const SHA=/^[a-f0-9]{40}$/;
const DATE=/^\d{4}-\d{2}-\d{2}$/;
const MAX_SOURCE_BYTES=1024*1024;
const MAX_EVIDENCE_AGE_DAYS=30;
const fail=(reason)=>Object.freeze({sourceMatches:false,scope:'git-blob-integrity-only',
  reasons:Object.freeze([reason]),mayPublish:false});
function parseDate(value){
 if(typeof value!=='string'||!DATE.test(value))return null;
 const time=Date.parse(value+'T00:00:00Z');
 if(!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==value)return null;
 return time;
}
// file = { path: exact Git-tracked repository-relative path, content: UTF-8 text }
// checkedOn = UTC calendar date supplied by the running trusted QA process.
export function auditNaraKnowledgeSource(proposal,file,checkedOn){
 if(!proposal||typeof proposal!=='object'||proposal.status!=='pending_review'||
   typeof proposal.evidence?.sourcePath!=='string'||
   typeof proposal.evidence?.sourceSha!=='string'||
   !SHA.test(proposal.evidence.sourceSha)||
   typeof proposal.digest!=='string'||!/^[a-f0-9]{64}$/.test(proposal.digest))
   return fail('invalid-proposal');
 // Recreate the immutable candidate to detect edited fields or hashes.
 const recomputed=createNaraKnowledgeProposal({
   id:proposal.id,question:proposal.question,answer:proposal.answer,
   category:proposal.category,keywords:proposal.keywords,
   sourcePath:proposal.evidence.sourcePath,sourceSha:proposal.evidence.sourceSha,
   verifiedOn:proposal.evidence.verifiedOn
 });
 if(!recomputed||recomputed.digest!==proposal.digest)return fail('proposal-content-drift');
 const checked=parseDate(checkedOn),reviewDate=parseDate(proposal.evidence.verifiedOn);
 if(checked===null||reviewDate===null||checked<reviewDate)return fail('invalid-check-date');
 if(checked-reviewDate>MAX_EVIDENCE_AGE_DAYS*86400000)return fail('review-too-old');
 if(!file||typeof file!=='object'||file.path!==proposal.evidence.sourcePath)
   return fail('different-source-path');
 if(typeof file.content!=='string')return fail('missing-source-content');
 const bytes=Buffer.byteLength(file.content,'utf8');
 if(bytes<1||bytes>MAX_SOURCE_BYTES||file.content.includes('\0'))
   return fail('invalid-source-content');
 // Git blob SHA-1 is SHA1("blob <byte-length>\0" + bytes); identical to the
 // SHA advertised by GitHub for a file's Git blob (not a commit SHA).
 const contentSha=createHash('sha1').update('blob '+bytes+'\0')
   .update(file.content,'utf8').digest('hex');
 if(contentSha!==proposal.evidence.sourceSha)return fail('source-content-drift');
 return Object.freeze({sourceMatches:true,scope:'git-blob-integrity-only',
   reasons:Object.freeze([]),mayPublish:false});
}
