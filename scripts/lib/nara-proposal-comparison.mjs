// Counterfactual review only. Annotation-derived proposals are never model outputs.
import {attachAuthorAssessments} from './nara-author-review.mjs';
import {hash} from './nara-neural-dataset.mjs';
import {normalizeText} from '../../lib/nara/site-brain.mjs';
import {allowedNeuralPage} from '../../lib/nara/neural-features.mjs';
import {assessNaraInput} from '../../lib/nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from '../../lib/nara/site-question-scope.mjs';
import {validateFaqReference} from '../../lib/nara/faq-regression-reference.mjs';
export async function compareAuthorProposals(report,ledger,{pages,regressionQuestions,frozenReference,root=process.cwd()}){
 const reviewed=await attachAuthorAssessments(report,ledger,{root});
 validateFaqReference(frozenReference,{corpusHash:report.corpusHash});
 if(!Array.isArray(regressionQuestions)||!regressionQuestions.length||regressionQuestions.some(q=>
  !assessNaraInput(q).allowed||!publicOnlyQuestionSafe(q)))throw Error('PROPOSAL_COMPARISON_INVALID_REGRESSION');
 const regressionIds=new Set(regressionQuestions.map(q=>hash(normalizeText(q)))),changes=[];
 for(const row of reviewed.records){
  const assessment=row.authorAssessment;
  if(assessment?.recommendation.action!=='replace_with_literal')continue;
  if(regressionIds.has(row.id))throw Error('PROPOSAL_OVERLAPS_EXISTING_REGRESSION');
  const recommendation=assessment.recommendation;
  const expected=row.expected.find(e=>e.url===recommendation.url&&e.text===recommendation.text);
  const page=pages.find(p=>p.url===recommendation.url);
  if(!expected||!page||!allowedNeuralPage(page)||hash({url:page.url,title:page.title,text:page.text})!==expected.pageHash||
    page.text.slice(expected.start,expected.end)!==recommendation.text)throw Error('PROPOSAL_SOURCE_CHANGED');
  if(!row.actual||hash(row.actual.text)!==row.answerHash)throw Error('PROPOSAL_CURRENT_OUTPUT_MISMATCH');
  const frozen=frozenReference.cases[row.id],textWouldChange=hash(recommendation.text)!==row.answerHash;
  changes.push({id:row.id,question:row.question,currentText:row.actual.text,currentAnswerHash:row.answerHash,currentSourcesHash:row.sourcesHash,
   proposedText:recommendation.text,proposedTextHash:hash(recommendation.text),
   source:{url:expected.url,title:expected.title,pageHash:expected.pageHash,start:expected.start,end:expected.end,startLine:expected.startLine,endLine:expected.endLine},
   textWouldChange,primarySourceWouldChange:row.actual.url!==expected.url,
   annotatedQuoteWouldMatch:true,annotationDerived:true,modelGenerated:false,
   frozenTextProtected:frozen?.status==='grounded_excerpt',
   protectedTextWouldChange:frozen?.status==='grounded_excerpt'&&hash(recommendation.text)!==frozen.answerHash,
   ownerApproved:false,applied:false,automaticTrainingAllowed:false,automaticPublicationAllowed:false});
 }
 return {version:'nara-author-proposal-comparison-v1',ledgerHash:reviewed.authorReview.ledgerHash,
  proposedChanges:changes.filter(c=>c.textWouldChange).length,
  protectedTextsWouldChange:changes.filter(c=>c.protectedTextWouldChange).length,
  primarySourcesWouldChange:changes.filter(c=>c.primarySourceWouldChange).length,
  regressionQuestionsChecked:regressionIds.size,regressionProposalIdOverlaps:0,
  regressionCheckKind:'proposal-ID-disjointness-only-not-model-execution',
  annotatedQuotesWouldMatch:changes.filter(c=>c.annotatedQuoteWouldMatch).length,
  annotationMatchesAreIndependentEvaluation:false,ownerPending:reviewed.records.length,
  actualAnswersChanged:0,referenceModified:false,applied:false,ownerApproved:false,
  runtimeIntegrated:false,productionApproved:false,changes,
  limitation:'Counterfactual literal replacement comparison, not an inference benchmark or independent answer validation. Current answers and the frozen reference are unchanged.'};
}
export function renderProposalComparison(comparison){
 const safe=text=>String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 const quote=text=>safe(text).split('\n').map(line=>'> '+line).join('\n');
 const lines=['# Nara — comparación de propuestas, sin aplicar','',
  'Simulación derivada de anotaciones: no es salida del modelo ni evaluación independiente.',
  '',`Cambios de texto propuestos: ${comparison.proposedChanges}; textos protegidos que cambiarían: ${comparison.protectedTextsWouldChange}; cambios aplicados: 0.`,
  `Preguntas de regresión contrastadas por ID: ${comparison.regressionQuestionsChecked}. Esto no ejecuta el modelo sobre esas preguntas.`,
  `Revisiones del propietario pendientes: ${comparison.ownerPending}. La referencia congelada permanece intacta.`,''];
 for(const change of comparison.changes)lines.push('## '+safe(change.question),'','**Respuesta actual:**','',quote(change.currentText),'',
  '**Texto propuesto — no aplicado:**','',quote(change.proposedText),'',
  `Fuente: ${change.source.url} · líneas ${change.source.startLine}–${change.source.endLine}`,`Hash de página: \`${change.source.pageHash}\``,
  `Cambiaría un texto protegido: ${change.protectedTextWouldChange?'sí':'no'}. Aprobación: pendiente.`,'');
 return lines.join('\n')+'\n';
}
