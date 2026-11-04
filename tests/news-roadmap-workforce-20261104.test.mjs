import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('four workforce operations modules are planned but not exposed as available', () => {
  const roadmap = read('lib/product-roadmap.ts');
  for (const key of ['clock_in', 'time_tracking', 'time_off', 'employee_documents']) {
    assert.match(roadmap, new RegExp("key: '" + key + "'"));
  }
  for (const label of ['Clock In', 'Time Tracking', 'Time Off', 'Documentos']) assert.ok(roadmap.includes(label));
  assert.match(roadmap, /No disponible para fichar/);
  assert.match(roadmap, /Sin solicitudes reales/);
  assert.match(roadmap, /Sin carga de expedientes reales/);
  assert.match(read('app/(public)/roadmap/page.tsx'), /workforceRoadmap|workforce-roadmap-title/);
  assert.match(read('app/(public)/roadmap/page.tsx'), /otherPending\.map/);
});

test('news and homepage distinguish status from availability', () => {
  const news = read('app/news/page.tsx');
  const notes = read('lib/release-notes.ts');
  const home = read('app/(public)/page.tsx');
  assert.match(news, /EDITORIAL_UPDATES\.map/);
  assert.match(news, /Un cambio integrado en el código no significa que el servicio ya esté habilitado para clientes/);
  assert.match(news, /4 de noviembre de 2026/);
  assert.match(notes, /Fusionado a main/);
  assert.match(notes, /En integración/);
  assert.match(notes, /Próximamente/);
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
  assert.match(read('docs/roadmap/WORKFORCE_OPERATIONS_20261104.md'), /No desarrollados ni activos en producción/);
});
