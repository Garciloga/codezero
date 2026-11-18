import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {guidePages,ask} from './helpers/usage-guides-corpus.mjs';
import {auditVerbatim} from '../scripts/lib/nara-customer-evidence.mjs';
import {knownMismatchedSource} from '../lib/nara/known-mismatched-question-sources.mjs';

const load=name=>JSON.parse(readFileSync(new URL('../docs/nara/'+name,import.meta.url),'utf8'));
const alignment=load('NARA_1000_BLOCK21_EXACT_FAQ_ALIGNMENT.json');
const bank=load('customer-questions-1000.json');
const bySlug=new Map(usageGuides.map(g=>[g.slug,g]));

test('all 14 newly authored bank FAQ answers require a correct citation and full quote',()=>{
 assert.equal(alignment.rows.length,14);
 const failures=[];
 for(const row of alignment.rows){
  const question=bank.cases[row.id-1].question;
  const faq=bySlug.get(row.guideSlug)?.faqs.find(f=>f.q===row.faqQuestion);
  assert.ok(faq,'authored FAQ missing for '+row.id);
  const result=ask(question);
  const integrity=auditVerbatim(result,guidePages);
  if(result.status!=='grounded_excerpt'||
   result.sources?.[0]?.url!==row.sourceGuideUrl||
   integrity.status!=='verbatim_source_match'||
   !String(result.answer??'').includes(faq.q+' '+faq.a)||
   knownMismatchedSource(question,result.sources?.[0]?.url)!==null){
   failures.push({id:row.id,status:result.status,
    actualUrl:result.sources?.[0]?.url??null,
    expectedUrl:row.sourceGuideUrl,sourceIntegrity:integrity.status,
    fullFaqQuoted:String(result.answer??'').includes(faq.q+' '+faq.a)});
  }
 }
 assert.deepEqual(failures,[],'new FAQ recovery regressions or nonresponsive sources');
});

test('an old rejected question/source pair cannot be cited again for bank question 221',()=>{
 const question=bank.cases[220].question;
 const answer=ask(question);
 assert.ok(!(answer.sources??[]).some(s=>
  s.url==='https://garciloga.com/guias/editar-perfil'));
});
