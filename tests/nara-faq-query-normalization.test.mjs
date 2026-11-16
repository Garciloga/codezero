import {annotatedFaqEvidence} from '../lib/nara/faq-evaluation-evidence.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {hash,publicNeuralCorpus} from '../scripts/lib/nara-neural-dataset.mjs';
import {normalizeText} from '../lib/nara/site-brain.mjs';
import {validateFaqReference,compareFrozenFaqAnswer} from '../lib/nara/faq-regression-reference.mjs';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {rankNormalizedFaqs} from '../lib/nara/faq-normalization.mjs';
import {questionEvidenceRequirements} from '../lib/nara/question-evidence-requirements.mjs';
const text=await readFile(new URL('../docs/nara/faq-audience-reference-v1.json',import.meta.url),'utf8'),reference=JSON.parse(text);
const rows=usageGuides.flatMap(g=>g.faqs.map((f,faqIndex)=>({url:'https://garciloga.com/guias/'+g.slug,title:g.title,question:f.q,answer:f.a,faqIndex})));
const rank=q=>rankNormalizedFaqs(rows,q,questionEvidenceRequirements(q),{intentAware:true,audienceAware:true});
test('frozen reference protects previously observed answers, not just expected source labels',()=>{
 assert.equal(hash(text),'a9f623587b144ab66a8ba0d3f3e64b1f85a0e4e04091a1b6bc0cd457132c0291');
 assert.equal(Object.keys(reference.cases).length,176);
 assert.equal(Object.values(reference.cases).filter(r=>r.status==='grounded_excerpt').length,172);
 validateFaqReference(reference,publicNeuralCorpus());
});
test('reference rejects a changed corpus, missing cases and malformed hashes',()=>{
 assert.throws(()=>validateFaqReference(reference,{corpusHash:'wrong'}),/INVALID_FROZEN/);
 for(const cases of [{},[],{'bad-key':{status:'grounded_excerpt',answerHash:'a'.repeat(64),sourcesHash:'b'.repeat(64)}}, {[hash('question')]:{status:'grounded_excerpt',answerHash:'invalid',sourcesHash:'b'.repeat(64)}}])
  assert.throws(()=>validateFaqReference({...reference,cases},publicNeuralCorpus()),/INVALID_FROZEN/);
});
test('changing a protected answer, its sources or its status fails the preservation check',()=>{
 const question='public test question',answer={status:'grounded_excerpt',answer:'Literal public passage',sources:[{url:'https://garciloga.com/guias/test',title:'Public guide',score:0.7}]};
 const snapshot={cases:{[hash(normalizeText(question))]:{status:answer.status,answerHash:hash(answer.answer),sourcesHash:hash(answer.sources)}}};
 assert.equal(compareFrozenFaqAnswer(snapshot,question,answer).changed,false);
 for(const changed of [{...answer,answer:'Different passage'},{...answer,sources:[]},{...answer,status:'insufficient_evidence'}])
  assert.equal(compareFrozenFaqAnswer(snapshot,question,changed).changed,true);
 const abstained={cases:{[hash(normalizeText(question))]:{status:'insufficient_evidence'}}};
 assert.equal(compareFrozenFaqAnswer(abstained,question,answer).changed,false);
 assert.equal(compareFrozenFaqAnswer(snapshot,'new public question',answer).known,false);
});
test('constancia and comprobante queries use the same normalized retrieval tokens',()=>{
 const a=rank('¿Qué opción abre la constancia de una firma completada?'),b=rank('¿Qué opción abre el comprobante de una firma completada?');
 assert.deepEqual(a,b);assert.ok(a[0].url.endsWith('/comprobantes-de-firma'));assert.equal(a[0].faqIndex,0);
});
test('query-side rejection and request equivalences are actually used by ranking',()=>{
 const a=rank('¿Por qué se rechaza mi petición de vacaciones al enviarla?'),b=rank('¿Por qué se bloquea mi solicitud de vacaciones al enviarla?');
 assert.deepEqual(a,b);assert.ok(a[0].url.endsWith('/pedir-vacaciones'));assert.equal(a[0].faqIndex,1);
});
test('requested-field scaffolding is removed only in the explicit audience experiment',()=>{
 const q='¿Qué información debo indicar al pedir una corrección de asistencia?',req=questionEvidenceRequirements(q);
 const fixed=rank(q),legacy=rankNormalizedFaqs(rows,q,req,{intentAware:true});
 assert.ok(fixed[0].score>=0.55);assert.ok(legacy[0].score<0.55);
 assert.equal(fixed[0].score,fixed[1].score,'two overlapping public sources remain ambiguous; do not hide the tie');
});

test('correct source alone cannot certify an alternate excerpt as the annotated FAQ',()=>{
 const url='https://garciloga.com/guias/public-test',records=[{url,faqIndex:0,answer:'Exact public FAQ answer.'}],base={status:'grounded_excerpt',sources:[{url}],answer:'Another extract from the same page.'};
 assert.equal(annotatedFaqEvidence(base,[url],[0],records).requiresReview,true);
 assert.equal(annotatedFaqEvidence({...base,answer:'Context: Exact public FAQ answer.'},[url],[0],records).matches,true);
 assert.equal(annotatedFaqEvidence({...base,sources:[{url:'https://garciloga.com/guias/other'}]},[url],[0],records).kind,'wrong_source');
 assert.equal(annotatedFaqEvidence(base,[url],undefined,records).matches,null);
 assert.throws(()=>annotatedFaqEvidence(base,[url],[3],records),/ANNOTATED_FAQ_MISSING/);
});
