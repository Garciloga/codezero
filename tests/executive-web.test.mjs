import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { VIVO_COLORS, VIVO_DARK_COLORS } from '../lib/vivo-design.ts';
import { ACCENTS, readableForeground } from '../lib/user-appearance.ts';

const tokens = JSON.parse(fs.readFileSync('mobile/shared/executive-tokens.json', 'utf8')).colors;
const css = fs.readFileSync('app/executive-design-20261022.css', 'utf8');
const block = sel => css.slice(css.indexOf(sel), css.indexOf('}', css.indexOf(sel)));
const light = block('html[data-design="vivo"]:not([data-custom-palette="true"]) {');
const dark = block('html[data-design="vivo"][data-appearance="dark"]');
const v = (b, name) => b.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`))?.[1].toUpperCase();
const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('web colors equal the shared Executive tokens (light and dark)', () => {
  assert.equal(v(light, 'vivo-theme-bg'), tokens.canvasLight);
  assert.equal(v(light, 'vivo-theme-surface'), tokens.cardLight);
  assert.equal(v(light, 'vivo-theme-text'), tokens.textLight);
  assert.equal(v(light, 'vivo-theme-muted'), tokens.mutedLight);
  assert.equal(v(light, 'vivo-theme-sidebar'), tokens.ink);
  assert.equal(v(light, 'vivo-theme-positive'), tokens.actionLight);
  assert.equal(v(light, 'gx-line'), tokens.borderLight);
  assert.equal(v(light, 'exec-canvas-end'), tokens.canvasLightEnd);
  assert.equal(v(dark, 'vivo-theme-bg'), tokens.canvasDark);
  assert.equal(v(dark, 'vivo-theme-surface'), tokens.cardDark);
  assert.equal(v(dark, 'vivo-theme-text'), tokens.textDark);
  assert.equal(v(dark, 'vivo-theme-muted'), tokens.mutedDark);
  assert.equal(v(dark, 'vivo-theme-positive'), tokens.actionDark);
  assert.equal(v(dark, 'gx-line'), tokens.borderDark);
  assert.equal(v(dark, 'exec-canvas-end'), tokens.canvasDarkEnd);
});

test('base design tokens and default accent follow Executive', () => {
  assert.equal(VIVO_COLORS.bg, tokens.canvasLight); assert.equal(VIVO_COLORS.surface, tokens.cardLight);
  assert.equal(VIVO_COLORS.sidebar, tokens.ink); assert.equal(VIVO_COLORS.primary, tokens.actionLight);
  assert.equal(VIVO_DARK_COLORS.bg, tokens.canvasDark); assert.equal(VIVO_DARK_COLORS.surface, tokens.cardDark);
  assert.equal(ACCENTS.green.light.toUpperCase(), tokens.actionLight);
  assert.equal(ACCENTS.green.dark.toUpperCase(), tokens.actionDark);
  assert.notEqual(readableForeground(tokens.actionDark).toUpperCase(), '#FFFFFF', 'mint action needs dark text');
});

test('WCAG AA contrast for text, muted text and buttons in both modes', () => {
  for (const [fg, bg, name] of [
    [tokens.textLight, tokens.canvasLight, 'text/canvas light'], [tokens.textLight, tokens.cardLight, 'text/card light'],
    [tokens.mutedLight, tokens.canvasLight, 'muted/canvas light'], [tokens.mutedLight, tokens.cardLight, 'muted/card light'],
    [tokens.onActionLight, tokens.actionLight, 'button light'],
    [tokens.textDark, tokens.canvasDark, 'text/canvas dark'], [tokens.textDark, tokens.cardDark, 'text/card dark'],
    [tokens.mutedDark, tokens.canvasDark, 'muted/canvas dark'], [tokens.mutedDark, tokens.cardDark, 'muted/card dark'],
    [tokens.onActionDark, tokens.actionDark, 'button dark'],
    ['#FFFFFF', tokens.ink, 'sidebar text'],
  ]) assert.ok(ratio(fg, bg) >= 4.5, `${name}: ${ratio(fg, bg).toFixed(2)}`);
});

test('Executive layer loads last and respects custom palettes', () => {
  const layout = fs.readFileSync('app/layout.tsx', 'utf8');
  const order = ['design-system-20261022.css', 'executive-design-20261022.css'].map(f => layout.indexOf(f));
  assert.ok(order[0] > 0 && order[1] > order[0]);
  assert.match(css, /:not\(\[data-custom-palette="true"\]\)/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});
