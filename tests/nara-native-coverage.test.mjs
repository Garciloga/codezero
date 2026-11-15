import test from 'node:test';
import assert from 'node:assert/strict';
import {auditSiteCoverage} from '../lib/nara/site-coverage.mjs';
import {evaluateSiteQuestions} from '../lib/nara/site-evaluation.mjs';
import {extractPage,siteUrl} from '../lib/nara/site-brain.mjs';

const now=new Date('2026-11-12T22:00:00.000Z');
const hash='a'.repeat(64);
const urls=['https://garciloga.com/prisma','https://garciloga.com/planes','https://garciloga.com/soluciones'];

test('coverage audit counts fresh, stale and missing sitemap URLs without overstating',()=>{
 const rows=[
  {url:urls[0],last_checked_at:'2026-11-12T20:00:00.000Z',content_sha256:hash},
  {url:urls[1],last_checked_at:'2026-09-01T20:00:00.000Z',content_sha256:hash},
  {url:'https://garciloga.com/about',last_checked_at:'2026-11-12T20:00:00.000Z',content_sha256:hash}
 ];
 const result=auditSiteCoverage(urls,rows,{sitemapVerified:true,at:now});
 assert.equal(result.coveragePercent,33.3);
 assert.equal(result.freshPages,1);
 assert.equal(result.stalePages,1);
 assert.equal(result.missingPages,1);
 assert.equal(result.outOfManifestPages,1);
 assert.equal(result.complete,false);
 assert.deepEqual(result.sampleMissing,[urls[2]]);
});
test('coverage is never inferred from an unverified sitemap',()=>{
 const result=auditSiteCoverage(urls,[],{sitemapVerified:false,at:now});
 assert.equal(result.coveragePercent,null);
 assert.equal(result.complete,false);
});
test('coverage rejects forged checksums and URLs from other sites',()=>{
 const rows=[
  {url:urls[0],last_checked_at:'2026-11-12T20:00:00.000Z',content_sha256:'wrong'},
  {url:'https://other.example.com/faq',last_checked_at:'2026-11-12T20:00:00.000Z',content_sha256:hash}
 ];
 const result=auditSiteCoverage(urls,rows,{sitemapVerified:true,at:now});
 assert.equal(result.freshPages,0);
 assert.equal(result.missingPages,3);
});
test('indexer rejects absent main and noindex metadata',()=>{
 const body='<html><head><title>Prisma</title></head><body><main>'+
   '<p>Garciloga ofrece escenarios de decisiones y aprendizaje profesional para empresas y usuarios. Los equipos pueden practicar competencias, analizar resultados, documentar evidencias y configurar actividades colaborativas.</p>'+
   '</main></body></html>';
 assert.ok(extractPage(body,urls[0]));
 assert.equal(extractPage(body.replace('<head>',"<head><meta name='robots' content='noindex'>"),urls[0]),null);
 const withoutMain=extractPage(body.replace(/<main>/,'<div>').replace('</main>','</div>'),urls[0]);
 assert.ok(withoutMain);
 assert.match(withoutMain.text,/escenarios de decisiones/);
 assert.equal(siteUrl('/help/tickets/23'),null);
});
test('evaluation cannot report quality score before a reviewed sample threshold',()=>{
 const pages=[{
  url:urls[0],title:'Garciloga Prisma',
  text:'Prisma permite practicar escenarios de decisiones de profesionales de Garciloga.\nPermite documentar resultados y evidencias de aprendizaje.'
 }];
 const cases=[{
  id:'T1',module:'PRISMA',question:'¿Qué hace Prisma de Garciloga?',
  reviewed:true,publicOnly:true,expectedStatus:'grounded_excerpt',expectedUrl:urls[0]
 }];
 const report=evaluateSiteQuestions(pages,cases,{minimumForScore:30});
 assert.equal(report.evaluated,1);
 assert.equal(report.accuracyPercent,null);
 assert.equal(report.sufficientCases,false);
});
test('evaluation ignores unreviewed and private test cases',()=>{
 const cases=[
  {module:'PRIVATE',question:'¿Datos confidenciales de cliente?',reviewed:true,publicOnly:false,expectedStatus:'insufficient_evidence'},
  {module:'PRISMA',question:'¿Cómo funciona Prisma?',reviewed:false,publicOnly:true,expectedStatus:'grounded_excerpt',expectedUrl:urls[0]}
 ];
 const report=evaluateSiteQuestions([],cases,{minimumForScore:1});
 assert.equal(report.evaluated,0);
 assert.equal(report.skippedUnreviewed,2);
 assert.equal(report.accuracyPercent,null);
});


test('100% of sitemap URLs is not a full-index audit if obsolete extra sources remain',()=>{
 const rows=urls.map(url=>({url,last_checked_at:'2026-11-12T20:00:00.000Z',content_sha256:hash}));
 rows.push({url:'https://garciloga.com/obsolete',last_checked_at:'2026-11-12T20:00:00.000Z',content_sha256:hash});
 const result=auditSiteCoverage(urls,rows,{sitemapVerified:true,at:now});
 assert.equal(result.coveragePercent,100);
 assert.equal(result.outOfManifestPages,1);
 assert.equal(result.complete,false);
});
