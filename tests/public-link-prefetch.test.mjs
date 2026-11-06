import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../app/components/public-link.tsx',import.meta.url),'utf8');
const allowed=new Set(JSON.parse('['+source.match(/new Set\(\[([\s\S]*?)\]\)/)[1].replace(/\s+/g,'').replace(/,$/,'')+']'));
test('intent prefetch only covers public marketing routes',()=>{
  for(const route of ['/login','/checkout','/dashboard','/learn','/admin','/role-training','/practice','/recorrido/index.html','/diagnostico'])assert.equal(allowed.has(route),false,route);
  for(const route of ['/','/programas','/pricing','/companies','/soluciones','/planes'])assert.equal(allowed.has(route),true,route);
});
test('viewport prefetch stays disabled and query links are excluded',()=>{
  assert.match(source,/prefetch=\{false\}/);
  assert.match(source,/href\.includes\("\?"\)\) return false/);
});
