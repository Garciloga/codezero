import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const css=read('app/public-editorial-20261021.css');
const page=read('app/(public)/programas/page.tsx');
const globals=read('app/globals.css');
const extract=selector=>{
  const start=css.indexOf(selector+' {');
  assert.ok(start>=0,'missing rule '+selector);
  return css.slice(start,css.indexOf('}',start));
};

test('the exact /programas heading, links and nine-role catalog remain intact',()=>{
  assert.match(page,/className="wrap editorial-page program-catalog"/);
  assert.match(page,/Descubre qué aprenderás en cada puesto/);
  for(const href of ['/ruta','/como-funciona']) assert.ok(page.includes('href="'+href+'"'));
  assert.match(page,/PublicProgramExplorer/);
});

test('outer Programas grid and inner hero use shrinkable tracks',()=>{
  for(const selector of [
    'html[data-design="vivo"] .public-site .editorial-page.program-catalog',
    'html[data-design="vivo"] .public-site .program-catalog .editorial-hero',
  ]){
    const rule=extract(selector);
    assert.match(rule,/grid-template-columns:minmax\(0,1fr\)/);
    assert.match(rule,/min-width:0/);
    assert.match(rule,/max-width:100%/);
  }
  assert.match(css,/\.program-catalog \.editorial-hero > \* \{[^}]*min-width:0/);
});

test('pills, long copy and links wrap rather than paint outside the viewport',()=>{
  const hero='html[data-design="vivo"] .public-site .program-catalog .editorial-hero';
  assert.match(extract(hero+' .pill'),/white-space:normal/);
  assert.match(extract(hero+' .pill'),/overflow-wrap:anywhere/);
  assert.match(extract(hero+' :is(h1,.editorial-lead,.editorial-disclaimer)'),/white-space:normal/);
  assert.match(extract(hero+' .public-actions .btn'),/overflow-wrap:anywhere/);
  assert.match(extract(hero+' .public-actions'),/width:100%/);
});

test('phone styling uses one-column touch actions and readable disclaimer',()=>{
  assert.match(css,/@media\(max-width:767px\)/);
  assert.match(css,/\.program-catalog \.editorial-hero \.public-actions \{[^}]*display:grid;[^}]*grid-template-columns:minmax\(0,1fr\)/s);
  assert.match(css,/\.program-catalog \.editorial-hero \.public-actions \.btn \{[^}]*min-height:48px/s);
  assert.match(css,/\.program-catalog \.editorial-hero \.editorial-disclaimer \{[^}]*font-size:clamp/s);
  assert.match(css,/\.program-catalog \.editorial-hero \.editorial-disclaimer \{[^}]*color:var\(--vivo-sidebar-text/s);
});

test('fix stays scoped to the public Programas catalog, without globally hiding overflow',()=>{
  const last=css.slice(css.indexOf('/* /programas · prevent implicit grid min-content'));
  assert.ok(last.length>1000);
  assert.doesNotMatch(last,/body\s*\{|html\s*\{\s*overflow-x/);
  assert.doesNotMatch(last,/overflow-x:\s*(hidden|clip)/);
  assert.ok(globals.indexOf('@import "./public-editorial-20261021.css";')>=0);
  assert.equal((last.match(/{/g)||[]).length,(last.match(/}/g)||[]).length);
});
