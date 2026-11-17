import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {publicNeuralCorpus} from '../scripts/lib/nara-neural-dataset.mjs';
import {scanCorpusActions} from '../scripts/lib/nara-action-corpus.mjs';
const corpus=publicNeuralCorpus(),records=usageGuides.flatMap(g=>g.faqs.map((f,faqIndex)=>({url:'https://garciloga.com/guias/'+g.slug,faqIndex,question:f.q,answer:f.a})));
const ledger=JSON.parse(await readFile(new URL('../docs/nara/action-review-rules-v1.json',import.meta.url),'utf8'));
const scan=(context={...corpus,records},rules=ledger.rules)=>scanCorpusActions(context,rules);
test('full public scan separates discovery from a scoped proposal without approval or training',()=>{
 const report=scan();assert.equal(report.guides,usageGuides.length);assert.equal(report.faqsChecked,records.length);
 assert.equal(report.scopedProposals,1);assert.ok(report.additionalPairsNeedingEvidence>0);
 assert.ok(report.groups.flatMap(g=>g.pairs).every(p=>!p.ownerApproved&&!p.automaticTrainingAllowed&&!p.automaticPublicationAllowed));
 assert.equal(report.labelChangesApplied,0);assert.equal(report.trainingPerformed,false);
});
test('same generic button across workflows cannot become equivalent without a scoped rule',()=>{
 const group=scan().groups.find(g=>g.buttonKey==='enviar solicitud');
 assert.ok(group.pairs.length>=3);assert.ok(group.pairs.every(p=>p.status==='needs_scoped_rule_and_code'));
 assert.equal(scan({...corpus,records},[]).scopedProposals,0);
});
test('every discovered quote retains exact public page spans, including within-source groups',()=>{
 for(const group of scan().groups)for(const f of group.faqs){
  assert.equal(corpus.pages.find(p=>p.url===f.url).text.slice(f.start,f.end),f.answer);
  assert.ok(corpus.sources.some(s=>s.url===f.url&&s.sha256===f.pageHash));
 }
 assert.ok(scan().withinSourcePairs>0);
});
test('changed source, invented FAQ and duplicate indexes fail closed',()=>{
 const pages=structuredClone(corpus.pages);pages[0].text+=' changed';assert.throws(()=>scan({...corpus,pages,records}),/SOURCE_CHANGED/);
 const fake=structuredClone(records);fake[0].answer+=' Invented step.';assert.throws(()=>scan({...corpus,records:fake}),/NONLITERAL_FAQ/);
 assert.throws(()=>scan({...corpus,records:[...records,records[0]]}),/INVALID_RECORD/);
 assert.throws(()=>scan({...corpus,sources:[...corpus.sources,corpus.sources[0]],records}),/DUPLICATE_SOURCE/);
});
test('context mismatches block proposals and arbitrary identity metadata is neither copied nor mutated',()=>{
 const rules=structuredClone(ledger.rules);rules[0].scope='Documentos';
 const report=scan({...corpus,records},rules);assert.equal(report.scopedProposals,0);
 assert.ok(report.groups.flatMap(g=>g.pairs).some(p=>p.status==='needs_query_or_context_review'));
 const input={...corpus,records:records.map(r=>({...r,user_id:'PRIVATE',company_id:'PRIVATE'}))},before=structuredClone(input);
 assert.ok(!JSON.stringify(scan(input)).includes('PRIVATE'));assert.deepEqual(input,before);
});
