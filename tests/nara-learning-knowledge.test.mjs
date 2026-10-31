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
 assert.deepEqual(naraKnowledgeQueueStats([result,null]),{pending:1,duplicates:0,invalid:1});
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

test('A copied checksum cannot authorize edited content or source metadata',()=>{
 const proposal=createNaraKnowledgeProposal(base);
 const review={decision:'approve',reviewerId:'qa-team',expectedDigest:proposal.digest,reviewedOn:'2026-10-30'};
 const tampered=[
  {...proposal,answer:'La respuesta fue reemplazada por otra guía aún no verificada y mucho más larga.'},
  {...proposal,question:'¿Cómo cambiar una factura sin consultar a soporte?'},
  {...proposal,category:'Cuenta y acceso'},
  {...proposal,keywords:['nuevo dato']},
  {...proposal,evidence:{...proposal.evidence,sourcePath:'docs/other-guide.md'}},
  {...proposal,evidence:{...proposal.evidence,sourceSha:'b'.repeat(40)}},
  {...proposal,evidence:{...proposal.evidence,verifiedOn:'2026-10-29'}},
  {...proposal,answer:'El cliente informó su correo alguien@example.org y pide una respuesta.'},
  {...proposal,userId:'00000000-0000-4000-8000-000000000010'},
  {...proposal,evidence:{...proposal.evidence,ticketId:789}},
  {...proposal,digest:'f'.repeat(64)}
 ];
 for(const forged of tampered){
   assert.equal(recordNaraEditorialDecision(forged,review),null);
   assert.deepEqual(naraKnowledgeQueueStats([forged]),{pending:0,duplicates:0,invalid:1});
 }
 assert.equal(recordNaraEditorialDecision(proposal,review)?.decision,'approve');
});
test('The pending knowledge queue excludes duplicates without leaking any proposal text',()=>{
 const first=createNaraKnowledgeProposal(base);
 const second=createNaraKnowledgeProposal({...base,id:'support-another-guide',
   question:'¿Cómo corregir un problema técnico en el navegador?'});
 const result=naraKnowledgeQueueStats([first,first,{...first,keywords:[...first.keywords]},second,second,null]);
 assert.deepEqual(result,{pending:2,duplicates:3,invalid:1});
 assert.equal(JSON.stringify(result).includes(first.question),false);
 assert.equal(JSON.stringify(result).includes(first.digest),false);
 assert.equal(Object.isFrozen(result),true);
});
test('Malformed or empty queues fail closed and do not claim publication',()=>{
 assert.deepEqual(naraKnowledgeQueueStats(null),{pending:0,duplicates:0,invalid:0});
 assert.deepEqual(naraKnowledgeQueueStats([{status:'pending_review',digest:'a'.repeat(64)}]),
   {pending:0,duplicates:0,invalid:1});
 const proposal=createNaraKnowledgeProposal(base);
 const decision=recordNaraEditorialDecision(proposal,{decision:'approve',reviewerId:'qa-team',
   expectedDigest:proposal.digest,reviewedOn:'2026-10-30'});
 assert.equal(decision.publication,'requires-separate-verified-release');
 assert.equal(Object.hasOwn(decision,'answer'),false);
});
