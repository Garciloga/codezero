import test from 'node:test';
import assert from 'node:assert/strict';
import {createNaraKnowledgeProposal,recordNaraEditorialDecision,naraKnowledgeQueueStats,naraKnowledgePrivacyFlags} from '../lib/nara-learning-knowledge.mjs';
const base={
  id:'support-verified-guide',question:'¿Cómo preparar un caso de soporte?',
  answer:'Describe el error sin datos privados y revisa el formulario antes de enviar.',
  category:'Problemas técnicos',keywords:['soporte','ticket'],
  sourcePath:'docs/nara-knowledge-audit-20261030.md',
  sourceSha:'a'.repeat(40),verifiedOn:'2026-10-30'
};
test('Valid evidence becomes review proposal, never public article',()=>{
 const result=createNaraKnowledgeProposal(base);
 assert.equal(result?.status,'pending_review');
 assert.match(result.digest,/^[a-f0-9]{64}$/);
 assert.equal(result.evidence.sourceSha,'a'.repeat(40));
 assert.equal(Object.isFrozen(result),true);
 assert.deepEqual(naraKnowledgeQueueStats([result,null]),{pending:1,invalid:1});
});
test('No source provenance or unknown category cannot become knowledge',()=>{
 for(const input of [{...base,sourceSha:'unknown'}, {...base,sourcePath:'../../secrets'},
 {...base,category:'Admin'}, {...base,verifiedOn:'2026-02-31'},
 {...base,keywords:['ok']},{...base,answer:'short'}]){
   assert.equal(createNaraKnowledgeProposal(input),null);
 }
});
test('Reject user identifiers, possible contact details, and credentials',()=>{
 for(const text of [
  'Contacta a someone@example.org para ayudarte con tu solicitud.',
  'Cliente 00000000-0000-4000-8000-000000000001 no puede ingresar.',
  'Ve a https://external.example.org para enviar tus datos.',
  'La clave: '+['placeholder','-secret'].join('')+' dejó de funcionar.'
 ])assert.equal(createNaraKnowledgeProposal({...base,answer:text}),null);
 assert.ok(naraKnowledgePrivacyFlags(['someone@example.org']).includes('email'));
});
test('Editorial decision needs correct content fingerprint and reviewer fields',()=>{
 const proposal=createNaraKnowledgeProposal(base);
 assert.equal(recordNaraEditorialDecision(proposal,{decision:'approve',reviewerId:'qa-team',expectedDigest:'a'.repeat(64),reviewedOn:'2026-10-30'}),null);
 const review=recordNaraEditorialDecision(proposal,{decision:'approve',reviewerId:'qa-team',expectedDigest:proposal.digest,reviewedOn:'2026-10-30'});
 assert.equal(review.publication,'requires-separate-verified-release');
 assert.equal(review.decision,'approve');
 assert.equal(Object.hasOwn(review,'answer'),false);
 assert.equal(recordNaraEditorialDecision(proposal,{decision:'approve',reviewerId:'qa-team',expectedDigest:proposal.digest,reviewedOn:'2026-10-29'}),null);
});
