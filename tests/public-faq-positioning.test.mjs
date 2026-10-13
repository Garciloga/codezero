import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('public FAQ describes job-based learning first and programming as optional', () => {
  const faq = readFileSync('app/faq/page.tsx', 'utf8');
  assert.match(faq, /Puedes comenzar desde cero con programas por puesto/);
  assert.match(faq, /programación e integraciones son especializaciones opcionales/);
  assert.doesNotMatch(faq, /Garciloga comienza con pensamiento computacional/);
  assert.match(faq, /href="\/guides\/companies"/);
});
