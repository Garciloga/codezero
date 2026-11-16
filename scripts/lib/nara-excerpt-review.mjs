import {validFaqPairArtifact,proposeFaqPairSupplement} from '../../lib/nara/faq-pair-ranker.mjs';
// Reviewer evidence only: expected labels never influence the answer being audited.
import {prepareCoverageAudit} from './nara-coverage-audit.mjs';
import {hash} from './nara-neural-dataset.mjs';
import {normalizeText} from '../../lib/nara/site-brain.mjs';
import {proposeSupplementalFaqAnswer} from '../../lib/nara/neural-faq-rescue.mjs';
import {annotatedFaqEvidence} from '../../lib/nara/faq-evaluation-evidence.mjs';
import {allowedNeuralPage} from '../../lib/nara/neural-features.mjs';

function literalEvidence(pages,url,text){
 const page=pages.find(p=>p.url===url),start=page?.text.indexOf(text)??-1;
 if(!page||!allowedNeuralPage(page)||!text||start<0)throw Error('REVIEW_NONLITERAL_EVIDENCE');
 return {url,title:page.title,pageHash:hash({url:page.url,title:page.title,text:page.text}),text,
  start,end:start+text.length,startLine:page.text.slice(0,start).split('\n').length,
  endLine:page.text.slice(0,start+text.length).split('\n').length,
  location:page.text.split('\n')[1]===text?'guide_summary':'public_excerpt'};
}
export function auditExcerptReview({artifact,supplement,pages,records,corpusHash,fixtures,pairArtifact=null}){
 const primary=prepareCoverageAudit({artifact,pages,records,corpusHash});
 const candidate=prepareCoverageAudit({artifact:supplement,pages,records,corpusHash});
 if(hash(artifact.sources)!==hash(supplement.sources))throw Error('REVIEW_SOURCE_MANIFEST_MISMATCH');
 if(pairArtifact&&(!validFaqPairArtifact(pairArtifact)||pairArtifact.provenance.corpusHash!==corpusHash||hash(pairArtifact.sources)!==hash(artifact.sources)))throw Error('REVIEW_PAIR_MODEL_INVALID');
 const trained=new Set([...primary.trained,...candidate.trained,...(pairArtifact?.provenance.trainQueryHashes??[]),...(pairArtifact?.provenance.validationQueryHashes??[])]),pending=[];
 for(const fixture of fixtures)for(const row of fixture.cases){
  if(trained.has(hash(normalizeText(row.question))))throw Error('AUDIT_QUESTION_IN_TRAINING_OR_VALIDATION');
  const previous=proposeSupplementalFaqAnswer(artifact,supplement,pages,records,row.question,primary.index,candidate.index,{audienceAware:true});
  const result=pairArtifact?proposeFaqPairSupplement(pairArtifact,pages,records,row.question,previous):previous;
  if(result.mode==='rejected')throw Error('AUDIT_UNSAFE_QUESTION');
  const expectedUrls=[row.guide,...(row.alsoAccept??[])].map(s=>'https://garciloga.com/guias/'+s);
  const selected=result.answer.sources[0]?.url,slug=selected?.split('/').pop();
  const indices=row.faqByGuide?.[slug]??(row.faqIndex===undefined?undefined:[row.faqIndex]);
  const assessment=annotatedFaqEvidence(result.answer,expectedUrls,indices,records);
  const unanswered=result.answer.status==='insufficient_evidence';
  if(!unanswered&&!assessment.requiresReview&&assessment.kind!=='wrong_source')continue;
  const expectedFaqs=records.filter(r=>expectedUrls.includes(r.url)&&
   (row.faqByGuide?.[r.url.split('/').pop()]??(row.faqIndex===undefined?[]:[row.faqIndex])).includes(r.faqIndex));
  if(!expectedFaqs.length)throw Error('AUDIT_EXPECTED_FAQ_MISSING');
  const expected=expectedFaqs.map(f=>({faqIndex:f.faqIndex,question:f.question,
   ...literalEvidence(pages,f.url,f.answer)}));
  const actual=unanswered?null:literalEvidence(pages,selected,result.answer.answer);
  pending.push({id:hash(normalizeText(row.question)),fixture:fixture.version,question:row.question,
   reviewType:unanswered?'unanswered':assessment.kind,engineReason:result.reason,actual,expected,
   answerHash:hash(result.answer.answer),sourcesHash:hash(result.answer.sources),
   expectedIsAnnotationNotModelOutput:true,reviewStatus:'pending',ownerReviewRequired:true,
   liveWebsiteVerified:false,automaticTrainingAllowed:false,automaticPublicationAllowed:false});
 }
 return {pairRanker:pairArtifact?{id:pairArtifact.id,featureSchema:pairArtifact.featureSchema,weightsHash:pairArtifact.weightsHash}:null,version:'nara-excerpt-review-v1',corpusHash,primaryWeightsHash:artifact.weightsHash,
  supplementalWeightsHash:supplement.weightsHash,cases:pending.length,
  unanswered:pending.filter(r=>r.reviewType==='unanswered').length,
  alternateExcerpts:pending.filter(r=>r.reviewType==='alternate_excerpt_requires_review').length,
  wrongSources:pending.filter(r=>r.reviewType==='wrong_source').length,
  summaryExcerpts:pending.filter(r=>r.actual?.location==='guide_summary').length,
  records:pending,runtimeIntegrated:false,productionApproved:false,
  limitation:'Review packet only. Literal repository evidence is not semantic approval, live-site verification or automatic knowledge publication.'};
}
const safe=value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const quote=text=>safe(text).split('\n').map(line=>'> '+line).join('\n');
export function renderExcerptReview(report){
 const lines=['# Nara — extractos pendientes de revisión','',
  'Estado: **pendiente**. No hay aprobación humana, publicación ni entrenamiento automático.',
  '',`Corpus: \`${report.corpusHash}\``,
  `Pesos de referencia: \`${report.primaryWeightsHash}\``,
  `Pesos del suplemento: \`${report.supplementalWeightsHash}\``,
  '',`Casos: ${report.cases}; sin respuesta: ${report.unanswered}; extractos alternativos: ${report.alternateExcerpts}.`,
  '','Las FAQ anotadas son referencia de evaluación; no son respuestas emitidas por el modelo. Las líneas corresponden al texto público local, no al HTML del sitio desplegado.',''];
 if(report.pairRanker)lines.push(`Ranker de FAQ experimental: ${safe(report.pairRanker.featureSchema)} · pesos \`${report.pairRanker.weightsHash}\``, '');
 if(report.authorReview)lines.push('## Revisión técnica del autor', '',
  `Casos evaluados por Codex: ${report.authorReview.assessed}; alternativas respaldadas: ${report.authorReview.supportedAlternatives}; reemplazos propuestos: ${report.authorReview.proposedReplacements}.`,
  'Revisión independiente y aprobación del propietario: pendientes. Las propuestas no modifican respuestas ni etiquetas.', '');
 for(const row of report.records){
  lines.push('## '+safe(row.question),'',`ID: \`${row.id}\` · Tipo: ${row.reviewType} · Revisión: pendiente`,'');
  if(row.actual)lines.push('**Respuesta emitida:**','',quote(row.actual.text),'',
   `Fuente: ${row.actual.url} · líneas ${row.actual.startLine}–${row.actual.endLine} · ubicación: ${row.actual.location}`,`Hash de página: \`${row.actual.pageHash}\``,'');
  else lines.push('**Respuesta emitida:** abstención. Motivo: '+row.engineReason,'');
  for(const faq of row.expected)lines.push('**FAQ anotada — referencia para revisar:** '+safe(faq.question),'',quote(faq.text),'',
   `Fuente: ${faq.url} · FAQ ${faq.faqIndex} · líneas ${faq.startLine}–${faq.endLine}`,`Hash de página: \`${faq.pageHash}\``,'');
  if(row.authorAssessment){
   const review=row.authorAssessment;
   lines.push('**Evaluación técnica de Codex (no independiente):** '+review.finding,'',safe(review.rationale),'');
   if(review.recommendation.action==='replace_with_literal')lines.push('**Reemplazo literal propuesto — no aplicado:**','',quote(review.recommendation.text),'',`Fuente: ${review.recommendation.url}`,'');
   else lines.push('**Recomendación:** conservar el extracto actual; aprobación del propietario pendiente.','');
   for(const proof of review.codeEvidence)lines.push(`Código: \`${safe(proof.path)}:${proof.startLine}\` · hash \`${proof.sha256}\``,'',quote(proof.text),'');
  }

 }
 return lines.join('\n')+'\n';
}
