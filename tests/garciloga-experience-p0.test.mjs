import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css=readFileSync(new URL('../app/garciloga-experience-p0.css',import.meta.url),'utf8');
const focus=readFileSync(new URL('../app/inicio/focus-home.tsx',import.meta.url),'utf8');
const globals=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');
const card=readFileSync(new URL('../app/components/experience/functional-card.tsx',import.meta.url),'utf8');

test('P0 Experience: estilos aislados, sin sustituir tema global',()=>{
  assert.match(css,/--ge-surface:var\(--vivo-surface/);
  assert.match(css,/--ge-accent:var\(--user-accent/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(css,/hover:hover/);
  assert.match(css,/max-width:760px/);
  assert.doesNotMatch(css,/animation:\s*[^;]*infinite/i);
  assert.equal((globals.match(/garciloga-experience-p0\.css/g)||[]).length,1);
});

test('P0 Experience: Prisma se anuncia solo tras habilitación del servidor',()=>{
  assert.match(focus,/detroidEnabled\(\)/);
  assert.match(focus,/\{detroidEnabled\(\)\s*&&\s*<FunctionalCard/);
  assert.match(focus,/href="\/detroid"/);
  assert.doesNotMatch(focus,/Prisma[^\n]*\d+%/);
});

test('P0 Experience: tarjetas con accesos auténticos y datos reales',()=>{
  assert.match(focus,/data\.evidenceUnavailable/);
  assert.match(focus,/data\.strengths\.length/);
  assert.match(focus,/href="\/competencies"/);
  assert.match(focus,/position\?\.nextHref/);
  assert.match(card,/prefetch=\{false\}/);
  assert.match(card,/<article/);
  assert.match(card,/aria-hidden="true"/);
});

test('P0 Experience: acciones Android respetan feature flag existente',()=>{
  assert.match(focus,/!mobileToolboxPaused\(\)/);
  assert.match(focus,/href="\/mobile"/);
  assert.match(css,/safe-area-inset-left/);
});
