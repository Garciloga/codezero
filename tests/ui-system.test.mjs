// Rediseño · fases 0 y 1. Guardianes de la librería app/ui y medidor (solo aviso) de controles sueltos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync('app/ui/ui.css', 'utf8');
const read = (file) => readFileSync(join('app/ui', file), 'utf8');

test('ui.css solo usa !important en el foco de campos y su etiqueta, frente a reglas heredadas', () => {
  // Límite acordado en ui.css: el contorno global antiguo y el flex de etiquetas. Cualquier otro uso falla.
  const allowed = [/^\.gui-box:not\(#\\#\):is\(:focus-within/, /^\.gui-box > \.gui-input:not\(#\\#\)$/, /^html\[data-design\] body \.gui-field > \.gui-label:not\(#\\#\)$/];
  const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]+)\{([^{}]*)\}/g)].filter(([, , body]) => body.includes('!important')).map(([, selector]) => selector.trim());
  assert.deepEqual(rules.filter((selector) => !allowed.some((rule) => rule.test(selector))), []);
});

test('los colores de ui.css salen de tokens --gui-*', () => {
  // Fuera de las declaraciones de tokens, no debe haber hex sueltos.
  const loose = css.split('\n').filter((line) => /#[0-9a-fA-F]{3,8}\b/.test(line) && !/^\s*--gui-[\w-]+\s*:/.test(line) && !line.includes('--gui-'));
  assert.deepEqual(loose, []);
});

test('tokens base del diseño aprobado', () => {
  for (const token of ['--gui-bg: #F2F7F4', '--gui-primary: #073A2D', '--gui-focus: #52DCA2']) assert.ok(css.includes(token), token);
  assert.match(css, /html\[data-appearance="dark"\]/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /prefers-reduced-transparency/);
});

test('la librería exporta todos los componentes', () => {
  const index = read('index.ts');
  for (const file of ['button', 'fields', 'select', 'dates', 'choices', 'file-drop', 'bars', 'icons']) assert.match(index, new RegExp(`'\\./${file}'`), file);
});

test('la hora se muestra en formato de 12 h', () => {
  assert.match(read('dates.tsx'), /hourCycle=\{12\}/);
});

test('los calendarios empiezan en lunes', () => {
  const dates = read('dates.tsx');
  assert.equal((dates.match(/firstDayOfWeek="mon"/g) || []).length >= 2, true);
});

test('en celular las listas abren como hoja inferior conectada a su disparador', () => {
  const select = read('select.tsx');
  assert.match(select, /gui-sheet-anchor/);
  assert.equal(/\bModalOverlay\b/.test(select), false, 'Modal no recibe el estado de apertura del Select');
});

test('aviso: controles nativos sueltos pendientes de migrar', () => {
  const pattern = /<(input|select|textarea|button)\b/g;
  let files = 0, hits = 0;
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) { if (!['ui', 'node_modules'].includes(name)) walk(path); continue; }
      if (!/\.tsx$/.test(name)) continue;
      const count = (readFileSync(path, 'utf8').match(pattern) || []).length;
      if (count) { files += 1; hits += count; }
    }
  };
  walk('app');
  // Modo aviso: no falla. Cada fase debe bajar este número hasta cero.
  console.log(`[ui-system] controles nativos sueltos: ${hits} en ${files} archivos`);
  assert.ok(hits >= 0);
});
