import test from 'node:test';
import assert from 'node:assert/strict';
import {lexicalTokens,siteAnswerTrained,trainSiteCorpus,querySiteCorpus} from '../lib/nara/site-retrieval-v2.mjs';
import {planDailySiteSync} from '../lib/nara/site-sync-plan.mjs';

const pages=[
 {url:'https://garciloga.com/time-tracking',title:'Control horario',text:'Los horarios de los trabajadores se configuran desde Ajustes de Garciloga.\nLas empresas pueden solicitar tiempo extra siguiendo un proceso de aprobación.'},
 {url:'https://garciloga.com/prisma',title:'Garciloga Prisma',text:'Prisma desarrolla habilidades profesionales mediante escenarios de decisiones y prácticas.\nPermite realizar actividades de desarrollo profesional con resultados y evidencias.'}
];

test('v2 learns only from site content and cites the literal passage',()=>{
 const answer=siteAnswerTrained(pages,'¿Dónde configurar horarios de trabajadores?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.answer,'Los horarios de los trabajadores se configuran desde Ajustes de Garciloga.');
 assert.deepEqual(answer.sources.map(s=>s.url),['https://garciloga.com/time-tracking']);
 assert.equal(answer.generative,false);
 assert.ok(answer.learning.vocabulary>0);
});
test('v2 safely abstains on unsupported or generic questions',()=>{
 assert.equal(siteAnswerTrained(pages,'¿Cuál es el salario de Jacob?').status,'insufficient_evidence');
 assert.equal(siteAnswerTrained(pages,'Garciloga').status,'insufficient_evidence');
 assert.equal(querySiteCorpus(trainSiteCorpus(pages),'',2).length,0);
});
test('v2 excludes external knowledge and avoids creating synthetic answers',()=>{
 const corrupted=[...pages,{url:'https://evil.example.com/harkat',title:'Harkat',text:'Salarios privados secretos y prospectos personales de clientes importantes.'}];
 assert.equal(siteAnswerTrained(corrupted,'¿Salarios privados secretos?').status,'insufficient_evidence');
 assert.equal(lexicalTokens('¿Dónde configuran los horarios?').includes('configur'),true);
});
test('v2 trains document frequency on passages rather than entire web pages',()=>{
 const model=trainSiteCorpus(pages);
 assert.ok(model.documents>=2);
 assert.ok(model.df.get('escenario')>=1);
 assert.ok(model.averageLength>0);
});
test('daily sync selects exclusively allowed pages and rotates unseen pages',()=>{
 const urls=Array.from({length:17},(_,i)=>`https://garciloga.com/page${i}`);
 const first=planDailySiteSync([...urls,'https://evil.example.com/admin'],[],6,'2026-11-12');
 const second=planDailySiteSync(urls,[],6,'2026-11-13');
 assert.equal(first.length,6);
 assert.equal(second.length,6);
 assert.ok(first.every(u=>u.startsWith('https://garciloga.com/')));
 assert.ok(first.some(u=>!second.includes(u)));
});
test('daily sync prioritizes previously indexed stale pages when full',()=>{
 const urls=['https://garciloga.com/horarios','https://garciloga.com/prisma'];
 const rows=[{url:urls[0],last_checked_at:'2026-11-10T00:00:00Z'},
 {url:urls[1],last_checked_at:'2026-11-01T00:00:00Z'}];
 assert.deepEqual(planDailySiteSync(urls,rows,1,'2026-11-12'),[urls[1]]);
});

test('brand identity question is answered only from a substantive public homepage',()=>{
 const home={url:'https://garciloga.com',
   title:'Suite empresarial de talento y aprendizaje · Garciloga',
   text:'Garciloga reúne formación por puesto, decisiones profesionales y talento dentro de una suite empresarial modular.\n'+
     'La plataforma ofrece herramientas para personas y organizaciones que necesitan desarrollar equipos y aprender con evidencias.'};
 const answer=siteAnswerTrained([...pages,home],'¿Qué es Garciloga?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.deepEqual(answer.sources.map(s=>s.url),['https://garciloga.com']);
 assert.match(answer.answer,/Garciloga reúne formación/);
 assert.equal(answer.generative,false);
 assert.deepEqual(lexicalTokens('¿Qué es Garciloga?'),['garciloga']);
 assert.equal(siteAnswerTrained(pages,'¿Qué es Garciloga?').status,'insufficient_evidence');
});

test('a page title can anchor plan evidence split across public paragraphs',()=>{
 const site=[{
   url:'https://garciloga.com/planes',title:'Planes · Garciloga',
   text:'Las organizaciones administran sus propios accesos y revisan sus condiciones antes de contratar para sus equipos de trabajo.\n'+
    'Los planes pueden incluir límites de usuarios, suscripciones y beneficios según la opción elegida por cada empresa.'
 }];
 const answer=siteAnswerTrained(site,'¿Cuáles son los planes para empresas?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.sources[0].url,'https://garciloga.com/planes');
 assert.ok(site[0].text.includes(answer.answer));
 assert.equal(answer.generative,false);
});

test('single-topic questions prefer a substantive cited explanation over short headings',()=>{
 const site=[
  {url:'https://garciloga.com/overview',title:'Panorama general',
    text:'Mes 2 Casos en Prisma y primeras evidencias profesionales\n'+
      'Prisma se incorpora a la ruta de aprendizaje.'},
  {url:'https://garciloga.com/faq',title:'Preguntas frecuentes',
    text:'¿Cómo se conectan Academia, Prisma y Analytics? Academia desarrolla habilidades por puesto, Prisma practica decisiones simuladas y Analytics presenta indicadores con contexto para los equipos de trabajo.'}
 ];
 // BM25 needs unrelated passages to produce a meaningful IDF estimate.
 const unrelated=[
  {url:'https://garciloga.com/planes',title:'Planes de servicio',
    text:'Los planes empresariales describen los límites de suscripciones y usuarios para configurar organizaciones con distintos beneficios.'},
  {url:'https://garciloga.com/contact',title:'Contacto',
    text:'El formulario de contacto permite solicitar información de productos y recibir atención de acuerdo con el idioma y las necesidades.'},
  {url:'https://garciloga.com/terms',title:'Términos',
    text:'Las condiciones de servicio explican normas de acceso, obligaciones y responsabilidades de los usuarios dentro de la plataforma.'}
 ];
 const answer=siteAnswerTrained([...site,...unrelated],'¿Cómo funciona Prisma?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.sources[0].url,'https://garciloga.com/faq');
 assert.match(answer.answer,/Prisma practica decisiones simuladas/);
});
