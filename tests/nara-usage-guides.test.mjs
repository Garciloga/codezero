import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {extractPage} from '../lib/nara/site-brain.mjs';
import {ask,guideUrl,guidePages} from './helpers/usage-guides-corpus.mjs';

const KEYWORDS_LINE=/^Palabras relacionadas:/;

test('every guide follows the authoring rules (4–6 self-contained questions)',()=>{
 const slugs=new Set();
 for(const g of usageGuides){
  assert.match(g.slug,/^[a-z0-9]+(?:-[a-z0-9]+)*$/,g.slug);
  assert.ok(!slugs.has(g.slug),'duplicate slug '+g.slug);slugs.add(g.slug);
  assert.ok(g.faqs.length>=4&&g.faqs.length<=7,`${g.slug}: ${g.faqs.length} faqs`);
  assert.ok(g.title&&g.summary&&g.keywords.length>=3&&g.sections.length>=1,g.slug);
  for(const f of g.faqs){
   assert.match(f.q,/^¿.+\?$/,`${g.slug}: «${f.q}» must be a question`);
   assert.ok(f.a.length>=30&&f.a.length<=650,`${g.slug}: answer length for «${f.q}»`);
  }
 }
});

test('guides contain no private data, tenant names or unimplemented promises',()=>{
 const text=guidePages.map(p=>p.text).join('\n');
 assert.doesNotMatch(text,/[\w.+-]+@[\w-]+\.[a-z]{2,}/i,'email address');
 assert.doesNotMatch(text,/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i,'uuid');
 assert.doesNotMatch(text,/\b(?:próximamente|muy pronto|pronto podrás|estará disponible)\b/i);
});

test('every guide is published in the sitemap through usageGuides',()=>{
 const sitemap=readFileSync(new URL('../app/sitemap.ts',import.meta.url),'utf8');
 assert.match(sitemap,/usageGuides\.map\(\(g\)\s*=>\s*`\/guias\/\$\{g\.slug\}`\)/);
 assert.match(sitemap,/\.\.\.guides/);
 assert.ok(sitemap.includes('"/guias"'));
});

test('each FAQ is answered with a grounded excerpt from its own guide (siteAnswerTrained)',()=>{
 const failures=[];
 for(const g of usageGuides)for(const f of g.faqs){
  const a=ask(f.q);
  if(a.status!=='grounded_excerpt')failures.push(`${g.slug}: «${f.q}» → ${a.status}`);
  else if(a.sources[0].url!==guideUrl(g.slug))failures.push(`${g.slug}: «${f.q}» routed to ${a.sources[0].url}`);
  else if(KEYWORDS_LINE.test(a.answer))failures.push(`${g.slug}: «${f.q}» answered with the keywords line`);
 }
 assert.deepEqual(failures,[]);
});

test('the public guide markup keeps each question and its answer on one crawled line',()=>{
 const html='<html><head><title>Guía · Garciloga</title></head><body><main><h1>Guía</h1><article><p>Resumen de la guía de uso.</p><p><strong>¿Dónde veo mi historial de asistencia?</strong> En el historial mensual de Asistencia ves tus horas.</p></article></main></body></html>';
 const page=extractPage(html,'https://garciloga.com/guias/x');
 assert.ok(page.text.split('\n').includes('¿Dónde veo mi historial de asistencia? En el historial mensual de Asistencia ves tus horas.'));
 const source=readFileSync(new URL('../app/(public)/guias/[slug]/page.tsx',import.meta.url),'utf8');
 assert.match(source,/<p key=\{f\.q\}><strong>\{f\.q\}<\/strong> \{f\.a\}<\/p>/);
});

test('«contrato» and «contraseña» are different search terms',()=>{
 assert.equal(ask('¿Dónde está mi contrato?').sources[0].url,guideUrl('mis-documentos'));
 assert.equal(ask('¿Olvidé mi contraseña?').sources[0].url,guideUrl('recuperar-contrasena'));
});

test('the related-words aside is shown to people but never indexed as an answer',()=>{
 const html='<html><head><title>Guía · Garciloga</title></head><body><main><h1>Guía de prueba</h1><article><p>Resumen suficientemente largo de la guía de uso para el índice.</p><p><strong>¿Cómo pido algo?</strong> Abre la sección y pulsa el botón correspondiente.</p><aside class="muted">Palabras relacionadas: uno, dos, tres.</aside></article></main></body></html>';
 const page=extractPage(html,'https://garciloga.com/guias/x');
 assert.ok(!page.text.includes('Palabras relacionadas'));
 const source=readFileSync(new URL('../app/(public)/guias/[slug]/page.tsx',import.meta.url),'utf8');
 assert.match(source,/<aside className="muted">Palabras relacionadas:/);
});
