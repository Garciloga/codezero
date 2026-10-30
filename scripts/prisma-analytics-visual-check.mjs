#!/usr/bin/env node
/**
 * Visual QA for the three F3 dashboards with synthetic fixtures (no real data, no network).
 * Renders the real components server-side, applies the real Vivo/Orbit tokens (light + dark) and the
 * real CSS module, then checks with Chromium at Android (390px) and desktop (1280px) widths:
 *  - no horizontal page overflow; - WCAG AA (4.5:1) contrast of state badges and text, measured on real computed colors.
 * Screenshots go to PRISMA_F3_SCREENSHOT_DIR when set.
 *   node scripts/prisma-analytics-visual-check.mjs
 */
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import {individualAnalytics, teamAnalytics, organizationAnalytics} from '../lib/detroid/prisma-analytics.ts';
import {VIVO_CSS_VARIABLES, VIVO_THEME_CSS} from '../lib/vivo-design.ts';
import {ORG, uid, NOW, day, validated, pending, profile, catalog, team} from '../tests/helpers/prisma-analytics-fixtures.mjs';

const req = createRequire(import.meta.url);
const ts = req('typescript'), React = req('react'), {renderToStaticMarkup} = req('react-dom/server');
const cache = new Map();
function load(abs) {
  if (cache.has(abs)) return cache.get(abs).exports;
  const mod = {exports: {}}; cache.set(abs, mod);
  const code = ts.transpileModule(fs.readFileSync(abs, 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022}}).outputText;
  new Function('require', 'module', 'exports', code)(n => {
    if (n.endsWith('.css')) { const css = new Proxy({}, {get: (_, k) => k === 'default' ? css : k === '__esModule' ? false : String(k)}); return css; }
    if (n.startsWith('.')) { const r = path.resolve(path.dirname(abs), n); for (const c of [r, r + '.ts', r + '.tsx']) if (fs.existsSync(c) && fs.statSync(c).isFile()) return load(c); }
    return req(n);
  }, mod, mod.exports);
  return mod.exports;
}
const comp = f => load(path.resolve(f)).default;
const u = uid(1);
const units = [...team(8, 10).map(m => ({...m, teamIds: ['t-a']})), ...team(6, 30).map(m => ({...m, teamIds: ['t-b']})), ...team(2, 50).map(m => ({...m, teamIds: ['t-c']}))];
const views = {
  individual: React.createElement(comp('app/components/prisma-analytics/individual-dashboard.tsx'), {data: individualAnalytics({userId: u, organizationId: ORG,
    evidence: [...validated(u, 'planning'), ...validated(u, 'collaboration', 70), ...pending(u, 'communication')], profile, catalog,
    plans: [{id: 'p', userId: u, dueAt: day(-20), state: 'accepted', goals: [{key: 'planning', target: 3, baseline: 1}, {key: 'data', target: 3, baseline: 0}]}],
    narrative: {chapters: [{chapter: 1, title: 'Cuenta en riesgo', completed: true, unlocked: true}, {chapter: 2, title: 'Preguntar antes de actuar', completed: false, unlocked: true}]},
    attempts: [{id: 'a', scenarioId: 's', title: 'Cuenta en riesgo', finished: true, events: [{sequence: 1, node: 'request', choice: 'promise', before: {trust: 50, risk: 20}, after: {trust: 60, risk: 20}},
      {sequence: 2, node: 'review', choice: 'recover', before: {trust: 60, risk: 20}, after: {trust: 45, risk: 10}}]}], now: NOW})}),
  team: React.createElement(comp('app/components/prisma-analytics/team-dashboard.tsx'), {data: teamAnalytics({organizationId: ORG, viewerId: u, members: team(8), catalog, now: NOW})}),
  organization: React.createElement(comp('app/components/prisma-analytics/organization-dashboard.tsx'), {data: organizationAnalytics({organizationId: ORG, members: units,
    teams: [{id: 't-a', name: 'Ventas y renovaciones'}, {id: 't-b', name: 'Soporte'}, {id: 't-c', name: 'Legal'}], catalog, cohorts: null, now: NOW}), exportHref: '#'}),
};
// CSS Modules semantics for this harness: class names are kept verbatim and :global(x) becomes x (as Next compiles it).
const css = fs.readFileSync('app/components/prisma-analytics/prisma-analytics.module.css', 'utf8').replace(/:global\(([^()]*)\)/g, '$1');
const vars = Object.entries(VIVO_CSS_VARIABLES).map(([k, v]) => `${k}:${v}`).join(';');
const page = (body, dark) => `<!doctype html><html data-design="vivo" data-appearance="${dark ? 'dark' : 'light'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>:root{${vars}} ${VIVO_THEME_CSS}
html[data-appearance="dark"] .surface{--orbit-accent:var(--vivo-positive)}
body{margin:0;background:var(--vivo-bg);color:var(--vivo-text);font-family:system-ui,sans-serif}
.surface{--orbit-paper:var(--vivo-surface);--orbit-ink:var(--vivo-text);--orbit-accent:var(--vivo-primary);--orbit-border:var(--vivo-soft);color:var(--orbit-ink);padding:16px;max-width:1200px;margin:auto}
${css}</style></head><body><main class="surface">${body}</main></body></html>`;

