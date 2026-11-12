import test from 'node:test';
import assert from 'node:assert/strict';
import {auditSiteTopics,SITE_TOPIC_CATALOG} from '../lib/nara/site-topic-audit.mjs';

test('topic audit only reports mentions from indexed Garciloga content',()=>{
 const pages=[
  {url:'https://garciloga.com/overview',title:'Plataforma Garciloga',
   text:'Prisma permite simular decisiones y ofrece aprendizaje por escenarios.'},
  {url:'https://evil.example.com/private',title:'Harkat',text:'Harkat tiene clientes privados.'}
 ];
 const report=auditSiteTopics(pages);
 const prisma=report.find(t=>t.id==='prisma');
 const harkat=report.find(t=>t.id==='harkat');
 assert.equal(prisma.status,'mentioned');
 assert.equal(prisma.pagesMentioning,1);
 assert.equal(prisma.verifiedFeature,false);
 assert.equal(harkat.status,'not_documented');
 assert.deepEqual(harkat.sourceUrls,[]);
});
test('stale site data does not count as current topic knowledge',()=>{
 const pages=[{url:'https://garciloga.com/overview',title:'Harkat',
   text:'Harkat permite manejar empresas y prospectos.',checkedAt:'2026-09-01T00:00:00Z'}];
 const report=auditSiteTopics(pages,{at:new Date('2026-11-12T22:00:00Z')});
 assert.equal(report.find(t=>t.id==='harkat').status,'not_documented');
});
test('required topics include absence, time tracking, presence, support and talent',()=>{
 const ids=new Set(SITE_TOPIC_CATALOG.map(t=>t.id));
 for(const id of ['time_off','time_tracking','presence','soporte','talent','harkat'])
   assert.ok(ids.has(id));
});
