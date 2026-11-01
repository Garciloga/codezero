import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const css=read('app/components/public-development-showcase.css');
const showcase=read('app/components/public-development-showcase.tsx');
const android=read('app/android-visual-stability-20261101.css');
const mobile=css.slice(css.indexOf('@media(max-width:600px)'),css.indexOf('@media(forced-colors:active)'));

test('public example metrics are horizontal compact rows on Android, not three crushed columns',()=>{
  assert.match(css,/\.development-stats\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.ok(mobile.length>0);
  assert.match(mobile,/\.development-showcase \.development-stats\{\s*display:grid;grid-template-columns:minmax\(0,1fr\)/);
  assert.match(mobile,/\.development-showcase \.development-stats>div\{\s*display:grid;grid-template-columns:max-content minmax\(0,1fr\)/);
  assert.match(mobile,/min-height:72px/);
  assert.match(mobile,/min-width:0;font-size:clamp\(/);
});

test('Android text metrics wrap at words while numbers stay intact',()=>{
  assert.match(mobile,/\.development-showcase \.development-stats strong\{[^}]*white-space:nowrap/);
  assert.match(mobile,/\.development-showcase \.development-stats span\{[^}]*overflow-wrap:break-word;word-break:normal;hyphens:none/);
  assert.match(android,/text-size-adjust:100%/);
});

test('person, Team Leader and admin examples share the same mobile fix',()=>{
  assert.equal((showcase.match(/className="development-stats"/g)||[]).length,3);
  for(const label of ['Ruta de aprendizaje','Casos del ejemplo','Evidencias revisadas','Avance medio ilustrativo','Personas en formación']){
    assert.ok(showcase.includes(label),label);
  }
});
