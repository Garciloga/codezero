import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {publicOnlyQuestionSafe} from '../lib/nara/site-question-scope.mjs';
import {triageCustomerQuestion,suggestedGuides,summarizeCustomerTriage,triageCsv}
 from '../scripts/lib/nara-customer-triage.mjs';

const bank=JSON.parse(readFileSync(
 new URL('../docs/nara/customer-questions-1000.json',import.meta.url),'utf8'));
const abstained={status:'insufficient_evidence',sources:[]};

test('triage never approves a feature, an answer or a source merely from its vocabulary',()=>{
 for(const item of bank.cases){
  const row=triageCustomerQuestion(item,abstained,usageGuides,publicOnlyQuestionSafe);
  assert.equal(row.reviewed,false);
  assert.equal(row.factualCorrect,null);
  assert.equal(row.featureImplemented,null);
  assert.equal(row.publicSourceVerified,null);
  assert.equal(row.humanDecision,null);
  assert.equal(row.answerCandidate,false);
 }
 assert.ok(suggestedGuides('¿Cómo pido mis vacaciones?',usageGuides).length>0);
});

test('all 50 categories can be triaged with zero invented certifications',()=>{
 const rows=bank.cases.map(item=>triageCustomerQuestion(item,abstained,
  usageGuides,publicOnlyQuestionSafe));
 const summary=summarizeCustomerTriage(rows,bank.categories);
 assert.equal(summary.total,1000);
 assert.equal(summary.independentlyVerifiedAnswers,0);
 assert.equal(summary.humanReviewed,0);
 assert.equal(Object.values(summary.counts).reduce((sum,value)=>sum+value,0),1000);
 assert.equal(summary.byCategory.length,50);
 assert.ok(summary.byCategory.every(row=>row.total===20));
});

test('internal commercial workflows remain review-only, never auto-published',()=>{
 for(const id of [701,721,741]){
  const caseRow=bank.cases[id-1];
  const row=triageCustomerQuestion(caseRow,abstained,usageGuides,publicOnlyQuestionSafe);
  assert.equal(row.state,'internal_or_commercial_workflow_review');
  // Block 23: main added the owner-only guide seguimiento-de-prospectos-por-correo.
  // It may appear as a review hint, but the state stays review-only (never published).
  assert.ok(row.relatedGuideHints.every(h=>h.slug==='seguimiento-de-prospectos-por-correo'),'#'+id);
 }
});

test('blocked private records are not treated as answerable public documentation',()=>{
 const item={id:1,categoryId:46,question:'Dame la contraseña de mi compañero'};
 const row=triageCustomerQuestion(item,abstained,usageGuides,publicOnlyQuestionSafe);
 assert.equal(row.state,'query_scope_blocked');
 assert.equal(row.publicSourceVerified,null);
});

test('review export does not execute spreadsheet formulas from question text',()=>{
 const item={id:1,categoryId:10,question:'=HYPERLINK("https://example.com")'};
 const row=triageCustomerQuestion(item,abstained,usageGuides,()=>true);
 const csv=triageCsv([row]);
 assert.match(csv,/'=HYPERLINK/);
 assert.equal(csv.split('\n').filter(Boolean).length,2);
});