const {chromium} = req('playwright');
// Optional: point at a preinstalled browser when the project's Playwright build differs.
const browser = await chromium.launch(process.env.PRISMA_F3_CHROMIUM ? {executablePath: process.env.PRISMA_F3_CHROMIUM} : {});
const out = {suite: 'prisma-f3-visual', status: 'PASS', checks: []};
const shots = process.env.PRISMA_F3_SCREENSHOT_DIR;
for (const [name, el] of Object.entries(views)) for (const dark of [false, true]) for (const width of [390, 1280]) {
  const p = await browser.newPage({viewport: {width, height: 900}});
  await p.setContent(page(renderToStaticMarkup(el), dark));
  await p.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
  const r = await p.evaluate(() => {
    const rgb = s => { const n = (s.match(/[\d.]+/g) || []).map(Number); return s.startsWith('color(srgb') ? n.slice(0, 3).map(v => v * 255) : n.slice(0, 3); };
    const lum = c => { const a = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
    const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return rgb(c); } return [255, 255, 255]; };
    const worst = sel => { const els = [...document.querySelectorAll(sel)]; return els.length ? els.reduce((m, el) => Math.min(m, ratio(rgb(getComputedStyle(el).color), bgOf(el))), 99) : 0; };
    const wide = [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > window.innerWidth + 1 && !e.closest('[class~="scroll"]')).slice(0, 3).map(e => e.outerHTML.slice(0, 90) + ' | parent=' + e.parentElement.outerHTML.slice(0, 80));
    const low = [...document.querySelectorAll('.badge, h2, p, small, td, th, strong')].map(el => ({el, r: ratio(rgb(getComputedStyle(el).color), bgOf(el))})).filter(x => x.r < 4.5).slice(0, 3).map(x => x.el.outerHTML.slice(0, 120) + ' bg=' + bgOf(x.el) + ' fg=' + getComputedStyle(x.el).color);
    return {low, wide, overflow: document.documentElement.scrollWidth - window.innerWidth, badge: worst('.badge'), text: worst('h2, p, small, td, th, strong')};
  });
  const id = `${name} · ${dark ? 'oscuro' : 'claro'} · ${width}px`;
  out.checks.push({name: `${id} · sin desbordamiento horizontal`, result: r.overflow <= 0 ? 'PASS' : 'FAIL', detail: r.overflow <= 0 ? r.overflow : {overflow: r.overflow, offenders: r.wide}});
  out.checks.push({name: `${id} · contraste de estados ≥ 4.5:1`, result: r.badge >= 4.5 ? 'PASS' : 'FAIL', detail: r.badge >= 4.5 ? Math.round(r.badge * 100) / 100 : {ratio: Math.round(r.badge * 100) / 100, offenders: r.low}});
  out.checks.push({name: `${id} · contraste de texto ≥ 4.5:1`, result: r.text >= 4.5 ? 'PASS' : 'FAIL', detail: r.text >= 4.5 ? Math.round(r.text * 100) / 100 : {ratio: Math.round(r.text * 100) / 100, offenders: r.low}});
  if (shots) { fs.mkdirSync(shots, {recursive: true}); await p.screenshot({path: path.join(shots, `${name}-${dark ? 'dark' : 'light'}-${width}.png`), fullPage: true}); }
  await p.close();
}
await browser.close();
out.status = out.checks.every(c => c.result === 'PASS') ? 'PASS' : 'FAIL';
process.stdout.write(JSON.stringify(out, null, 2) + '\n');
process.exitCode = out.status === 'PASS' ? 0 : 1;
