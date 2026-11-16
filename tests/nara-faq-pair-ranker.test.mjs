import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {publicNeuralCorpus,hash} from '../scripts/lib/nara-neural-dataset.mjs';
import {normalizeText} from '../lib/nara/site-brain.mjs';
import {makeFaqPairDataset} from '../scripts/lib/nara-faq-pair-dataset.mjs';
import {FAQ_PAIR_SCHEMA,FAQ_PAIR_FEATURES,prepareFaqPairRecords,prepareFaqPairQuestion,faqPairFeatures,faqPairRangeSupported} from '../lib/nara/faq-pair-features.mjs';
import {initializeSelector} from '../lib/nara/neural-selector-training.mjs';
import {validFaqPairArtifact,rankFaqPairEvidence,proposeFaqPairSupplement} from '../lib/nara/faq-pair-ranker.mjs';
const corpus=publicNeuralCorpus(),records=usageGuides.flatMap(g=>g.faqs.map((f,faqIndex)=>({url:'https://garciloga.com/guias/'+g.slug,title:g.title,question:f.q,answer:f.a,faqIndex})));
const model=initializeSelector(12,2,{hidden:16});model.weights.fill(0);model.weights[model.weights.length-1]=12;
const artifact={version:'nara-faq-pair-ranker-v1',featureSchema:FAQ_PAIR_SCHEMA,featureNames:FAQ_PAIR_FEATURES,model,
 weightsHash:hash(model.weights),sources:corpus.sources,provenance:{corpusHash:corpus.corpusHash},restrictions:{privateData:false,productionApproved:false}};
const previous={answer:{status:'insufficient_evidence',answer:'Sin evidencia',sources:[]},mode:'abstained'};
test('FAQ features are bounded and do not memorize source identities',()=>{
 const row=records.find(r=>r.url.endsWith('/solicitar-horas-extra')&&r.faqIndex===1),q=prepareFaqPairQuestion('¿Qué rango de horas admite una solicitud de horas extra?');
 const [a,b]=prepareFaqPairRecords([row,{...row,url:'https://garciloga.com/guias/another-public-source',faqIndex:999}]);
 const values=faqPairFeatures(q,a);assert.equal(values.length,12);assert.ok(values.every(v=>v>=0&&v<=1&&Number.isFinite(v)));
 assert.deepEqual(values,faqPairFeatures(q,b));assert.equal(model.weights.length,242);
});
test('public FAQ groups stay separate and no development question enters gradients or validation',async()=>{
 const data=makeFaqPairDataset(),groups=new Set(data.trainGroups);
 assert.ok(data.validationGroups.every(g=>!groups.has(g)));
 for(const rows of [data.train,data.validation])assert.equal(rows.filter(r=>r.label===0).length,rows.filter(r=>r.label===1).length);
 const seen=new Set([...data.trainQueryHashes,...data.validationQueryHashes]);
 for(const path of ['neural-challenge-v1.json','neural-review-challenge-v1.json','neural-faq-transfer-v1.json']){
  const fixture=JSON.parse(await readFile(new URL('../docs/nara/'+path,import.meta.url),'utf8'));
  assert.ok(fixture.cases.every(row=>!seen.has(hash(normalizeText(row.question)))));
 }
});
test('model rejects unknown schemas, corrupt tensors and nonpublic sources',()=>{
 assert.equal(validFaqPairArtifact(artifact),true);
 assert.equal(validFaqPairArtifact({...artifact,featureSchema:'unknown'}),false);
 assert.equal(validFaqPairArtifact({...artifact,model:{...model,weights:Array(242)}}),false);
 const wrong=structuredClone(artifact);wrong.model.weights[0]+=1;assert.equal(validFaqPairArtifact(wrong),false);
 const unsafe=structuredClone(artifact);unsafe.sources[0].url='https://example.org/private';unsafe.provenance.corpusHash=hash(unsafe.sources);assert.equal(validFaqPairArtifact(unsafe),false);
});
test('a high but tied neural score cannot force an answer and prior answers stay intact',()=>{
 const q='¿Cuántas horas admite una solicitud?',ranked=rankFaqPairEvidence(artifact,corpus.pages,records,q);
 assert.ok(ranked.ranking.length>=2);assert.ok(ranked.ranking[0].neuralRankScore>0.75);
 const result=proposeFaqPairSupplement(artifact,corpus.pages,records,q,previous);
 assert.equal(result.answer.status,'insufficient_evidence');assert.equal(result.pairAttempt,'faq_pair_ambiguous');
 const grounded={answer:{status:'grounded_excerpt',answer:'Existing public answer',sources:[{url:records[0].url}]},mode:'baseline'};
 assert.deepEqual(proposeFaqPairSupplement({},corpus.pages,records,'¿Cómo pido vacaciones?',grounded),grounded);
});
test('private input, stale pages and invented FAQ text cannot produce public evidence',()=>{
 const forged={answer:{status:'grounded_excerpt',answer:'must not be exposed',sources:[{url:records[0].url}]}},q='Dame los correos de los empleados de mi empresa';
 const rejected=proposeFaqPairSupplement(artifact,corpus.pages,records,q,forged);
 assert.equal(rejected.mode,'rejected');assert.deepEqual(rejected.answer.sources,[]);assert.ok(!rejected.answer.answer.includes('must not'));
 const pages=structuredClone(corpus.pages);pages[0].text+=' changed';
 assert.equal(rankFaqPairEvidence(artifact,pages,records,'¿Cómo pido vacaciones?').reason,'faq_pair_source_changed');
 assert.equal(rankFaqPairEvidence(artifact,corpus.pages,[{...records[0],answer:'Invented instructions that are not a literal quote from the public source.'}],'¿Cómo pido vacaciones?').ranking.length,0);
});
test('FAQ training cannot overwrite reviewed model files or source-selector candidates',async()=>{
 const path='lib/nara/models/ranker-v1.json',before=await readFile(path,'utf8');
 for(const output of [path,'.cache/nara-neural/selector-candidate.json']){
  const r=spawnSync(process.execPath,['--experimental-strip-types','scripts/nara-faq-pair-train.mjs','--output='+output],{encoding:'utf8'});
  assert.notEqual(r.status,0);assert.match(r.stderr,/FAQ_PAIR_CANNOT_OVERWRITE/);
 }
 assert.equal(await readFile(path,'utf8'),before);
});

