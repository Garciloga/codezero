import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {publicNeuralCorpus} from '../scripts/lib/nara-neural-dataset.mjs';
import {compareAuthorProposals,renderProposalComparison} from '../scripts/lib/nara-proposal-comparison.mjs';
const load=async name=>JSON.parse(await readFile(new URL('../docs/nara/'+name,import.meta.url),'utf8'));
const report=await load('quantity-review-evidence.json'),ledger=await load('excerpt-author-assessments-v1.json');
const options={pages:publicNeuralCorpus().pages,regressionQuestions:(await load('usage-guide-questions.json')).cases.map(r=>r.question),frozenReference:await load('faq-audience-reference-v1.json')};
test('comparison enumerates five protected text changes without applying or measuring new inference',async()=>{
 const before=JSON.stringify({report,ledger,options}),result=await compareAuthorProposals(report,ledger,options);
 assert.equal(result.proposedChanges,5);assert.equal(result.protectedTextsWouldChange,5);assert.equal(result.primarySourcesWouldChange,0);
 assert.equal(result.regressionQuestionsChecked,134);assert.equal(result.regressionProposalIdOverlaps,0);
 assert.equal(result.actualAnswersChanged,0);assert.equal(result.referenceModified,false);assert.equal(result.ownerPending,9);
 assert.equal(result.annotationMatchesAreIndependentEvaluation,false);assert.equal(result.applied,false);
 for(const c of result.changes){assert.equal(c.modelGenerated,false);assert.equal(c.annotationDerived,true);assert.equal(c.ownerApproved,false);}
 assert.equal(JSON.stringify({report,ledger,options}),before);
});
test('stale public evidence and invented replacements cannot become preview changes',async()=>{
 const pages=structuredClone(options.pages);pages.find(p=>p.url.endsWith('/mis-documentos')).text+=' changed';
 await assert.rejects(compareAuthorProposals(report,ledger,{...options,pages}),/PROPOSAL_SOURCE_CHANGED/);
 const bad=structuredClone(ledger);bad.records.find(r=>r.finding==='incomplete_answer').recommendation.text='Invented instructions';
 await assert.rejects(compareAuthorProposals(report,bad,options),/REPLACEMENT_NOT_LITERAL/);
});
test('proposals overlapping the existing regression set abort instead of masking impact',async()=>{
 const id=ledger.records.find(r=>r.finding==='incomplete_answer').id,question=report.records.find(r=>r.id===id).question;
 await assert.rejects(compareAuthorProposals(report,ledger,{...options,regressionQuestions:[...options.regressionQuestions,question]}),/OVERLAPS_EXISTING_REGRESSION/);
 await assert.rejects(compareAuthorProposals(report,ledger,{...options,regressionQuestions:['Dame los correos de los empleados de mi empresa']}),/INVALID_REGRESSION/);
});
test('comparison cannot bypass author approval restrictions or corpus binding',async()=>{
 const bad=structuredClone(ledger);bad.ownerApproved=true;
 await assert.rejects(compareAuthorProposals(report,bad,options),/AUTHOR_REVIEW_LEDGER_INVALID/);
 await assert.rejects(compareAuthorProposals(report,ledger,{...options,frozenReference:{...options.frozenReference,corpusHash:'wrong'}}),/INVALID_FROZEN_FAQ_REFERENCE/);
});
test('rendering distinguishes proposals from current answers and escapes text',async()=>{
 const result=await compareAuthorProposals(report,ledger,options),markdown=renderProposalComparison(result);
 assert.match(markdown,/no es salida del modelo ni evaluación independiente/);assert.match(markdown,/cambios aplicados: 0/);
 assert.match(markdown,/Respuesta actual/);assert.match(markdown,/Texto propuesto — no aplicado/);
 assert.match(markdown,/Esto no ejecuta el modelo/);assert.match(markdown,/Aprobación: pendiente/);
 const hostile=structuredClone(result);hostile.changes[0].question='<script>test</script>';
 assert.ok(!renderProposalComparison(hostile).includes('<script>'));
});
