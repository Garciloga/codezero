import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('workforce separates implemented operations from future extensions', async () => {
  const {WORKFORCE_AVAILABLE} = await import('../lib/public-suite.ts');
  const {pendingProductRoadmap} = await import('../lib/product-roadmap.ts');
  assert.equal(WORKFORCE_AVAILABLE.length, 5);
  const pending = pendingProductRoadmap({companyMessaging:false,codePractice:false,roleTraining:false,annualPlans:false});
  for (const key of ['clock_in','time_tracking','time_off','employee_documents','annual_plans']) assert.ok(!pending.some(item=>item.key===key));
  for (const key of ['mx_labor_reform','advanced_documents']) assert.ok(pending.some(item=>item.key===key));
  assert.match(read('app/(public)/roadmap/page.tsx'), /WORKFORCE_AVAILABLE.map/);
});

test('news and homepage distinguish status from availability', () => {
  const news = read('app/news/page.tsx');
  const notes = read('lib/release-notes.ts');
  const home = read('app/(public)/page.tsx');
  assert.match(news, /EDITORIAL_UPDATES\.map/);
  assert.match(news, /La disponibilidad depende de la membresía, el plan y los permisos/);
  assert.match(news, /16 de noviembre de 2026/);
  assert.match(notes, /Disponible según acceso/);
  assert.doesNotMatch(notes, /fase de diseño, sin disponibilidad/);
  assert.match(home, /\/news/);
  assert.match(home, /\/roadmap/);
});

test('unfinished work remains pending even when a route or PR exists', () => {
  const roadmap = read('lib/product-roadmap.ts');
  const notes = read('lib/release-notes.ts');
  for (const key of ['talent_on_demand', 'business_operations', 'suite_modular_2026', 'fabrica_willy', 'nara_02']) {
    assert.match(roadmap, new RegExp("key: '" + key + "'"));
  }
  assert.match(notes, /no equivale|NOT proof/);
  assert.match(read('docs/roadmap/WORKFORCE_OPERATIONS_20261104.md'), /Corte verificado: 16 noviembre 2026/);
});