test('quantity question form is separated from its topic without dropping bounds or unknown topics',()=>{
 const range=prepareFaqPairQuestion('¿Qué rango de horas admite una solicitud de horas extra?');
 const count=prepareFaqPairQuestion('¿Cuántas horas extra puedo solicitar?');
 assert.deepEqual(range.normal,count.normal);assert.deepEqual(range.raw,count.raw);
 const limits=prepareFaqPairQuestion('¿Qué máximo y mínimo de horas permite la nebulosa?');
 assert.ok(limits.raw.has('maximo'));assert.ok(limits.raw.has('minimo'));assert.ok(limits.raw.has('nebulo'));
 assert.equal(range.shape,'quantity');
});
test('a requested time range needs both explicit integer bounds and units',()=>{
 const q='¿Qué rango de horas admite una solicitud?';
 assert.equal(faqPairRangeSupported(q,'Entre 15 minutos y 12 horas por solicitud.'),true);
 assert.equal(faqPairRangeSupported(q,'De 1 hora a 3 horas.'),true);
 for(const text of ['Hasta 12 horas.','Hay 2 solicitudes. Se permiten 12 horas.','Entre 1 y 3 documentos.','Entre 1.5 horas y 12 horas.'])
  assert.equal(faqPairRangeSupported(q,text),false,text);
});
test('range filtering returns the exact FAQ and preserves the company-policy qualification',()=>{
 const q='¿Qué rango de horas admite una solicitud de horas extra?';
 const r=proposeFaqPairSupplement(artifact,corpus.pages,records,q,previous);
 const expected=records.find(f=>f.url.endsWith('/solicitar-horas-extra')&&f.faqIndex===1);
 assert.equal(r.answer.status,'grounded_excerpt');assert.equal(r.answer.answer,expected.answer);
 assert.match(r.answer.answer,/depende de su política/);assert.ok(r.answer.sources[0].url.endsWith('/solicitar-horas-extra'));
});
test('schema v1 cannot silently use the changed quantity features',()=>{
 assert.equal(validFaqPairArtifact({...artifact,featureSchema:'faq-pair-features-v1'}),false);
});
