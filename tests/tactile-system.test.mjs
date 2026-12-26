import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const layer = read('app/tactile-system-20261011.css');
const globals = read('app/globals.css');
const depth = read('app/visual-depth-20261011.css');

test('tactile layer retains order before polish, public-only and scoped experience layers',()=>{
  const imports=[...globals.matchAll(/@import "\.\/([^"]+)";/g)].map(m=>m[1]);
  const tactile=imports.indexOf('tactile-system-20261011.css');
  const polish=imports.indexOf('garciloga-pulido-20261021.css');
  assert.ok(tactile>=0 && polish===tactile+1,'brand polish follows tactile system');
  const remaining=imports.slice(polish+1);
  assert.deepEqual(remaining,[
    'public-marketing-revamp-20261021.css','public-editorial-20261021.css',
    'public-mobile-spacing-20261021.css','garciloga-experience-p0.css',
  ],'later imports are public-only styles followed by opt-in P0 experience');
  const p0=read('app/garciloga-experience-p0.css');
  assert.match(p0,/:where\(\.gx-home,\.detroid-player,\.mobile-lab-page\)/);
  assert.doesNotMatch(p0,/(?:^|\n)\s*(?:html|body|:root)\s*\{/);
});
test('shadows use an ink token that turns black in dark mode instead of the light text colour', () => {
  assert.match(layer, /--tinta-sombra:\s*var\(--vivo-text\)/);
  assert.match(layer, /\[data-appearance="dark"\]\s*\{[^}]*--tinta-sombra:\s*#000/s);
  // Earlier layers keep working: their elevation names resolve to the shared scale.
  assert.match(layer, /--garci-elevation-low:\s*var\(--brillo\), var\(--relieve-1\)/);
});

test('colours derive from Vivo tokens so accents and custom palettes follow', () => {
  const declared = layer.replace(/\/\*[\s\S]*?\*\//g, '');
  const hex = [...declared.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0].toLowerCase());
  // Only pure white/black (light and shade) and the one warm shade mixed into the coral edge.
  assert.deepEqual([...new Set(hex)].sort(), ['#000', '#3d1200', '#fff']);
  assert.match(layer, /--canto-primario:\s*color-mix\(in srgb, var\(--vivo-primary\)/);
});

test('keys press down, disabled keys lie flat, and slate panels keep outline keys see-through', () => {
  assert.match(layer, /:active:not\(:disabled, \[aria-disabled="true"\], \[style\*="not-allowed"\]\)\s*\{[^}]*translateY\(2px\)/s);
  assert.match(layer, /:is\(:disabled, \[aria-disabled="true"\], \[style\*="not-allowed"\]\)\s*\{[^}]*transform:\s*none/s);
  assert.match(layer, /:is\(\.public-hero, \.public-dark, \.public-close, \.public-stats\) :is\(\.btn, button\.btn\)\.secondary\s*\{[^}]*background-color:\s*transparent/s);
  assert.match(layer, /\[aria-selected="true"\]/);
});

test('native progress matches the brand instead of the browser default', () => {
  assert.match(layer, /progress::-webkit-progress-value\s*\{[^}]*var\(--vivo-primary\)/s);
  assert.match(layer, /progress::-moz-progress-bar\s*\{[^}]*var\(--vivo-primary\)/s);
});

test('only transform and box-shadow animate: colour and opacity never sit half-way', () => {
  const declared = layer.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, value] of declared.matchAll(/transition:\s*([^;]+);/g)) {
    for (const part of value.split(',')) assert.match(part.trim(), /^(transform|box-shadow|inline-size)\b/, 'unexpected transition: ' + part.trim());
  }
  assert.doesNotMatch(declared, /@keyframes[^{]+\{[^}]*\bopacity\b/);
  assert.doesNotMatch(declared, /::details-content/);
  // White text on the slate sidebar does not move on hover (see the note in the layer).
  assert.doesNotMatch(declared, /\.vivo-sidebar nav a:hover[^{]*\{[^}]*transform/);
});

test('entrance animations never hold a transform after they finish and respect reduced motion', () => {
  assert.doesNotMatch(layer, /animation:[^;]*\b(forwards|both)\b[^;]*garci-entrada|garci-entrada[^;]*\b(forwards|both)\b/);
  assert.match(layer, /@keyframes garci-entrada \{ from \{/);
  assert.match(layer, /@media \(prefers-reduced-motion: no-preference\)/);
  // The global switch that cancels every animation and transition is still loaded by the layout.
  assert.match(read('app/motion-quality.css'), /prefers-reduced-motion:reduce\)\{html\{scroll-behavior:auto\}\*,\*::before,\*::after\{animation:none!important;transition:none!important\}\}/);
  assert.match(read('app/layout.tsx'), /import "\.\/motion-quality\.css";/);
  assert.match(layer, /forced-colors: active/);
  assert.match(layer, /@media print/);
});

test('regressions fixed in the depth layer stay fixed', () => {
  // A literal backslash-n once sat between two rules and silently disabled the second.
  assert.doesNotMatch(depth, /\}\\n/);
  // An opaque gradient hid the filled KPI tiles (white text on white).
  assert.doesNotMatch(depth, /background-image:linear-gradient\(160deg,color-mix\(in srgb,var\(--vivo-surface\) 98%,white\)/);
  // In-app sheets hold forms and tables; they do not jump on hover.
  assert.doesNotMatch(depth, /\.vivo-content\) \.card:hover\s*\{transform/);
  assert.doesNotMatch(read('app/finish-quality.css'), /\.btn:hover:not\(:disabled\) \{transform/);
});

test('Android follows the system theme and keeps the keyboard clear of fields', () => {
  const app = read('mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt');
  const night = read('mobile/android/app/src/main/res/values-night/styles.xml');
  const colors = read('mobile/android/app/src/main/res/values-night/colors.xml');
  assert.match(night, /parent="android:style\/Theme\.Material\.NoActionBar"/);
  assert.match(read('mobile/android/app/src/main/res/values-night-v31/styles.xml'), /windowSplashScreenBackground/);
  assert.match(colors, /garciloga_canvas">#0B1512/);
  assert.match(app, /WindowInsets\.Type\.ime\(\)/);
  assert.match(app, /maxOf\(bars\.bottom, keyboard\)/);
  // Reading one presentation attribute is not a bridge: the page still cannot call Android.
  assert.match(app, /document\.documentElement\.getAttribute\('data-appearance'\)/);
  assert.doesNotMatch(app, /addJavascriptInterface\s*\(/);
  assert.match(app, /if \(Build\.VERSION\.SDK_INT < 35 \|\|[\s\S]{0,140}!isTrustedOrigin\(Uri\.parse\(url\)\)\) return/);
  // The first page can never stay invisible: a timed fallback reveals it.
  assert.match(app, /browser\.postDelayed\(\{ revealBrowser\(\) \}, 2500\)/);
});
