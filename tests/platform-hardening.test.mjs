import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const files = dir => fs.readdirSync(dir, { recursive: true }).map(f => path.join(dir, String(f))).filter(f => /\.(ts|tsx|mjs)$/.test(f));

test('5.7 private learning routes are never cached or indexed', () => {
  const cfg = fs.readFileSync('next.config.ts', 'utf8');
  for (const r of ['resources', 'diferenciadores', 'workshops', 'growth', 'teams', 'notifications']) assert.match(cfg, new RegExp(`"${r}"`), r);
});

test('5.7 server logs never include request bodies, emails, tokens or raw errors', () => {
  const bad = [];
  for (const f of [...files('app/api'), ...files('lib')]) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/console\.(log|info|warn|error)\(([^;]{0,200})/g)) {
      if (/\b(req|request)\.(json|text|body|formData)|\bemail\b|password|token|secret|authorization/i.test(m[2])) bad.push(f + ': ' + m[0].slice(0, 80));
    }
  }
  assert.deepEqual(bad, []);
});

test('5.8 no AI provider is called outside the existing, gated tutor', () => {
  const allowed = new Set(['app/api/ai/tutor/route.ts', 'lib/tutor-internal-provider.ts']);
  const found = [...files('app'), ...files('lib')].filter(f => /api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis/.test(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(found.filter(f => !allowed.has(f.replaceAll('\\', '/'))), [], 'Nueva llamada a proveedor de IA: requiere aprobación de gasto (Bloque 5 · 5.8)');
});
