import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createNaraKnowledgeProposal} from '../lib/nara-learning-knowledge.mjs';
import {auditNaraKnowledgeSource} from '../lib/nara-learning-evidence.mjs';

const path='docs/nara-knowledge-audit-20261030.md';
const content=readFileSync(new URL('../'+path,import.meta.url),'utf8');
const actualGitBlobSha=createHash('sha1').update('blob '+Buffer.byteLength(content,'utf8')+'\0')
 .update(content,'utf8').digest('hex');
const base={
 id:'support-verified-guide',question:'¿Cómo preparar un caso de soporte?',
 answer:'Describe el error sin datos privados y revisa el formulario antes de enviar.',
 category:'Problemas técnicos',keywords:['soporte','ticket'],
 sourcePath:path,sourceSha:actualGitBlobSha,verifiedOn:'2026-10-30'
};
const make=overrides=>createNaraKnowledgeProposal({...base,...overrides});
test('Byte-exact Git source and proposal fingerprint are accepted only as source integrity',()=>{
 const proposal=make({});
 const result=auditNaraKnowledgeSource(proposal,{path,content},'2026-10-30');
 assert.equal(result.sourceMatches,true,JSON.stringify(result.reasons));
 assert.equal(result.mayPublish,false);
 assert.equal(result.scope,'git-blob-integrity-only');
 assert.equal(Object.hasOwn(result,'content'),false);
 assert.equal(Object.hasOwn(result,'answer'),false);
 assert.equal(Object.isFrozen(result),true);
});
test('Modified source, misleading SHA and wrong path fail closed',()=>{
 const proposal=make({});
 assert.deepEqual(auditNaraKnowledgeSource(proposal,{path,content:content+' '},'2026-10-30').reasons,['source-content-drift']);
 assert.deepEqual(auditNaraKnowledgeSource(proposal,{path:'docs/other.md',content},'2026-10-30').reasons,['different-source-path']);
 assert.deepEqual(auditNaraKnowledgeSource(make({sourceSha:'f'.repeat(40)}),{path,content},'2026-10-30').reasons,['source-content-drift']);
});
test('Unreviewed, aged, future and malformed dates are rejected',()=>{
 const proposal=make({});
 for(const day of ['2026-10-29','2026-12-01','2026-02-31','not-a-date'])
   assert.equal(auditNaraKnowledgeSource(proposal,{path,content},day).sourceMatches,false);
 assert.equal(auditNaraKnowledgeSource({...proposal,status:'approved'},{path,content},'2026-10-30').sourceMatches,false);
});
test('Tampered questions, answers, keywords or fingerprints cannot reuse previous approval',()=>{
 const proposal=make({});
 for(const edited of [
   {...proposal,answer:proposal.answer+' Otra frase.'},
   {...proposal,question:'¿Cómo cambiar esta consulta de forma distinta?'},
   {...proposal,keywords:['cambio']},
   {...proposal,digest:'0'.repeat(64)}
 ])assert.equal(auditNaraKnowledgeSource(edited,{path,content},'2026-10-30').sourceMatches,false);
});
test('Refuses missing, binary, oversized or invalid source bytes without echoing private text',()=>{
 const proposal=make({});
 for(const value of [null,'not an object',{path,content:''},
   {path,content:'X'.repeat(1024*1024+1)},{path,content:'abc\0def'}]){
   const result=auditNaraKnowledgeSource(proposal,value,'2026-10-30');
   assert.equal(result.sourceMatches,false);
   assert.equal(result.mayPublish,false);
   assert.ok(!JSON.stringify(result).includes('abc'));
 }
});
