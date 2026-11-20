import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {evaluateCustomerCertification,REQUIRED_CHECKS,EXPECTED_PUBLIC_GUIDES}
 from '../scripts/lib/nara-customer-certification-gate.mjs';

const bank=JSON.parse(readFileSync(
 new URL('../docs/nara/customer-questions-1000.json',import.meta.url),'utf8'));
const NOW='2026-11-16T22:00:00Z';
const COMMIT='a'.repeat(40);
const QUESTION_ID=43;
const GUIDE='https://garciloga.com/guias/recuperar-contrasena';
const EXCERPT='¿Olvidé mi contraseña, qué hago? En la pantalla de inicio de sesión escribe tu correo y pulsa «Olvidé mi contraseña».';
const coverage=()=>({
 total:1000,commit:COMMIT,
 basis:'local public guide source code, NOT live garciloga.com',
 results:bank.cases.map(item=>({
  id:item.id,categoryId:item.categoryId,question:item.question,
  retrievalStatus:item.id===QUESTION_ID?'grounded_excerpt':'insufficient_evidence',
  sourceIntegrity:item.id===QUESTION_ID?'verbatim_source_match':'not_applicable',
  sourceUrl:item.id===QUESTION_ID?GUIDE:null,
  candidateExcerpt:item.id===QUESTION_ID?EXCERPT:null
 }))
});
const reviewer=id=>({
 reviewerId:id,decision:'answer_supported',
 reviewedAt:'2026-11-16T21:00:00Z',
 independent:true,hasInspectedRealFeature:true,
 hasCheckedEvidence:true,hasCheckedPrivacy:true
});
const reviews=()=>({entries:[{
 id:QUESTION_ID,decision:'answer_supported',sourceUrl:GUIDE,
 verbatimExcerpt:EXCERPT,reviewers:[reviewer('reviewer-a'),reviewer('reviewer-b')]
}]});
const expectedText=new Map(usageGuides.map(g=>[
 'https://garciloga.com/guias/'+g.slug,
 [g.title,g.summary,...g.faqs.map(f=>f.q+' '+f.a)].join('\n')
]));
const live=()=>({
 siteOrigin:'https://garciloga.com',
 publicSitemapParsed:true,guideCount:71,
 crawlCompletedAt:'2026-11-16T21:30:00Z',
 pages:EXPECTED_PUBLIC_GUIDES.map(url=>({
  url,text:url===GUIDE?EXCERPT+'\n'+expectedText.get(url):expectedText.get(url),
  httpStatus:200,inSitemap:true,publicNoAuth:true,fetchedAt:'2026-11-16T21:30:00Z'
 }))
});
const checks=()=>Object.fromEntries(REQUIRED_CHECKS.map(name=>[
 name,{status:'passed',commit:COMMIT,checkedAt:'2026-11-16T21:00:00Z',
 evidenceUrl:'https://github.com/Garciloga/codezero/actions/runs/12345'}
]));
const run=(overrides={})=>evaluateCustomerCertification({
 bank,coverage:coverage(),reviews:reviews(),live:live(),checks:checks(),
 commit:COMMIT,now:NOW,release:null,...overrides
});

test('without all 1000 human reviews no certification is issued',()=>{
 const result=run();
 assert.equal(result.total,1000);
 assert.equal(result.approvedDecisions,1);
 assert.equal(result.remaining,999);
 assert.equal(result.answerEvidencePassed,1);
 assert.equal(result.certifiedByThisTool,false);
 assert.equal(result.productionActivated,false);
 assert.equal(result.readyForIndependentFinalAudit,false);
});

test('stale coverage from a different commit cannot be certified',()=>{
 const copy=coverage();copy.commit='b'.repeat(40);
 const result=run({coverage:copy});
 assert.equal(result.approvedDecisions,0);
 assert.equal(result.coverageRowsPresent,1000);
 assert.equal(result.readyForIndependentFinalAudit,false);
});

test('without local coverage all 1000 remain blocked',()=>{
 const result=run({coverage:null});
 assert.equal(result.coverageRowsPresent,0);
 assert.equal(result.approvedDecisions,0);
 assert.equal(result.remaining,1000);
});

