import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const panel = readFileSync('app/components/enterprise/competency-panel.tsx','utf8');
const css = readFileSync('app/android-compact-ux-20261015.css','utf8');
const globalCss = readFileSync('app/globals.css','utf8');
const photo = readFileSync('app/components/profile-photo-settings.tsx','utf8');
const profile = readFileSync('app/profile/page.tsx','utf8');

test('mobile competency cards use the same server-calculated data as the desktop table', () => {
  assert.equal((panel.match(/s\.competencies\.map\(c=>/g)??[]).length,2);
  assert.match(panel,/className="training-mobile-competencies"/);
  assert.match(panel,/className="vivo-table-scroll"/);
  for (const metric of ['Nivel validado','Evidencias','Autoevaluación provisional','Nivel esperado','Rúbrica ponderada','Tendencia (90 días)']) {
    assert.ok(panel.includes(metric),`Missing score metric: ${metric}`);
  }
  assert.match(panel,/<details className="training-mobile-details">/);
  assert.match(panel,/<summary>Ver evaluación completa<\/summary>/);
});

test('mobile hides horizontal score table but desktop and print keep it', () => {
  assert.match(css,/\.training-mobile-competencies \{ display: none; \}/);
  assert.match(css,/@media \(max-width: 900px\)/);
  assert.match(css,/\.training-competency-panel > \.vivo-table-scroll\s*\{\s*display: none;/);
  assert.match(css,/\.training-mobile-competencies\s*\{\s*display: grid;/);
  assert.match(css,/@media print[\s\S]*\.training-mobile-competencies \{ display: none !important;/);
});

test('photo picker avoids native WebView filename overflow and preserves upload safety', () => {
  assert.match(photo,/type="file"/);
  assert.match(photo,/aria-label="Seleccionar foto de perfil"/);
  assert.match(photo,/onClick=\{\(\)=>fileInput\.current\?\.click\(\)\}/);
  assert.match(photo,/selectedName\|\|"Ningún archivo seleccionado"/);
  assert.match(photo,/file\.size>2097152/);
  assert.match(photo,/method:remove\?"DELETE":"POST"/);
  assert.match(photo,/disabled=\{saving\}/);
  assert.match(css,/\.profile-photo-input\s*\{/);
  assert.match(css,/\.profile-photo-selection\s*\{/);
  assert.match(profile,/className="profile-email"/);
});

test('narrow-screen headline uses a readable scale and imported CSS takes priority', () => {
  assert.match(css,/font-size: clamp\(1\.8rem, 7\.8vw, 2\.15rem\)/);
  assert.match(css,/min-height: 44px/);
  assert.ok(globalCss.indexOf('android-compact-ux-20261015.css') > globalCss.indexOf('android-mobile-polish-20261014.css'));
});

test('CSS braces remain balanced after adding responsive layouts', () => {
  const source = css.replace(/\/\*[\s\S]*?\*\//g,'');
  let depth=0;
  for (const ch of source) {
    if (ch==='{') depth++;
    if (ch==='}') depth--;
    assert.ok(depth>=0,'Unbalanced CSS closing brace');
  }
  assert.equal(depth,0);
});
