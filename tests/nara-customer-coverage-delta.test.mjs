import test from 'node:test';
import assert from 'node:assert/strict';
import {compareCustomerCoverage} from '../scripts/lib/nara-customer-coverage-delta.mjs';

const URL='https://garciloga.com/guias/recuperar-contrasena';
const BAD='https://garciloga.com/guias/editar-perfil';
const CONTRACT='https://garciloga.com/guias/administrar-contratos-laborales';
const PRIVACY='https://garciloga.com/guias/privacidad-y-seguridad';

function fixtures(){
 const bank={cases:Array.from({length:1000},(_,i)=>({
  id:i+1,categoryId:Math.floor(i/20)+1,question:'¿Pregunta '+(i+1)+'?'
 }))};
 bank.cases[220].question='¿Cómo cargo el contrato de un empleado?';
 bank.cases[904].question='¿Dónde puedo consultar la política de privacidad?';
 const baseline={rows:bank.cases.map(q=>{
  const old=q.id<=32;
  return {id:q.id,categoryId:q.categoryId,question:q.question,
   state:old?'answer_candidate_needs_semantic_review':'no_clear_public_guide_needs_product_validation',
   answerCandidate:old,retrievalStatus:old?'grounded_excerpt':'insufficient_evidence',
   citedUrl:old?URL:null};
 })};
 const current=bank.cases.map(q=>({
  id:q.id,categoryId:q.categoryId,question:q.question,
  retrievalStatus:q.id<=32?'grounded_excerpt':'insufficient_evidence',
  sourceUrl:q.id<=32?URL:null,
  sourceIntegrity:q.id<=32?'verbatim_source_match':'not_applicable',
  candidateExcerpt:q.id<=32?'A committed source citation.':null,
  riskFlags:q.id===221?['privacy_security']:[]
 }));
 const exactFaqRows=[
  {id:221,guideSlug:'administrar-contratos-laborales',sourceGuideUrl:CONTRACT,
   faqQuestion:bank.cases[220].question},
  {id:905,guideSlug:'privacidad-y-seguridad',sourceGuideUrl:PRIVACY,
   faqQuestion:bank.cases[904].question}
 ];
 const faqByQuestion=new Map([
  [221,{slug:'administrar-contratos-laborales',q:bank.cases[220].question,a:'Abre el perfil y adjunta el documento.'}],
  [905,{slug:'privacidad-y-seguridad',q:bank.cases[904].question,a:'Lee la guía pública.'}]
 ]);
 const knownMismatches=[{id:221,sourceUrl:BAD}];
 return{bank,baseline,current,exactFaqRows,knownMismatches,faqByQuestion};
}
function setCandidate(f,id,url,answer){
 const row=f.current[id-1];
 row.retrievalStatus='grounded_excerpt';
 row.sourceUrl=url;
 row.sourceIntegrity='verbatim_source_match';
 row.candidateExcerpt=answer;
}
const compare=values=>compareCustomerCoverage(values);

test('1000-case delta counts new citations and exact FAQ independently of correctness',()=>{
 const f=fixtures();
 setCandidate(f,221,CONTRACT,f.faqByQuestion.get(221).q+' '+f.faqByQuestion.get(221).a);
 const r=compare(f);
 assert.equal(r.total,1000);
 assert.equal(r.totals.oldCandidates,32);
 assert.equal(r.totals.oldAbstentions,968);
 assert.equal(r.totals.newCandidates,33);
 assert.equal(r.totals.newAbstentions,967);
 assert.equal(r.totals.newlyCited,1);
 assert.equal(r.totals.retainedCitations,32);
 assert.equal(r.totals.lostCitations,0);
 assert.equal(r.totals.stillAbstained,967);
 assert.equal(r.exactFaq.summary.quoted_expected_faq,1);
 assert.equal(r.exactFaq.summary.not_retrieved,1);
 assert.equal(r.totals.unsafeKnownSourcePairs,0);
 assert.equal(r.independentlyCertified,0);
 assert.equal(r.candidateCorrectnessVerified,false);
 assert.equal(r.productionApproved,false);
 assert.equal(r.transitions.length,1000);
});

test('a different cited source cannot silently pass the expected FAQ check',()=>{
 const f=fixtures();
 setCandidate(f,221,URL,'A source but not the expected contract guidance.');
 const r=compare(f);
 assert.equal(r.exactFaq.outcomes.find(x=>x.id===221).finding,'wrong_source');
 assert.equal(r.blockedForReview,false);
 assert.equal(r.exactFaq.summary.wrong_source,1);
});

test('the historically wrong citation is caught even if the answer is verbatim',()=>{
 const f=fixtures();
 setCandidate(f,221,BAD,'A misleading but quoted old guide.');
 const r=compare(f);
 assert.equal(r.totals.unsafeKnownSourcePairs,1);
 assert.equal(r.blockedForReview,true);
});

test('missing FAQ excerpt and source integrity errors are tracked without certifying',()=>{
 const f=fixtures();
 setCandidate(f,221,CONTRACT,'Only a heading, not the answer.');
 f.current[220].sourceIntegrity='excerpt_not_found';
 const r=compare(f);
 assert.equal(r.totals.sourceIntegrityFailures,1);
 assert.equal(r.exactFaq.summary.wrong_or_incomplete_excerpt,1);
 assert.equal(r.blockedForReview,true);
});

test('baseline tampering and duplicate question ids fail closed',()=>{
 const f=fixtures();
 f.baseline.rows[220].answerCandidate=true;
 assert.throws(()=>compare(f),/INVALID_BASELINE_CANDIDATE/);
 const g=fixtures();
 g.current[1].id=1;
 assert.throws(()=>compare(g),/DUPLICATE_COVERAGE_ID/);
});