test('a citation in local guide is not enough without matching fresh live public page',()=>{
 for(const change of [
  {...live(),crawlCompletedAt:'2026-09-01T00:00:00Z'},
  {...live(),pages:live().pages.map(p=>p.url!==GUIDE?p:{...p,text:'wrong content'})},
  {...live(),pages:live().pages.map(p=>p.url!==GUIDE?p:{...p,publicNoAuth:false})},
  {...live(),pages:live().pages.map(p=>p.url!==GUIDE?p:{...p,inSitemap:false})}
 ]){
  const result=run({live:change});
  assert.equal(result.answerEvidencePassed,0);
  assert.equal(result.approvedDecisions,0);
 }
});

test('full guide crawl cannot be replaced with 71 made-up public URLs',()=>{
 const fake=live();
 fake.pages=fake.pages.map((p,i)=>i===4?
  {...p,url:'https://garciloga.com/guias/fake-guide-4'}:p);
 const result=run({live:fake});
 assert.equal(result.freshLivePublicCrawl,false);
 assert.equal(result.approvedDecisions,0);
});

test('all 71 pages need their actual FAQ anchor text, not an unrelated login screen',()=>{
 const fake=live();
 fake.pages=fake.pages.map((p,i)=>i===4?
  {...p,text:'Inicio de sesión. Inicia sesión en tu cuenta para ver contenido privado. '+('Más información. ').repeat(8)}:p);
 const result=run({live:fake});
 assert.equal(result.freshLivePublicCrawl,false);
 assert.equal(result.approvedDecisions,0);
});

test('two distinct, recent, human reviewers required; assistant cannot approve itself',()=>{
 const base=reviews();
 const onlyOne={entries:[{...base.entries[0],reviewers:[reviewer('reviewer-a')]}]};
 assert.equal(run({reviews:onlyOne}).approvedDecisions,0);
 const repeated={entries:[{...base.entries[0],reviewers:[reviewer('reviewer-a'),reviewer('reviewer-a')]}]};
 assert.equal(run({reviews:repeated}).approvedDecisions,0);
 const bot={entries:[{...base.entries[0],reviewers:[reviewer('assistant'),reviewer('bot')]}]};
 assert.equal(run({reviews:bot}).approvedDecisions,0);
 const old={entries:[{...base.entries[0],reviewers:[{...reviewer('reviewer-a'),reviewedAt:'2026-01-01T00:00:00Z'},reviewer('reviewer-b')]}]};
 assert.equal(run({reviews:old}).approvedDecisions,0);
});

test('false CI evidence and owner signoff cannot force certification',()=>{
 const failing=checks();failing.security.status='failure';
 const report=run({checks:failing,release:{
  ownerApproved:true,approvedCommit:COMMIT,approvedAt:'2026-11-16T21:00:00Z'
 }});
 assert.ok(report.globalChecks.missing.includes('security'));
 assert.equal(report.readyForIndependentFinalAudit,false);
 assert.equal(report.certifiedByThisTool,false);
 assert.equal(run({commit:''}).globalChecks.passed,0);
});

test('duplicate reviews or manipulated bank IDs fail closed',()=>{
 const duplicate=reviews().entries[0];
 assert.throws(()=>run({reviews:{entries:[duplicate,duplicate]}}),/INVALID_OR_DUPLICATED_REVIEW/);
 assert.throws(()=>run({bank:{...bank,cases:[...bank.cases.slice(0,-1),bank.cases[0]]}}),
  /INVALID_QUESTION_BANK_ENTRY/);
});

test('an unsupported claim is not auto-approved as a safe abstention',()=>{
 const item=bank.cases.find(c=>c.id===925);
 const fake={entries:[{
  id:item.id,decision:'abstention_unavailable_or_unimplemented',
  featureAuditRef:'',reviewers:[
   {...reviewer('reviewer-a'),decision:'abstention_unavailable_or_unimplemented'},
   {...reviewer('reviewer-b'),decision:'abstention_unavailable_or_unimplemented'}
  ]
 }]};
 assert.equal(run({reviews:fake}).approvedDecisions,0);
});
