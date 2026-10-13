import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
const sections=['common','public','learning','teams','admin','help'];
const locales=['en','pt','fr'];

test('Next.js dev lifecycle regenerates missing ignored section catalogs before compilation',()=>{
  assert.equal(pkg.scripts.predev,'node scripts/localization-sections.mjs');
  assert.equal(pkg.scripts.prebuild,'node scripts/localization-sections.mjs');
  assert.equal(pkg.scripts.dev,'next dev');
  const ignore=fs.readFileSync(path.join(root,'.gitignore'),'utf8');
  assert.ok(ignore.split(/\r?\n/).includes('lib/localization/sections/'));
  const layout=fs.readFileSync(path.join(root,'app/layout.tsx'),'utf8');
  assert.match(layout,/localization\/sections\/\$\{locale\}-\$\{section\}\.json/);
});

test('all generated dictionaries for three supported non-Spanish locales exist before dev',()=>{
  for(const locale of locales)for(const section of sections){
    const filename=path.join(root,'lib','localization','sections',locale+'-'+section+'.json');
    assert.ok(fs.existsSync(filename),'missing generated section: '+locale+'-'+section);
    const messages=JSON.parse(fs.readFileSync(filename,'utf8'));
    assert.ok(messages && typeof messages==='object' && !Array.isArray(messages));
    assert.ok(Object.values(messages).every(s=>typeof s==='string'));
  }
});

test('generated sizes preserve documented budgets, including public payload',()=>{
  const sizes=JSON.parse(fs.readFileSync(path.join(root,'docs/localization-section-sizes.json'),'utf8'));
  for(const locale of locales){
    assert.ok(sizes[locale].public < sizes[locale].before/2,locale);
    for(const section of sections)assert.ok(sizes[locale][section]<=230000,locale+' '+section);
  }
});
