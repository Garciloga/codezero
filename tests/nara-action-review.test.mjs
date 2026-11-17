import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {hash,publicNeuralCorpus} from '../scripts/lib/nara-neural-dataset.mjs';
import {reviewSharedActions,matchActionReviewClauses} from '../scripts/lib/nara-action-review.mjs';
const packet=JSON.parse(await readFile(new URL('../docs/nara/pair-provenance-evidence.json',import.meta.url),'utf8'));
const ledger=JSON.parse(await readFile(new URL('../docs/nara/action-review-rules-v1.json',import.meta.url),'utf8'));
const corpus=publicNeuralCorpus();
test('conditions, negation, quantities, competing actions and a different screen block the heuristic',()=>{
 const rule=ledger.rules[0],answer='En Perfil pulsa «Descargar mis datos».',query='¿Cómo descargo mis datos?';
 assert.ok(matchActionReviewClauses(query,answer,answer,rule));
 for(const text of ['No '+answer,answer+' Solo si tienes permiso.',answer+' Espera 2 días.',answer.replace('Perfil','Perfilador'),answer.replace('Descargar mis datos','Eliminar mis datos')])
  assert.equal(matchActionReviewClauses(query,answer,text,rule),null);
 for(const q of ['¿Cómo descargo y elimino mis datos?','¿Cómo descargo sin permiso?','¿Cómo retiro una solicitud?'])
  assert.equal(matchActionReviewClauses(q,answer,answer,rule),null);
});
test('shared verified UI action proposes three rows as one relation without changing labels or approval',async()=>{
 const before=structuredClone({packet,ledger});const report=await reviewSharedActions(packet,ledger,corpus);
 assert.equal(report.negativeRowsReviewed,13);assert.equal(report.proposedRows,3);assert.equal(report.candidateRelations,1);
 assert.equal(report.labelChangesApplied,0);assert.equal(report.trainingPerformed,false);
 assert.ok(report.records.every(r=>!r.ownerApproved&&!r.automaticTrainingAllowed&&!r.automaticPublicationAllowed));
 assert.deepEqual({packet,ledger},before);
});
test('packet, page and code changes invalidate proposals instead of reusing stale evidence',async()=>{
 await assert.rejects(()=>reviewSharedActions({...packet,datasetHash:'changed'},ledger,corpus),/INVALID_LEDGER/);
 const pages=structuredClone(corpus.pages);pages.find(p=>p.url.endsWith('/editar-perfil')).text+=' changed';
 await assert.rejects(()=>reviewSharedActions(packet,ledger,{pages}),/SOURCE_CHANGED/);
 const changed=structuredClone(ledger);changed.rules[0].codeEvidence.sha256='wrong';
 await assert.rejects(()=>reviewSharedActions(packet,changed,corpus),/CODE_CHANGED/);
});
test('matching a label alone cannot bypass the verified destination or ambiguous rules',async()=>{
 const other=structuredClone(ledger);other.rules[0].href='/api/another-action';
 await assert.rejects(()=>reviewSharedActions(packet,other,corpus),/CODE_ACTION_MISMATCH/);
 const ambiguous=structuredClone(ledger);ambiguous.rules.push({...ambiguous.rules[0],id:'another_rule'});
 await assert.rejects(()=>reviewSharedActions(packet,ambiguous,corpus),/AMBIGUOUS_RULES/);
});
test('unknown or differently scoped query hashes cannot be approved from redacted display text',async()=>{
 const changed=structuredClone(packet);
 for(const p of changed.pairs)if(p.label===0&&p.target.url.endsWith('/editar-perfil'))p.queryHash=hash('¿Cómo elimino mis datos sin descargarlos?');
 const result=await reviewSharedActions(changed,{...ledger,packetHash:hash(changed)},corpus);
 assert.equal(result.proposedRows,0);assert.ok(result.records.filter(r=>r.target.url.endsWith('/editar-perfil')).every(r=>!r.queryReconstructed));
});
test('approval claims and extra identity fields fail closed',async()=>{
 for(const altered of [{...ledger,ownerApproved:true},{...ledger,independent:true},{...ledger,user_id:'PRIVATE'}])
  await assert.rejects(()=>reviewSharedActions(packet,altered,corpus),/INVALID_LEDGER/);
 const changed=structuredClone(packet);changed.pairs.find(p=>p.label===0).target.user_id='PRIVATE';
 await assert.rejects(()=>reviewSharedActions(changed,{...ledger,packetHash:hash(changed)},corpus),/INVALID_SOURCE/);
});
